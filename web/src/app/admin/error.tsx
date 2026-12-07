"use client";

import { ErrorState } from "@/components/admin/AdminStates";

/** A page of the admin crashed while rendering: say so, and offer to try again. */
export default function AdminError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <ErrorState title="This page could not be shown" message={error.message} onRetry={retry} />
    </div>
  );
}
