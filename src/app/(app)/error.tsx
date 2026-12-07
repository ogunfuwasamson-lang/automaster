"use client";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";

// a page of the signed-in app that failed: shown inside the app's own frame, so the navigation, the bell and the
// chat stay and the rest of the app is one click away (review P3). The root error page covers the layout itself
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-semibold">This part didn&apos;t load</h1>
      <p className="mt-2 text-muted">Your agents are unaffected and keep working. Try again, or carry on from another page.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted">Reference {error.digest}</p>}
      <div className="mt-6 flex justify-center gap-2">
        <Button onClick={reset}>Try again</Button>
        <ButtonLink href="/dashboard" variant="secondary">
          Home
        </ButtonLink>
      </div>
    </div>
  );
}
