// the morning digests and Monday emails (review, Capacity). Each person's email is still its own job, queued once a
// day or week under its own key, so nobody can get two. What changed is who runs them: applicants in one time zone
// come due together, and 5,000 at 7 am waited behind each other at about 1,500 jobs an hour, the last more than three
// hours late. Now a mail drain (api/worker/drain?only=mail) takes 100 a call and sends 3 at a time: about 100 a
// minute, a pace email providers accept (Resend's default is 2 a second). pure, so it's tested
//
// "mail" is only for messages no model writes (the digest, reminders), because it keeps going while AI is paused. The
// Monday report is written by a model, so it has a queue of its own and waits with the rest of the AI work. Until
// 22 dec 2026 both shared "mail", and the worker stopped before it on every pause: nobody got a digest for days
export const MAIL_AGENT = "mail";
export const REPORT_AGENT = "report";
export const MAIL_BATCH = 100;
export const MAIL_PARALLEL = 3;

// the worker starts a mail drain when some are due and fewer than a batch are already being sent
export const mailDrainNeeded = (due: number, running: number) => due > 0 && running < MAIL_BATCH;

// fn over every item, at most `size` at once, each lane taking the next item as it finishes; results in item order
export async function pooled<T, R>(items: readonly T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(size, items.length)) }, lane));
  return out;
}

// a digest is for its own morning: one that waited out a long stop is dropped, the next morning's covers it
export const DIGEST_STALE_MS = 12 * 3600_000;
export const staleDigest = (createdAt: string | null | undefined, now = Date.now()) => !!createdAt && now - Date.parse(createdAt) > DIGEST_STALE_MS;
// and a Monday report is for the start of its week: after three days the next Monday's says it better
export const REPORT_STALE_MS = 3 * 24 * 3600_000;
export const staleReport = (createdAt: string | null | undefined, now = Date.now()) => !!createdAt && now - Date.parse(createdAt) > REPORT_STALE_MS;
