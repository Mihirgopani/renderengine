export function parseCoordinate(
  coord: number | string | undefined,
  dimension: number,
  defaultValue = 0
): number {
  if (coord === undefined) return defaultValue;
  if (typeof coord === "number") return coord;
  if (typeof coord === "string") {
    if (coord.endsWith("%")) {
      const pct = parseFloat(coord);
      return (pct / 100) * dimension;
    }
    const parsed = parseFloat(coord);
    return isNaN(parsed) ? defaultValue : parsed;
  }
  return defaultValue;
}

export function getAnchorTranslation(anchor?: string): { xPct: number; yPct: number } {
  switch (anchor) {
    case "topLeft":
      return { xPct: 0, yPct: 0 };
    case "topCenter":
      return { xPct: -50, yPct: 0 };
    case "topRight":
      return { xPct: -100, yPct: 0 };
    case "centerLeft":
      return { xPct: 0, yPct: -50 };
    case "centerRight":
      return { xPct: -100, yPct: -50 };
    case "bottomLeft":
      return { xPct: 0, yPct: -100 };
    case "bottomCenter":
      return { xPct: -50, yPct: -100 };
    case "bottomRight":
      return { xPct: -100, yPct: -100 };
    case "center":
    default:
      return { xPct: -50, yPct: -50 };
  }
}
