import { useState } from "preact/hooks";
import { parseLogFile, updateTaskStatusesFromLogCombined } from "./logParser";
import { setTaskStatus, TASK_STATUS } from "./taskStatus";
import tasks from "./assets/tasks.json";

export function LogImporter({ taskStatuses, onTaskStatusesUpdate, onClose }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [markAllMatched, setMarkAllMatched] = useState(false);
  const [parseProgress, setParseProgress] = useState(null);

  const handleFileChange = (e) => {
    const selectedFiles = Array.from(e.target.files);
    if (selectedFiles.length > 0) {
      setFiles(selectedFiles);
      setResult(null);
      setError(null);
    }
  };

  const handleParse = async () => {
    if (files.length === 0) {
      setError("Please select at least one log file first");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    setParseProgress({ current: 0, total: files.length });

    try {
      // Parse all files and combine results
      const allQuestIds = new Set();
      const allCompletedQuestIds = new Set();
      const allQuestListResponses = [];
      let totalLines = 0;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setParseProgress({ current: i + 1, total: files.length, fileName: file.name });
        
        const fileContent = await file.text();
        const parsed = parseLogFile(fileContent);
        
        // Combine quest IDs from all files
        parsed.questIds.forEach(id => allQuestIds.add(id));
        parsed.completedQuestIds.forEach(id => allCompletedQuestIds.add(id));
        allQuestListResponses.push(...parsed.questListResponses.map(r => ({
          ...r,
          sourceFile: file.name
        })));
        totalLines += parsed.totalLines;
      }

      // Create combined parsed result
      const combinedParsed = {
        questIds: Array.from(allQuestIds),
        completedQuestIds: Array.from(allCompletedQuestIds),
        questListResponses: allQuestListResponses,
        totalLines
      };

      // Now process the combined results
      const parseResult = updateTaskStatusesFromLogCombined(
        combinedParsed,
        tasks.data.tasks,
        taskStatuses,
        { onlyMarkCompleted: !markAllMatched, markAllMatched }
      );

      setResult(parseResult);
      setParseProgress(null);
    } catch (err) {
      setError(`Failed to parse log files: ${err.message}`);
      console.error("Log parsing error:", err);
      setParseProgress(null);
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (result && result.newlyCompleted.length > 0) {
      let updated = { ...taskStatuses };
      
      // Apply all newly completed tasks
      for (const { taskId } of result.newlyCompleted) {
        updated = setTaskStatus(updated, taskId, TASK_STATUS.COMPLETE);
      }
      
      onTaskStatusesUpdate(updated);
      onClose();
    }
  };

  return (
    <div className="log-importer-overlay" onClick={onClose}>
      <div className="log-importer-modal" onClick={(e) => e.stopPropagation()}>
        <div className="log-importer-header">
          <h2>Import Quest Status from Log File</h2>
          <button className="log-importer-close" onClick={onClose}>×</button>
        </div>
        
        <div className="log-importer-content">
          <div className="log-importer-section">
            <label htmlFor="log-file-input" className="log-importer-label">
              Select EFT Log File(s):
            </label>
            <input
              id="log-file-input"
              type="file"
              accept=".log"
              multiple
              onChange={handleFileChange}
              className="log-importer-input"
            />
            <div className="log-importer-file-help">
              You can select multiple log files at once. Hold Ctrl (or Cmd on Mac) to select multiple files.
            </div>
            {files.length > 0 && (
              <div className="log-importer-file-info">
                Selected {files.length} file{files.length !== 1 ? 's' : ''}:
                <ul className="log-importer-file-list">
                  {files.map((file, index) => (
                    <li key={index}>
                      {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                    </li>
                  ))}
                </ul>
                Total size: {(files.reduce((sum, f) => sum + f.size, 0) / 1024 / 1024).toFixed(2)} MB
              </div>
            )}
          </div>

          <div className="log-importer-section">
            <label className="log-importer-checkbox-label">
              <input
                type="checkbox"
                checked={markAllMatched}
                onChange={(e) => setMarkAllMatched(e.target.checked)}
                className="log-importer-checkbox"
              />
              <span>Mark all matched quests as complete</span>
              <div className="log-importer-checkbox-help">
                (Use this if completion status can't be detected from the log)
              </div>
            </label>
          </div>

          <div className="log-importer-actions">
            <button
              onClick={handleParse}
              disabled={files.length === 0 || loading}
              className="log-importer-button log-importer-button-primary"
            >
              {loading ? (parseProgress ? `Parsing ${parseProgress.current}/${parseProgress.total}...` : "Parsing...") : `Parse ${files.length > 0 ? `${files.length} ` : ''}Log File${files.length !== 1 ? 's' : ''}`}
            </button>
          </div>

          {parseProgress && (
            <div className="log-importer-progress">
              <div className="log-importer-progress-text">
                Processing file {parseProgress.current} of {parseProgress.total}
                {parseProgress.fileName && `: ${parseProgress.fileName}`}
              </div>
              <div className="log-importer-progress-bar">
                <div 
                  className="log-importer-progress-fill"
                  style={{ width: `${(parseProgress.current / parseProgress.total) * 100}%` }}
                ></div>
              </div>
            </div>
          )}

          {error && (
            <div className="log-importer-error">
              {error}
            </div>
          )}

          {result && (
            <div className="log-importer-results">
              <h3>Parse Results</h3>
              <div className="log-importer-stats">
                <div>Total Quest IDs Found: {result.stats.totalQuestIds}</div>
                <div>Completed Quests: {result.stats.completedQuestIds}</div>
                <div>Matched Tasks: {result.stats.matchedTasks}</div>
                <div className="log-importer-new-completions">
                  Newly Completed Tasks: {result.stats.newlyCompleted}
                </div>
              </div>

              {result.questToTaskMap.size > 0 && (
                <div className="log-importer-matched-list">
                  <h4>Matched Quests ({result.questToTaskMap.size}):</h4>
                  <div className="log-importer-matched-quests">
                    {Array.from(result.questToTaskMap.entries()).map(([questId, taskId]) => {
                      const task = tasks.data.tasks.find(t => t.id === taskId);
                      const isAlreadyComplete = taskStatuses[taskId] === TASK_STATUS.COMPLETE;
                      const willBeMarked = result.newlyCompleted.some(nc => nc.taskId === taskId);
                      return (
                        <div 
                          key={questId} 
                          className={`log-importer-matched-quest ${isAlreadyComplete ? 'already-complete' : ''} ${willBeMarked ? 'will-be-marked' : ''}`}
                        >
                          <div className="log-importer-quest-name">
                            {task?.name || taskId}
                          </div>
                          {task?.trader?.name && (
                            <div className="log-importer-quest-trader">
                              Trader: {task.trader.name}
                            </div>
                          )}
                          {isAlreadyComplete && (
                            <div className="log-importer-quest-status">Already marked as complete</div>
                          )}
                          {willBeMarked && !isAlreadyComplete && (
                            <div className="log-importer-quest-status will-mark">Will be marked as complete</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {result.newlyCompleted.length > 0 && (
                <div className="log-importer-completed-list">
                  <h4>Tasks to be marked as complete ({result.newlyCompleted.length}):</h4>
                  <ul>
                    {result.newlyCompleted.map(({ taskId, task }) => (
                      <li key={taskId}>
                        {task?.name || taskId}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.stats.newlyCompleted === 0 && result.stats.matchedTasks === 0 && (
                <div className="log-importer-no-changes">
                  <div>
                    No quest IDs found in the log file that match tasks in your database.
                  </div>
                </div>
              )}

              {result.stats.newlyCompleted === 0 && result.stats.matchedTasks > 0 && (
                <div className="log-importer-no-changes">
                  <div>
                    Found {result.stats.matchedTasks} quest IDs that match tasks in your database,
                    but couldn't determine completion status from the log format.
                  </div>
                  <div style={{ marginTop: '12px' }}>
                    <strong>Tip:</strong> Enable "Mark all matched quests as complete" and parse again
                    to mark all {result.stats.matchedTasks} matched tasks as complete.
                  </div>
                </div>
              )}

              {result.stats.newlyCompleted > 0 && (
                <div className="log-importer-apply-section">
                  <button
                    onClick={handleApply}
                    className="log-importer-button log-importer-button-apply"
                  >
                    Apply {result.stats.newlyCompleted} Completed Task{result.stats.newlyCompleted !== 1 ? 's' : ''}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

