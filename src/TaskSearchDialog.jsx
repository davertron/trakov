import { useState, useMemo } from "preact/hooks";
import { setTaskStatus, TASK_STATUS } from "./taskStatus";
import tasks from "./assets/tasks.json";

export function TaskSearchDialog({ taskStatuses, onTaskStatusesUpdate, onClose }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTaskIds, setActiveTaskIds] = useState(new Set());
  const [processing, setProcessing] = useState(false);

  // Filter tasks based on search query
  const filteredTasks = useMemo(() => {
    if (!searchQuery.trim()) {
      return [];
    }

    const query = searchQuery.toLowerCase();
    return tasks.data.tasks.filter((task) => {
      const nameMatch = task.name?.toLowerCase().includes(query);
      const traderMatch = task.trader?.name?.toLowerCase().includes(query);
      return nameMatch || traderMatch;
    });
  }, [searchQuery]);

  const toggleTaskActive = (taskId) => {
    const newActive = new Set(activeTaskIds);
    if (newActive.has(taskId)) {
      newActive.delete(taskId);
    } else {
      newActive.add(taskId);
    }
    setActiveTaskIds(newActive);
  };

  const handleMarkPrerequisites = () => {
    if (activeTaskIds.size === 0) {
      return;
    }

    setProcessing(true);
    
    // Mark all prerequisites as complete
    const updated = { ...taskStatuses };
    const processed = new Set();
    
    // Recursively mark prerequisites
    const markPrerequisites = (taskId) => {
      if (processed.has(taskId)) return;
      processed.add(taskId);
      
      const task = tasks.data.tasks.find(t => t.id === taskId);
      if (!task || !task.taskRequirements) return;
      
      for (const req of task.taskRequirements) {
        const requiredTaskId = req.task?.id;
        if (!requiredTaskId) continue;
        
        // Check if this requirement needs the task to be complete
        const needsComplete = !req.status || 
          req.status.length === 0 || 
          req.status.includes(TASK_STATUS.COMPLETE);
        
        if (needsComplete) {
          // Mark as complete if not already complete or failed
          if (updated[requiredTaskId] !== TASK_STATUS.COMPLETE && 
              updated[requiredTaskId] !== TASK_STATUS.FAILED) {
            updated[requiredTaskId] = TASK_STATUS.COMPLETE;
            // Recursively process prerequisites
            markPrerequisites(requiredTaskId);
          }
        }
      }
    };
    
    // Process all active tasks
    for (const taskId of activeTaskIds) {
      markPrerequisites(taskId);
    }
    
    setProcessing(false);
    onTaskStatusesUpdate(updated);
    onClose();
  };

  const handleClear = () => {
    setActiveTaskIds(new Set());
    setSearchQuery("");
  };

  return (
    <div className="task-search-overlay" onClick={onClose}>
      <div className="task-search-modal" onClick={(e) => e.stopPropagation()}>
        <div className="task-search-header">
          <h2>Mark Active Tasks</h2>
          <button className="task-search-close" onClick={onClose}>×</button>
        </div>
        
        <div className="task-search-content">
          <div className="task-search-section">
            <label htmlFor="task-search-input" className="task-search-label">
              Search for tasks:
            </label>
            <input
              id="task-search-input"
              type="text"
              value={searchQuery}
              onInput={(e) => setSearchQuery(e.target.value)}
              placeholder="Type task name or trader name..."
              className="task-search-input"
              autoFocus
            />
            <div className="task-search-help">
              Search for tasks that are currently active/available in-game, then mark them.
              The app will automatically mark all prerequisite tasks as complete.
            </div>
          </div>

          {searchQuery && filteredTasks.length > 0 && (
            <div className="task-search-results">
              <h3>Search Results ({filteredTasks.length})</h3>
              <div className="task-search-list">
                {filteredTasks.map((task) => {
                  const isActive = activeTaskIds.has(task.id);
                  const isComplete = taskStatuses[task.id] === TASK_STATUS.COMPLETE;
                  const isFailed = taskStatuses[task.id] === TASK_STATUS.FAILED;
                  
                  return (
                    <div
                      key={task.id}
                      className={`task-search-item ${isActive ? 'active' : ''} ${isComplete ? 'complete' : ''} ${isFailed ? 'failed' : ''}`}
                      onClick={() => toggleTaskActive(task.id)}
                    >
                      <div className="task-search-item-checkbox">
                        <input
                          type="checkbox"
                          checked={isActive}
                          onChange={() => toggleTaskActive(task.id)}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                      <div className="task-search-item-info">
                        <div className="task-search-item-name">{task.name}</div>
                        <div className="task-search-item-trader">
                          {task.trader?.name || "Unknown Trader"}
                        </div>
                        {(isComplete || isFailed) && (
                          <div className="task-search-item-status">
                            {isComplete ? "✓ Complete" : "✗ Failed"}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {searchQuery && filteredTasks.length === 0 && (
            <div className="task-search-no-results">
              No tasks found matching "{searchQuery}"
            </div>
          )}

          {activeTaskIds.size > 0 && (
            <div className="task-search-active-section">
              <h3>Active Tasks ({activeTaskIds.size})</h3>
              <div className="task-search-active-list">
                {Array.from(activeTaskIds).map((taskId) => {
                  const task = tasks.data.tasks.find(t => t.id === taskId);
                  return (
                    <div key={taskId} className="task-search-active-item">
                      <button
                        onClick={() => toggleTaskActive(taskId)}
                        className="task-search-remove-btn"
                      >
                        ×
                      </button>
                      <span>{task?.name || taskId}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="task-search-actions">
            <button
              onClick={handleMarkPrerequisites}
              disabled={activeTaskIds.size === 0 || processing}
              className="task-search-button task-search-button-primary"
            >
              {processing ? "Processing..." : `Mark Prerequisites Complete (${activeTaskIds.size} active)`}
            </button>
            {activeTaskIds.size > 0 && (
              <button
                onClick={handleClear}
                className="task-search-button task-search-button-secondary"
              >
                Clear Selection
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

