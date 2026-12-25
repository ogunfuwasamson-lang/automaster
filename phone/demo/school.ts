// a made-up university's application site, start to finish. every awkward thing here was met on a real school's site: an
// apply link that opens a new tab, a password with odd rules, an emailed code, a page inside a frame, an upload behind a
// styled button, a web component, a date in three lists, a question nobody's profile answers, a bot check, a card page
// and a last review. two uses: the phone engine is tested against it (tests/phone-portal.ts puts it on a real address),
// and it's the practice form inside the apps (phone/demo/main.ts), so a new student, or a store reviewer, can watch the
// agents fill in a whole form with nobody's details and nothing sent anywhere. kept free of node and of the browser

export interface Req {
  method: string;
  path: string; // with its query
  type: string; // content-type
  body: string; // one character a byte (latin1), so an uploaded file survives
}
export interface Res {
  status: number;
  type: string;
  body: string;
  location?: string;
}
export interface School {
  answers: Record<string, string>;
  files: string[];
  submitted: boolean;
  submits: { trusted: boolean }[];
  code: string;
  handle(r: Req): Res;
}

const STYLE = `*{box-sizing:border-box}body{margin:0;background:#fff;color:#222;font:16px/1.45 Arial,Helvetica,sans-serif}
.bar{background:#3b1505;color:#fff;padding:16px 28px;font-size:18px;font-weight:700;display:flex;gap:28px;align-items:center}.bar a{color:#fff;text-decoration:none}.bar .r{margin-left:auto;font-size:14px;font-weight:400}
main{max-width:470px;margin:0;padding:26px 28px 80px}h1{font-size:24px;line-height:29px;margin:0 0 4px}h2{font-size:18px;margin:30px 0 4px}p{margin:8px 0}.step{color:#666;font-size:14px;margin:0 0 6px}
label,legend{display:block;margin:18px 0 6px;font-size:15px;font-weight:700;padding:0}fieldset{border:0;padding:0;margin:0}fieldset label{display:inline-flex;gap:8px;align-items:center;font-weight:400;margin:4px 18px 4px 0}
input:not([type=radio]):not([type=checkbox]):not([type=hidden]),select,textarea{font:inherit;width:100%;height:44px;padding:0 11px;border:1px solid #9a9a9a;border-radius:3px;background:#fff;color:#222}
input:focus,select:focus{outline:2px solid #b23402;outline-offset:-1px;background:#fff6f1}.three{display:flex;gap:8px}.three>div{flex:1;min-width:0}input[type=file]{height:auto;padding:10px}
input[type=date]{-webkit-appearance:none;appearance:none;min-width:0;display:block}input::-webkit-date-and-time-value{text-align:left;margin:0}select{-webkit-appearance:none;appearance:none;padding-right:32px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='%23444' stroke-width='2'%3E%3Cpath d='M1 1l5 5 5-5'/%3E%3C/svg%3E") no-repeat right 12px center}
button,.btn{display:inline-block;font:inherit;font-weight:700;color:#fff;background:#b23402;border:0;border-radius:4px;padding:12px 22px;margin:26px 8px 0 0;text-decoration:none;cursor:pointer}.up{background:#fff;color:#3b1505;border:1px solid #3b1505;margin:4px 10px 0 0;font-weight:700}
.err{color:#b00020;font-weight:700}.human{width:302px;height:76px;margin:20px 0 18px}.human button{display:flex;align-items:center;gap:14px;width:302px;height:76px;margin:0;padding:0 16px;border:1px solid #c9c9c9;border-radius:3px;background:#fafafa;color:#222;font-weight:400}.human i{width:28px;height:28px;border:2px solid #b0b0b0;border-radius:3px;background:#fff}
dl{margin:18px 0}dt{color:#666;font-size:13px;margin-top:12px}dd{margin:0}`;
const page = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${STYLE}</style></head><body><div class="bar"><a href="/">Halden Technical University</a><a class="r" href="/help">Help</a></div><main>${body}</main></body></html>`;
const bare = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${STYLE}main{padding:0 2px 20px}</style></head><body><main>${body}</main></body></html>`;
// the last page lists the answers in the form's own words, with the passport's three lists as one date
const ASKED: Record<string, string> = { given: "Given name", family: "Family name", dob: "Date of birth", phone: "Mobile phone", citizenship: "Country of citizenship", passport: "Passport number", expiry: "Passport expiry date", issued: "Country that issued your passport", institution: "Name of university or college", degree: "Degree awarded", city: "City you live in", childcare: "Will you bring children who need childcare?", signature: "Electronic signature" };
const listed = (a: Record<string, string>) => {
  const { ped, pem, pey, dob, ...rest } = a;
  const day = (y: string, m: string, d: string) => `${Number(d)} ${MONTHS[Number(m) - 1] ?? m} ${y}`;
  const all: Record<string, string> = { ...rest, dob: /^\d{4}-\d\d-\d\d$/.test(dob ?? "") ? day(dob.slice(0, 4), dob.slice(5, 7), dob.slice(8)) : dob, expiry: pey ? day(pey, pem, ped) : "" };
  return Object.entries(ASKED).flatMap(([k, q]) => (all[k] ? [`<dt>${q}</dt><dd>${esc(all[k])}</dd>`] : [])).join("");
};
const opts = (xs: string[]) => `<option value="">Select...</option>${xs.map((x) => `<option>${x}</option>`).join("")}`;
const COUNTRIES = ["Canada", "Ghana", "Kenya", "Niger", "Nigeria", "Norway", "United Kingdom"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const plain = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    return s;
  }
};

