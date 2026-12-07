import { useEffect, useState } from "react";

/** True once `ms` have passed since `since` (a timestamp); false again as soon as `since` changes or is null. */
export function useElapsed(since: number | null, ms: number): boolean {
  const [doneFor, setDoneFor] = useState<number | null>(null);
  useEffect(() => {
    if (since === null) return;
    const timer = setTimeout(() => setDoneFor(since), Math.max(0, since + ms - Date.now()));
    return () => clearTimeout(timer);
  }, [since, ms]);
  return since !== null && doneFor === since;
}
