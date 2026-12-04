"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CarFront, Check, ExternalLink, Plane, BedDouble, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { TripBooking, TripOption } from "@/lib/move-types";

// travel on the Move page: where they fly from and when they land, the options the agents found, and booking the
// way they choose each time (founder, 4 dec 2026): (a) on the provider's own site, or (b) a payment link from Jinko,
// paid on Jinko's page with their own card. card details never reach Ivyward; a passport number given for (b) goes
// to the provider in that request and is never stored

type Settings = { home: string | null; dest: string | null; arriveBy: string | null; mode: "links" | "pay_link" | null };
type Traveller = { name: string; dob: string; email: string; phone: string; nationality: string; passport_expiry: string; gender: string };

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/move", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Couldn't save that");
  return json;
}
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : "");
const money = (n: number | null, c: string | null) => (n == null ? "" : `${c ?? "USD"} ${Math.round(n).toLocaleString("en-US")}`);

export function Travel({
  settings,
  flights,
  stays,
  cars,
  booking,
  watch,
  live,
  traveller,
  pickup,
  housing,
  carCountry,
}: {
  settings: Settings;
  flights: TripOption[];
  stays: TripOption[];
  cars: TripOption[];
  booking: TripBooking | null;
  watch: { day: string; low: number; currency: string }[];
  live: boolean;
  traveller: Traveller;
  pickup: { kind: "offered" | "none" | null; note: string | null; url: string | null };
  housing: { deadline: string | null; url: string | null };
  carCountry: boolean;
}) {
  const router = useRouter();
  const [s, setS] = useState({ home: settings.home ?? "", dest: settings.dest ?? "", arriveBy: settings.arriveBy ?? "" });
  const [mode, setMode] = useState(settings.mode);
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [t, setT] = useState({ ...traveller, passport: "", consent: false });
  const priced = (xs: TripOption[]) => xs.filter((o) => o.source !== "links");
  const links = (xs: TripOption[]) => xs.filter((o) => o.source === "links");
  const payable = (o: TripOption) => !!o.offer_ref && o.source === "monid:jinko";

  async function run(key: string, body: Record<string, unknown>, ok: string) {
    setBusy(key);
    try {
      await post(body);
      toast.success(ok);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save that");
    }
    setBusy(null);
  }

  const low = watch.at(-1);
  const earlier = watch.length > 1 ? Math.min(...watch.slice(0, -1).map((w) => w.low)) : null; // the low of the days before the last check
  const lowWhen = low ? (low.day === new Date().toISOString().slice(0, 10) ? "today" : `on ${new Date(`${low.day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`) : "";

  const list = (xs: TripOption[], Icon: typeof Plane, empty: string) => (
    <div className="space-y-2">
      {priced(xs).length ? (
        <ul className="divide-y divide-dashed divide-line rounded-2xl border border-line">
          {priced(xs).map((o) => (
            <li key={o.id} className="flex flex-wrap items-start gap-3 p-3.5">
              <Icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">{o.title}</span>
                <span className="block text-[12.5px] text-muted">{[o.detail, o.starts_at && o.kind === "flight" ? `departs ${when(o.starts_at)}` : ""].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-serif text-[18px] tabular">{money(o.price, o.currency)}</span>
                {o.chosen_at && <span className="text-[12px] font-medium text-go">You booked this</span>}
              </span>
              <span className="flex basis-full flex-wrap items-center gap-2 pl-7">
                {o.url && (
                  <a href={o.url} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border border-line px-3 text-[13px] font-medium hover:bg-neutral-50 dark:hover:bg-neutral-900">
                    Book on the site <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
                {payable(o) && live && (
                  <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-line px-3 text-[13px]">
                    <input type="checkbox" checked={picked.includes(o.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, o.id] : p.filter((x) => x !== o.id)))} className="size-3.5" />
                    Payment link for this
                  </label>
                )}
                {!o.chosen_at && (
                  <Button size="sm" variant="ghost" disabled={busy === o.id} onClick={() => run(o.id, { action: "booked", optionId: o.id }, "Ticked off your plan")}>
                    <Check className="size-3.5" aria-hidden /> I booked this
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-muted">{empty}</p>
      )}
      {links(xs).length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted">{priced(xs).length ? "Or search yourself:" : "Search with your trip filled in:"}</span>
          {links(xs).map((o) => (
            <a key={o.id} href={o.url ?? "#"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 font-medium hover:bg-neutral-50 dark:hover:bg-neutral-900">
              {o.title.replace(/^Search on /, "")} <ExternalLink className="size-3" aria-hidden />
            </a>
          ))}
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {!live && <p className="rounded-2xl border border-line bg-background p-3.5 text-[13.5px] text-muted">Live fares are being switched on. Until then your agents fill in your trip on the big booking sites, so one tap shows today&apos;s prices.</p>}

      <form
        className="grid grid-cols-1 gap-3 sm:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          run("settings", { action: "settings", ...(s.home ? { home_airport: s.home } : {}), ...(s.dest ? { dest_airport: s.dest } : {}), arrive_by: s.arriveBy || null }, "Saved. Your agents are searching again.");
        }}
      >
        <Field label="Flying from" hint="Airport code, like LOS">
          <Input value={s.home} maxLength={3} onChange={(e) => setS({ ...s, home: e.target.value.toUpperCase() })} placeholder="LOS" />
        </Field>
        <Field label="Landing at" hint="Like YYZ">
          <Input value={s.dest} maxLength={3} onChange={(e) => setS({ ...s, dest: e.target.value.toUpperCase() })} placeholder="YYZ" />
        </Field>
        <Field label="Land by">
          <Input type="date" value={s.arriveBy} onChange={(e) => setS({ ...s, arriveBy: e.target.value })} />
        </Field>
        <div className="flex items-end">
          <Button className="w-full" disabled={busy === "settings"}>
            {busy === "settings" ? "Saving…" : "Save and search"}
          </Button>
        </div>
      </form>

      <fieldset className="rounded-2xl border border-line p-4">
        <legend className="px-1 text-[13px] font-semibold">How do you want to book?</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              ["links", "I'll book myself", "Book on the airline's or booking site's own page from the links your agents found. You pay them directly."],
              ["pay_link", "Send me a payment link", "Your agents hold the trip at Jinko, a travel provider, and you pay on Jinko's own page with your card. Your name, date of birth and contact details go to Jinko for the booking."],
            ] as const
          ).map(([k, title, body]) => (
            <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-[13px] leading-relaxed ${mode === k ? "border-foreground" : "border-line"}`}>
              <input type="radio" name="mode" checked={mode === k} onChange={() => { setMode(k); run("mode", { action: "settings", booking_mode: k }, "Saved"); }} className="mt-0.5" />
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="text-muted">{body}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-muted">You can choose differently for each booking. Ivyward never sees your card.</p>
      </fieldset>

      <div className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 className="font-semibold">Flights</h3>
          {low && <p className="text-[12.5px] text-muted">Lowest {lowWhen} {money(low.low, low.currency)}{earlier != null ? (low.low <= earlier ? ", the lowest this week" : ` · ${money(earlier, low.currency)} earlier this week`) : ""} · checked daily</p>}
        </div>
        {list(flights, Plane, settings.home ? "Your agents are searching. Fares appear here and you hear when one drops." : "Add where you're flying from and your agents start searching.")}
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">First nights near campus</h3>
        {list(stays, BedDouble, "Places near your school for your first nights appear here.")}
        {housing.deadline && (
          <p className="text-[13px]">
            School housing applications close <span className="font-semibold">{new Date(`${housing.deadline}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}</span>.{" "}
            {housing.url && (
              <a href={housing.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Apply for housing
              </a>
            )}
          </p>
        )}
        {pickup.kind && (
          <p className="text-[13px]">
            {pickup.kind === "offered" ? "Your school meets new students at the airport. " : "Your school doesn't run an airport pickup. "}
            {pickup.note}{" "}
            {pickup.url && (
              <a href={pickup.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Details
              </a>
            )}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">A car</h3>
          <Button size="sm" variant="secondary" disabled={busy === "car"} onClick={() => run("car", { action: "search", kinds: ["car"] }, "Searching for rental cars")}>
            <RefreshCw className="size-3.5" aria-hidden /> Compare rentals
          </Button>
        </div>
        <p className="text-[12.5px] text-muted">{carCountry ? "Outside the big cities a car can help. " : "Most students there get around without one. "}Rental firms often charge drivers under 25 extra and ask for a licence valid in that country.</p>
        {cars.length > 0 && list(cars, CarFront, "")}
      </div>

      {booking && (
        <div className={`rounded-2xl border p-4 text-[13.5px] ${booking.status === "awaiting_payment" ? "border-signal/40" : booking.status === "failed" ? "border-stop/30" : "border-go/30"}`}>
          {booking.status === "building" && <p>Your agents are holding the trip at Jinko. The payment link arrives here and by email in a minute or two.</p>}
          {booking.status === "awaiting_payment" && (
            <p className="flex flex-wrap items-center gap-3">
              <span>Your trip is held{booking.price ? ` at ${money(booking.price, booking.currency)}` : ""}. Pay on Jinko&apos;s page to book it.</span>
              {booking.pay_url && (
                <a href={booking.pay_url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-signal px-4 font-medium text-white">
                  Pay on Jinko <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </p>
          )}
          {(booking.status === "paid" || booking.status === "booked") && <p className="text-go">Booked. {booking.note}</p>}
          {booking.status === "failed" && <p>We couldn&apos;t make a payment link: {booking.note} You can still book it yourself from the links above.</p>}
        </div>
      )}

      {picked.length > 0 && (
        <form
          className="space-y-3 rounded-2xl border border-foreground/20 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const { consent, ...rest } = t;
            run("book", { action: "book", optionIds: picked, consent: consent || undefined, travellers: Object.fromEntries(Object.entries(rest).filter(([, v]) => v)) }, "Holding your trip. The payment link arrives in a minute or two.");
            setPicked([]);
          }}
        >
          <p className="font-semibold">Payment link for {picked.length} option{picked.length === 1 ? "" : "s"}: the traveller</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Full name, exactly as on your passport">
              <Input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} required />
            </Field>
            <Field label="Date of birth">
              <Input type="date" value={t.dob} onChange={(e) => setT({ ...t, dob: e.target.value })} required />
            </Field>
            <Field label="Email">
              <Input type="email" value={t.email} onChange={(e) => setT({ ...t, email: e.target.value })} required />
            </Field>
            <Field label="Phone">
              <Input value={t.phone} onChange={(e) => setT({ ...t, phone: e.target.value })} />
            </Field>
            <Field label="Nationality">
              <Input value={t.nationality} onChange={(e) => setT({ ...t, nationality: e.target.value })} />
            </Field>
            <Field label="Passport number" hint="Only if the airline asks. Sent to Jinko for this booking and never saved by Ivyward">
              <Input value={t.passport} onChange={(e) => setT({ ...t, passport: e.target.value })} autoComplete="off" />
            </Field>
          </div>
          <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-relaxed">
            <input type="checkbox" checked={t.consent} onChange={(e) => setT({ ...t, consent: e.target.checked })} className="mt-0.5 size-4" />
            <span>Send these details to Jinko (through Monid, Ivyward&apos;s travel data service) to hold this trip. I&apos;ll pay Jinko directly on its own page.</span>
          </label>
          <Button disabled={busy === "book" || !t.consent}>{busy === "book" ? "Holding it…" : "Get my payment link"}</Button>
        </form>
      )}
    </div>
  );
}
