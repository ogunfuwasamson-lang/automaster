// the email someone typed on the homepage, kept in this browser until the sign-in page picks it up. an address never
// goes in a web address, where logs and other sites could see it
export const START_KEY = "iv_start_email";

export function takeStartEmail(store: Pick<Storage, "getItem" | "removeItem">): string {
  const v = (store.getItem(START_KEY) ?? "").trim();
  store.removeItem(START_KEY);
  return /^\S+@\S+\.\S+$/.test(v) && v.length <= 254 ? v : "";
}
