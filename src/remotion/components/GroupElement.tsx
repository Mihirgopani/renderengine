import React from "react";
import type { GroupElement as GroupElementType, ReelElement } from "../../schema/reel.js";
import { parseCoordinate } from "../coords.js";

type Props = {
  element: GroupElementType;
  canvasWidth: number;
  canvasHeight: number;
  renderChild: (child: ReelElement) => React.ReactNode;
};

export const GroupElement: React.FC<Props> = ({ element, canvasWidth, canvasHeight, renderChild }) => {
  const width = element.width ? parseCoordinate(element.width, canvasWidth, canvasWidth) : undefined;
  const height = element.height ? parseCoordinate(element.height, canvasHeight, canvasHeight) : undefined;

  return (
    <div
      style={{
        width: width ? `${width}px` : "100%",
        height: height ? `${height}px` : "100%",
        position: "relative",
      }}
    >
      {element.elements.map((child, idx) => (
        <React.Fragment key={child.id ?? idx}>{renderChild(child)}</React.Fragment>
      ))}
    </div>
  );
};
