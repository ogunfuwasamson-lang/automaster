import "server-only";
import type { Job } from "@/lib/queue";
import { setRunner } from "@/lib/runner-state";
import { isShowAccount, SHOW_NOTE } from "@/lib/show-account";
import { system } from "./system";
import { intake } from "./intake";
import { curator } from "./curator";
import { recon } from "./recon";
import { writer } from "./writer";
import { closer } from "./closer";
import { runner } from "./runner";
import { learning } from "./learning";
import { library } from "./library";
import { admission } from "./admission";
import { advisor } from "./advisor";
import { whatsapp } from "./whatsapp";
// after an admission (founder, 4 dec 2026): the move, sponsors, the visa, travel, the city, mock interviews
import { planner } from "./planner";
import { staleDigest } from "@/lib/mail-batch";
import { sponsor } from "./sponsor";
import { visa } from "./visa";
import { travel } from "./travel";
import { city } from "./city";
import { practice } from "./practice";
// the funding catalog's quarterly recheck (founder, 4 dec 2026)
import { funding } from "./funding";

export type Handler = (job: Job) => Promise<Record<string, unknown> | void>;

// what opens a school's own site: for everyone but the account the stores' reviewers sign in with (lib/show-account)
const onSites = (all: Record<string, Handler>): Record<string, Handler> =>
  Object.fromEntries(
    Object.entries(all).map(([name, run]) => [
      name,
      async (job: Job) => {
        if (!(await isShowAccount(job.user_id))) return run(job);
        const { applicationId } = job.payload as { applicationId?: string };
        if (applicationId) await setRunner(applicationId, { runner_status: "needs_you", runner_note: SHOW_NOTE });
        return { skipped: "a test account: nothing is sent to a real school" };
      },
    ]),
  );

// "<agent>.<task>" -> handler. each phase adds its agents here.
export const HANDLERS: Record<string, Handler> = {
  ...system,
  ...intake,
  ...curator,
  ...recon,
  ...writer,
  ...closer,
  ...onSites(runner),
  ...learning,
  ...library,
  ...admission,
  ...advisor,
  ...whatsapp,
  ...planner,
  // the same daily pass, on the mail queue: its reminders (a reply due tomorrow, a visa step that's late) need no AI,
  // and used to stop with it (audit, 22 dec 2026)
  "mail.move_daily": async (job) => (staleDigest(job.created_at) ? { skipped: "too late: the next day's pass covers it" } : planner["planner.daily"](job)),
  ...sponsor,
  ...visa,
  ...travel,
  ...city,
  ...practice,
  ...funding,
};
