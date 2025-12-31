import { useState, useMemo, useEffect, useRef, useLayoutEffect } from "preact/hooks";
import { TASK_STATUS } from "./taskStatus.js";

// Helper function to get map image URL from normalized map name
// Maps should be placed in /public/maps/ folder with filename: {normalizedName}.{ext}
// Supported formats: webp, jpg, jpeg, png
function getMapImageUrl(mapName, formatIndex = 0) {
  const normalized = mapName?.toLowerCase();
  if (!normalized) return null;

  // Try different image formats (webp first, then jpg, then png)
  const formats = ["webp", "jpg", "jpeg", "png"];
  const format = formats[formatIndex] || formats[0];
  return `/maps/${normalized}.${format}`;
}

// Helper function to get all possible map image URLs for fallback
function getMapImageUrls(mapName) {
  const normalized = mapName?.toLowerCase();
  if (!normalized) return [];
  const formats = ["webp", "jpg", "jpeg", "png"];
  return formats.map((format) => `/maps/${normalized}.${format}`);
}

// Helper function to find map ID from objectives for a given normalized map name
function findMapIdFromObjectives(objectives, normalizedMapName) {
  if (!objectives || objectives.length === 0) return null;

  for (const objective of objectives) {
    if (objective.maps && objective.maps.length > 0) {
      for (const map of objective.maps) {
        // Try to match by name (case-insensitive, partial match)
        if (
          map.name &&
          map.name.toLowerCase().includes(normalizedMapName.toLowerCase())
        ) {
          return map.id;
        }
      }
    }
  }
  return null;
}

// Helper function to extract zones from objectives
function extractZonesFromObjectives(objectives) {
  if (!objectives || objectives.length === 0) return [];

  const zones = [];
  objectives.forEach((objective) => {
    if (objective.zones && objective.zones.length > 0) {
      objective.zones.forEach((zone) => {
        zones.push(zone);
      });
    }
  });

  return zones;
}

// Helper function to group zones by map
function groupZonesByMap(zones) {
  const mapGroups = {};

  zones.forEach((zone) => {
    const mapName = zone.map?.normalizedName;
    if (mapName) {
      if (!mapGroups[mapName]) {
        mapGroups[mapName] = [];
      }
      mapGroups[mapName].push(zone);
    }
  });

  return mapGroups;
}

// Load clicked positions from localStorage
function loadMapClickPositions() {
  try {
    const stored = localStorage.getItem("trakov-map-click-positions");
    return stored ? JSON.parse(stored) : {};
  } catch (e) {
    return {};
  }
}

// Save clicked positions to localStorage
function saveMapClickPositions(positions) {
  try {
    localStorage.setItem(
      "trakov-map-click-positions",
      JSON.stringify(positions)
    );
  } catch (e) {
    console.error("Failed to save map click positions:", e);
  }
}

