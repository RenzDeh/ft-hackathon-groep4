"use client";

import { useEffect, useState, type ReactNode } from "react";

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
}: {
  topBar: ReactNode;
  canvas: ReactNode;
  tools?: ReactNode;
  players: ReactNode;
  chat: ReactNode;
  footer?: ReactNode;
}) {
  useNoPageScroll();
  const viewport = useVisualViewport();

  return (
    <main
      style={viewport ? { height: viewport.height, transform: `translateY(${viewport.top}px)` } : undefined}
      className="mx-auto grid h-dvh w-full max-w-[1600px] grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-2 overflow-hidden overscroll-none px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-4 lg:grid-cols-[260px_minmax(0,1fr)_320px] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-4 lg:px-6 lg:py-6">
      <div className="lg:col-start-2 lg:row-start-1">{topBar}</div>

      <div className="flex min-h-0 flex-col items-center gap-2 sm:gap-3 lg:col-start-2 lg:row-start-2">
        <div className="w-full max-w-[min(100%,calc((100dvh-24rem)*4/3))] min-w-[min(100%,18rem)] lg:max-w-[min(100%,calc((100dvh-15rem)*4/3))]">
          {canvas}
        </div>
        {tools}
      </div>

      <div className="grid min-h-0 grid-cols-2 gap-2 sm:gap-3 lg:contents">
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

      {footer && <div className="lg:col-start-2 lg:row-start-3">{footer}</div>}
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
