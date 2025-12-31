/**
 * Task status management utilities
 * Handles task status tracking, requirement checking, and mutual exclusivity
 */

// Task status constants
export const TASK_STATUS = {
    COMPLETE: "complete",
    FAILED: "failed",
    ACTIVE: "active",
};

// Storage key for task statuses
const TASK_STATUS_STORAGE_KEY = "trakov-task-statuses";

/**
 * Load task statuses from localStorage
 * @returns {Object<string, string>} Map of task ID to status
 */
export function loadTaskStatuses() {
    try {
        const stored = localStorage.getItem(TASK_STATUS_STORAGE_KEY);
        return stored ? JSON.parse(stored) : {};
    } catch (e) {
        console.error("Failed to load task statuses:", e);
        return {};
    }
}

/**
 * Save task statuses to localStorage
 * @param {Object<string, string>} taskStatuses - Map of task ID to status
 */
export function saveTaskStatuses(taskStatuses) {
    try {
        localStorage.setItem(
            TASK_STATUS_STORAGE_KEY,
            JSON.stringify(taskStatuses)
        );
    } catch (e) {
        console.error("Failed to save task statuses:", e);
    }
}

/**
 * Get the status of a task
 * @param {Object<string, string>} taskStatuses - Map of task ID to status
 * @param {string} taskId - Task ID
 * @returns {string|null} Task status or null if not set
 */
export function getTaskStatus(taskStatuses, taskId) {
    return taskStatuses[taskId] || null;
}

/**
 * Check if a task requirement is met based on status
 * @param {Object} requirement - Task requirement object
 * @param {Object<string, string>} taskStatuses - Map of task ID to status
 * @param {Set<string>} activeTaskIds - Set of task IDs that are currently active (available but not completed/failed)
 * @returns {boolean} True if requirement is met
 */
export function isRequirementMet(
    requirement,
    taskStatuses,
    activeTaskIds = new Set()
) {
    const requiredTaskId = requirement.task?.id;
    if (!requiredTaskId) return true;

    const requiredStatus = getTaskStatus(taskStatuses, requiredTaskId);

    // If no status is specified in requirement, check if task is completed
    if (!requirement.status || requirement.status.length === 0) {
        return requiredStatus === TASK_STATUS.COMPLETE;
    }

    // Check each required status
    for (const status of requirement.status) {
        if (status === TASK_STATUS.ACTIVE) {
            // "active" means the task is available (requirements met) but not completed/failed
            // Check if the task is in the active set
            if (activeTaskIds.has(requiredTaskId)) {
                return true;
            }
        } else {
            // For other statuses (complete, failed), check the stored status
            if (requiredStatus === status) {
                return true;
            }
        }
    }

    return false;
}

/**
 * Check if all task requirements are met
 * @param {Object} task - Task object
 * @param {Object<string, string>} taskStatuses - Map of task ID to status
 * @param {Set<string>} activeTaskIds - Set of task IDs that are currently active
 * @returns {boolean} True if all requirements are met
 */
export function areTaskRequirementsMet(
    task,
    taskStatuses,
    activeTaskIds = new Set()
) {
    if (!task.taskRequirements || task.taskRequirements.length === 0) {
        return true;
    }

    return task.taskRequirements.every((req) =>
        isRequirementMet(req, taskStatuses, activeTaskIds)
    );
}

/**
 * Define mutually exclusive task groups
 * When one task in a group is completed, others should be marked as failed
 * @type {Array<Array<string>>}
 */
const MUTUALLY_EXCLUSIVE_GROUPS = [
    // Big Customer, Out of Curiosity, and Chemical - Part 4 are mutually exclusive
    // When Chemical - Part 4 is completed, the others can't be started
    // When Big Customer is completed, Out of Curiosity and Chemical - Part 4 should be failed (and vice versa)
    [
        "597a171586f77405ba6887d3", // Big Customer
        "597a160786f77477531d39d2", // Out of Curiosity
        "597a0f5686f774273b74f676", // Chemical - Part 4
    ],
];

/**
 * Find all tasks in mutually exclusive groups with the given task
 * @param {string} taskId - Task ID
 * @returns {Array<string>} Array of task IDs that are mutually exclusive
 */
function getMutuallyExclusiveTasks(taskId) {
    const group = MUTUALLY_EXCLUSIVE_GROUPS.find((g) => g.includes(taskId));
    return group ? group.filter((id) => id !== taskId) : [];
}

/**
 * Set a task's status and handle mutual exclusivity
 * @param {Object<string, string>} taskStatuses - Current task statuses
 * @param {string} taskId - Task ID to update
 * @param {string} newStatus - New status (complete, failed, active, or null to remove)
 * @returns {Object<string, string>} Updated task statuses
 */
