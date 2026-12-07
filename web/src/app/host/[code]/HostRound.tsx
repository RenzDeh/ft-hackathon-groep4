import { SwarmStar } from "@/components/ui/DroneLogo";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Timer } from "@/components/ui/Timer";
import { wordHint } from "@/lib/game";
import type { GameState } from "@/lib/types";

const TITLE = "font-display [paint-order:stroke_fill] [text-shadow:0_5px_0_var(--ink)] [-webkit-text-stroke:8px_var(--ink)]";

/** Projector view of a turn: who draws, what phase, how much time. The word itself only shows after the round. */
export function HostRound({ game }: { game: GameState }) {
  const drawer = game.players.find((p) => p.id === game.drawerId);
  const name = drawer?.name ?? "Someone";

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 px-4 py-10 text-center">
      <div className="flex items-center gap-3">
        <span className="text-caption uppercase text-on-sky-muted tabular-nums">
          Round {game.round} of {game.settings.rounds}
        </span>
        <StatusBadge tone={game.phase === "drawing" ? "live" : "neutral"}>
          {game.phase === "choosing_word" ? "Choosing" : game.phase === "drawing" ? "Drawing" : "Round over"}
        </StatusBadge>
      </div>

      <div className="flex items-center gap-6">
        {drawer && <Avatar name={drawer.name} className="size-28 animate-bob text-[44px]" />}
        {game.phase === "choosing_word" && game.chooseEndsAt !== null && (
          <Timer endsAt={game.chooseEndsAt} totalSeconds={game.settings.chooseTimeSeconds} className="size-28" />
        )}
        {game.phase === "drawing" && game.drawEndsAt !== null && (
          <Timer endsAt={game.drawEndsAt} totalSeconds={game.settings.drawTimeSeconds} className="size-28" />
        )}
      </div>

      {game.phase === "choosing_word" && (
        <h1 className={`${TITLE} text-heading-1 sm:text-display-lg`}>{name} is choosing a word…</h1>
      )}

      {game.phase === "drawing" && game.word && (
        <>
          <h1 className={`${TITLE} text-heading-1 sm:text-display-lg`}>{name} is drawing</h1>
          <Panel className="px-10">
            <span className="sr-only">{game.word.length} letters</span>
            <span aria-hidden className="font-display text-display-lg tracking-[0.15em] whitespace-pre">
              {wordHint(game.word)}
            </span>
          </Panel>
        </>
      )}

      {(game.phase === "round_end" || game.phase === "game_over") && (
        <>
          <h1 className={`${TITLE} text-heading-1 sm:text-display-lg`}>
            {game.phase === "game_over" ? "Game over!" : "Round over"}
          </h1>
          {game.word && (
            <p className="text-body-lg text-on-sky-muted">
              The word was <span className="font-display text-heading-1 text-yellow capitalize">{game.word}</span>
            </p>
          )}
        </>
      )}

      <SwarmStar className="size-24" />
    </main>
  );
}
