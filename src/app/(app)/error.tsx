"use client";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Empty } from "@/components/ui/page";

// a page of the signed-in app that failed: shown inside the app's own frame, so the navigation, the bell and the
// chat stay and the rest of the app is one click away (review P3). The root error page covers the layout itself
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Empty
      thing="umbrella"
      title="This page didn't load"
      body={
        <>
          It&apos;s on our side, and nothing of yours is lost. Try again in a moment.
          {error.digest ? <span className="mt-2 block text-[14px]">If you write to us, give this number: {error.digest}</span> : null}
        </>
      }
      action={
        <span className="flex flex-wrap justify-center gap-2">
          <Button onClick={reset}>Try again</Button>
          <ButtonLink href="/dashboard" variant="secondary">
            Go to Home
          </ButtonLink>
        </span>
      }
    />
  );
}
