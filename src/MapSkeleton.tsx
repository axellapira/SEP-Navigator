import { random } from "./graph.mjs";

// Batch the squares into a single path. No animation loop or map data needed.
let cloud = "";
function placeholderCloud() {
  if (cloud) return cloud;
  const sample = random(34);
  for (const [cx, cy, width, height] of [
    [115, 164, 83, 65],
    [240, 118, 112, 86],
    [420, 143, 121, 93],
    [295, 251, 137, 103],
    [472, 291, 77, 70],
    [183, 320, 72, 53],
  ]) {
    for (let i = 0; i < 72; i++) {
      const angle = sample() * Math.PI * 2;
      const radius = sample() ** 0.65;
      const x = Math.round(cx + width * radius * Math.cos(angle));
      const y = Math.round(cy + height * radius * Math.sin(angle));
      const side = 3 + Math.floor(sample() * 4);
      cloud += `M${x} ${y}h${side}v${side}h-${side}Z`;
    }
  }
  return cloud;
}

export function MapSkeleton({ tools = true }: { tools?: boolean }) {
  return (
    <div
      className="mapSkeleton"
      role="status"
      aria-label="Loading the map"
      aria-busy="true"
    >
      {tools && (
        <div className="mapTools" aria-hidden="true">
          <div className="projectionTabs">
            {["UMAP", "t-SNE", "PCA", "Compare axes"].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="disciplineKey">
            {["Metaphysics", "History", "Knowledge", "Ethics", "Logic"].map(
              (label) => (
                <span key={label}>{label}</span>
              ),
            )}
          </div>
          <i />
        </div>
      )}
      <div className="mapBody" aria-hidden="true">
        <div className="mapPlot">
          <div className="skeletonCloud">
            <svg viewBox="0 0 600 400" focusable="false">
              <path d={placeholderCloud()} fill="currentColor" />
            </svg>
          </div>
          <small className="skeletonFooter">
            <i />
            <i />
          </small>
        </div>
        <div className="mapDetail">
          <i className="skeletonTitle" />
          <i style={{ width: "56%" }} />
          <i style={{ width: "39%" }} />
          <i className="skeletonAction" />
          <hr />
          <i style={{ width: "60%" }} />
          <i className="skeletonTitle" />
          <hr />
          {[74, 56, 84, 65, 46].map((width) => (
            <i key={width} style={{ width: width + "%" }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function AtlasSkeleton() {
  return (
    <div className="surface">
      <div className="atlasWorkspace">
        <div className="atlasSwitch" aria-hidden="true">
          <h1>Atlas</h1>
          <i className="skeletonBar" />
          <i className="skeletonBar" />
        </div>
        <div className="atlasMeaning">
          <MapSkeleton />
        </div>
      </div>
    </div>
  );
}
