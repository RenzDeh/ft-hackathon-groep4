"use client";

import { useFrame } from "@react-three/fiber";
import type { RefObject } from "react";
import { Vector3 } from "three";

/** Scratch vector for projecting, reused every frame. */
const projected = new Vector3();

type ProjectedLabelsProps = {
  /** One point per label, in scene coordinates. A ref, so the points can change without a render. */
  anchors: RefObject<Vector3[]>;
  /** HTML element outside the Canvas whose children are the labels, in the same order. */
  container: RefObject<HTMLElement | null>;
  /** `above`: the label sits on top of its point (drones). `center`: centred on it (dimensions). */
  placement?: "above" | "center";
};

/**
 * Keeps HTML labels on top of 3D points. Writes the transform straight to the
 * DOM every frame, never through React state, so it stays smooth with many
 * labels. HTML instead of 3D text: crisp, uses the design system's fonts.
 */
export function ProjectedLabels({ anchors, container, placement = "above" }: ProjectedLabelsProps) {
  const shift = placement === "above" ? "translate(-50%, -100%)" : "translate(-50%, -50%)";

  useFrame(({ camera, size }) => {
    const elements = container.current?.children;
    if (!elements) return;
    anchors.current.forEach((anchor, i) => {
      const element = elements[i] as HTMLElement | undefined;
      if (!element) return;
      projected.copy(anchor).project(camera);
      const x = ((projected.x + 1) / 2) * size.width;
      const y = ((1 - projected.y) / 2) * size.height;
      element.style.transform = `translate(${x}px, ${y}px) ${shift}`;
      // Hidden when its point is behind the camera or out of view, instead of cut off at the edge.
      const inView = projected.z < 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
      element.style.visibility = inView ? "visible" : "hidden";
    });
  });

  return null;
}
