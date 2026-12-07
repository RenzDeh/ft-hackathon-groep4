"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/PlayerChip";
import { Timer } from "@/components/ui/Timer";
import type { Player } from "@/lib/types";
import type { PhoneRound } from "./round";

const WORD_BUTTONS = ["primary", "cyan", "pink"] as const;

export function PlayerRound({
  round,
  me,
  players,
  badge,
  onPick,
}: {
  round: PhoneRound;
  me: Player;
  players: Player[];
  badge: ReactNode;
  onPick: (word: string) => void;
}) {
  const drawing = round.drawerId === me.id;
  const drawerName = drawing ? "You" : (players.find((p) => p.id === round.drawerId)?.name ?? "Someone");

  return (
    <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-6 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-4xl sm:px-8 sm:py-10">
      <header className="flex items-center justify-between gap-3">
        <span className="text-caption uppercase text-on-sky-muted tabular-nums">
          Round {round.round} of {round.totalRounds}
        </span>
        {badge}
      </header>

      <div className="flex flex-1 flex-col justify-center">
        {round.phase === "choosing" && drawing && !round.word && round.wordOptions.length > 0 && (
          <WordPicker round={round} onPick={onPick} />
        )}
        {round.phase === "choosing" && drawing && (round.word || round.wordOptions.length === 0) && (
          <Message
            title={round.word ? "Get ready to draw" : "Getting your words…"}
            avatar={me.name}
            timer={<Timer endsAt={round.chooseEndsAt} totalSeconds={round.chooseSeconds} />}
          >
            {round.word ? <SecretWord word={round.word} /> : "Hang on, they're on their way."}
          </Message>
        )}
        {round.phase === "choosing" && !drawing && (
          <Message
            title={`${drawerName} is choosing a word…`}
            avatar={drawerName}
            timer={<Timer endsAt={round.chooseEndsAt} totalSeconds={round.chooseSeconds} />}
          >
            Get ready to guess!
          </Message>
        )}
        {round.phase === "drawing" && round.drawEndsAt !== null && (
          <Message
            title={drawing ? "Your turn to draw!" : `${drawerName} is drawing`}
            avatar={drawing ? me.name : drawerName}
            timer={<Timer endsAt={round.drawEndsAt} totalSeconds={round.drawSeconds} />}
          >
            {drawing && round.word ? (
              <SecretWord word={round.word} />
            ) : (
              <span className="font-display text-heading-2 tracking-[0.2em] whitespace-pre">{round.hint}</span>
            )}
          </Message>
        )}
        {round.phase === "round_end" && (
          <Message title="Round over" avatar={drawing ? me.name : drawerName}>
            The word was <b className="font-display text-heading-3">{round.endWord || "a secret"}</b>
          </Message>
        )}
      </div>
    </main>
  );
}

function WordPicker({ round, onPick }: { round: PhoneRound; onPick: (word: string) => void }) {
  return (
    <Panel className="flex animate-pop-in flex-col gap-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-caption uppercase text-ink-muted">Your turn</span>
          <h1 className="font-display text-heading-1">Pick a word</h1>
          <p className="text-body text-ink-muted">Only you can see these.</p>
        </div>
        <Timer endsAt={round.chooseEndsAt} totalSeconds={round.chooseSeconds} className="shrink-0" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {round.wordOptions.map((word, i) => (
          <Button
            key={word}
            variant={WORD_BUTTONS[i % WORD_BUTTONS.length]}
            size="lg"
            block
            onClick={() => onPick(word)}
            className={cn("animate-pop-in capitalize sm:min-h-32", i % 2 === 0 ? "sm:-rotate-1" : "sm:rotate-1")}
            style={{ animationDelay: `${i * 90}ms` }}
          >
            {word}
          </Button>
        ))}
      </div>
      <p className="text-body text-ink-muted">No pick in time? We pick one for you.</p>
    </Panel>
  );
}

function SecretWord({ word }: { word: string }) {
  return (
    <span className="flex flex-col items-center gap-1">
      <span className="text-caption uppercase text-ink-muted">Your word</span>
      <span className="rounded-md border-3 border-ink bg-yellow px-5 py-2 font-display text-heading-1 capitalize shadow-chunky">
        {word}
      </span>
    </span>
  );
}

function Message({
  title,
  avatar,
  timer,
  children,
}: {
  title: string;
  avatar: string;
  timer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Panel className="flex animate-pop-in flex-col items-center gap-5 text-center">
      <div className="flex items-center gap-4">
        <Avatar name={avatar} className="size-20 animate-bob text-[32px]" />
        {timer}
      </div>
      <h1 role="status" className="font-display text-heading-2">
        {title}
      </h1>
      <div className="text-body text-ink-muted">{children}</div>
    </Panel>
  );
}
