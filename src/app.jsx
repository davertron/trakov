import { useState, useMemo } from "preact/hooks";
import "./app.css";
import tasks from "./assets/tasks.json";
import { Task } from "./Task.jsx";

console.log(tasks);

const beginningTasks = tasks.data.tasks.filter((task) => {
  // Filter out tasks with task requirements
  if (task.taskRequirements.length > 0) {
    return false;
  }

  // Filter out tasks with negative reputation requirement (weird scenario)
  if (task.traderRequirements && task.traderRequirements.length > 0) {
    const hasNegativeReputation = task.traderRequirements.some(
      (req) => req.requirementType === "reputation" && req.value < 0
    );
    if (hasNegativeReputation) {
      return false;
    }
  }

  return true;
});

export function App() {
  const [playerLevel, setPlayerLevel] = useState("1");
  const [zoneMode, setZoneMode] = useState("pve");

  const filteredTasks = useMemo(() => {
    let filtered = beginningTasks;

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

    return filtered;
  }, [playerLevel, zoneMode]);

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
        </div>
      </header>
      <div className="tasks-container">
        {filteredTasks.length > 0 ? (
          filteredTasks.map((task) => <Task key={task.id} task={task} />)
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
