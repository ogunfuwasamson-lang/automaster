// the buttons under each question the agents ask (table approvals): yes, no, and what to say after a yes. the website's
// list (components/decisions) and the phone apps (lib/app/decide) read the same ones, so a new kind of question can't be
// answerable in one and a bare "Approve" in the other. pure
const WORDS: Record<string, [string, string, string]> = {
  record_decision: ["Record it", "Not right", "Recorded"],
  school_action: ["Done", "Dismiss", "Marked done"],
  // a form from an email (lib/followups askToFill)
  fill_form: ["Yes, fill it in", "No", "Your agents are on it"],
  destination_advice: ["Add them to my search", "Keep my choices", "Added. Your agents are searching there"],
  us_visa_suspension: ["Drop my US applications", "Keep them for now", "Dropped. Your agents carry on with your other schools"],
  // after an admission (0041)
  confirm_acceptance: ["Yes, I accepted", "Not yet", "Your move has started"],
  decline_others: ["Draft the emails", "Not now", "Drafting them: you'll read and send each one"],
  find_more: ["Find more programmes", "Not now", "Searching for programmes that are still open"],
};
export const wordsFor = (kind: string): [string, string, string] => WORDS[kind] ?? ["Approve", "Decline", "Approved"];

// where a question is answered. on the website it's on Home, with the others; the app opens it by itself
export const decideAt = (id: string) => `/dashboard?decide=${id}`;
export const decidesIn = (href: string | null | undefined) => /[?&]decide=([\w-]{1,80})/.exec(href ?? "")?.[1] ?? null;
