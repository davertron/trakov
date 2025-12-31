/**
 * Unit tests for task status management
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
    TASK_STATUS,
    areTaskRequirementsMet,
    isRequirementMet,
    setTaskStatus,
    toggleTaskCompletion,
    getAvailableTasks,
    filterBasicCriteria,
    calculateActiveTasks,
} from "./taskStatus.js";
import tasks from "./assets/tasks.json";

describe("Task Status Management", () => {
    let taskStatuses;

    beforeEach(() => {
        taskStatuses = {};
    });

    describe("isRequirementMet", () => {
        it("should return true if no task ID in requirement", () => {
            const requirement = { task: null };
            expect(isRequirementMet(requirement, taskStatuses)).toBe(true);
        });

        it("should return true if requirement has no status and task is completed", () => {
            taskStatuses = { task1: TASK_STATUS.COMPLETE };
            const requirement = { task: { id: "task1" } };
            expect(isRequirementMet(requirement, taskStatuses)).toBe(true);
        });

        it("should return false if requirement has no status and task is not completed", () => {
            taskStatuses = { task1: TASK_STATUS.FAILED };
            const requirement = { task: { id: "task1" } };
            expect(isRequirementMet(requirement, taskStatuses)).toBe(false);
        });

        it("should return true if task status matches required status", () => {
            taskStatuses = { task1: TASK_STATUS.COMPLETE };
            const requirement = {
                task: { id: "task1" },
                status: [TASK_STATUS.COMPLETE],
            };
            expect(isRequirementMet(requirement, taskStatuses)).toBe(true);
        });

        it("should return true if task status matches any of the required statuses", () => {
            taskStatuses = { task1: TASK_STATUS.FAILED };
            const requirement = {
                task: { id: "task1" },
                status: [TASK_STATUS.COMPLETE, TASK_STATUS.FAILED],
            };
            expect(isRequirementMet(requirement, taskStatuses)).toBe(true);
        });

        it("should return false if task status does not match required status", () => {
            taskStatuses = { task1: TASK_STATUS.FAILED };
            const requirement = {
                task: { id: "task1" },
                status: [TASK_STATUS.COMPLETE],
            };
            expect(isRequirementMet(requirement, taskStatuses)).toBe(false);
        });
    });

    describe("areTaskRequirementsMet", () => {
        it("should return true if task has no requirements", () => {
            const task = { taskRequirements: [] };
            expect(areTaskRequirementsMet(task, taskStatuses)).toBe(true);
        });

        it("should return true if all requirements are met", () => {
            taskStatuses = {
                task1: TASK_STATUS.COMPLETE,
                task2: TASK_STATUS.FAILED,
            };
            const task = {
                taskRequirements: [
                    {
                        task: { id: "task1" },
                        status: [TASK_STATUS.COMPLETE],
                    },
                    {
                        task: { id: "task2" },
                        status: [TASK_STATUS.COMPLETE, TASK_STATUS.FAILED],
                    },
                ],
            };
            expect(areTaskRequirementsMet(task, taskStatuses)).toBe(true);
        });

        it("should return false if any requirement is not met", () => {
            taskStatuses = { task1: TASK_STATUS.FAILED };
            const task = {
                taskRequirements: [
                    {
                        task: { id: "task1" },
                        status: [TASK_STATUS.COMPLETE],
                    },
                ],
            };
            expect(areTaskRequirementsMet(task, taskStatuses)).toBe(false);
        });
    });

    describe("setTaskStatus", () => {
        it("should set task status", () => {
            const result = setTaskStatus(taskStatuses, "task1", TASK_STATUS.COMPLETE);
            expect(result.task1).toBe(TASK_STATUS.COMPLETE);
        });

        it("should remove task status when set to null", () => {
            taskStatuses = { task1: TASK_STATUS.COMPLETE };
            const result = setTaskStatus(taskStatuses, "task1", null);
            expect(result.task1).toBeUndefined();
        });

        it("should mark mutually exclusive tasks as failed when completing a task", () => {
            // Big Customer and Out of Curiosity are mutually exclusive
            const result = setTaskStatus(
                taskStatuses,
                "597a171586f77405ba6887d3", // Big Customer
                TASK_STATUS.COMPLETE
            );
            expect(result["597a171586f77405ba6887d3"]).toBe(TASK_STATUS.COMPLETE);
            expect(result["597a160786f77477531d39d2"]).toBe(TASK_STATUS.FAILED); // Out of Curiosity
        });

        it("should not mark already completed tasks as failed", () => {
            taskStatuses = {
                "597a160786f77477531d39d2": TASK_STATUS.COMPLETE, // Out of Curiosity already completed
            };
            const result = setTaskStatus(
                taskStatuses,
                "597a171586f77405ba6887d3", // Big Customer
                TASK_STATUS.COMPLETE
            );
            expect(result["597a160786f77477531d39d2"]).toBe(TASK_STATUS.COMPLETE); // Should remain completed
        });
    });

    describe("toggleTaskCompletion", () => {
        it("should complete a task when not completed", () => {
            const result = toggleTaskCompletion(taskStatuses, "task1");
            expect(result.task1).toBe(TASK_STATUS.COMPLETE);
        });

        it("should uncomplete a task when already completed", () => {
            taskStatuses = { task1: TASK_STATUS.COMPLETE };
            const result = toggleTaskCompletion(taskStatuses, "task1");
            expect(result.task1).toBeUndefined();
        });
    });

    describe("filterBasicCriteria", () => {
        it("should return true for tasks with no trader requirements", () => {
            const task = { traderRequirements: [] };
            expect(filterBasicCriteria(task)).toBe(true);
        });

        it("should filter out Fence quests with any reputation requirements", () => {
            const fenceTaskPositive = {
                trader: { name: "Fence" },
                traderRequirements: [
                    { requirementType: "reputation", value: 1 },
                ],
            };
            expect(filterBasicCriteria(fenceTaskPositive)).toBe(false);

            const fenceTaskNegative = {
                trader: { name: "Fence" },
                traderRequirements: [
                    { requirementType: "reputation", value: -1 },
                ],
            };
            expect(filterBasicCriteria(fenceTaskNegative)).toBe(false);

            const fenceTaskZero = {
                trader: { name: "Fence" },
                traderRequirements: [
                    { requirementType: "reputation", value: 0 },
                ],
            };
            expect(filterBasicCriteria(fenceTaskZero)).toBe(false);
        });

        it("should filter out any quests with reputation requirement of 0", () => {
            const mechanicTaskZero = {
                trader: { name: "Mechanic" },
                traderRequirements: [
                    { requirementType: "reputation", value: 0 },
                ],
            };
            expect(filterBasicCriteria(mechanicTaskZero)).toBe(false);
        });

        it("should keep non-Fence quests with non-zero reputation requirements", () => {
            const mechanicTaskPositive = {
                trader: { name: "Mechanic" },
                traderRequirements: [
                    { requirementType: "reputation", value: 1 },
                ],
            };
            expect(filterBasicCriteria(mechanicTaskPositive)).toBe(true);

            const mechanicTaskNegative = {
                trader: { name: "Mechanic" },
                traderRequirements: [
                    { requirementType: "reputation", value: -1 },
                ],
            };
            expect(filterBasicCriteria(mechanicTaskNegative)).toBe(true);
        });
    });

    describe("getAvailableTasks", () => {
        it("should return tasks with no requirements", () => {
            const allTasks = [
                { id: "task1", taskRequirements: [] },
                { id: "task2", taskRequirements: [] },
            ];
            const result = getAvailableTasks(allTasks, taskStatuses);
            expect(result).toHaveLength(2);
        });

        it("should filter out tasks with unmet requirements", () => {
            const allTasks = [
                {
                    id: "task1",
                    taskRequirements: [
                        {
                            task: { id: "prereq1" },
                            status: [TASK_STATUS.COMPLETE],
                        },
                    ],
                },
                { id: "task2", taskRequirements: [] },
            ];
            const result = getAvailableTasks(allTasks, taskStatuses);
            expect(result).toHaveLength(1);
            expect(result[0].id).toBe("task2");
        });

        it("should include tasks with met requirements", () => {
            taskStatuses = { prereq1: TASK_STATUS.COMPLETE };
            const allTasks = [
                {
                    id: "task1",
                    taskRequirements: [
                        {
                            task: { id: "prereq1" },
                            status: [TASK_STATUS.COMPLETE],
                        },
                    ],
                },
            ];
            const result = getAvailableTasks(allTasks, taskStatuses);
            expect(result).toHaveLength(1);
            expect(result[0].id).toBe("task1");
        });
    });

    describe("active status requirements", () => {
        it("should handle requirement for 'active' status - Big Customer requires Chemical - Part 4 to be active", () => {
            // Chemical - Part 4 ID: "597a0f5686f774273b74f676"
            // Big Customer ID: "597a171586f77405ba6887d3"
            // Big Customer requires Chemical - Part 4 to have status "active"

            // Chemical - Part 4 has no status (not completed/failed), so it can be active
            taskStatuses = {};

            const chemicalPart4 = {
                id: "597a0f5686f774273b74f676",
                name: "Chemical - Part 4",
                taskRequirements: [
                    {
                        status: ["complete"],
                        task: {
                            id: "prereq",
                            name: "Some prerequisite",
                        },
                    },
                ],
            };

            const bigCustomer = {
                id: "597a171586f77405ba6887d3",
                name: "Big Customer",
                taskRequirements: [
                    {
                        status: ["active"],
                        task: {
                            id: "597a0f5686f774273b74f676",
                            name: "Chemical - Part 4",
                        },
                    },
                ],
            };

            const allTasks = [chemicalPart4, bigCustomer];

            // Calculate active tasks - Chemical Part 4 should be active if its prereq is met
            // For this test, let's assume Chemical Part 4's prereq is met
            taskStatuses = { prereq: TASK_STATUS.COMPLETE };
            const activeTaskIds = calculateActiveTasks(allTasks, taskStatuses);

            // Chemical Part 4 should be active (available but not completed/failed)
            expect(activeTaskIds.has("597a0f5686f774273b74f676")).toBe(true);

            // Big Customer should be available when Chemical - Part 4 is active
            expect(
                areTaskRequirementsMet(bigCustomer, taskStatuses, activeTaskIds)
            ).toBe(true);
        });

        it("should NOT make Big Customer available when Chemical - Part 4 is completed", () => {
            // When Chemical - Part 4 is completed, it's no longer "active"
            taskStatuses = {
                "597a0f5686f774273b74f676": TASK_STATUS.COMPLETE, // Chemical - Part 4 is completed
            };

            const bigCustomer = {
                id: "597a171586f77405ba6887d3",
                name: "Big Customer",
                taskRequirements: [
                    {
                        status: ["active"],
                        task: {
                            id: "597a0f5686f774273b74f676",
                            name: "Chemical - Part 4",
                        },
                    },
                ],
            };

            const activeTaskIds = new Set(); // No active tasks since Chemical Part 4 is completed

            // Big Customer should NOT be available when Chemical - Part 4 is completed
            expect(
                areTaskRequirementsMet(bigCustomer, taskStatuses, activeTaskIds)
            ).toBe(false);
        });

        it("should calculate active tasks iteratively when tasks require other active tasks", () => {
            // Test the iterative calculation
            // Task A has no requirements (should be active)
            // Task B requires Task A to be active (should become active after first iteration)
            // Task C requires Task B to be active (should become active after second iteration)

            const taskA = {
                id: "taskA",
                name: "Task A",
                taskRequirements: [],
            };

            const taskB = {
                id: "taskB",
                name: "Task B",
                taskRequirements: [
                    {
                        status: ["active"],
                        task: { id: "taskA", name: "Task A" },
                    },
                ],
            };

            const taskC = {
                id: "taskC",
                name: "Task C",
                taskRequirements: [
                    {
                        status: ["active"],
                        task: { id: "taskB", name: "Task B" },
                    },
                ],
            };

            const allTasks = [taskA, taskB, taskC];
            taskStatuses = {}; // No tasks completed or failed

            const activeTaskIds = calculateActiveTasks(allTasks, taskStatuses);

            // All three tasks should eventually be active
            expect(activeTaskIds.has("taskA")).toBe(true);
            expect(activeTaskIds.has("taskB")).toBe(true);
            expect(activeTaskIds.has("taskC")).toBe(true);
        });
    });

    describe("Big Customer completion effects", () => {
        it("should mark Out of Curiosity and Chemical Part 4 as failed when Big Customer is completed, then make Trust Regain and Loyalty Buyout active", () => {
            // Task IDs:
            // Big Customer: "597a171586f77405ba6887d3"
            // Out of Curiosity: "597a160786f77477531d39d2"
            // Chemical - Part 4: "597a0f5686f774273b74f676"
            // Chemical - Part 3: "597a0e5786f77426d66c0636" (prerequisite for Chemical Part 4)
            // Trust Regain: "59c9392986f7742f6923add2"
            // Loyalty Buyout: "59c93e8e86f7742a406989c4"

            const allTasks = tasks.data.tasks;

            // Set up initial state: Complete Chemical Part 3 so Chemical Part 4 can be active
            // This allows Big Customer to be available (since it requires Chemical Part 4 to be active)
            taskStatuses = {
                "597a0e5786f77426d66c0636": TASK_STATUS.COMPLETE, // Chemical - Part 3
            };

            // Mark Big Customer as completed
            taskStatuses = setTaskStatus(
                taskStatuses,
                "597a171586f77405ba6887d3", // Big Customer
                TASK_STATUS.COMPLETE
            );

            // Check that Out of Curiosity is marked as failed
            expect(taskStatuses["597a160786f77477531d39d2"]).toBe(
                TASK_STATUS.FAILED
            );

            // Check that Chemical Part 4 is marked as failed
            expect(taskStatuses["597a0f5686f774273b74f676"]).toBe(
                TASK_STATUS.FAILED
            );

            // Calculate active tasks after Big Customer completion
            const activeTaskIds = calculateActiveTasks(allTasks, taskStatuses);

            // Find Trust Regain and Loyalty Buyout tasks
            const trustRegain = allTasks.find(
                (t) => t.id === "59c9392986f7742f6923add2"
            );
            const loyaltyBuyout = allTasks.find(
                (t) => t.id === "59c93e8e86f7742a406989c4"
            );

            expect(trustRegain).toBeDefined();
            expect(loyaltyBuyout).toBeDefined();

            // Check that Trust Regain is active (requirements met)
            // Trust Regain requires Out of Curiosity to be failed
            expect(
                areTaskRequirementsMet(trustRegain, taskStatuses, activeTaskIds)
            ).toBe(true);
            expect(activeTaskIds.has("59c9392986f7742f6923add2")).toBe(true);

            // Check that Loyalty Buyout is active (requirements met)
            // Loyalty Buyout requires Chemical Part 4 to be failed
            expect(
                areTaskRequirementsMet(
                    loyaltyBuyout,
                    taskStatuses,
                    activeTaskIds
                )
            ).toBe(true);
            expect(activeTaskIds.has("59c93e8e86f7742a406989c4")).toBe(true);
        });

        it("should mark Big Customer and Out of Curiosity as failed when Chemical Part 4 is completed, then make No Offence and Trust Regain active", () => {
            // Task IDs:
            // Big Customer: "597a171586f77405ba6887d3"
            // Out of Curiosity: "597a160786f77477531d39d2"
            // Chemical - Part 4: "597a0f5686f774273b74f676"
            // Chemical - Part 3: "597a0e5786f77426d66c0636" (prerequisite for Chemical Part 4)
            // Trust Regain: "59c9392986f7742f6923add2"
            // No Offence: "59ca1a6286f774509a270942"

            const allTasks = tasks.data.tasks;

            // Set up initial state: Complete Chemical Part 3 so Chemical Part 4 can be active
            taskStatuses = {
                "597a0e5786f77426d66c0636": TASK_STATUS.COMPLETE, // Chemical - Part 3
            };

            // Mark Chemical Part 4 as completed
            taskStatuses = setTaskStatus(
                taskStatuses,
                "597a0f5686f774273b74f676", // Chemical - Part 4
                TASK_STATUS.COMPLETE
            );

            // Check that Big Customer is marked as failed
            expect(taskStatuses["597a171586f77405ba6887d3"]).toBe(
                TASK_STATUS.FAILED
            );

            // Check that Out of Curiosity is marked as failed
            expect(taskStatuses["597a160786f77477531d39d2"]).toBe(
                TASK_STATUS.FAILED
            );

            // Calculate active tasks after Chemical Part 4 completion
            const activeTaskIds = calculateActiveTasks(allTasks, taskStatuses);

            // Find No Offence and Trust Regain tasks
            const noOffence = allTasks.find(
                (t) => t.id === "59ca1a6286f774509a270942"
            );
            const trustRegain = allTasks.find(
                (t) => t.id === "59c9392986f7742f6923add2"
            );

            expect(noOffence).toBeDefined();
            expect(trustRegain).toBeDefined();

            // Check that No Offence is active (requirements met)
            // No Offence requires Big Customer to be failed
            expect(
                areTaskRequirementsMet(noOffence, taskStatuses, activeTaskIds)
            ).toBe(true);
            expect(activeTaskIds.has("59ca1a6286f774509a270942")).toBe(true);

            // Check that Trust Regain is active (requirements met)
            // Trust Regain requires Out of Curiosity to be failed
            expect(
                areTaskRequirementsMet(trustRegain, taskStatuses, activeTaskIds)
            ).toBe(true);
            expect(activeTaskIds.has("59c9392986f7742f6923add2")).toBe(true);
        });

        it("should mark Big Customer and Chemical Part 4 as failed when Out of Curiosity is completed, then make No Offence and Loyalty Buyout active", () => {
            // Task IDs:
            // Big Customer: "597a171586f77405ba6887d3"
            // Out of Curiosity: "597a160786f77477531d39d2"
            // Chemical - Part 4: "597a0f5686f774273b74f676"
            // Chemical - Part 3: "597a0e5786f77426d66c0636" (prerequisite for Chemical Part 4)
            // Trust Regain: "59c9392986f7742f6923add2" (should NOT be active - requires Out of Curiosity to be failed)
            // No Offence: "59ca1a6286f774509a270942"
            // Loyalty Buyout: "59c93e8e86f7742a406989c4"

            const allTasks = tasks.data.tasks;

            // Set up initial state: Complete Chemical Part 3 so Chemical Part 4 can be active
            // This allows Out of Curiosity to be available (since it requires Chemical Part 4 to be active)
            taskStatuses = {
                "597a0e5786f77426d66c0636": TASK_STATUS.COMPLETE, // Chemical - Part 3
            };

            // Mark Out of Curiosity as completed
            taskStatuses = setTaskStatus(
                taskStatuses,
                "597a160786f77477531d39d2", // Out of Curiosity
                TASK_STATUS.COMPLETE
            );

            // Check that Big Customer is marked as failed
            expect(taskStatuses["597a171586f77405ba6887d3"]).toBe(
                TASK_STATUS.FAILED
            );

            // Check that Chemical Part 4 is marked as failed
            expect(taskStatuses["597a0f5686f774273b74f676"]).toBe(
                TASK_STATUS.FAILED
            );

            // Calculate active tasks after Out of Curiosity completion
            const activeTaskIds = calculateActiveTasks(allTasks, taskStatuses);

            // Find Trust Regain, No Offence, and Loyalty Buyout tasks
            const trustRegain = allTasks.find(
                (t) => t.id === "59c9392986f7742f6923add2"
            );
            const noOffence = allTasks.find(
                (t) => t.id === "59ca1a6286f774509a270942"
            );
            const loyaltyBuyout = allTasks.find(
                (t) => t.id === "59c93e8e86f7742a406989c4"
            );

            expect(trustRegain).toBeDefined();
            expect(noOffence).toBeDefined();
            expect(loyaltyBuyout).toBeDefined();

            // Check that Trust Regain is NOT active
            // Trust Regain requires Out of Curiosity to be failed, but Out of Curiosity is completed
            expect(
                areTaskRequirementsMet(trustRegain, taskStatuses, activeTaskIds)
            ).toBe(false);
            expect(activeTaskIds.has("59c9392986f7742f6923add2")).toBe(false);

            // Check that No Offence is active (requirements met)
            // No Offence requires Big Customer to be failed
            expect(
                areTaskRequirementsMet(noOffence, taskStatuses, activeTaskIds)
            ).toBe(true);
            expect(activeTaskIds.has("59ca1a6286f774509a270942")).toBe(true);

            // Check that Loyalty Buyout is active (requirements met)
            // Loyalty Buyout requires Chemical Part 4 to be failed
            expect(
                areTaskRequirementsMet(
                    loyaltyBuyout,
                    taskStatuses,
                    activeTaskIds
                )
            ).toBe(true);
            expect(activeTaskIds.has("59c93e8e86f7742a406989c4")).toBe(true);
        });
    });
});

