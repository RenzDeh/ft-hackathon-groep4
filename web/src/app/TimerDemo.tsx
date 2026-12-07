"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Timer } from "@/components/ui/Timer";

export function TimerDemo() {
  const [endsAt, setEndsAt] = useState<number | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-6">
      <Timer endsAt={endsAt ?? 0} totalSeconds={20} className={endsAt === null ? "opacity-45" : undefined} />
      <Button onClick={() => setEndsAt(Date.now() + 20_000)}>
        {endsAt === null ? "Start 20 s timer" : "Restart timer"}
      </Button>
    </div>
  );
}
