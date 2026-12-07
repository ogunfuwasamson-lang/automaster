// personal details out of text that leaves the server (the operator's alert emails, review S7, dec 2026): email
// addresses, phone numbers, IP addresses, and the values of secret-looking query parameters and bearer tokens. The
// full text stays in the server's own logs. Pure, so it's tested.

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi;
const SECRET_PARAM = /([?&](?:token|key|code|secret|password|pass|sig|signature|access_token|refresh_token|apikey|api_key)=)[^&\s"'<>]+/gi;
const BEARER = /\b(bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
// a phone number: 9 to 15 digits with a leading + or with spaces, dots, dashes or brackets between the groups. A
// plain run of digits (an id, a timestamp) or a date isn't one
const PHONE = /(?<![\w+])(\+\(?\d[\d\s().-]{6,20}\d|\(?\d{2,4}\)?[\s.-]\d[\d\s.-]{5,16}\d)(?![\w])/g;

export function redact(text: string): string {
  return text
    .replace(EMAIL, "[email]")
    .replace(SECRET_PARAM, "$1[hidden]")
    .replace(BEARER, "$1[hidden]")
    .replace(IPV4, "[ip]")
    .replace(PHONE, (m) => {
      const digits = m.replace(/\D/g, "").length;
      if (digits < 9 || digits > 15) return m;
      if (/^\d{4}[-./]\d{1,2}[-./]\d{1,2}/.test(m.trim())) return m; // a date
      return "[phone]";
    });
}
