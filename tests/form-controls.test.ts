// the kinds of form control schools' systems are built from, each drawn small and made to behave like the real thing:
// lists that only open when pressed, boxes that search as you type, a list drawn a screenful at a time, calendars, masked
// and split dates, phone boxes with a flag, editors, drawn tick boxes, buttons that open the file picker. the engine has
// to answer each the way a person would, and an answer it can't be sure of must be left empty, never wrong
import { describe, it, expect, afterAll } from "vitest";
import { sameDate, writtenAs } from "@/lib/engine-controls";
import { isUnfit } from "@/lib/engine-fill";
import { splitPhone } from "@/lib/dial-codes";
import { namesFor } from "@/lib/same-answer";
import { answer, canRun, shutBrowser } from "./form-page";

const d = canRun ? describe.concurrent : describe.skip;
afterAll(shutBrowser);

d("working every kind of form control", () => {
  // the part of a list on the page has Niger, and Nigeria isn't there at all: near is never enough
  it("leaves a list alone when the answer isn't on it, however near one comes", async () => {
    const names = ["Nicaragua", "Niger", "Norway"];
    const ask = (all: string[]) =>
      answer(
        `<div class="q"><label id="l1">Country of citizenship *</label><div class="box" id="a" role="combobox" tabindex="0" aria-haspopup="listbox" aria-labelledby="l1">Select…</div></div>
         <div class="q"><label for="b">Country of birth</label><select id="b"><option value="">Select a country</option>${all.map((n) => `<option>${n}</option>`).join("")}</select></div>`,
        `const a = $("#a"); a.addEventListener("click", () => { if (a.menu?.isConnected) return; const m = (a.menu = menuAt(a)); m.setAttribute("role", "listbox");
           for (const t of ${JSON.stringify(all)}) { const o = document.createElement("div"); o.setAttribute("role", "option"); o.textContent = t; o.onclick = () => { a.textContent = t; saved.a = t; m.remove(); }; m.append(o); } });
         $("#b").addEventListener("change", (e) => { saved.b = e.target.value; });`,
        [[/citizenship/i, "Nigeria"], [/birth/i, "Nigeria"]],
      );
    expect((await ask(names)).saved).toEqual({});
    // and when both are there, it's the right one
    expect((await ask(["Niger", "Nigeria"])).saved).toEqual({ a: "Nigeria", b: "Nigeria" });
  }, 60_000);
  it("chooses from lists that only exist once pressed, with or without a word of help from the page", async () => {
    const { saved, first } = await answer(
      `<div class="q"><label id="l1">Country of citizenship *</label><div class="box" id="a" role="button" tabindex="0" aria-haspopup="listbox" aria-labelledby="l1">Select…</div></div>
       <div class="q"><div class="label">Highest qualification</div><div class="box dropdown" id="b" tabindex="0"><span>Select one</span><i class="caret">▾</i></div></div>`,
      `const list = (el, items, key, on, aria) => el.addEventListener(on, () => { if (el.menu?.isConnected) return; const m = (el.menu = menuAt(el)); document.addEventListener("mousedown", (e) => { if (!m.contains(e.target) && !el.contains(e.target)) m.remove(); }); if (aria) m.setAttribute("role", "listbox");
         for (const t of items) { const o = document.createElement("div"); o.textContent = t; if (aria) o.setAttribute("role", "option"); o.addEventListener(on, (e) => { e.stopPropagation(); (el.querySelector("span") || el).textContent = t; saved[key] = t; m.remove(); }); m.append(o); } });
       list($("#a"), COUNTRIES, "citizenship", "mousedown", true); list($("#b"), ["High school diploma", "Bachelor's degree", "Master's degree", "Doctorate"], "degree", "click", false);`,
      [[/citizenship/i, "Nigeria"], [/qualification/i, "Bachelors"]],
    );
    expect(first.fields.map((f) => f.label)).toEqual(expect.arrayContaining(["Country of citizenship *", "Highest qualification"]));
    expect(saved).toEqual({ citizenship: "Nigeria", degree: "Bachelor's degree" });
  }, 30_000);

  it("reads a question without its answers in it, and keeps every word that only looks like one", async () => {
    // "No" is inside "Not sure yet" and "None", and "Yes" starts "Yes, more than one": each answer comes out whole or not at all
    const radios = (name: string, all: string[]) => all.map((t) => `<label><input type="radio" name="${name}" value="${t}" required> ${t}</label>`).join("");
    const { first } = await answer(
      `<fieldset><legend>Will you bring children who need childcare? *</legend>${radios("a", ["Yes", "No", "Not sure yet"])}</fieldset>
       <div class="q"><p>Do you hold a Norwegian diploma? *</p>${radios("b", ["Yes", "Yes, more than one", "No", "None that I know of"])}</div>
       <div class="q"><p>Is a noted person in your family at Yester House? *</p>${radios("c", ["No", "Yes"])}</div>`,
      "",
      [],
    );
    expect(first.fields.map((f) => f.label.replace(/\s*\*$/, "").trim())).toEqual(["Will you bring children who need childcare?", "Do you hold a Norwegian diploma?", "Is a noted person in your family at Yester House?"]);
  }, 30_000);

  it("types into a box that searches, waits for its results, and takes one of them", async () => {
    const { saved, last } = await answer(
      `<div class="q"><label for="u">University you attended *</label><input id="u" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off" required placeholder="Start typing"></div>`,
      `const all = ["Lagos State University", "University of Ibadan", "University of Lagos", "University of Leeds", "University of London"]; let t, m;
       $("#u").addEventListener("input", (e) => { clearTimeout(t); delete saved.university; t = setTimeout(() => { m?.remove(); const v = e.target.value.toLowerCase(); if (v.length < 3) return; m = menuAt(e.target); m.setAttribute("role", "listbox"); const hits = all.filter((x) => x.toLowerCase().includes(v)); if (!hits.length) m.textContent = "No results found";
         for (const h of hits) { const o = document.createElement("div"); o.setAttribute("role", "option"); o.textContent = h; o.onmousedown = () => { e.target.value = h; saved.university = h; m.remove(); }; m.append(o); } }, 350); });
       $("#u").addEventListener("blur", (e) => { if (!saved.university) e.target.value = ""; m?.remove(); });`,
      [[/university you attended/i, "University of Lagos"]],
    );
    expect(saved.university).toBe("University of Lagos");
    expect(last.fields.filter((f) => f.required)).toEqual([]);
  }, 30_000);

  it("goes down a long list that only draws what is in view, and one that stays open once it's been read", async () => {
    const { saved } = await answer(
      `<div class="q"><label id="l">Country of birth *</label><div class="box" id="c" role="combobox" tabindex="0" aria-expanded="false" aria-haspopup="listbox" aria-labelledby="l">Select</div></div>`,
      `$("#c").onclick = () => { if (document.querySelector(".menu")) return; $("#c").setAttribute("aria-expanded", "true"); const m = menuAt($("#c")); m.setAttribute("role", "listbox"); const tall = document.createElement("section"); tall.style.cssText = "position:relative;height:" + COUNTRIES.length * 32 + "px"; m.append(tall);
         const draw = () => { tall.textContent = ""; const from = Math.floor(m.scrollTop / 32); COUNTRIES.slice(from, from + 8).forEach((c, i) => { const o = document.createElement("div"); o.setAttribute("role", "option"); o.textContent = c; o.style.cssText = "position:absolute;height:20px;width:100%;top:" + (from + i) * 32 + "px"; o.onclick = () => { $("#c").textContent = c; saved.birth = c; $("#c").setAttribute("aria-expanded", "false"); m.remove(); }; tall.append(o); }); };
         m.addEventListener("scroll", draw); draw(); };`,
      [[/country of birth/i, "Zimbabwe"]],
    );
    expect(saved.birth).toBe("Zimbabwe");
  }, 30_000);

  it("works a list that only listens to whoever has the cursor and only redraws once it's still, in a page that isn't in front", async () => {
    const { saved } = await answer(
      `<div class="q"><label for="n">Nationality *</label><input id="n" role="combobox" aria-expanded="false" autocomplete="off" placeholder="Search"></div>`,
      `document.hasFocus = () => false; for (const k of ["focus", "blur", "focusin", "focusout"]) addEventListener(k, (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true);
       const n = $("#n"); let has = false, still; n.addEventListener("focusin", () => { has = true; if (!n.menu?.isConnected) open(COUNTRIES); }); n.addEventListener("focusout", () => { has = false; if (!saved.nationality) n.value = ""; });
       n.addEventListener("input", () => { if (!has) n.value = ""; }); // it hears the typing, and shows the same list whatever is typed
       const open = (items) => { const m = (n.menu = menuAt(n)); m.setAttribute("role", "listbox"); n.setAttribute("aria-expanded", "true"); const tall = document.createElement("div"); tall.style.cssText = "position:relative;padding:0;height:" + items.length * 32 + "px"; m.append(tall);
         const draw = () => { tall.textContent = ""; const from = Math.floor(m.scrollTop / 32); items.slice(from, from + 8).forEach((c, i) => { const o = document.createElement("div"); o.setAttribute("role", "option"); o.textContent = c; o.style.cssText = "position:absolute;left:0;right:0;top:" + (from + i) * 32 + "px"; o.onmousedown = () => { saved.nationality = n.value = c; m.remove(); }; tall.append(o); }); };
         m.addEventListener("scroll", () => { clearTimeout(still); still = setTimeout(draw, 120); }); draw(); };`,
      [[/nationality/i, "Nigeria"]],
    );
    expect(saved.nationality).toBe("Nigeria");
  }, 30_000);

  it("finds the answer in a list of thousands, and never the one beside it when it isn't there", async () => {
    const many = `const many = (el, own) => { for (const t of ["Select a university", ...Array.from({ length: 900 }, (_, i) => "Academy " + i), "Lagos State University", ...Array.from({ length: 900 }, (_, i) => "Trade school " + i), ...own, "Not listed"]) el.append(new Option(t, t === "Select a university" ? "" : t)); el.onchange = () => { saved[el.id] = el.value; }; };`;
    const { saved, last, state } = await answer(
      `<div class="q"><label for="first">University you attended *</label><select id="first" required></select></div><div class="q"><label for="second">Other college you attended *</label><select id="second" required></select></div>`,
      `${many} many($("#first"), ["University of Lagos", "University of Leeds"]); many($("#second"), ["University of Leeds"]);`,
      [[/university you attended/i, "University of Lagos"], [/college you attended/i, "University of Lagos"]],
    );
    expect(saved).toEqual({ first: "University of Lagos" });
    const left = last.fields.find((f) => /college/i.test(f.label))!;
    expect(isUnfit(state, left)).toBe(true);
  }, 30_000);

  it("takes a choice as long as a paragraph, and neither of two that can't be told apart by their start", async () => {
    const long = "A national of a country outside the European Economic Area who has lived in the country for the three years before the first day of the first academic year of the course, and who wasn't there mainly to be in full-time education";
    const radios = (name: string, all: string[]) => `<fieldset class="q"><legend>${name} *</legend>${all.map((t, i) => `<p><input type="radio" name="${name}" id="${name}${i}" value="${i}"><label for="${name}${i}">${t}</label></p>`).join("")}</fieldset>`;
    const { saved } = await answer(
      `${radios("Residence", ["A national of the country", `${long}.`])}${radios("Status", [`${long}, with leave to remain.`, `${long}, without it.`])}${radios("Fees", [`${long}, at the home rate.`, `${long}, at the overseas rate.`])}`,
      `document.addEventListener("change", (e) => { saved[e.target.name] = e.target.value; });`,
      // the last one as the agent gives it back: only as much of the choice as it was sent
      [[/residence/i, `${long}.`], [/status/i, `${long}, without it.`], [/fees/i, long.slice(0, 200)]],
    );
    expect(saved).toEqual({ Residence: "1", Status: "1" });
  }, 30_000);

  it("never types words into a radio button or a tick box", async () => {
    const { saved, last } = await answer(
      `<fieldset class="q"><legend>Mode of study *</legend>${["Full-time", "Part-time"].map((t, i) => `<p><input type="radio" name="mode" id="m${i}" value="${i}"><label for="m${i}">${t}</label></p>`).join("")}</fieldset><div class="q"><input type="checkbox" id="k" value="1"><label for="k">Scholarship</label></div>`,
      `document.addEventListener("change", (e) => { saved[e.target.name || e.target.id] = e.target.value; }); setTimeout(() => { saved.values = [...document.querySelectorAll("input")].map((x) => x.value).join(); }, 0); addEventListener("input", () => { saved.values = [...document.querySelectorAll("input")].map((x) => x.value).join(); }, true);`,
      [[/mode of study/i, "Distance learning"], [/scholarship/i, "The Ada Prize"]],
    );
    expect(saved).toEqual({ values: "0,1,1" });
    expect(last.fields.map((f) => f.label).join()).toMatch(/mode of study/i);
  }, 30_000);

  const CALENDAR = `const M = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    function calendar(el, start, put) { let y = start.getFullYear(), m = start.getMonth(), years = false; const c = document.createElement("div"); c.className = "cal"; const r = el.getBoundingClientRect(); c.style.left = r.left + "px"; c.style.top = r.bottom + scrollY + "px"; document.body.append(c);
      const draw = () => { c.textContent = ""; const head = document.createElement("div"); const prev = document.createElement("button"), title = document.createElement("button"), next = document.createElement("button"); prev.setAttribute("aria-label", "Previous"); next.setAttribute("aria-label", "Next"); prev.textContent = "‹"; next.textContent = "›"; title.textContent = years ? "Years" : M[m] + " " + y; head.append(prev, title, next); c.append(head);
        const go = (n) => (e) => { e.preventDefault(); e.stopPropagation(); if (years) y += n * 12; else { m += n; y += Math.floor(m / 12); m = (m + 12) % 12; } draw(); }; prev.onclick = go(-1); next.onclick = go(1); title.onclick = (e) => { e.stopPropagation(); years = true; draw(); };
        const t = document.createElement("table"); c.append(t); let row;
        if (years) for (let i = 0; i < 12; i++) { if (i % 4 === 0) row = t.insertRow(); const d = row.insertCell(); d.textContent = y - 6 + i; d.onclick = (e) => { e.stopPropagation(); y = Number(d.textContent); years = false; draw(); }; }
        else { const lead = (new Date(y, m, 1).getDay() + 6) % 7; for (let i = 0; i < 42; i++) { if (i % 7 === 0) row = t.insertRow(); const at = new Date(y, m, i - lead + 1); const d = row.insertCell(); d.textContent = at.getDate(); if (at.getMonth() !== m) d.style.color = "#bbb"; if (el.chosen && +el.chosen === +at) d.setAttribute("aria-selected", "true"); d.onclick = () => { put(at); c.remove(); }; } } };
      draw(); return c; }
    const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");`;

  it("finds a birthday in a calendar that can't be typed in", async () => {
    const { saved } = await answer(
      `<div class="q"><label for="d">Date of birth *</label><input id="d" readonly required placeholder="Pick a date" class="datepicker"></div>`,
      `${CALENDAR} $("#d").onclick = () => { if (!document.querySelector(".cal")) calendar($("#d"), new Date(2026, 11, 1), (at) => { saved.dob = iso(at); $("#d").value = at.getDate() + " " + M[at.getMonth()] + " " + at.getFullYear(); }); };`,
      [[/date of birth/i, "1994-03-14"]],
    );
    expect(saved.dob).toBe("1994-03-14");
  }, 40_000);

  it("checks an unlabelled date box against its own calendar, so the 3rd of April isn't the 4th of March", async () => {
    // keeps whatever is typed, understands only month/day/year, and says so nowhere
    const { saved } = await answer(
      `<div class="q"><label for="d">Date of birth *</label><input id="d" class="date-input" required></div>`,
      `${CALENDAR} let c; const read = () => { const r = $("#d").value.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/); $("#d").chosen = r && r[1] <= 12 ? new Date(+r[3], r[1] - 1, +r[2]) : null; if ($("#d").chosen) saved.dob = iso($("#d").chosen); else delete saved.dob; };
       $("#d").onchange = read; $("#d").onclick = () => { read(); c?.remove(); c = calendar($("#d"), $("#d").chosen || new Date(2026, 11, 1), () => {}); c.querySelectorAll("button").forEach((b) => (b.onclick = null)); }; $("#d").onblur = () => setTimeout(() => c?.remove(), 30);`,
      [[/date of birth/i, "1994-04-03"]],
    );
    expect(saved.dob).toBe("1994-04-03");
  }, 40_000);

  it("fills masked and split dates, a flagged phone number and a one-line code", async () => {
    const { saved } = await answer(
      `<div class="q"><label for="m">Date of birth</label><input id="m" placeholder="__/__/____"></div>
       <div class="q"><span id="gl">Date you started</span><div role="group" aria-labelledby="gl" class="date-field"><span role="spinbutton" tabindex="0" aria-label="day" aria-valuemin="1" aria-valuemax="31" data-p="d">dd</span>/<span role="spinbutton" tabindex="0" aria-label="month" aria-valuemin="1" aria-valuemax="12" data-p="m">mm</span>/<span role="spinbutton" tabindex="0" aria-label="year" aria-valuemin="1" aria-valuemax="9999" data-p="y">yyyy</span></div></div>
       <div class="q"><label for="t">Mobile phone *</label><div style="display:flex"><select id="cc" aria-label="Country code"><option value="us">United States +1</option><option value="gb">United Kingdom +44</option><option value="ng">Nigeria +234</option></select><input id="t" type="tel" required></div></div>`,
      `$("#m").oninput = (e) => { const n = e.target.value.replace(/\\D/g, "").slice(0, 8); e.target.value = [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join("/"); saved.dob = e.target.value; };
       for (const s of document.querySelectorAll("[role=spinbutton]")) { let n = ""; s.onfocus = () => (n = ""); s.onkeydown = (e) => { if (!/^\\d$/.test(e.key)) return; const max = +s.getAttribute("aria-valuemax"); n = +(n + e.key) > max ? e.key : n + e.key; s.textContent = n; s.setAttribute("aria-valuenow", String(+n)); saved["start_" + s.dataset.p] = +n; }; }
       const tel = () => (saved.phone = $("#cc").value + ":" + $("#t").value.replace(/\\D/g, "")); $("#t").oninput = tel; $("#cc").onchange = tel;`,
      [[/date of birth/i, "1994-03-14"], [/date you started/i, "2012-10-01"], [/mobile/i, "+2348031234567"]],
    );
    expect(saved).toMatchObject({ dob: "14/03/1994", start_d: 1, start_m: 10, start_y: 2012, phone: "ng:8031234567" });
  }, 40_000);

  it("writes in an editor, ticks drawn boxes and presses drawn choices", async () => {
    const { saved } = await answer(
      `<div class="q"><label id="e">Statement of purpose *</label><div class="toolbar" role="toolbar"><button>B</button><button>I</button><button>U</button></div><div id="ed" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="e" style="min-height:60px;border:1px solid"></div></div>
       <div class="q"><p>Will you need a student visa?</p><div role="radiogroup"><button type="button" role="radio" aria-checked="false">Yes</button><button type="button" role="radio" aria-checked="false">No</button></div></div>
       <div class="q"><div id="ck" role="checkbox" aria-checked="false" tabindex="0" style="width:420px">I want to be considered for scholarships and accept the <a href="#terms">scholarship rules</a></div></div>`,
      `let model = ""; $("#ed").addEventListener("input", () => (model = $("#ed").innerText)); $("#ed").addEventListener("blur", () => { $("#ed").innerText = model; saved.sop = model.trim(); });
       document.querySelectorAll("[role=radio]").forEach((b) => (b.onclick = () => { document.querySelectorAll("[role=radio]").forEach((x) => x.setAttribute("aria-checked", String(x === b))); saved.visa = b.textContent; }));
       $("#ck").onclick = (e) => { if (e.target.closest("a")) { saved.leftThePage = true; e.preventDefault(); return; } const on = $("#ck").getAttribute("aria-checked") !== "true"; $("#ck").setAttribute("aria-checked", String(on)); saved.scholarships = on; };`,
      [[/statement/i, "I grew up in Enugu.\n\nThat is why I want to study energy."], [/visa/i, "Yes"], [/scholarships/i, true]],
    );
    expect(String(saved.sop).replace(/\s+/g, " ")).toBe("I grew up in Enugu. That is why I want to study energy.");
    expect(saved).toMatchObject({ visa: "Yes", scholarships: true });
    expect(saved.leftThePage).toBeUndefined();
  }, 30_000);

  it("hands over files to a button that opens the picker, and to a place to drop them", async () => {
    const { saved } = await answer(
      `<div class="q"><p>Transcript</p><button type="button" id="pick">Choose file</button></div>
       <div class="q"><p>CV</p><div class="dropzone" id="drop" tabindex="0" style="border:2px dashed;height:70px;width:320px">Drag and drop your file here</div></div>`,
      `$("#pick").onclick = () => { const i = document.createElement("input"); i.type = "file"; i.onchange = () => { saved.transcript = i.files[0].name; $("#pick").insertAdjacentHTML("afterend", "<span> " + i.files[0].name + "</span>"); }; i.click(); };
       $("#drop").addEventListener("dragover", (e) => e.preventDefault()); $("#drop").addEventListener("drop", (e) => { e.preventDefault(); saved.cv = e.dataTransfer.files[0].name; $("#drop").textContent = e.dataTransfer.files[0].name; });`,
      [[/transcript/i, "transcript.pdf"], [/\bcv\b/i, "cv.pdf"]],
    );
    expect(saved).toEqual({ transcript: "transcript.pdf", cv: "cv.pdf" });
  }, 30_000);

  it("opens a folded section, and leaves a list alone when none of its choices is the answer", async () => {
    const { saved, last, state } = await answer(
      `<div class="q"><label id="a">Area of study *</label><div class="box" id="s" role="combobox" aria-haspopup="listbox" aria-expanded="false" tabindex="0" aria-labelledby="a">Select</div></div>
       <div class="q"><label for="x">City</label><input id="x"></div>
       <button type="button" aria-expanded="false" aria-controls="more" id="open">Previous education</button><div id="more" hidden><label for="g">Grade average *</label><input id="g" required></div>`,
      `$("#s").onclick = () => { if (document.querySelector(".menu")) return; const m = menuAt($("#s")); m.setAttribute("role", "listbox"); for (const t of ["Art history", "Dance", "Theology"]) { const o = document.createElement("div"); o.setAttribute("role", "option"); o.textContent = t; o.onclick = () => { $("#s").textContent = t; saved.area = t; m.remove(); }; m.append(o); } };
       document.onkeydown = (e) => { if (e.key === "Escape") document.querySelector(".menu")?.remove(); };
       $("#open").onclick = () => { $("#more").hidden = false; $("#open").setAttribute("aria-expanded", "true"); }; $("#g").oninput = (e) => (saved.grade = e.target.value); $("#x").oninput = (e) => (saved.city = e.target.value);`,
      [[/area of study/i, "Statistics"], [/city/i, "Lagos"], [/grade/i, "4.52"]],
    );
    expect(saved).toEqual({ city: "Lagos", grade: "4.52" });
    const area = last.fields.find((f) => /area of study/i.test(f.label))!;
    expect(isUnfit(state, area)).toBe(true);
    expect(area.options).toEqual(["Art history", "Dance", "Theology"]);
  }, 30_000);
});