// Calculate transformation from world coordinates to pixel coordinates
// Uses least squares to fit a linear transformation
function calculateMapTransformation(mapName, clickPositions) {
  // Get all marked positions for this map
  const markedPositions = Object.values(clickPositions).filter(
    (pos) => pos.mapName === mapName && pos.worldX != null && pos.worldZ != null
  );

  if (markedPositions.length < 2) {
    return null; // Need at least 2 points
  }

  // Build matrices for least squares solution
  // We're solving: pixelX = a*worldX + b*worldZ + c
  //                pixelY = d*worldX + e*worldZ + f

  // For X coordinate transformation
  const A_x = markedPositions.map((pos) => [pos.worldX, pos.worldZ, 1]);
  const b_x = markedPositions.map((pos) => pos.pixelX);

  // For Y coordinate transformation
  const A_y = markedPositions.map((pos) => [pos.worldX, pos.worldZ, 1]);
  const b_y = markedPositions.map((pos) => pos.pixelY);

  // Solve using normal equations: (A^T * A) * x = A^T * b
  function solveLeastSquares(A, b) {
    const n = A.length;
    const m = A[0].length;

    // Compute A^T * A
    const AtA = [];
    for (let i = 0; i < m; i++) {
      AtA[i] = [];
      for (let j = 0; j < m; j++) {
        let sum = 0;
        for (let k = 0; k < n; k++) {
          sum += A[k][i] * A[k][j];
        }
        AtA[i][j] = sum;
      }
    }

    // Compute A^T * b
    const Atb = [];
    for (let i = 0; i < m; i++) {
      let sum = 0;
      for (let k = 0; k < n; k++) {
        sum += A[k][i] * b[k];
      }
      Atb[i] = sum;
    }

    // Solve using Gaussian elimination (simple 3x3 system)
    return solve3x3(AtA, Atb);
  }

  function solve3x3(A, b) {
    // Simple Gaussian elimination for 3x3
    const n = 3;
    const augmented = A.map((row, i) => [...row, b[i]]);

    // Forward elimination
    for (let i = 0; i < n; i++) {
      // Find pivot
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(augmented[k][i]) > Math.abs(augmented[maxRow][i])) {
          maxRow = k;
        }
      }
      [augmented[i], augmented[maxRow]] = [augmented[maxRow], augmented[i]];

      // Eliminate
      for (let k = i + 1; k < n; k++) {
        const factor = augmented[k][i] / augmented[i][i];
        for (let j = i; j <= n; j++) {
          augmented[k][j] -= factor * augmented[i][j];
        }
      }
    }

    // Back substitution
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) {
      x[i] = augmented[i][n];
      for (let j = i + 1; j < n; j++) {
        x[i] -= augmented[i][j] * x[j];
      }
      x[i] /= augmented[i][i];
    }

    return x;
  }

  try {
    const coeffs_x = solveLeastSquares(A_x, b_x);
    const coeffs_y = solveLeastSquares(A_y, b_y);

    return {
      // pixelX = coeffs_x[0] * worldX + coeffs_x[1] * worldZ + coeffs_x[2]
      // pixelY = coeffs_y[0] * worldX + coeffs_y[1] * worldZ + coeffs_y[2]
      worldToPixelX: (worldX, worldZ) =>
        coeffs_x[0] * worldX + coeffs_x[1] * worldZ + coeffs_x[2],
      worldToPixelY: (worldX, worldZ) =>
        coeffs_y[0] * worldX + coeffs_y[1] * worldZ + coeffs_y[2],
      coefficients: {
        x: coeffs_x,
        y: coeffs_y,
      },
      samplePoints: markedPositions.length,
    };
  } catch (e) {
    console.error("Failed to calculate transformation:", e);
    return null;
  }
}

// Hardcoded transformations for each map
// Format: [a, b, c] where pixelX = a*worldX + b*worldZ + c
// To get these values, calculate a transformation using click positions,
// then copy the coefficients from the console output or alert dialog
const HARDCODED_TRANSFORMATIONS = {
  // Example format (uncomment and fill in with actual values):
  customs: {
    coefficients: {
      x: [-7.184788318331908, 0.03588190607224132, 5011.157971435583],
      y: [-0.03926756494853602, 7.54425511040028, 2099.4610957084583],
    },
    samplePoints: 0, // Set to 0 to indicate hardcoded
  },
  shoreline: {
    coefficients: {
      x: [-3.3709789847057996, -0.02379432293454878, 1823.7327605532967],
      y: [0.001955983079132895, 3.278172617615402, 2507.0789175608156],
    },
    samplePoints: 0, // Set to 0 to indicate hardcoded
  },
};

// Get transformation for a map (cached)
// Checks hardcoded transformations first, then falls back to calculated ones
const transformationCache = {};