// fee: whether it asks for a card before Submit (the apps leave that page out: nobody should type a card to practise)
export function demoSchool({ fee = true }: { fee?: boolean } = {}): School {
  let signedIn = false;
  let started = false;
  let human = false;
  let paid = false;
  let account: { email: string; password: string } | null = null;
  const at = new Set<number>();
  const err = (m?: string) => (m ? `<p class="err" role="alert">${m}</p>` : "");
  const s: School = {
    answers: {}, files: [], submitted: false, submits: [], code: "417203",
    handle: (r) => {
      const p = r.path.split("?")[0];
      const q = new Map<string, string>(/urlencoded/.test(r.type) && r.body ? r.body.split("&").map((x) => [plain(x.split("=")[0]), plain(x.slice(x.indexOf("=") + 1))] as [string, string]) : []);
      return answer(r, p, q);
    },
  };
  const register = (m?: string) => page("Create your account", `<h1>Create your account</h1>${err(m)}<form method="post" action="/apply/register">
    <label for="fn">First name *</label><input id="fn" name="first" required>
    <label for="ln">Last name *</label><input id="ln" name="last" required>
    <label for="em">Email address *</label><input id="em" name="email" type="email" required>
    <label for="pw">Password *</label><input id="pw" name="password" type="password" required>
    <p>Your password must be 10 to 16 characters long and contain a capital letter and a number. Special characters are not allowed.</p>
    <label for="pw2">Confirm password *</label><input id="pw2" name="password2" type="password" required>
    <button type="submit">Create account</button></form>`);
  const form: Record<number, (m?: string) => string> = {
    1: (m) => page("Personal details", `<p class="step">Page 1 of 5</p><h1>1. Personal details</h1>${err(m)}<form method="post" action="/apply/form/1">
      <label for="a1">Given name *</label><input id="a1" name="given" required>
      <label for="a2">Family name *</label><input id="a2" name="family" required>
      <label for="a3">Date of birth *</label><input id="a3" name="dob" type="date" required>
      <label for="a4">Mobile phone *</label><input id="a4" name="phone" type="tel" required>
      <label for="a5">Country of citizenship *</label><select id="a5" name="citizenship" required>${opts(COUNTRIES)}</select>
      <label for="a6">Passport number *</label><input id="a6" name="passport" required autocomplete="off">
      <fieldset><legend>Passport expiry date *</legend><div class="three"><select name="ped" aria-label="Day" required><option value="">Day</option>${Array.from({ length: 31 }, (_, i) => `<option>${i + 1}</option>`).join("")}</select> <select name="pem" aria-label="Month" required><option value="">Month</option>${MONTHS.map((x, i) => `<option value="${i + 1}">${x}</option>`).join("")}</select> <select name="pey" aria-label="Year" required><option value="">Year</option>${Array.from({ length: 12 }, (_, i) => `<option>${2026 + i}</option>`).join("")}</select></div></fieldset>
      <label for="a7">Country that issued your passport *</label><select id="a7" name="issued" required>${opts(COUNTRIES)}</select>
      <button type="submit">Save and continue</button></form>`),
    // the whole page sits in a frame, as older student systems do
    2: () => page("Education", `<p class="step">Page 2 of 5</p><h1>2. Education</h1><iframe title="Education" src="/apply/frame/2" style="width:100%;height:560px;border:0"></iframe>`),
    3: (m) => page("Documents", `<p class="step">Page 3 of 5</p><h1>3. Documents</h1>${err(m)}<form method="post" action="/apply/form/3" enctype="multipart/form-data">
      <fieldset><legend>Transcript * (PDF)</legend><input id="t1" name="transcript" type="file" accept=".pdf" style="position:absolute;opacity:0;width:1px;height:1px"><label for="t1" class="btn up" >Upload transcript</label> <span id="n1"></span></fieldset>
      <label for="t2">Curriculum vitae (CV) *</label><input id="t2" name="cv" type="file" accept=".pdf" required>
      <button type="submit">Save and continue</button></form><script>document.getElementById("t1").onchange=e=>{document.getElementById("n1").textContent=e.target.files[0].name}</script>`),
    4: (m) => page("Questions", `<p class="step">Page 4 of 5</p><h1>4. A few questions</h1>${err(m)}<form method="post" action="/apply/form/4" id="f4">
      <school-field label="City you live in" name="city"></school-field>
      <fieldset><legend>Will you bring children who need childcare? *</legend><label><input type="radio" name="childcare" value="Yes" required> Yes</label><label><input type="radio" name="childcare" value="No"> No</label><label><input type="radio" name="childcare" value="Not sure yet"> Not sure yet</label></fieldset>
      <label for="sg">Electronic signature: type your full name *</label><input id="sg" name="signature" required>
      <button type="submit">Save and continue</button></form>
      <script>customElements.define("school-field",class extends HTMLElement{connectedCallback(){const r=this.attachShadow({mode:"open"});r.innerHTML='<label for="x" style="display:block;margin:18px 0 6px;font-weight:700;font-size:15px">'+this.getAttribute("label")+' *</label><input id="x" required style="font:inherit;width:100%;height:44px;padding:0 11px;border:1px solid #9a9a9a;border-radius:3px;box-sizing:border-box">';const h=document.createElement("input");h.type="hidden";h.name=this.getAttribute("name");this.after(h);r.querySelector("input").addEventListener("change",e=>h.value=e.target.value)}})</script>`),
    5: () => page("Review your application", `<p class="step">Page 5 of 5</p><h1>5. Review your application</h1><p>Check every answer. You can't change them after you submit.</p><dl>${listed(s.answers)}</dl><p>Files: ${s.files.map((f) => esc(f.replace(/^\w+: | \(\d+ bytes\)$/g, ""))).join(", ")}</p>
      <form method="post" action="/apply/submit" id="last"><input type="hidden" name="trusted" value="no"><button type="submit">Submit application</button></form>
      <script>document.querySelector("#last button").addEventListener("click",e=>{document.querySelector("#last [name=trusted]").value=e.isTrusted?"yes":"no";if(!confirm("Submit your application now?"))e.preventDefault()})</script>`),
  };
  const next = (n: number) => (n === 4 ? (human ? "/apply/pay" : "/apply/check") : `/apply/form/${n + 1}`);

  const html = (body: string, status = 200): Res => ({ status, type: "text/html; charset=utf-8", body });
  const go = (location: string): Res => ({ status: 303, type: "text/plain", body: "", location });
  const answer = (r: Req, p: string, q: Map<string, string>): Res => {
    if (p === "/") return html(page("MSc Data Engineering", `<h1>MSc Data Engineering</h1><p>A two-year degree in the north. Applications for autumn 2027 are open until 29 December.</p><p><a href="/apply" target="_blank">Apply now</a></p><p><a href="/open-day">Come to an open day</a></p>`));
    if (p === "/apply") return html(signedIn ? page("Your applications", `<h1>Your applications</h1><p>Welcome back.</p><form action="/apply/start" method="post"><button>${started ? "Continue application" : "Start new application"}</button></form>`) : page("Apply to Halden", `<h1>Apply to Halden</h1><h2>Returning applicants</h2><form method="post" action="/apply/signin"><label for="e">Email address</label><input id="e" name="email" type="email"><label for="p">Password</label><input id="p" name="password" type="password"><button>Sign in</button></form><h2>First time here?</h2><p><a class="btn" href="/apply/register">Create an account</a></p>`));
    if (p === "/apply/signin") return account && q.get("email") === account.email && q.get("password") === account.password ? ((signedIn = true), go("/apply")) : html(page("Apply to Halden", `<h1>Apply to Halden</h1>${err("Incorrect email or password.")}<form method="post" action="/apply/signin"><label for="e">Email address</label><input id="e" name="email" type="email"><label for="p">Password</label><input id="p" name="password" type="password"><button>Sign in</button></form><p><a href="/apply/register">Create an account</a></p>`));
    if (p === "/apply/register") {
      if (r.method !== "POST") return html(register());
      const pw = q.get("password") ?? "";
      if (!/^[A-Za-z0-9]{10,16}$/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return html(register("Your password doesn't meet the rules below."));
      if (pw !== q.get("password2")) return html(register("The passwords don't match."));
      account = { email: q.get("email") ?? "", password: pw };
      return go("/apply/verify");
    }
    if (p === "/apply/verify") {
      if (r.method === "POST" && q.get("code") === s.code) return (signedIn = true), go("/apply");
      return html(page("Check your email", `<h1>Check your email</h1>${err(r.method === "POST" ? "That code isn't right." : undefined)}<p>We've sent a 6-digit verification code to ${esc(account?.email ?? "")}. Enter it below to finish creating your account.</p><form method="post" action="/apply/verify"><label for="c">Verification code</label><input id="c" name="code" inputmode="numeric" maxlength="6"><button>Verify</button></form>`));
    }
    if (!signedIn) return go("/apply");
    if (p === "/apply/start") return (started = true), go("/apply/form/1");
    if (p === "/apply/frame/2") {
      if (r.method === "POST") {
        for (const [k, v] of q) s.answers[k] = v;
        at.add(2);
        return html(`<!doctype html><script>top.location.href="${next(2)}"</script>`);
      }
      return html(bare("Education", `<form method="post" action="/apply/frame/2"><label for="b1">Name of university or college *</label><input id="b1" name="institution" required><label for="b2">Degree awarded *</label><select id="b2" name="degree" required>${opts(["Bachelor's degree", "Master's degree", "Doctorate"])}</select><button type="submit">Save and continue</button></form>`));
    }
    const m = /^\/apply\/form\/(\d)$/.exec(p);
    if (m) {
      const n = Number(m[1]);
      if (n === 5 && fee && !paid) return go("/apply/pay");
      if (r.method !== "POST") return html(form[n]());
      if (n === 3) {
        const names = [...r.body.matchAll(/name="(\w+)"; filename="([^"]*)"\r\nContent-Type: ([^\r]+)\r\n\r\n([\s\S]*?)\r\n--/g)].filter((x) => x[2]);
        s.files = names.map((x) => `${x[1]}: ${x[2]} (${x[4].length} bytes)`);
        if (!names.some((x) => x[1] === "transcript")) return html(form[3]("Upload your transcript to continue."));
        return at.add(3), go(next(3));
      }
      if (n === 1 && !/^[A-Z]\d{8}$/.test(q.get("passport") ?? "")) return html(form[1]("Enter your passport number as it appears in your passport."));
      for (const [k, v] of q) s.answers[k] = v;
      at.add(n);
      return go(next(n));
    }
    if (p === "/apply/check") {
      if (r.method === "POST") return (human = true), go(fee ? "/apply/pay" : "/apply/form/5");
      return html(page("One quick check", `<h1>One quick check</h1><form method="post" action="/apply/check"><div class="g-recaptcha human" data-sitekey="demo"><button id="human"><i></i>I'm not a robot</button></div></form><p>The school only wants to know a person is here.</p>`));
    }
    if (p === "/apply/pay") {
      if (r.method === "POST") return (paid = true), go("/apply/form/5");
      return html(page("Application fee", `<h1>Pay your application fee</h1><p>$90.00 (USD)</p><form method="post" action="/apply/pay"><label for="cn">Card number</label><input id="cn" name="card" autocomplete="cc-number"><div class="three"><div><label for="ce">Expiry</label><input id="ce" autocomplete="cc-exp"></div><div><label for="cc">CVC</label><input id="cc" autocomplete="cc-csc"></div></div><button id="paynow">Pay now</button></form>`));
    }
    if (p === "/apply/submit") {
      s.submits.push({ trusted: q.get("trusted") === "yes" });
      s.submitted = true;
      return html(page("Application submitted", `<h1>Thank you for your application</h1><p>Your application has been submitted. Your confirmation number is HT-27-0317.</p>`));
    }
    return html(page("Not found", "<h1>Not found</h1>"), 404);
  };
  return s;
}