export function setTaskStatus(taskStatuses, taskId, newStatus) {
    const updated = { ...taskStatuses };

    if (newStatus === null || newStatus === undefined) {
        // Remove status
        delete updated[taskId];
    } else {
        // Set status
        updated[taskId] = newStatus;

        // Handle mutual exclusivity
        if (newStatus === TASK_STATUS.COMPLETE) {
            const exclusiveTasks = getMutuallyExclusiveTasks(taskId);
            exclusiveTasks.forEach((exclusiveId) => {
                // If the exclusive task is not already completed, mark it as failed
                if (updated[exclusiveId] !== TASK_STATUS.COMPLETE) {
                    updated[exclusiveId] = TASK_STATUS.FAILED;
                }
            });
        }
    }

    return updated;
}

/**
 * Toggle task completion status
 * @param {Object<string, string>} taskStatuses - Current task statuses
 * @param {string} taskId - Task ID to toggle
 * @returns {Object<string, string>} Updated task statuses
 */
export function toggleTaskCompletion(taskStatuses, taskId) {
    const currentStatus = getTaskStatus(taskStatuses, taskId);
    if (currentStatus === TASK_STATUS.COMPLETE) {
        // Uncomplete: remove status
        return setTaskStatus(taskStatuses, taskId, null);
    } else {
        // Complete: set to complete
        return setTaskStatus(taskStatuses, taskId, TASK_STATUS.COMPLETE);
    }
}

/**
 * Filter tasks based on basic criteria (reputation requirements, etc.)
 * @param {Object} task - Task object
 * @returns {boolean} True if task passes basic criteria
 */
export function filterBasicCriteria(task) {
    if (task.traderRequirements && task.traderRequirements.length > 0) {
        const reputationReqs = task.traderRequirements.filter(
            (req) => req.requirementType === "reputation"
        );

        if (reputationReqs.length > 0) {
            // Filter out all Fence quests with reputation requirements
            if (task.trader?.name === "Fence") {
                return false;
            }

            // Filter out any quests with reputation requirement of 0 (rare situation)
            const hasZeroReputation = reputationReqs.some(
                (req) => req.value === 0
            );
            if (hasZeroReputation) {
                return false;
            }
        }
    }

    return true;
}

/**
 * Calculate which tasks are currently active (available but not completed/failed)
 * Uses iterative approach until the set stabilizes to handle tasks that require other active tasks
 * @param {Array<Object>} allTasks - All tasks from the data
 * @param {Object<string, string>} taskStatuses - Map of task ID to status
 * @param {number} maxIterations - Maximum number of iterations to prevent infinite loops (default: 100)
 * @returns {Set<string>} Set of task IDs that are active
 */
export function calculateActiveTasks(
    allTasks,
    taskStatuses,
    maxIterations = 100
) {
    let activeTaskIds = new Set();
    let previousActiveTaskIds = new Set();
    let iterations = 0;

    // Iterate until the set stabilizes (fixed point)
    // Use do-while to ensure we run at least one iteration
    do {
        if (iterations >= maxIterations) {
            console.warn(
                "calculateActiveTasks reached max iterations. There may be a circular dependency."
            );
            break;
        }

        previousActiveTaskIds = new Set(activeTaskIds);
        activeTaskIds = new Set();

        // Calculate which tasks are active in this iteration
        // Use the previous iteration's active set to check requirements
        for (const task of allTasks) {
            // Skip if task doesn't pass basic criteria
            if (!filterBasicCriteria(task)) {
                continue;
            }

            // Skip if task is already completed or failed
            const status = getTaskStatus(taskStatuses, task.id);
            if (
                status === TASK_STATUS.COMPLETE ||
                status === TASK_STATUS.FAILED
            ) {
                continue;
            }

            // Check if task requirements are met using PREVIOUS iteration's active set
            if (
                areTaskRequirementsMet(task, taskStatuses, previousActiveTaskIds)
            ) {
                activeTaskIds.add(task.id);
            }
        }

        iterations++;
    } while (
        activeTaskIds.size !== previousActiveTaskIds.size ||
        !setsEqual(activeTaskIds, previousActiveTaskIds)
    );

    return activeTaskIds;
}

/**
 * Check if two sets are equal
 * @param {Set} set1 - First set
 * @param {Set} set2 - Second set
 * @returns {boolean} True if sets contain the same elements
 */
function setsEqual(set1, set2) {
    if (set1.size !== set2.size) return false;
    for (const item of set1) {
        if (!set2.has(item)) return false;
    }
    return true;
}

/**
 * Get available tasks based on task statuses
 * @param {Array<Object>} allTasks - All tasks from the data
 * @param {Object<string, string>} taskStatuses - Map of task ID to status
 * @returns {Array<Object>} Available tasks
 */
export function getAvailableTasks(allTasks, taskStatuses) {
    // First calculate which tasks are active
    const activeTaskIds = calculateActiveTasks(allTasks, taskStatuses);

    return allTasks.filter((task) => {
        // Apply basic criteria filter
        if (!filterBasicCriteria(task)) {
            return false;
        }

        // Check if task requirements are met (using active tasks set)
        return areTaskRequirementsMet(task, taskStatuses, activeTaskIds);
    });
}

