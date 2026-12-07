"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/** The screen got at least this much shorter than the page: an on-screen keyboard is open. */
const KEYBOARD_PX = 150;

/**
 * The skribbl.io-style game screen. Desktop (lg): players | top bar + canvas | chat.
 * Mobile: top bar, canvas, then players and chat side by side, `footer` stuck to the bottom.
 * The page never scrolls; only the lists inside do. Every part is sized from the height that is really
 * left (the keyboard takes half a phone screen), so nothing overlaps or gets cut off.
 *
 * `canvas` fills a 4:3 box that always fits its area. `focus` says what a phone needs most:
 * "canvas" (the drawer: big canvas, small lists) or "chat" (a guesser: a small status box, big chat,
 * and while the keyboard is open the status box makes way for the chat).
 */
export function GameLayout({
  topBar,
  canvas,
  tools,
  players,
  chat,
  footer,
  overlay,
  focus = "canvas",
  projector = false,
}: {
  topBar: ReactNode;
  canvas: ReactNode;
  tools?: ReactNode;
  players: ReactNode;
  chat: ReactNode;
  footer?: ReactNode;
  /** A card over the whole game screen (end of the round), outside the grid. */
  overlay?: ReactNode;
  focus?: "canvas" | "chat";
  /** Host screen: wider side columns on big screens, so names and chat read from the back of the room. `canvas` fills its whole area. */
  projector?: boolean;
}) {
  useNoPageScroll();
  const viewport = useVisualViewport();
  const typing = focus === "chat" && viewport?.keyboard === true;

  return (
    <main
      style={viewport ? { height: viewport.height, transform: `translateY(${viewport.top}px)` } : undefined}
      className={cn(
        "mx-auto grid h-dvh w-full max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-2 overflow-hidden overscroll-none px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-4 lg:grid-cols-[260px_minmax(0,1fr)_320px] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-4 lg:px-6 lg:py-6",
        // Phone rows: top bar | canvas + tools | players + chat | footer.
        typing
          ? "grid-rows-[auto_minmax(0,1fr)_auto]"
          : focus === "chat"
            ? "grid-rows-[auto_minmax(0,min(36%,17rem))_minmax(0,1fr)_auto]"
            : "grid-rows-[auto_minmax(0,1fr)_minmax(0,min(22%,11rem))_auto]",
        projector && "max-w-none xl:grid-cols-[320px_minmax(0,1fr)_400px] 2xl:grid-cols-[360px_minmax(0,1fr)_460px]",
        // Phone on its side: canvas left at full height, everything else in a column on the right.
        "short:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] short:grid-rows-[auto_auto_minmax(0,1fr)_auto] short:pr-[max(0.5rem,env(safe-area-inset-right))] short:pl-[max(0.5rem,env(safe-area-inset-left))]",
      )}>
      <div className="min-w-0 lg:col-start-2 lg:row-start-1 short:col-start-2 short:row-start-1">{topBar}</div>

      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-col justify-center gap-2 [container-type:size] sm:gap-3 lg:col-start-2 lg:row-start-2 short:contents",
          typing && "max-lg:hidden",
        )}
      >
        {/* At most as high as a 4:3 canvas at full width, so the tools sit right under the canvas. */}
        <div
          className={cn(
            "relative min-h-0 w-full flex-1 [container-type:size]",
            !projector && focus === "canvas" && "max-h-[75cqw] lg:max-h-none",
            "short:col-start-1 short:row-span-4 short:row-start-1 short:max-h-none",
          )}
        >
          <div
            className={cn(
              "absolute inset-0 m-auto",
              projector
                ? "size-full"
                : focus === "chat"
                  ? "size-full lg:h-[min(100cqh,calc(100cqw*3/4))] lg:w-[min(100cqw,calc(100cqh*4/3))] short:h-[min(100cqh,calc(100cqw*3/4))] short:w-[min(100cqw,calc(100cqh*4/3))]"
                  : "h-[min(100cqh,calc(100cqw*3/4))] w-[min(100cqw,calc(100cqh*4/3))]",
            )}
          >
            {canvas}
          </div>
        </div>
        {tools && <div className="shrink-0 short:col-start-2 short:row-start-2">{tools}</div>}
      </div>

      <div className="grid min-h-0 grid-cols-2 gap-2 sm:gap-3 lg:contents short:col-start-2 short:row-start-3">
        <aside
          aria-label="Players"
          className="min-h-0 overflow-y-auto overscroll-contain rounded-lg border-3 border-ink bg-paper p-2 text-ink lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:p-3"
        >
          {players}
        </aside>
        <aside
          aria-label="Chat"
          className="flex min-h-0 flex-col rounded-lg border-3 border-ink bg-paper p-2 text-ink lg:col-start-3 lg:row-span-3 lg:row-start-1 lg:p-3"
        >
          {chat}
        </aside>
      </div>

      {footer && <div className="lg:col-start-2 lg:row-start-3 short:col-start-2 short:row-start-4">{footer}</div>}
      {overlay}
    </main>
  );
}

/**
 * The part of the screen the keyboard doesn't cover. On phones the layout shrinks to it,
 * so the guess field stays right above the keyboard.
 */
function useVisualViewport() {
  const [viewport, setViewport] = useState<{ height: number; top: number; keyboard: boolean } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    function update() {
      if (!vv) return;
      // The layout viewport keeps its height when the keyboard opens; the visual viewport shrinks.
      // Only upright: a phone on its side keeps the canvas | column layout.
      const keyboard =
        vv.height < document.documentElement.clientHeight - KEYBOARD_PX && window.matchMedia("(orientation: portrait)").matches;
      setViewport({ height: Math.round(vv.height), top: Math.round(vv.offsetTop), keyboard });
    }
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return viewport;
}

/** No page scroll, rubber-banding or pull-to-refresh while the game screen is open. */
function useNoPageScroll() {
  useEffect(() => {
    const html = document.documentElement;
    const previous = { overflow: html.style.overflow, overscroll: html.style.overscrollBehavior };
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    return () => {
      html.style.overflow = previous.overflow;
      html.style.overscrollBehavior = previous.overscroll;
    };
  }, []);
}
