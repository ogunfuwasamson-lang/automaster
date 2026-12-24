import { OWN_NUMBER, OWN_SECRET } from "@/lib/other-languages";

// fields the agents never type into, whatever the fill sheet says, in any language. kept free of the server's code: the
// chrome extension and the phone apps bundle it
const IN_ENGLISH = /passport|national\s*id|\bnin\b|\bssn\b|social\s*security|tax\s*id|\bbvn\b|password|passcode|\bpin\b|security\s*(question|answer)|card\s*(number|holder)|\bcvv\b|\bcvc\b|expir|iban|account\s*number|routing|signature/i;
export const NEVER_FILL = new RegExp([IN_ENGLISH, OWN_NUMBER, OWN_SECRET].map((r) => r.source).join("|"), "i");
