"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, MailSearch } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { ATTESTATION } from "@/lib/attest";
import { Button, ButtonLink } from "@/components/ui/button";
import { UploadButtons } from "@/components/docs/upload-button";
import { Field, Input, Select } from "@/components/ui/field";
import { h2Class, Panel } from "@/components/ui/page";
import { bigOf } from "@/lib/look-art";
import { BasicsStep } from "./basics-step";

type Admission = { verified: boolean; source: string | null; mail: boolean; busy: boolean };

// the applicant's own steps: sign the packet, confirm a self-submission, record what the school decided, and back
// an admission with the school's email or the letter
export function Milestones({
  id,
  userId,
  school,
  status,
  essaysTotal,
  essaysApproved,
  admission,
  closed = false,
  basics,
  noEssays = null,
  page = null,
}: {
  id: string;
  userId: string;
  school: string;
  status: string;
  essaysTotal: number;
  essaysApproved: number;
  admission?: Admission | null;
  closed?: boolean; // its round has closed: decided on the card above, before signing
  basics?: { ask: string[]; start: Record<string, string> } | null; // details every form asks for, not on file yet
  noEssays?: "none" | "unsure" | null; // the school asks for nothing to be written, or its pages didn't say (lib/no-essays)
  page?: string | null; // the programme's page on the school's site
}) {
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState("admitted");
  const [aid, setAid] = useState("");
  const [note, setNote] = useState("");
  const [acceptBy, setAcceptBy] = useState("");
  const [attest, setAttest] = useState(false);
  const [looked, setLooked] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const router = useRouter();

  async function act(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    const res = await fetch(`/api/applications/${id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't save that");
    else toast.success(ok);
    setBusy(false);
    router.refresh();
  }

  const title = (text: string) => <h2 className="font-serif text-[27px] leading-[1.08] md:text-[32px]">{text}</h2>;
  const quiet = "text-[15px] font-medium text-muted underline underline-offset-4 hover:text-foreground";

  if (status === "preparing" || status === "ready_for_review") {
    const left = essaysTotal - essaysApproved;
    const ready = left === 0 && (essaysTotal > 0 || !!noEssays);
    if (!ready)
      return essaysTotal ? (
        <p id="sign" className="scroll-mt-24 rounded-[22px] bg-soft px-5 py-4 text-[16px] leading-[1.45]">
          <span className="font-semibold">
            {left === 1 ? "One essay left to approve." : `${left} essays left to approve.`}
          </span>{" "}
          <span className="text-muted">Then you sign here, once. Your agents find the school&apos;s form, make your account, fill it in and send it.</span>
        </p>
      ) : null;
    const told =
      noEssays === "none"
        ? "This school asks for no essays. Once you sign, your agents find its form, make your account and fill it in."
        : noEssays
          ? "Your agents found nothing to write for this school, but its pages didn't say so clearly. Look at its application page before you sign."
          : "Once you sign, your agents find the school's form, make your account, fill it in and send it.";
    const tick = "mt-1 size-5 shrink-0 accent-[var(--color-foreground)]";
    return (
      <section id="sign" aria-labelledby="sign-h" className="relative -mx-5 scroll-mt-24 overflow-hidden bg-[var(--sky)] px-5 py-7 text-[color:var(--on-sky)] md:mx-0 md:rounded-[30px] md:p-8">
        <h2 id="sign-h" className="max-w-[16ch] font-serif text-[32px] leading-[1.04] md:text-[42px]">
          Sign your {school} application
        </h2>
        <p className="mt-2.5 max-w-[52ch] text-[16.5px] leading-[1.4]">{told}</p>
        <div className="mt-5 space-y-5 rounded-[24px] bg-background p-5 text-foreground md:p-6">
          {basics && (
            <div className="border-b border-line pb-6">
              <BasicsStep ask={basics.ask} start={basics.start} />
            </div>
          )}
          {noEssays === "unsure" && (
            <label className="flex cursor-pointer items-start gap-3.5 text-[16px] leading-[1.5]">
              <input type="checkbox" checked={looked} onChange={(e) => setLooked(e.target.checked)} className={tick} />
              <span>
                I&apos;ve looked at{" "}
                {page ? (
                  <a href={page} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">
                    the school&apos;s page
                  </a>
                ) : (
                  "the school's page"
                )}
                , and it asks for no essay or letter. If it does ask for one, tell Ivyward AI before you sign.
              </span>
            </label>
          )}
          <label className="flex cursor-pointer items-start gap-3.5 text-[16px] leading-[1.5]">
            <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} className={tick} />
            <span>{ATTESTATION}</span>
          </label>
          <div className="flex items-end justify-between gap-4 border-t border-line pt-4">
            <p className="max-w-[44ch] text-[15px] leading-[1.4] text-muted">
              Schools have different rules about AI. Look on the school&apos;s admissions page, or read{" "}
              <Link href="/guides/is-it-allowed-to-use-ai-for-university-applications" target="_blank" className="font-semibold text-foreground underline underline-offset-4">
                what schools allow
              </Link>
              .
            </p>
            <img src={bigOf("seal")} alt="" className="-mb-1 h-[74px] w-auto shrink-0 md:h-[92px]" />
          </div>
        </div>
        <button
          type="button"
          disabled={busy || !attest || (noEssays === "unsure" && !looked) || closed || !!basics}
          onClick={() => act({ action: "approve_packet", attest: true, ...(noEssays === "unsure" ? { noEssay: true } : {}) }, "Signed. Your agents are sending it.")}
          className="mt-5 inline-flex min-h-[54px] w-full items-center justify-center rounded-full bg-white px-8 text-[17.5px] font-[650] text-[#14111c] transition-opacity hover:opacity-90 disabled:opacity-55 md:w-auto"
        >
          {busy ? "Signing…" : "Sign, and send it for me"}
        </button>
        {(basics || !attest) && <p className="mt-2.5 text-[15px]">{basics ? "Save your details first, then sign." : "Tick the box to sign."}</p>}
      </section>
    );
  }

  if (status === "packet_approved") {
    return (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15.5px] text-muted">
        Sent it yourself?{" "}
        <button type="button" className={quiet} disabled={busy} onClick={() => act({ action: "mark_submitted" }, "Marked as sent")}>
          Tell your agents, and they stop
        </button>
      </p>
    );
  }

  if (["submitted", "under_review", "interview", "waitlisted"].includes(status)) {
    return (
      <Panel className="space-y-4 p-5 md:p-6">
        <div>
          <h2 className={h2Class}>Heard back?</h2>
          <p className="mt-1 max-w-[60ch] text-[15.5px] leading-[1.45] text-muted">Your agents record most answers from your email. If one came another way, add it here. They confirm a yes from the school&apos;s email or your letter, then start on funding and your visa.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What they said">
            <Select value={decision} onChange={(e) => setDecision(e.target.value)}>
              <option value="admitted">Yes, a place</option>
              <option value="interview">They want to interview me</option>
              <option value="waitlisted">I&apos;m on the waiting list</option>
              <option value="rejected">No</option>
            </Select>
          </Field>
          {decision === "admitted" && (
            <>
              <Field label="Aid offered per year, US dollars" hint="0 if none">
                <Input inputMode="decimal" value={aid} onChange={(e) => setAid(e.target.value.replace(/[^0-9.]/g, ""))} />
              </Field>
              <Field label="What the aid is" hint="A scholarship's name, an assistantship, and so on">
                <Input value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <Field label="Reply by">
                <Input type="date" value={acceptBy} onChange={(e) => setAcceptBy(e.target.value)} />
              </Field>
            </>
          )}
        </div>
        <Button
          size="lg"
          disabled={busy}
          onClick={() =>
            act(
              { action: "record_decision", decision, ...(decision === "admitted" ? { aid_amount_usd: aid ? Number(aid) : 0, aid_note: note || undefined, accept_by: acceptBy || undefined } : {}) },
              "Saved",
            )
          }
        >
          {busy ? "Saving…" : "Save their answer"}
        </Button>
      </Panel>
    );
  }

  if (status === "admitted" && admission && !admission.verified) {
    return (
      <Panel id="admission" tone="signal" className="scroll-mt-24 space-y-4 p-5 md:p-6">
        {title("Confirm your admission")}
        {admission.busy ? (
          <p className="flex items-center gap-2.5 text-[16px]">
            <LoaderCircle className="size-[18px] animate-spin" aria-hidden />
            Your agents are checking it now. This page updates when they&apos;re done.
          </p>
        ) : (
          <p className="max-w-[60ch] text-[16px] leading-[1.45]">
            {admission.mail
              ? "Your agents didn't find the school's admission email in your inbox. Add the admission letter and they'll confirm it."
              : "Connect your email so your agents can find the school's admission email, or add the admission letter."}{" "}
            Then they start on funding and scholarships, and your visa.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <UploadButtons userId={userId} kind="admission_letter" applicationId={id} label="Add the letter" done="Added. Your agents are reading your letter." />
          {admission.mail ? (
            <Button variant="secondary" disabled={busy || admission.busy} onClick={() => act({ action: "check_admission" }, "Searching your inbox")}>
              <MailSearch className="size-4" aria-hidden />
              Search my email again
            </Button>
          ) : (
            <ButtonLink href={`/api/mail/connect?next=/applications/${id}`} variant="secondary">
              Connect your email
            </ButtonLink>
          )}
        </div>
        <p className="text-[15px] text-muted">
          {undoing ? (
            <>
              Take this back? The application goes back to sent.{" "}
              <button type="button" className={quiet} disabled={busy} onClick={() => act({ action: "undo_admission" }, "Back to sent")}>
                Yes, take it back
              </button>{" "}
              <button type="button" className={quiet} onClick={() => setUndoing(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button type="button" className={quiet} onClick={() => setUndoing(true)}>
              I marked this by mistake
            </button>
          )}
        </p>
      </Panel>
    );
  }

  if (status === "admitted") {
    return (
      <Panel tone="go" className="space-y-4 p-5 md:p-6">
        {title("Will you take this offer?")}
        <p className="max-w-[60ch] text-[16px] leading-[1.45]">
          {admission?.verified ? `Your place is confirmed from ${admission.source === "letter" ? "your admission letter" : "the school's email"}. ` : ""}
          Your agents are working on funding for this school. Accept the offer you choose, and they plan your move: the visa, travel and your first weeks.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {confirming ? (
            <>
              <Button disabled={busy} onClick={() => act({ action: "accept_offer" }, "Accepted. Your agents are planning your move.")}>
                Yes, I&apos;m accepting this offer
              </Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Not yet
              </Button>
              <span className="basis-full text-[15px] text-muted">This records your choice in Ivyward. Accept on the school&apos;s own site too, and pay any deposit there.</span>
            </>
          ) : (
            <>
              <Button onClick={() => setConfirming(true)}>Accept this offer</Button>
              <ButtonLink href="/move#offers" variant="secondary">
                Compare my offers
              </ButtonLink>
              <button type="button" className={`${quiet} ml-2`} disabled={busy} onClick={() => act({ action: "decline_offer" }, "Declined. Your agents drafted a polite email for you to send.")}>
                Decline it
              </button>
            </>
          )}
        </div>
      </Panel>
    );
  }
  if (status === "accepted" || status === "declined") {
    return (
      <Panel tone={status === "accepted" ? "go" : "plain"} className="space-y-4 p-5 md:p-6">
        {title(status === "accepted" ? "You accepted this offer" : "You declined this offer")}
        <p className="max-w-[60ch] text-[16px] leading-[1.45]">
          {status === "accepted" ? "Your agents are planning your move: funding, the visa, travel and your first weeks there." : "Your agents drafted a polite email for you to send, so your place can go to someone else."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {status === "accepted" && <ButtonLink href="/move">See your plan</ButtonLink>}
          <button type="button" className={quiet} disabled={busy} onClick={() => act({ action: "undo_offer" }, "Taken back. The offer is open again.")}>
            Take it back
          </button>
        </div>
      </Panel>
    );
  }
  return null;
}
