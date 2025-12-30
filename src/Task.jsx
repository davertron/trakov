import { useState } from "preact/hooks";

export function Task({ task }) {
  const [isExpanded, setIsExpanded] = useState(false);

  const toggleExpanded = () => {
    setIsExpanded(!isExpanded);
  };

  return (
    <div className="task-box" onClick={toggleExpanded}>
      <div className="task-header">
        <h3 className="task-name">{task.name}</h3>
        <span className="task-trader">
          Trader: {task.trader?.name || "Unknown"}
        </span>
        <span className="expand-icon">{isExpanded ? "▼" : "▶"}</span>
      </div>

      {isExpanded && (
        <div className="task-details">
          {task.minPlayerLevel && task.minPlayerLevel > 1 && (
            <div className="task-section">
              <p className="level-requirement">
                <strong>Minimum Player Level:</strong> {task.minPlayerLevel}
              </p>
            </div>
          )}

          {task.taskRequirements && task.taskRequirements.length > 0 && (
            <div className="task-section">
              <h4>Task Requirements:</h4>
              <ul>
                {task.taskRequirements.map((req, idx) => (
                  <li key={idx}>
                    {req.task?.name || req.name || req}
                    {req.status && req.status.length > 0 && (
                      <span className="requirement-status">
                        {" "}
                        (Status: {req.status.join(", ")})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {task.traderRequirements && task.traderRequirements.length > 0 && (
            <div className="task-section">
              <h4>Trader Requirements:</h4>
              <ul>
                {task.traderRequirements.map((req, idx) => (
                  <li key={idx}>
                    {req.trader?.name || "Unknown"}: Level {req.level || "N/A"}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {task.kappaRequired && (
            <div className="task-section">
              <p className="kappa-badge">Required for Kappa</p>
            </div>
          )}

          {task.objectives && task.objectives.length > 0 && (
            <div className="task-section">
              <h4>Objectives:</h4>
              <ul className="objectives-list">
                {task.objectives.map((objective, idx) => (
                  <li key={objective.id || idx} className="objective-item">
                    <div className="objective-header">
                      <span className="objective-type">{objective.type}</span>
                      {objective.optional && (
                        <span className="optional-badge">Optional</span>
                      )}
                    </div>
                    <p className="objective-description">
                      {objective.description}
                    </p>

                    {objective.maps && objective.maps.length > 0 && (
                      <div className="objective-maps">
                        <strong>Maps:</strong>{" "}
                        {objective.maps.map((map) => map.name).join(", ")}
                      </div>
                    )}

                    {objective.items && objective.items.length > 0 && (
                      <div className="objective-items">
                        <strong>Items:</strong>
                        <ul>
                          {objective.items.map((item, itemIdx) => (
                            <li key={itemIdx}>
                              {item.name}{" "}
                              {item.shortName && `(${item.shortName})`}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {objective.targetNames && (
                      <div className="objective-targets">
                        <strong>Targets:</strong>{" "}
                        {objective.targetNames.join(", ")}
                      </div>
                    )}

                    {objective.count && (
                      <div className="objective-count">
                        <strong>Count:</strong> {objective.count}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {task.wikiLink && (
            <div className="task-section">
              <a
                href={task.wikiLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
              >
                View on Wiki →
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
