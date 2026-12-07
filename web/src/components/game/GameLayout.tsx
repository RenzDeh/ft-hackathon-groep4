"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * The skribbl.io-style game screen. Desktop (lg): players | top bar + canvas | chat.
 * Mobile: top bar, canvas at full width, then players and chat side by side, `footer` stuck to the bottom.
 * The page never scrolls; only the lists inside do.
 */
export function GameLayout({
  topBar,
  canvas,
  tools,
  players,
  chat,
  footer,
  overlay,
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
  /** Host screen: wider side columns on big screens, so names and chat read from the back of the room. */
  projector?: boolean;
}) {
  useNoPageScroll();
  const viewport = useVisualViewport();

  return (
    <main
      style={viewport ? { height: viewport.height, transform: `translateY(${viewport.top}px)` } : undefined}
      className={cn(
        "mx-auto grid h-dvh w-full max-w-[1600px] grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-2 overflow-hidden overscroll-none px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-4 lg:grid-cols-[260px_minmax(0,1fr)_320px] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-4 lg:px-6 lg:py-6",
        projector && "max-w-none xl:grid-cols-[320px_minmax(0,1fr)_400px] 2xl:grid-cols-[360px_minmax(0,1fr)_460px]",
        // Phone on its side: canvas left at full height, everything else in a column on the right.
        "short:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] short:grid-rows-[auto_auto_minmax(0,1fr)_auto] short:pr-[max(0.5rem,env(safe-area-inset-right))] short:pl-[max(0.5rem,env(safe-area-inset-left))]",
      )}>
      <div className="lg:col-start-2 lg:row-start-1 short:col-start-2 short:row-start-1">{topBar}</div>

      <div className="flex min-h-0 flex-col items-center gap-2 sm:gap-3 lg:col-start-2 lg:row-start-2 short:contents">
        <div
          className={cn(
            "w-full max-w-[min(100%,calc((100dvh-24rem)*4/3))] min-w-[min(100%,18rem)] lg:max-w-[min(100%,calc((100dvh-15rem)*4/3))]",
            "short:col-start-1 short:row-span-4 short:row-start-1 short:min-w-0 short:max-w-[min(100%,calc((100dvh-1.5rem)*4/3))] short:self-center short:justify-self-center",
            projector && "lg:h-full lg:max-w-none",
          )}
        >
          {canvas}
        </div>
        {tools && <div className="contents short:col-start-2 short:row-start-2 short:block">{tools}</div>}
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
  const [viewport, setViewport] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    function update() {
      if (!vv) return;
      setViewport({ height: Math.round(vv.height), top: Math.round(vv.offsetTop) });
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
