import { useState } from "preact/hooks";
import { TASK_STATUS, loadTaskStatuses, saveTaskStatuses } from "./taskStatus.js";
import tasks from "./assets/tasks.json";

export function ImportExportDialog({ taskStatuses, onTaskStatusesUpdate, onClose }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [importPreview, setImportPreview] = useState(null);

  // Export completed tasks to a file
  const handleExport = () => {
    try {
      // Filter to only completed tasks
      const completedTasks = {};
      Object.entries(taskStatuses).forEach(([taskId, status]) => {
        if (status === TASK_STATUS.COMPLETE) {
          completedTasks[taskId] = status;
        }
      });

      // Create export data
      const exportData = {
        version: "1.0",
        exportDate: new Date().toISOString(),
        completedTasks: completedTasks,
        taskCount: Object.keys(completedTasks).length,
      };

      // Convert to JSON string
      const jsonString = JSON.stringify(exportData, null, 2);

      // Create a blob and download
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `trakov-completed-tasks-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSuccess(`Exported ${exportData.taskCount} completed task${exportData.taskCount !== 1 ? "s" : ""} successfully!`);
      setError(null);
    } catch (err) {
      setError(`Failed to export: ${err.message}`);
      setSuccess(null);
      console.error("Export error:", err);
    }
  };

  // Handle file selection for import
  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      setError(null);
      setSuccess(null);
      setImportPreview(null);

      // Read and preview the file
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const content = event.target.result;
          const data = JSON.parse(content);

          // Validate the import data structure
          if (!data.completedTasks || typeof data.completedTasks !== "object") {
            setError("Invalid file format. Expected a completedTasks object.");
            return;
          }

          // Create preview of what will be imported
          const completedTaskIds = Object.keys(data.completedTasks);
          const previewTasks = completedTaskIds
            .map((taskId) => {
              const task = tasks.data.tasks.find((t) => t.id === taskId);
              return task ? { id: taskId, name: task.name, trader: task.trader?.name } : null;
            })
            .filter((t) => t !== null);

          setImportPreview({
            totalTasks: completedTaskIds.length,
            matchedTasks: previewTasks.length,
            unmatchedTasks: completedTaskIds.length - previewTasks.length,
            tasks: previewTasks,
          });
        } catch (err) {
          setError(`Failed to parse file: ${err.message}`);
          setImportPreview(null);
        }
      };
      reader.onerror = () => {
        setError("Failed to read file");
        setImportPreview(null);
      };
      reader.readAsText(selectedFile);
    }
  };

  // Import completed tasks from file
  const handleImport = () => {
    if (!file || !importPreview) {
      setError("Please select a valid file first");
      return;
    }

    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const content = event.target.result;
          const data = JSON.parse(content);

          if (!data.completedTasks || typeof data.completedTasks !== "object") {
            setError("Invalid file format. Expected a completedTasks object.");
            return;
          }

          // Merge imported completed tasks with existing task statuses
          const updated = { ...taskStatuses };
          let importedCount = 0;
          let alreadyCompleteCount = 0;

          Object.entries(data.completedTasks).forEach(([taskId, status]) => {
            // Only import if status is COMPLETE
            if (status === TASK_STATUS.COMPLETE) {
              if (updated[taskId] !== TASK_STATUS.COMPLETE) {
                updated[taskId] = TASK_STATUS.COMPLETE;
                importedCount++;
              } else {
                alreadyCompleteCount++;
              }
            }
          });

          // Save to localStorage
          saveTaskStatuses(updated);

          // Update the app state
          onTaskStatusesUpdate(updated);

          setSuccess(
            `Imported ${importedCount} completed task${importedCount !== 1 ? "s" : ""}. ` +
              (alreadyCompleteCount > 0
                ? `${alreadyCompleteCount} task${alreadyCompleteCount !== 1 ? "s were" : " was"} already completed.`
                : "")
          );
          setError(null);
          setFile(null);
          setImportPreview(null);

          // Reset file input
          const fileInput = document.getElementById("import-file-input");
          if (fileInput) {
            fileInput.value = "";
          }
        } catch (err) {
          setError(`Failed to import: ${err.message}`);
          setSuccess(null);
          console.error("Import error:", err);
        }
      };
      reader.onerror = () => {
        setError("Failed to read file");
      };
      reader.readAsText(file);
    } catch (err) {
      setError(`Failed to import: ${err.message}`);
      setSuccess(null);
      console.error("Import error:", err);
    }
  };

  // Count completed tasks for export
  const completedTaskCount = Object.values(taskStatuses).filter(
    (status) => status === TASK_STATUS.COMPLETE
  ).length;

  return (
    <div className="import-export-overlay" onClick={onClose}>
      <div className="import-export-modal" onClick={(e) => e.stopPropagation()}>
        <div className="import-export-header">
          <h2>Import / Export Completed Tasks</h2>
          <button className="import-export-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="import-export-content">
          {/* Export Section */}
          <div className="import-export-section">
            <h3>Export Completed Tasks</h3>
            <p className="import-export-description">
              Export your {completedTaskCount} completed task{completedTaskCount !== 1 ? "s" : ""} to a JSON file that you can save on your computer.
            </p>
            <button
              onClick={handleExport}
              disabled={completedTaskCount === 0}
              className="import-export-button import-export-button-primary"
            >
              Export Completed Tasks
            </button>
            {completedTaskCount === 0 && (
              <p className="import-export-help">
                You don't have any completed tasks to export.
              </p>
            )}
          </div>

          <div className="import-export-divider"></div>

          {/* Import Section */}
          <div className="import-export-section">
            <h3>Import Completed Tasks</h3>
            <p className="import-export-description">
              Import completed tasks from a previously exported JSON file. This will merge the imported tasks with your current progress.
            </p>
            <label htmlFor="import-file-input" className="import-export-label">
              Select JSON File:
            </label>
            <input
              id="import-file-input"
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="import-export-input"
            />
            <div className="import-export-file-help">
              Select a JSON file that was previously exported from this application.
            </div>

            {importPreview && (
              <div className="import-export-preview">
                <h4>Import Preview</h4>
                <div className="import-export-preview-stats">
                  <div>Total tasks in file: {importPreview.totalTasks}</div>
                  <div>Matched tasks: {importPreview.matchedTasks}</div>
                  {importPreview.unmatchedTasks > 0 && (
                    <div className="import-export-warning">
                      Unmatched tasks: {importPreview.unmatchedTasks} (may be from a different version)
                    </div>
                  )}
                </div>
                {importPreview.tasks.length > 0 && (
                  <div className="import-export-preview-list">
                    <h5>Tasks to import ({importPreview.tasks.length}):</h5>
                    <ul>
                      {importPreview.tasks.slice(0, 10).map((task) => (
                        <li key={task.id}>
                          {task.name}
                          {task.trader && ` (${task.trader})`}
                        </li>
                      ))}
                      {importPreview.tasks.length > 10 && (
                        <li>... and {importPreview.tasks.length - 10} more</li>
                      )}
                    </ul>
                  </div>
                )}
                <button
                  onClick={handleImport}
                  className="import-export-button import-export-button-apply"
                >
                  Import {importPreview.matchedTasks} Task{importPreview.matchedTasks !== 1 ? "s" : ""}
                </button>
              </div>
            )}
          </div>

          {/* Error/Success Messages */}
          {error && (
            <div className="import-export-error">{error}</div>
          )}
          {success && (
            <div className="import-export-success">{success}</div>
          )}
        </div>
      </div>
    </div>
  );
}

