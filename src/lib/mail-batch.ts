// the morning digests and Monday emails (review, Capacity). Each person's email is still its own job, queued once a
// day or week under its own key, so nobody can get two. What changed is who runs them: applicants in one time zone
// come due together, and 5,000 at 7 am waited behind each other at about 1,500 jobs an hour, the last more than three
// hours late. Now a mail drain (api/worker/drain?only=mail) takes 100 a call and sends 3 at a time: about 100 a
// minute, a pace email providers accept (Resend's default is 2 a second). pure, so it's tested
export const MAIL_AGENT = "mail";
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
