// what the applicant can set on the autonomy dial, in their words. pure: shared by the api and the ui.
import type { GrantMode } from "@/lib/policy";

export const USER_SETTABLE: Record<string, GrantMode[]> = {
  research: ["auto", "deny"],
  draft: ["auto", "approve"],
  prefill: ["auto", "approve"],
  "school.add_drop": ["auto", "approve"],
  "email.follow_up": ["auto_undo", "approve", "deny"],
  "email.new_contact": ["auto_undo", "approve", "deny"],
  submit: ["auto", "approve"],
  "spend.app_fee": ["auto", "approve"],
};

export const CAPABILITY_LABEL: Record<string, { name: string; help: string }> = {
  research: { name: "Research schools and funding", help: "Searching the web for programmes, deadlines, scholarships" },
  draft: { name: "Draft essays and emails", help: "You always review essays before anything is submitted" },
  prefill: { name: "Fill application forms", help: "Agents fill application forms from your profile" },
  "school.add_drop": { name: "Add or drop schools", help: "Keep the shortlist current as research comes in" },
  "email.follow_up": { name: "Follow-up emails", help: "Polite nudges on threads already started" },
  "email.new_contact": { name: "First emails to schools", help: "Fee waivers, funding requests, supervisor intros" },
  submit: { name: "Submit applications", help: "Only ever after you sign the packet" },
  "spend.app_fee": { name: "Pay application fees", help: "Only within the limit you set below" },
  state_fact: { name: "New claims about you", help: "Always you" },
  sign: { name: "Sign or certify anything", help: "Always you. Signing the packet is your signature" },
  "spend.deposit": { name: "Enrollment deposits", help: "Always you" },
  "decide.offer": { name: "Accept or decline an offer", help: "Always you. Agents compare the offers and draft the emails" },
  "email.personal": { name: "Emails to people you know", help: "Always you: your manager, employer or a former boss. You read every draft first" },
  "travel.book": { name: "Book flights and stays", help: "Always you. Agents find and compare; you choose and pay the provider" },
};

export const MODE_LABEL: Record<GrantMode, string> = {
  auto: "On its own",
  auto_undo: "On its own, with undo",
  approve: "Ask me first",
  deny: "Never",
};

// the same settings on a phone (lib/app/you): one row each, with its menu at the end, so a few words
export const PHONE_LABEL: Record<string, { name: string; help: string }> = {
  research: { name: "Research schools", help: "And funding, every night" },
  draft: { name: "Draft essays and emails", help: "You read every essay" },
  prefill: { name: "Fill in forms", help: "From your profile" },
  "school.add_drop": { name: "Add or drop schools", help: "As new facts come in" },
  "email.follow_up": { name: "Follow up by email", help: "With schools you've written to" },
  "email.new_contact": { name: "Write to schools first", help: "Fee waivers, funding, supervisors" },
  submit: { name: "Send applications", help: "Only after you sign" },
  "spend.app_fee": { name: "Pay application fees", help: "Within the limit below" },
};
export const PHONE_MODE: Record<GrantMode, string> = { auto: "On their own", auto_undo: "With undo", approve: "Ask me first", deny: "Never" };
