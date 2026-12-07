"use client";

import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import type { Vec3 } from "@/lib/types";

/** Pixels per metre of text height on the texture: sharp from far away. */
const RESOLUTION = 256;

/** The app's mono font (Geist Mono via next/font), as a canvas font string. */
function monoFont() {
  const family = getComputedStyle(document.body).getPropertyValue("--font-geist-mono").trim() || "monospace";
  return `600 ${RESOLUTION * 0.8}px ${family}, monospace`;
}

function draw(canvas: HTMLCanvasElement, text: string, color: string) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const font = monoFont();
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + RESOLUTION * 0.2;
  canvas.height = RESOLUTION;
  // Resizing clears the canvas and its settings.
  context.font = font;
  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, canvas.height / 2);
}

type SceneTextProps = {
  text: string;
  /** Centre of the text, in scene coordinates. */
  position: Vec3;
  rotation?: Vec3;
  /** Height of the letters, in metres. */
  height: number;
  color: string;
};

/**
 * Text that is part of the room, like letters painted on a wall: it stays in
 * place when the viewer looks around. Drawn once on a canvas texture with the
 * app's mono font, so no font is fetched from elsewhere.
 */
export function SceneText({ text, position, rotation = [0, 0, 0], height, color }: SceneTextProps) {
  const { texture, canvas } = useMemo(() => {
    const element = document.createElement("canvas");
    draw(element, text, color);
    const map = new CanvasTexture(element);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return { texture: map, canvas: element };
  }, [text, color]);

  useEffect(() => {
    // Redraw once the web font has loaded, in case it was not ready yet.
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      draw(canvas, text, color);
      texture.needsUpdate = true;
    });
    return () => {
      cancelled = true;
      texture.dispose();
    };
  }, [canvas, texture, text, color]);

  const width = (height * canvas.width) / canvas.height;

  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
}
