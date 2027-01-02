"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { motion } from "motion/react";
import { browserClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Mark } from "@/components/wordmark";
import { bigOf, PLACES } from "@/lib/look-art";
import { emailTypo } from "@/lib/email-typo";
import { GoogleButton } from "@/components/google-button";
import { takeStartEmail } from "@/lib/start-email";
import { Turnstile, TURNSTILE_KEY, type CheckState } from "@/components/turnstile";

function LoginForm() {
  const params = useSearchParams();
  const signup = params.get("mode") === "signup";
  const next = params.get("next") ?? "";
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const token = useRef<string | null>(null);
  const check = useRef<CheckState>("loading");
  const [visibleCheck, setVisibleCheck] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const honey = useRef<HTMLInputElement>(null); // a field people never see; bots that fill every field fill it
  const onToken = (t: string | null) => {
    token.current = t;
  };
  const [err, setErr] = useState(params.get("error") === "link" ? "That sign-in link was already used or has expired. Enter your email for a fresh one." : "");

  // the address they typed on the homepage, so nobody types it twice
  useEffect(() => {
    try {
      const typed = takeStartEmail(sessionStorage);
      if (typed) setEmail(typed);
    } catch {}
  }, []);

  // "Continue with Google" appears only when Google sign-in is switched on for this project
  const [google, setGoogle] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setGoogle(!!j?.external?.google))
      .catch(() => {});
  }, []);
  // where to go after sign-in, and whose creator link brought them here (lib/creators): the sign-in email often opens
  // in another browser (TikTok's or Instagram's in-app one asked for it, the mail app opens Chrome), where the
  // link's cookie isn't, so the link carries it
  const backTo = () => {
    const q = new URLSearchParams();
    if (next.startsWith("/") && !next.startsWith("//")) q.set("next", next);
    const jar = Object.fromEntries(document.cookie.split("; ").map((c) => c.split("=")));
    if (/^[a-z0-9-]{3,24}$/.test(jar.iv_creator ?? "")) q.set("c", jar.iv_creator);
    if (/^[\w-]{8,40}$/.test(jar.iv_vid ?? "")) q.set("v", jar.iv_vid);
    const s = q.toString();
    return s ? `?${s}` : "";
  };
  async function withGoogle() {
    setLeaving(true);
    setErr("");
    const { error } = await browserClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback${backTo()}` } });
    if (error) {
      setErr("Google sign-in didn't start. Use the email link below instead.");
      setLeaving(false);
    }
  }
  const onGoogleError = useCallback((m: string) => setErr(m), []);
  const meant = emailTypo(email);
  // a mistyped domain (gmil.com): the link would never arrive. stop once and ask; a second tap sends it as typed
  const [typoAsked, setTypoAsked] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (meant && typoAsked !== email) {
      setTypoAsked(email);
      setErr(`Check your email address. Did you mean ${meant}? Tap it below to fix it, or send again to use ${email.trim()}.`);
      return;
    }
    setState("sending");
    setErr("");
    const back = backTo();
    // the bot check usually finishes on its own within a few seconds: give it a moment. In Telegram's and other
    // apps' built-in browsers it often never runs; the server then sends the link within its own limits
    // (api/auth/email-link), so nobody is turned away for a check their browser can't do.
    for (let i = 0; TURNSTILE_KEY && !token.current && check.current === "loading" && i < 50; i++) await new Promise((r) => setTimeout(r, 100));
    const captchaToken = token.current;
    let res: { ok?: boolean; error?: string; code?: string } = {};
    try {
      const r = await fetch("/api/auth/email-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), captchaToken, back, company: honey.current?.value || undefined }),
      });
      res = await r.json().catch(() => ({ error: "Something went wrong. Try again." }));
    } catch {
      res = { error: "No connection. Check your internet, then try again." };
    }
    setAttempt((n) => n + 1);
    if (res.ok) {
      setState("sent");
      return;
    }
    if (res.code === "check") {
      // over the limits for links without the check: show it as a box to click, and say what else works
      setBlocked(!captchaToken);
      setVisibleCheck(true);
    }
    setErr(res.error ?? "Something went wrong. Try again.");
    setState("idle");
  }

  if (state === "sent") {
    return (
      <div role="status">
        <motion.img src={bigOf("envelope")} alt="" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }} className="h-[120px] w-auto" />
        <h1 className="mt-5 font-serif text-[38px] leading-[1.04] lg:text-[46px]">Check your inbox</h1>
        <p className="mt-3 text-[17px] leading-[1.45]">
          We sent a link to <span className="font-semibold [overflow-wrap:anywhere]">{email}</span>. Open it to come in. It works once, for an hour.
        </p>
        <p className="mt-2 text-[16px] leading-[1.45] text-muted">Nothing after a minute? Look in spam, and check the address.</p>
        <Button variant="secondary" size="lg" className="mt-6" onClick={() => setState("idle")}>
          <ArrowLeft className="size-[18px]" aria-hidden /> Use another email
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={send} className="space-y-5">
      <div className="pb-1">
        <h1 className="font-serif text-[40px] leading-[1.04] lg:text-[50px]">{signup ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-2.5 text-[17px] leading-[1.4] text-muted">{signup ? "Free to start, no card needed. And there's no password to remember." : "There's no password to remember. We email you a link."}</p>
      </div>
      {google && (
        <>
          <GoogleButton next={next} onError={onGoogleError} fallback={
            <Button type="button" size="lg" variant="secondary" className="w-full" onClick={withGoogle} disabled={leaving}>
            <svg viewBox="0 0 18 18" className="size-[18px]" aria-hidden>
              <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
              <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
              <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
              <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
            </svg>
            {leaving ? "Opening Google…" : "Continue with Google"}
          </Button>
          } />
          <div className="flex items-center gap-4 text-[15px] text-muted" role="separator">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}
      <Field label="Email" error={err || null}>
        <Input type="email" required autoComplete="email" autoFocus={!google} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
      </Field>
      {meant && (
        <p className="-mt-2 text-[16px]" role="status">
          Did you mean{" "}
          <button type="button" className="font-semibold underline underline-offset-4" onClick={() => setEmail(meant)}>
            {meant}
          </button>
          ?
        </p>
      )}
      <input ref={honey} type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <Turnstile
        key={visibleCheck ? "visible" : "invisible"}
        visible={visibleCheck}
        onToken={onToken}
        onState={(st) => {
          check.current = st;
        }}
        resetKey={attempt}
      />
      {blocked && (
        <p className="text-[16px] leading-[1.45] text-muted">
          Using an app&apos;s own browser?{" "}
          <button
            type="button"
            className="font-semibold text-foreground underline underline-offset-4"
            onClick={() => {
              navigator.clipboard?.writeText(window.location.href).catch(() => {});
            }}
          >
            Copy this page&apos;s link
          </button>{" "}
          and open it in your usual browser.
        </p>
      )}
      <Button type="submit" size="lg" variant="accent" className="w-full" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Email me a link"}
      </Button>
      <p className="text-[16px]">
        {signup ? (
          <>Already have an account? <a href="/login" className="font-semibold underline underline-offset-4">Sign in</a></>
        ) : (
          <>New here? <a href="/login?mode=signup" className="font-semibold underline underline-offset-4">Create an account</a></>
        )}
      </p>
      <p className="text-[15px] leading-[1.45] text-muted">
        By continuing you agree to the <a href="/terms" className="underline underline-offset-2 hover:text-foreground">Terms</a> and <a href="/privacy" className="underline underline-offset-2 hover:text-foreground">Privacy policy</a>.
      </p>
    </form>
  );
}

// the gate at dawn, and the way in. on a phone the picture is the top of the page and the form stands over it
export default function Login() {
  return (
    <div className="app-page min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <div className="relative isolate flex min-h-[372px] flex-col overflow-hidden bg-[#3a2a63] px-5 pb-14 pt-5 text-white md:min-h-[420px] md:px-10 lg:sticky lg:top-0 lg:h-dvh lg:min-h-[640px] lg:p-12">
        <img src={PLACES.dawn} alt="" fetchPriority="high" className="absolute inset-0 -z-10 size-full object-cover object-[50%_11%] lg:object-[50%_15%]" />
        <Link href="/" className="inline-flex items-center gap-2.5 self-start" aria-label="Ivyward home">
          <Mark className="size-7 !text-white" />
          <span className="font-serif text-[24px] tracking-[-0.02em]">Ivyward</span>
        </Link>
        <p className="mt-6 max-w-[15ch] text-balance font-serif text-[34px] leading-[1.06] lg:mt-10 lg:text-[clamp(44px,4.6vw,68px)]">From your first application to your first day in school</p>
      </div>
      <main id="main" tabIndex={-1} className="relative -mt-8 rounded-t-[28px] bg-background px-5 pb-12 pt-8 md:px-10 lg:mt-0 lg:flex lg:items-center lg:rounded-none lg:px-12 lg:py-12">
        <div className="mx-auto w-full max-w-[460px]">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
