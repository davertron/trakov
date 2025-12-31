import { useState, useMemo, useEffect } from "preact/hooks";
import "./app.css";
import tasks from "./assets/tasks.json";
import { Task } from "./Task.jsx";
import { ImportExportDialog } from "./ImportExportDialog.jsx";
import { TaskSearchDialog } from "./TaskSearchDialog.jsx";
import {
  loadTaskStatuses,
  saveTaskStatuses,
  toggleTaskCompletion,
  setTaskStatus,
  getAvailableTasks,
  TASK_STATUS,
} from "./taskStatus.js";

console.log(tasks);

// Helper function to get all URL parameters
const getUrlParams = () => {
  try {
    return new URLSearchParams(window.location.search);
  } catch (e) {
    return new URLSearchParams();
  }
};

// Helper function to get player level from URL
const getPlayerLevelFromUrl = () => {
  try {
    const params = getUrlParams();
    return params.get("level") || "1";
  } catch (e) {
    return "1";
  }
};

// Helper function to get grouping mode from URL
const getGroupingModeFromUrl = () => {
  try {
    const params = getUrlParams();
    return params.get("groupBy") || "trader";
  } catch (e) {
    return "trader";
  }
};

// Helper function to get show completed from URL
const getShowCompletedFromUrl = () => {
  try {
    const params = getUrlParams();
    return params.get("showCompleted") === "true";
  } catch (e) {
    return false;
  }
};

// Helper function to get expanded tasks from URL
const getExpandedTasksFromUrl = () => {
  try {
    const params = getUrlParams();
    const expandedParam = params.get("expanded");
    if (expandedParam) {
      return new Set(expandedParam.split(",").filter((id) => id.trim() !== ""));
    }
    return new Set();
  } catch (e) {
    return new Set();
  }
};

// Helper function to update URL with all state
const updateUrl = (updates) => {
  try {
    const params = getUrlParams();

    // Update player level
    if (updates.playerLevel !== undefined) {
      if (updates.playerLevel && updates.playerLevel !== "1") {
        params.set("level", updates.playerLevel);
      } else {
        params.delete("level");
      }
    }

    // Update grouping mode
    if (updates.groupingMode !== undefined) {
      if (updates.groupingMode && updates.groupingMode !== "trader") {
        params.set("groupBy", updates.groupingMode);
      } else {
        params.delete("groupBy");
      }
    }

    // Update show completed
    if (updates.showCompleted !== undefined) {
      if (updates.showCompleted) {
        params.set("showCompleted", "true");
      } else {
        params.delete("showCompleted");
      }
    }

    // Update expanded tasks
    if (updates.expandedTasks !== undefined) {
      if (updates.expandedTasks.size > 0) {
        params.set("expanded", Array.from(updates.expandedTasks).join(","));
      } else {
        params.delete("expanded");
      }
    }

    const newUrl = `${window.location.pathname}${
      params.toString() ? `?${params.toString()}` : ""
    }`;
    window.history.replaceState({}, "", newUrl);
  } catch (e) {
    console.error("Failed to update URL:", e);
  }
};