function getMapTransformation(mapName) {
  if (transformationCache[mapName]) {
    return transformationCache[mapName];
  }

  // Check for hardcoded transformation first
  const normalizedMapName = mapName?.toLowerCase();
  if (normalizedMapName && HARDCODED_TRANSFORMATIONS[normalizedMapName]) {
    const hardcoded = HARDCODED_TRANSFORMATIONS[normalizedMapName];
    const transformation = {
      worldToPixelX: (worldX, worldZ) =>
        hardcoded.coefficients.x[0] * worldX +
        hardcoded.coefficients.x[1] * worldZ +
        hardcoded.coefficients.x[2],
      worldToPixelY: (worldX, worldZ) =>
        hardcoded.coefficients.y[0] * worldX +
        hardcoded.coefficients.y[1] * worldZ +
        hardcoded.coefficients.y[2],
      coefficients: hardcoded.coefficients,
      samplePoints: hardcoded.samplePoints || 0,
      isHardcoded: true,
    };
    transformationCache[mapName] = transformation;
    console.log(
      `Using hardcoded transformation for ${mapName}:`,
      transformation
    );
    return transformation;
  }

  // Fall back to calculated transformation from click positions
  const clickPositions = loadMapClickPositions();
  const transformation = calculateMapTransformation(mapName, clickPositions);

  if (transformation) {
    transformationCache[mapName] = transformation;
    console.log(`Transformation calculated for ${mapName}:`, transformation);
  }

  return transformation;
}