describe("dates and phone numbers, as forms want them", () => {
  it("writes a date the way the box says", () => {
    const at = (says: string) => writtenAs("1994-03-14", says);
    expect(at("DD/MM/YYYY")).toBe("14/03/1994");
    expect(at("mm-dd-yyyy")).toBe("03-14-1994");
    expect(at("TT.MM.JJJJ")).toBe("14.03.1994");
    expect(at("jj/mm/aaaa")).toBe("14/03/1994");
    expect(at("e.g. 31/12/2000")).toBe("14/03/1994");
    expect(at("Example date: 12/31/2000")).toBe("03/14/1994");
    expect(at("day/month/year")).toBe("14/03/1994");
    expect(at("30 Sep 2027")).toBe("14 Mar 1994");
    expect(at("Date of birth")).toBeNull();
    // 1/2/2000 could be either way round: it says nothing
    expect(at("1/2/2000")).toBeNull();
  });
  it("knows when a box shows another date, and when it can't tell", () => {
    expect(sameDate("14/03/1994", "1994-03-14")).toBe("yes");
    expect(sameDate("March 14, 1994", "1994-03-14")).toBe("yes");
    expect(sameDate("14/03/1994, 00:00", "1994-03-14")).toBe("yes");
    expect(sameDate("03/04/1994", "1994-04-03")).toBe("maybe");
    expect(sameDate("19/09/4031", "1994-03-14")).toBe("no");
    expect(sameDate("0014-12-03", "1994-03-14")).toBe("no");
    expect(sameDate("", "1994-03-14")).toBe("no");
  });
  it("tells a phone number's country from the rest of it", () => {
    expect(splitPhone("+234 803 123 4567")).toMatchObject({ iso: "NG", calling: "234", national: "8031234567" });
    expect(splitPhone("+1 416 555 0123")).toMatchObject({ iso: "CA", calling: "1", national: "4165550123" });
    expect(splitPhone("+44 (0)20 7946 0958")).toMatchObject({ iso: "GB", national: "2079460958" });
    expect(splitPhone("0803 123 4567")).toBeNull();
    expect(namesFor("United Kingdom")).toContain("Great Britain");
  });
});