export function App() {
  const [playerLevel, setPlayerLevel] = useState(() => getPlayerLevelFromUrl());
  const [zoneMode, setZoneMode] = useState("pve");
  const [groupingMode, setGroupingMode] = useState(() =>
    getGroupingModeFromUrl()
  );
  const [taskStatuses, setTaskStatuses] = useState(() => loadTaskStatuses());
  const [expandedTasks, setExpandedTasks] = useState(() =>
    getExpandedTasksFromUrl()
  );
  const [showCompleted, setShowCompleted] = useState(() =>
    getShowCompletedFromUrl()
  );
  const [showImportExport, setShowImportExport] = useState(false);
  const [showTaskSearch, setShowTaskSearch] = useState(false);

  // Save task statuses to localStorage whenever they change
  useEffect(() => {
    saveTaskStatuses(taskStatuses);
  }, [taskStatuses]);

  // Update URL when player level, grouping mode, show completed, or expanded tasks change
  useEffect(() => {
    updateUrl({
      playerLevel,
      groupingMode,
      showCompleted,
      expandedTasks,
    });
  }, [playerLevel, groupingMode, showCompleted, expandedTasks]);

  // Listen for URL changes (e.g., browser back/forward)
  useEffect(() => {
    const handlePopState = () => {
      setPlayerLevel(getPlayerLevelFromUrl());
      setGroupingMode(getGroupingModeFromUrl());
      setShowCompleted(getShowCompletedFromUrl());
      setExpandedTasks(getExpandedTasksFromUrl());
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Function to toggle task expansion
  const handleToggleTaskExpansion = (taskId) => {
    setExpandedTasks((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(taskId)) {
        newSet.delete(taskId);
      } else {
        newSet.add(taskId);
      }
      return newSet;
    });
  };

  // Function to toggle task completion
  const handleToggleTaskCompletion = (taskId, shiftKey = false) => {
    if (shiftKey) {
      // Shift-click: mark as failed
      setTaskStatuses((prev) =>
        setTaskStatus(prev, taskId, TASK_STATUS.FAILED)
      );
    } else {
      // Normal click: toggle completion
      setTaskStatuses((prev) => toggleTaskCompletion(prev, taskId));
    }
  };

  // Function to reset all completed tasks
  const handleResetAllCompleted = () => {
    if (window.confirm("Are you sure? This will unmark all completed tasks.")) {
      setTaskStatuses((prev) => {
        const updated = { ...prev };
        // Remove all COMPLETE statuses
        Object.keys(updated).forEach((taskId) => {
          if (updated[taskId] === TASK_STATUS.COMPLETE) {
            delete updated[taskId];
          }
        });
        return updated;
      });
    }
  };

  // Calculate available tasks based on task statuses
  const availableTasks = useMemo(() => {
    return getAvailableTasks(tasks.data.tasks, taskStatuses);
  }, [taskStatuses]);

  const filteredTasks = useMemo(() => {
    let filtered = availableTasks;

    // Filter by player level
    if (playerLevel && playerLevel !== "") {
      const level = parseInt(playerLevel, 10);
      if (!isNaN(level)) {
        filtered = filtered.filter((task) => {
          // Show task if it has no minPlayerLevel or if player level meets requirement
          return !task.minPlayerLevel || task.minPlayerLevel <= level;
        });
      }
    }

    // Filter by zone mode (PvP/PvE)
    if (zoneMode === "pvp") {
      filtered = filtered.filter((task) => {
        // Show only tasks with [PVP ZONE] in the name
        return task.name && task.name.includes("[PVP ZONE]");
      });
    } else {
      // zoneMode === "pve"
      filtered = filtered.filter((task) => {
        // Show only tasks without [PVP ZONE] in the name
        return !task.name || !task.name.includes("[PVP ZONE]");
      });
    }

    // Filter out completed and failed tasks by default
    if (!showCompleted) {
      filtered = filtered.filter((task) => {
        const status = taskStatuses[task.id];
        return status !== TASK_STATUS.COMPLETE && status !== TASK_STATUS.FAILED;
      });
    }

    return filtered;
  }, [playerLevel, zoneMode, availableTasks, taskStatuses, showCompleted]);

  // Check if there are any completed tasks
  const hasCompletedTasks = useMemo(() => {
    return Object.values(taskStatuses).some(
      (status) => status === TASK_STATUS.COMPLETE
    );
  }, [taskStatuses]);

  // Helper function to extract all unique maps from a task's objectives
  const getTaskMaps = (task) => {
    const maps = new Set();
    if (task.objectives && task.objectives.length > 0) {
      task.objectives.forEach((objective) => {
        if (objective.maps && objective.maps.length > 0) {
          objective.maps.forEach((map) => {
            if (map.name) {
              maps.add(map.name);
            }
          });
        }
      });
    }
    return maps.size > 0 ? Array.from(maps) : ["No Map"];
  };

  // Group tasks by trader or map based on groupingMode
  const groupedTasks = useMemo(() => {
    const grouped = {};

    if (groupingMode === "trader") {
      // Group by trader
      filteredTasks.forEach((task) => {
        const traderName = task.trader?.name || "Unknown";
        if (!grouped[traderName]) {
          grouped[traderName] = {
            name: traderName,
            tasks: [],
            imageLink: task.trader?.imageLink || null,
          };
        }
        grouped[traderName].tasks.push(task);
      });
      // Sort traders alphabetically
      return Object.keys(grouped)
        .sort()
        .reduce((acc, traderName) => {
          acc[traderName] = grouped[traderName];
          return acc;
        }, {});
    } else {
      // Group by map
      filteredTasks.forEach((task) => {
        const maps = getTaskMaps(task);
        maps.forEach((mapName) => {
          if (!grouped[mapName]) {
            grouped[mapName] = {
              name: mapName,
              tasks: [],
              imageLink: null,
            };
          }
          grouped[mapName].tasks.push(task);
        });
      });
      // Sort maps alphabetically
      return Object.keys(grouped)
        .sort()
        .reduce((acc, mapName) => {
          acc[mapName] = grouped[mapName];
          return acc;
        }, {});
    }
  }, [filteredTasks, groupingMode]);

  return (
    <>
      <header className="app-header">
        <h1>trakov</h1>
        <div className="filters-container">
          <div className="level-input-container">
            <label htmlFor="player-level">Player Level:</label>
            <input
              id="player-level"
              type="number"
              min="1"
              max="100"
              value={playerLevel}
              onInput={(e) => setPlayerLevel(e.target.value)}
              placeholder="Enter level"
              className="level-input"
            />
          </div>
          <div className="zone-filter-container">
            <label htmlFor="zone-mode">Zone Mode:</label>
            <select
              id="zone-mode"
              value={zoneMode}
              onChange={(e) => setZoneMode(e.target.value)}
              className="zone-select"
            >
              <option value="pvp">PvP Only</option>
              <option value="pve">PvE Only</option>
            </select>
          </div>
          <div className="grouping-mode-container">
            <label htmlFor="grouping-mode">Group By:</label>
            <select
              id="grouping-mode"
              value={groupingMode}
              onChange={(e) => setGroupingMode(e.target.value)}
              className="grouping-select"
            >
              <option value="trader">Trader</option>
              <option value="map">Map</option>
            </select>
          </div>
          <div className="show-completed-container">
            <label htmlFor="show-completed">
              <input
                id="show-completed"
                type="checkbox"
                checked={showCompleted}
                onChange={(e) => setShowCompleted(e.target.checked)}
                className="show-completed-checkbox"
              />
              Show Completed
            </label>
          </div>
          {showCompleted && (
            <button
              onClick={handleResetAllCompleted}
              className="reset-completed-button"
              disabled={!hasCompletedTasks}
            >
              Reset All Completed
            </button>
          )}
          <button
            onClick={() => setShowImportExport(true)}
            className="import-export-button-header"
            title="Import or export completed tasks"
          >
            Import / Export
          </button>
          <button
            onClick={() => setShowTaskSearch(true)}
            className="mark-active-button"
            title="Mark tasks as active and auto-complete prerequisites"
          >
            Mark Active Tasks
          </button>
        </div>
      </header>
      {showImportExport && (
        <ImportExportDialog
          taskStatuses={taskStatuses}
          onTaskStatusesUpdate={setTaskStatuses}
          onClose={() => setShowImportExport(false)}
        />
      )}
      {showTaskSearch && (
        <TaskSearchDialog
          taskStatuses={taskStatuses}
          onTaskStatusesUpdate={setTaskStatuses}
          onClose={() => setShowTaskSearch(false)}
        />
      )}
      <div className="tasks-container">
        {filteredTasks.length > 0 ? (
          Object.entries(groupedTasks).map(([groupName, groupData]) => (
            <div key={groupName} className="trader-group">
              <h2 className="trader-group-header">
                <span className="trader-name">{groupData.name}</span>
                {groupData.imageLink && (
                  <img
                    src={groupData.imageLink}
                    alt={groupData.name}
                    className="trader-image"
                  />
                )}
              </h2>
              <div className="trader-tasks">
                {groupData.tasks.map((task) => (
                  <Task
                    key={task.id}
                    task={task}
                    taskStatus={taskStatuses[task.id]}
                    isExpanded={expandedTasks.has(task.id)}
                    onToggleExpansion={() => handleToggleTaskExpansion(task.id)}
                    onToggleCompletion={(shiftKey) =>
                      handleToggleTaskCompletion(task.id, shiftKey)
                    }
                  />
                ))}
              </div>
            </div>
          ))
        ) : (
          <p className="no-tasks-message">
            No tasks available for the selected filters.
            {playerLevel && playerLevel !== "" && (
              <> Level {playerLevel} required.</>
            )}
            <> Showing {zoneMode === "pvp" ? "PvP" : "PvE"} only.</>
            Try adjusting your filters.
          </p>
        )}
      </div>
    </>
  );
}