export function Task({
  task,
  taskStatus = null,
  isExpanded = false,
  onToggleExpansion,
  onToggleCompletion,
}) {
  const isCompleted = taskStatus === TASK_STATUS.COMPLETE;
  const isFailed = taskStatus === TASK_STATUS.FAILED;
  const [isRequirementsExpanded, setIsRequirementsExpanded] = useState(false);
  const [clickPositions, setClickPositions] = useState(() =>
    loadMapClickPositions()
  );
  // Track which zone is currently being marked (selected for marking)
  const [activeMarkingZone, setActiveMarkingZone] = useState(null);
  // Track which image format index we're trying for each map (for fallback)
  const [mapFormatIndices, setMapFormatIndices] = useState({});
  // Track window size to trigger recalculation on resize
  const [windowSize, setWindowSize] = useState({
    width: typeof window !== "undefined" ? window.innerWidth : 0,
    height: typeof window !== "undefined" ? window.innerHeight : 0,
  });
  // Store refs for map images and wrappers keyed by map name
  const mapImageRefs = useRef({});
  const mapWrapperRefs = useRef({});
  // Force recalculation trigger - updates when image loads or window resizes
  const [layoutRecalcTrigger, setLayoutRecalcTrigger] = useState(0);

  // Extract and group zones from objectives
  const zonesByMap = useMemo(() => {
    const zones = extractZonesFromObjectives(task.objectives);
    return groupZonesByMap(zones);
  }, [task.objectives]);

  // Recalculate transformation when click positions change
  useMemo(() => {
    // Clear cache when positions change
    Object.keys(transformationCache).forEach(
      (key) => delete transformationCache[key]
    );
  }, [clickPositions]);

  // Handle window resize to recalculate marker positions
  useEffect(() => {
    const handleResize = () => {
      setWindowSize({ width: window.innerWidth, height: window.innerHeight });
      // Trigger layout recalculation after a short delay to ensure DOM is updated
      setTimeout(() => setLayoutRecalcTrigger((prev) => prev + 1), 0);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const toggleExpanded = () => {
    if (onToggleExpansion) {
      onToggleExpansion();
    }
  };

  const toggleRequirementsExpanded = (e) => {
    e.stopPropagation();
    setIsRequirementsExpanded(!isRequirementsExpanded);
  };

  const handleCompletionChange = (e) => {
    e.stopPropagation();
    if (onToggleCompletion) {
      onToggleCompletion(e.shiftKey);
    }
  };

  // Handle map click to place a marker
  const handleMapClick = (e, mapName, zoneIndex, zone) => {
    e.stopPropagation();
    const mapWrapper = e.currentTarget; // This is the map-wrapper div
    const mapImage = mapWrapper.querySelector(".map-image");
    if (!mapImage || !mapImage.complete) return;

    // Get the actual displayed image dimensions from the image element itself
    // This matches how we calculate positions when rendering
    const imageRect = mapImage.getBoundingClientRect();
    const wrapperRect = mapWrapper.getBoundingClientRect();
    const imageNaturalWidth = mapImage.naturalWidth;
    const imageNaturalHeight = mapImage.naturalHeight;

    if (!imageNaturalWidth || !imageNaturalHeight) return;

    // Get click position relative to the wrapper
    const clickX = e.clientX - wrapperRect.left;
    const clickY = e.clientY - wrapperRect.top;

    // Use the actual displayed image size from the image element's bounding rect
    const displayedImageWidth = imageRect.width;
    const displayedImageHeight = imageRect.height;

    // Calculate offset of image within wrapper
    const imageOffsetX = imageRect.left - wrapperRect.left;
    const imageOffsetY = imageRect.top - wrapperRect.top;

    // Calculate position relative to the displayed image area
    const imageX = clickX - imageOffsetX;
    const imageY = clickY - imageOffsetY;

    // Only proceed if click is within the image bounds
    if (
      imageX < 0 ||
      imageX > displayedImageWidth ||
      imageY < 0 ||
      imageY > displayedImageHeight
    ) {
      console.log("Click outside image bounds, ignoring");
      return;
    }

    // Convert displayed coordinates to natural image coordinates
    const naturalX = (imageX / displayedImageWidth) * imageNaturalWidth;
    const naturalY = (imageY / displayedImageHeight) * imageNaturalHeight;

    // Calculate wrapper-relative position for marker placement (same as rendering)
    const wrapperX = imageOffsetX + imageX;
    const wrapperY = imageOffsetY + imageY;

    // Calculate percentage position relative to wrapper (for marker positioning)
    const percentX = (wrapperX / wrapperRect.width) * 100;
    const percentY = (wrapperY / wrapperRect.height) * 100;

    // Create a unique key for this zone
    const zoneKey = `${mapName}-${zone.id || zoneIndex}`;

    // Store the click position with the world coordinates
    const newPositions = {
      ...clickPositions,
      [zoneKey]: {
        mapName,
        zoneId: zone.id,
        zoneIndex,
        pixelX: naturalX, // Store in natural image coordinates for transformation
        pixelY: naturalY,
        percentX,
        percentY,
        imageWidth: imageNaturalWidth, // Store natural dimensions
        imageHeight: imageNaturalHeight,
        displayedWidth: displayedImageWidth,
        displayedHeight: displayedImageHeight,
        worldX: zone.position?.x,
        worldY: zone.position?.y,
        worldZ: zone.position?.z,
        timestamp: Date.now(),
      },
    };

    setClickPositions(newPositions);
    saveMapClickPositions(newPositions);
    setActiveMarkingZone(null); // Clear active marking after placing

    console.log("Map click recorded:", {
      mapName,
      zoneKey,
      click: { x: clickX, y: clickY },
      imageRelative: { x: imageX, y: imageY },
      natural: { x: naturalX, y: naturalY },
      percent: { x: percentX, y: percentY },
      world: { x: zone.position?.x, y: zone.position?.y, z: zone.position?.z },
    });
  };

  return (
    <div
      className={`task-box ${
        isCompleted ? "task-completed" : isFailed ? "task-failed" : ""
      }`}
      onClick={toggleExpanded}
    >
      <div className="task-header">
        <div className="task-title-section">
          <label
            className="task-completion-checkbox-label"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              checked={isCompleted}
              onChange={handleCompletionChange}
              onClick={(e) => e.stopPropagation()}
              className="task-completion-checkbox"
            />
          </label>
          <h3 className="task-name">{task.name}</h3>
          {isCompleted && <span className="completed-badge">Completed</span>}
          {isFailed && <span className="failed-badge">Failed</span>}
          {task.wikiLink && (
            <a
              href={task.wikiLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="wiki-link-icon"
              title="View on Wiki"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M10 2H14V6M14 2L8 8M6 14H2V10M2 14L8 8"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </a>
          )}
        </div>
        <span className="expand-icon">{isExpanded ? "▼" : "▶"}</span>
      </div>

      {isExpanded && (
        <div className="task-details">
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

          {task.taskRequirements && task.taskRequirements.length > 0 && (
            <div
              className="task-requirements-section"
              onClick={toggleRequirementsExpanded}
            >
              <div className="task-requirements-header">
                <h4>Task Requirements</h4>
                <span className="requirements-expand-icon">
                  {isRequirementsExpanded ? "▼" : "▶"}
                </span>
              </div>
              {isRequirementsExpanded && (
                <ul className="task-requirements-list">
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
              )}
            </div>
          )}

          {(task.minPlayerLevel && task.minPlayerLevel > 1) ||
          task.kappaRequired ? (
            <div className="task-badges-section">
              {task.minPlayerLevel && task.minPlayerLevel > 1 && (
                <span className="level-badge">
                  Minimum Player Level: {task.minPlayerLevel}
                </span>
              )}
              {task.kappaRequired && (
                <span className="kappa-badge">Required for Kappa</span>
              )}
            </div>
          ) : null}

          {Object.keys(zonesByMap).length > 0 && (
            <div className="task-section">
              <h4>Location Maps:</h4>
              <p className="map-instructions">
                {(() => {
                  const hasTransformation = Object.keys(zonesByMap).some(
                    (mapName) => getMapTransformation(mapName) !== null
                  );
                  if (hasTransformation) {
                    return "Markers are automatically positioned using calculated transformation. Click to adjust positions manually.";
                  }
                  return "Click on the map where each item is located to place markers. This will help us calculate the coordinate transformation.";
                })()}
              </p>
              {Object.entries(zonesByMap).map(([mapName, zones]) => {
                const formatIndex = mapFormatIndices[mapName] || 0;
                const mapImageUrl = getMapImageUrl(mapName, formatIndex);
                const allFormats = getMapImageUrls(mapName);
                const transformation = getMapTransformation(mapName);

                // Helper function to calculate image layout using stored refs
                // This calculation accounts for image centering when the image is narrower than the wrapper
                const calculateImageLayout = () => {
                  const mapImage = mapImageRefs.current[mapName];
                  const mapWrapper = mapWrapperRefs.current[mapName];

                  if (!mapImage || !mapImage.complete || !mapWrapper)
                    return null;

                  // Get bounding rects - these give us the actual laid-out positions
                  // Both are relative to the viewport, so their difference gives us the offset
                  const wrapperRect = mapWrapper.getBoundingClientRect();
                  const imageRect = mapImage.getBoundingClientRect();
                  
                  const imageNaturalWidth = mapImage.naturalWidth;
                  const imageNaturalHeight = mapImage.naturalHeight;

                  if (!imageNaturalWidth || !imageNaturalHeight) return null;

                  const displayedImageWidth = imageRect.width;
                  const displayedImageHeight = imageRect.height;

                  // Calculate offset of image within wrapper
                  // When image is centered (margin: 0 auto), imageRect.left will be:
                  // wrapperRect.left + (wrapperRect.width - imageRect.width) / 2
                  // So imageOffsetX correctly accounts for the centering
                  const imageOffsetX = imageRect.left - wrapperRect.left;
                  const imageOffsetY = imageRect.top - wrapperRect.top;

                  // Debug logging (can be removed later)
                  if (process.env.NODE_ENV === 'development' && mapName === 'shoreline') {
                    console.log(`[${mapName}] Layout calc:`, {
                      wrapperWidth: wrapperRect.width,
                      imageWidth: displayedImageWidth,
                      imageOffsetX,
                      expectedOffset: (wrapperRect.width - displayedImageWidth) / 2,
                      match: Math.abs(imageOffsetX - (wrapperRect.width - displayedImageWidth) / 2) < 1
                    });
                  }

                  return {
                    displayedImageWidth,
                    displayedImageHeight,
                    imageOffsetX,
                    imageOffsetY,
                    wrapperWidth: wrapperRect.width,
                    wrapperHeight: wrapperRect.height,
                    naturalWidth: imageNaturalWidth,
                    naturalHeight: imageNaturalHeight,
                  };
                };
                
                // Use layoutRecalcTrigger to ensure calculation happens after layout
                // This is a dependency that forces recalculation when needed
                const _ = layoutRecalcTrigger; // Reference to trigger recalculation

                return (
                  <div key={mapName} className="map-container">
                    <div className="map-header">
                      <strong>
                        {mapName.charAt(0).toUpperCase() + mapName.slice(1)}
                      </strong>
                      <div className="map-header-right">
                        <span className="zone-count">
                          {zones.length} location{zones.length !== 1 ? "s" : ""}
                          {transformation && (
                            <span
                              className="transformation-badge"
                              title={`Using transformation with ${transformation.samplePoints} reference points\nClick to view details`}
                              onClick={(e) => {
                                e.stopPropagation();
                                console.log(
                                  `Transformation for ${mapName}:`,
                                  transformation
                                );
                                alert(
                                  `Transformation active for ${mapName}\n\nReference points: ${
                                    transformation.samplePoints
                                  }\n\nCoefficients:\nX: ${transformation.coefficients.x
                                    .map((c) => c.toFixed(4))
                                    .join(
                                      ", "
                                    )}\nY: ${transformation.coefficients.y
                                    .map((c) => c.toFixed(4))
                                    .join(
                                      ", "
                                    )}\n\nCheck console for full details.`
                                );
                              }}
                              style={{ cursor: "help" }}
                            >
                              {" "}
                              ✓ Auto
                            </span>
                          )}
                        </span>
                        {Object.keys(clickPositions).some(
                          (key) => clickPositions[key].mapName === mapName
                        ) && (
                          <button
                            className="clear-markers-button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (
                                window.confirm(
                                  `Clear all markers for ${mapName}? This will remove all manually placed markers and reset the transformation.`
                                )
                              ) {
                                // Remove all positions for this map
                                const newPositions = { ...clickPositions };
                                Object.keys(newPositions).forEach((key) => {
                                  if (newPositions[key].mapName === mapName) {
                                    delete newPositions[key];
                                  }
                                });
                                setClickPositions(newPositions);
                                saveMapClickPositions(newPositions);
                                // Clear transformation cache
                                Object.keys(transformationCache).forEach(
                                  (key) => delete transformationCache[key]
                                );
                              }
                            }}
                            title="Clear all markers for this map"
                          >
                            Clear Markers
                          </button>
                        )}
                      </div>
                    </div>
                    {mapImageUrl ? (
                      <div
                        ref={(el) => {
                          if (el) {
                            mapWrapperRefs.current[mapName] = el;
                            // Trigger recalculation when wrapper ref is set
                            requestAnimationFrame(() => {
                              setLayoutRecalcTrigger((prev) => prev + 1);
                            });
                          }
                        }}
                        className={`map-wrapper ${
                          activeMarkingZone ? "map-wrapper-marking" : ""
                        }`}
                        onClick={(e) => {
                          // If a zone is selected for marking, place marker at click position
                          if (activeMarkingZone) {
                            const { zoneIndex, zone } = activeMarkingZone;
                            handleMapClick(e, mapName, zoneIndex, zone);
                            return;
                          }

                          // Otherwise, find first unmarked zone and mark it
                          const unmarkedZones = zones.filter((zone, idx) => {
                            const zoneKey = `${mapName}-${zone.id || idx}`;
                            return !clickPositions[zoneKey];
                          });
                          if (unmarkedZones.length > 0) {
                            const zone = unmarkedZones[0];
                            const zoneIndex = zones.indexOf(zone);
                            handleMapClick(e, mapName, zoneIndex, zone);
                          }
                        }}
                      >
                        <img
                          ref={(el) => {
                            if (el) {
                              mapImageRefs.current[mapName] = el;
                              // Trigger recalculation when ref is set
                              if (el.complete) {
                                requestAnimationFrame(() => {
                                  setLayoutRecalcTrigger((prev) => prev + 1);
                                });
                              }
                            }
                          }}
                          src={mapImageUrl}
                          alt={`${mapName} map`}
                          className="map-image"
                          onLoad={(e) => {
                            // Force re-render when image loads to recalculate positions
                            // This ensures markers are positioned correctly after image loads
                            const img = e.target;
                            if (img.complete) {
                              // Trigger layout recalculation after image is loaded and laid out
                              // Use double requestAnimationFrame to ensure DOM is fully updated and layout is complete
                              requestAnimationFrame(() => {
                                requestAnimationFrame(() => {
                                  setLayoutRecalcTrigger((prev) => prev + 1);
                                });
                              });
                            }
                          }}
                          onError={(e) => {
                            // Try next format if available
                            const currentIndex = mapFormatIndices[mapName] || 0;
                            if (currentIndex < allFormats.length - 1) {
                              setMapFormatIndices({
                                ...mapFormatIndices,
                                [mapName]: currentIndex + 1,
                              });
                            } else {
                              // All formats failed, hide image
                              e.target.style.display = "none";
                            }
                          }}
                        />
                        <div className="map-markers">
                          {zones.map((zone, idx) => {
                            const zoneKey = `${mapName}-${zone.id || idx}`;
                            const clickPos = clickPositions[zoneKey];

                            // Calculate position: use click position if available, otherwise use transformation
                            let markerStyle = { display: "none" };
                            let markerTitle = `Click to mark: ${
                              zone.id || "Unknown"
                            }\nWorld: (${zone.position?.x?.toFixed(
                              1
                            )}, ${zone.position?.z?.toFixed(1)})`;
                            let markerClass = "map-marker-pending";

                            // Calculate image layout using the stored refs
                            const imageLayout = calculateImageLayout();

                            if (clickPos && imageLayout) {
                              // Convert natural image coordinates to displayed coordinates, then to wrapper percentages
                              const displayedX =
                                (clickPos.pixelX / clickPos.imageWidth) *
                                imageLayout.displayedImageWidth;
                              const displayedY =
                                (clickPos.pixelY / clickPos.imageHeight) *
                                imageLayout.displayedImageHeight;

                              // Convert to wrapper-relative position (accounting for image offset)
                              const wrapperX =
                                imageLayout.imageOffsetX + displayedX;
                              const wrapperY =
                                imageLayout.imageOffsetY + displayedY;

                              // Convert to percentages relative to wrapper
                              const percentX =
                                (wrapperX / imageLayout.wrapperWidth) * 100;
                              const percentY =
                                (wrapperY / imageLayout.wrapperHeight) * 100;

                              markerStyle = {
                                position: "absolute",
                                left: `${percentX}%`,
                                top: `${percentY}%`,
                              };
                              markerTitle = `Location ${idx + 1}: ${
                                zone.id || "Unknown"
                              }\nWorld: (${zone.position?.x?.toFixed(
                                1
                              )}, ${zone.position?.z?.toFixed(
                                1
                              )})\nPixel: (${clickPos.pixelX.toFixed(
                                0
                              )}, ${clickPos.pixelY.toFixed(0)})`;
                              markerClass = "map-marker-placed";
                            } else if (
                              transformation &&
                              zone.position?.x != null &&
                              zone.position?.z != null &&
                              imageLayout
                            ) {
                              // Use calculated position from transformation
                              // Calculate pixel coordinates using the transformation (in natural image coordinates)
                              const pixelX = transformation.worldToPixelX(
                                zone.position.x,
                                zone.position.z
                              );
                              const pixelY = transformation.worldToPixelY(
                                zone.position.x,
                                zone.position.z
                              );

                              // Use the actual image's natural dimensions (no need for referencePos)
                              // Convert natural coordinates to displayed coordinates
                              const displayedX =
                                (pixelX / imageLayout.naturalWidth) *
                                imageLayout.displayedImageWidth;
                              const displayedY =
                                (pixelY / imageLayout.naturalHeight) *
                                imageLayout.displayedImageHeight;

                              // Convert to wrapper-relative position
                              const wrapperX =
                                imageLayout.imageOffsetX + displayedX;
                              const wrapperY =
                                imageLayout.imageOffsetY + displayedY;

                              // Convert to percentages relative to wrapper
                              const percentX =
                                (wrapperX / imageLayout.wrapperWidth) * 100;
                              const percentY =
                                (wrapperY / imageLayout.wrapperHeight) * 100;

                              markerStyle = {
                                position: "absolute",
                                left: `${percentX}%`,
                                top: `${percentY}%`,
                              };
                              markerTitle = `Location ${idx + 1}: ${
                                zone.id || "Unknown"
                              } (Auto)\nWorld: (${zone.position.x.toFixed(
                                1
                              )}, ${zone.position.z.toFixed(
                                1
                              )})\nPixel: (${pixelX.toFixed(
                                0
                              )}, ${pixelY.toFixed(0)})`;
                              markerClass = "map-marker-auto";
                            }

                            return (
                              <div
                                key={idx}
                                className={`map-marker ${markerClass}`}
                                title={markerTitle}
                                style={markerStyle}
                              >
                                <span className="marker-dot"></span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="map-zone-list">
                          {zones.map((zone, idx) => {
                            const zoneKey = `${mapName}-${zone.id || idx}`;
                            const clickPos = clickPositions[zoneKey];
                            const isActive =
                              activeMarkingZone?.zoneIndex === idx;
                            return (
                              <div
                                key={idx}
                                className={`zone-marker-item ${
                                  clickPos ? "zone-marker-placed" : ""
                                } ${isActive ? "zone-marker-active" : ""}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!clickPos) {
                                    // Select this zone for marking
                                    setActiveMarkingZone({
                                      mapName,
                                      zoneIndex: idx,
                                      zone,
                                    });
                                  } else {
                                    // Show details or allow re-marking
                                    if (e.shiftKey) {
                                      // Shift-click to remove marker
                                      const newPositions = {
                                        ...clickPositions,
                                      };
                                      delete newPositions[zoneKey];
                                      setClickPositions(newPositions);
                                      saveMapClickPositions(newPositions);
                                    } else {
                                      // Regular click to re-mark
                                      setActiveMarkingZone({
                                        mapName,
                                        zoneIndex: idx,
                                        zone,
                                      });
                                    }
                                  }
                                }}
                                title={
                                  clickPos
                                    ? `Click to re-mark, Shift+Click to remove\nWorld: (${zone.position?.x?.toFixed(
                                        1
                                      )}, ${zone.position?.z?.toFixed(
                                        1
                                      )})\nPixel: (${clickPos.pixelX.toFixed(
                                        0
                                      )}, ${clickPos.pixelY.toFixed(0)})`
                                    : `Click to select, then click on map to mark\nWorld: (${zone.position?.x?.toFixed(
                                        1
                                      )}, ${zone.position?.z?.toFixed(1)})`
                                }
                              >
                                <span className="zone-marker-icon">
                                  {clickPos ? "✓" : isActive ? "→" : "○"}
                                </span>
                                <span className="zone-marker-label">
                                  {zone.id || `Zone ${idx + 1}`}
                                </span>
                                {clickPos && (
                                  <span className="zone-marker-coords">
                                    ({clickPos.pixelX.toFixed(0)},{" "}
                                    {clickPos.pixelY.toFixed(0)})
                                  </span>
                                )}
                                {isActive && !clickPos && (
                                  <span className="zone-marker-hint">
                                    Click map to place
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="map-placeholder">
                        Map image not available for {mapName}
                        <div className="zone-info">
                          {zones.map((zone, idx) => (
                            <div key={idx} className="zone-detail">
                              <strong>Zone {idx + 1}:</strong>{" "}
                              {zone.id || "Unknown"}
                              <br />
                              Position: ({zone.position?.x?.toFixed(1)},{" "}
                              {zone.position?.z?.toFixed(1)})
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
