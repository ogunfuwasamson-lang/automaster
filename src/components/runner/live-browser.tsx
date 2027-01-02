"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// the live browser: the portal as the agents see it, streamed from the cloud. you can watch the agents work,
// take control for a step only you can do (a bot check, a code), and hand back. paying is never done in here.
const VIEW = { width: 1280, height: 860 };
const KEYS = new Set([
  "Enter",
  "Backspace",
  "Tab",
  "Escape",
  "Delete",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

type Live = {
  status: "starting" | "agent" | "you" | "ended";
  prompt: string | null;
  url: string | null;
  seq: number;
  endsAt: string | null;
};
type In = {
  kind: "click" | "type" | "key" | "scroll" | "control";
  data: Record<string, unknown>;
};

export function LiveBrowser({
  applicationId,
  school,
  onClose,
}: {
  applicationId: string;
  school: string;
  onClose: () => void;
}) {
  const [id, setId] = useState<string | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [frame, setFrame] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(-1);
  const queue = useRef<In[]>([]);
  const typed = useRef("");
  const screen = useRef<HTMLDivElement>(null);

  // start (or join) the session
  useEffect(() => {
    let off = false;
    (async () => {
      const r = await fetch("/api/live", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ applicationId }),
      });
      const j = await r.json().catch(() => ({}));
      if (off) return;
      if (!r.ok || !j.id) setError(j.error ?? "Couldn't open the live browser");
      else setId(j.id);
    })();
    return () => {
      off = true;
    };
  }, [applicationId]);

  // frames and status
  useEffect(() => {
    if (!id) return;
    let off = false;
    const tick = async () => {
      const r = await fetch(`/api/live/${id}?seq=${seq.current}`, {
        cache: "no-store",
      }).catch(() => null);
      const j = r && r.ok ? await r.json() : null;
      if (off) return;
      if (j) {
        if (j.frame) {
          setFrame(j.frame);
          seq.current = j.seq;
        }
        setLive(j);
        if (j.status === "ended") {
          setFrame(null); // no last picture left on the screen
          return;
        }
      }
      setTimeout(tick, j?.status === "you" ? 450 : 800);
    };
    tick();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      off = true;
      clearInterval(clock);
    };
  }, [id]);

  // inputs go out in small batches
  const flush = useCallback(async () => {
    if (!id) return;
    if (typed.current) {
      queue.current.push({ kind: "type", data: { text: typed.current } });
      typed.current = "";
    }
    if (!queue.current.length) return;
    const inputs = queue.current.splice(0, 40);
    const r = await fetch(`/api/live/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ inputs }),
    }).catch(() => null);
    if (r && r.status === 422) {
      const j = await r.json().catch(() => ({}));
      toast.error(j.error ?? "That can't be typed in here.", { duration: 10_000 });
    }
    if (r && r.status === 409)
      setLive((l) => (l ? { ...l, status: "ended" } : l));
  }, [id]);
  useEffect(() => {
    const t = setInterval(flush, 160);
    return () => clearInterval(t);
  }, [flush]);

  const send = (i: In) => queue.current.push(i);
  const control = async (action: "take" | "continue" | "end") => {
    send({ kind: "control", data: { action } });
    await flush();
    if (action === "end")
      toast.success("Closed. Your agents carry on from here.");
  };

  const yours = live?.status === "you";
  const at = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - r.left) / r.width) * VIEW.width),
      y: Math.round(((e.clientY - r.top) / r.height) * VIEW.height),
    };
  };
  const left = live?.endsAt
    ? Math.max(0, Math.round((new Date(live.endsAt).getTime() - now) / 1000))
    : null;
  const ended = live?.status === "ended";

  if (typeof document === "undefined") return null;
  // rendered on <body>: page sections create their own stacking contexts and would trap it under the top bar
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Live browser for ${school}`}
    >
      <div className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden bg-surface max-sm:h-full sm:rounded-[28px]">
        <div className="flex items-start gap-3 px-5 pb-4 pt-4 sm:px-7 sm:pt-5">
          <div className="min-w-0 flex-1 pt-1">
            <p className="truncate font-serif text-[24px] leading-[1.15] sm:text-[28px]">
              {ended ? "The browser is closed" : yours ? "Your turn" : live?.status === "agent" ? "Your agents are working" : "Opening the browser"}
            </p>
            <p className="mt-1 text-[15.5px] leading-[1.35] text-muted">
              {error ?? live?.prompt ?? school}
              {left !== null && !ended ? <span className="tabular">{`. ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left`}</span> : null}
            </p>
          </div>
          <button
            onClick={() =>
              ended || error ? onClose() : control("end").then(onClose)
            }
            className="grid size-11 shrink-0 place-items-center rounded-full bg-soft transition-colors hover:bg-soft-line/70"
            aria-label="Close live browser"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="relative min-h-0 flex-1 overflow-auto bg-soft">
          <div
            ref={screen}
            tabIndex={0}
            className={`relative mx-auto aspect-[1280/860] w-full max-w-[1280px] outline-none ${yours ? "cursor-pointer shadow-[inset_0_0_0_3px_var(--signal)]" : "cursor-default"}`}
            onClick={(e) => {
              screen.current?.focus();
              if (yours) send({ kind: "click", data: at(e) });
            }}
            onWheel={(e) =>
              yours &&
              send({ kind: "scroll", data: { dy: Math.round(e.deltaY) } })
            }
            onKeyDown={(e) => {
              if (!yours) return;
              if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
                typed.current += e.key;
                e.preventDefault();
              } else if (KEYS.has(e.key)) {
                if (typed.current) {
                  queue.current.push({
                    kind: "type",
                    data: { text: typed.current },
                  });
                  typed.current = "";
                }
                send({ kind: "key", data: { key: e.key } });
                e.preventDefault();
              }
            }}
            onPaste={(e) => {
              if (!yours) return;
              typed.current += e.clipboardData.getData("text").slice(0, 400);
              e.preventDefault();
            }}
          >
            {frame ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`data:image/jpeg;base64,${frame}`}
                alt={`The ${school} application form`}
                className="absolute inset-0 size-full select-none object-contain"
                draggable={false}
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center text-[16px] text-muted">
                {error ? (
                  error
                ) : ended ? (
                  <span className="max-w-md px-6 text-center">{live?.prompt}</span>
                ) : (
                  <span className="flex items-center gap-2.5">
                    <LoaderCircle className="size-5 animate-spin" aria-hidden /> Opening {school}&apos;s site
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 px-5 py-4 max-sm:pb-[calc(16px+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:gap-6 sm:px-7 sm:py-5">
          <p className="min-w-0 flex-1 text-[15.5px] leading-[1.4] text-muted">
            {yours
              ? "Click and type in the picture, as you would on the school's site. What you type goes to the form and isn't kept. Never type card details here: pay in your own browser."
              : "Watch, or take over for a step only you can do. Your agents never solve bot checks or enter card details."}
            {live?.url ? (
              <span className="mt-0.5 block truncate text-[14px]">{live.url}</span>
            ) : null}
          </p>
          {!ended && !error && live && live.status !== "starting" ? (
            yours ? (
              <Button size="lg" onClick={() => control("continue")}>
                Hand it back
              </Button>
            ) : (
              <Button size="lg" onClick={() => control("take")}>
                <Hand className="size-5" aria-hidden /> Take over
              </Button>
            )
          ) : null}
          {ended || error ? (
            <>
              {ended && live?.url && /card details/.test(live.prompt ?? "") ? (
                <Button onClick={() => window.open(live.url!, "_blank", "noopener")}>
                  Open the school&apos;s site to pay
                </Button>
              ) : null}
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
