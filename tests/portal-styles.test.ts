// one page of an application form, drawn the way each of the big systems draws theirs. schools buy these systems and
// dress them differently, so nothing here is a school: it's the way the boxes are built that has to be read and worked
import { describe, it, expect, afterAll } from "vitest";
import { answer, answerAt, canRun, COUNTRIES, page, shutBrowser } from "./form-page";

const d = canRun ? describe.concurrent : describe.skip;
afterAll(shutBrowser);

d("application systems, each in its own style", () => {
  it("peoplesoft: a form in a frame that redraws itself after every answer, with codes to look up in a window", async () => {
    const { saved, first } = await answerAt(
      {
        "/psp/admissions": () => `<!doctype html><title>Online application</title><script>window.saved = {};</script><div>Header</div><iframe name="TargetContent" src="/psc/form" style="width:940px;height:600px"></iframe>`,
        "/psc/form": () => `<!doctype html><title>Online application</title><h1>Biographical details</h1><form name="win0" onsubmit="return false"><table id="t"></table></form><script>
          ${COUNTRIES} const code = (n) => n.slice(0, 3).toUpperCase(); const v = {}; const names = Object.fromEntries(COUNTRIES.map((c) => [c === "Niger" ? "NER" : code(c), c])); let busy = false;
          const row = (id, label, html) => '<tr><td align="right"><span class="PSEDITBOXLABEL" id="' + id + '_LBL">' + label + '</span></td><td>' + html + '</td></tr>';
          const draw = () => { document.getElementById("t").innerHTML = row("NAME_FIRST", "*First Name", '<input class="PSEDITBOX" id="NAME_FIRST" name="NAME_FIRST" maxlength="30" value="' + (v.NAME_FIRST || "") + '">')
            + row("COUNTRY", "*Country of Citizenship", '<input class="PSEDITBOX" id="COUNTRY" name="COUNTRY" maxlength="3" style="width:42px" value="' + (v.COUNTRY || "") + '"><a class="PSHYPERLINK" id="COUNTRY$prompt" href="javascript:ask()"><img alt="Look up Country of Citizenship (Alt+5)" title="Look up Country of Citizenship (Alt+5)" style="display:inline-block;width:16px;height:16px" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a> <span class="PSEDITBOX_DISPONLY">' + (names[v.COUNTRY] || "") + '</span>')
            + row("BIRTHDATE", "*Date of Birth", '<input class="PSEDITBOX" id="BIRTHDATE" name="BIRTHDATE" maxlength="10" value="' + (v.BIRTHDATE || "") + '"> (example: 12/31/2000)')
            + row("SEX", "*Gender", '<select class="PSDROPDOWNLIST" id="SEX" name="SEX"><option value="">&nbsp;</option><option value="F">Female</option><option value="M">Male</option></select>');
            document.getElementById("SEX").value = v.SEX || ""; for (const e of document.querySelectorAll("#t input, #t select")) e.onchange = () => post(e.name, e.value); };
          const post = (k, x) => { v[k] = x; if (k === "COUNTRY" && x && !names[x]) { delete v[k]; alert("Invalid value -- press the prompt button or hyperlink for a list of valid values"); } parent.saved = { ...v }; busy = true; setTimeout(() => { draw(); busy = false; }, 120); };
          window.ask = () => { const m = parent.document.createElement("div"); m.id = "ptMod_0"; m.style.cssText = "position:absolute;left:80px;top:60px;background:#fff;border:1px solid;width:520px;height:420px;z-index:9"; m.innerHTML = '<div>Look Up Country of Citizenship</div><iframe name="ptModFrame_0" src="/psc/lookup" style="width:510px;height:380px"></iframe>'; parent.document.body.append(m); };
          window.take = (c) => { parent.document.getElementById("ptMod_0").remove(); post("COUNTRY", c); }; draw();
        </script>`,
        "/psc/lookup": () => `<!doctype html><title>Look Up</title><table><tr><td>Search by:</td><td><select id="by"><option>Country</option><option>Description</option></select> begins with <input id="s" name="s"></td></tr></table><button type="button" id="go">Look Up</button><button type="button">Cancel</button><div id="r"></div><script>
          ${COUNTRIES} const form = parent.frames["TargetContent"]; document.getElementById("go").onclick = () => setTimeout(() => { const by = document.getElementById("by").value, s = document.getElementById("s").value.toLowerCase(); const code = (c) => (c === "Niger" ? "NER" : c.slice(0, 3).toUpperCase());
            const hits = COUNTRIES.filter((c) => (by === "Country" ? code(c) : c).toLowerCase().startsWith(s)); document.getElementById("r").innerHTML = hits.length ? "<h2>Search Results</h2><table><tr><th>Country</th><th>Description</th></tr>" + hits.map((c) => '<tr><td><a href="javascript:void 0" onclick="form.take(\\'' + code(c) + '\\')">' + code(c) + '</a></td><td><a href="javascript:void 0" onclick="form.take(\\'' + code(c) + '\\')">' + c + "</a></td></tr>").join("") + "</table>" : "No matching values were found."; }, 150);
        </script>`,
      },
      "/psp/admissions",
      [[/first name/i, "Ada"], [/citizenship/i, "Nigeria"], [/date of birth/i, "1994-03-14"], [/gender/i, "Female"]],
      undefined,
      2,
    );
    expect(first.fields.map((f) => f.label.replace(/^\*/, ""))).toEqual(["First Name", "Country of Citizenship", expect.stringContaining("Date of Birth"), "Gender"]);
    expect(saved).toEqual({ NAME_FIRST: "Ada", COUNTRY: "NIG", BIRTHDATE: "03/14/1994", SEX: "F" });
  }, 60_000);

  it.each([["on a page of its own", "/"], ["in a frame", "/shell"]])(".net, %s: every answer goes back to a slow server, and the form comes back without what was typed meanwhile", async (_, url) => {
    const { saved, first } = await answerAt(
      {
        "/shell": () => `<!doctype html><title>Apply</title><h1>Apply</h1><iframe src="/" style="width:900px;height:800px;border:0"></iframe>`,
        "/": (q) => {
          const v = Object.fromEntries(q);
          const at = (id: string) => `id="ctl00_${id}" name="ctl00$${id}"`;
          const back = (id: string) => `javascript:setTimeout('__doPostBack(\\'ctl00$${id}\\',\\'\\')', 0)`;
          const list = (id: string, says: string, all: string[]) => `<p><label for="ctl00_${id}">${says} *</label><select ${at(id)} onchange="${back(id)}"><option value="">Please select</option>${all.map((x) => `<option${v[id] === x ? " selected" : ""}>${x}</option>`).join("")}</select></p>`;
          const box = (id: string, says: string, more = "") => `<p><label for="ctl00_${id}">${says} *</label><input type="text" ${at(id)} value="${v[id] ?? ""}" ${more}></p>`;
          return `<!doctype html><title>Your details</title><h1>Your details</h1><form id="aspnetForm" onsubmit="return false">
            ${list("country", "Country of birth", ["Ghana", "Kenya", "Niger", "Nigeria"])}
            ${v.country ? list("state", "State or region of birth", v.country === "Nigeria" ? ["Abia", "Enugu", "Lagos"] : ["Ashanti", "Volta"]) : ""}
            ${box("family", "Family name")}${box("given", "Given names", `onchange="${back("given")}"`)}
            <fieldset><legend>Have you applied to us before? *</legend>${["Yes", "No"].map((x, i) => `<input type="radio" id="b${i}" name="ctl00$before" value="${x}"${v.before === x ? " checked" : ""} onclick="${back("before")}"><label for="b${i}">${x}</label>`).join("")}</fieldset>
            ${box("town", "Town of birth")}${list("level", "Level of study", ["Undergraduate", "Postgraduate taught"])}${box("found", "How did you hear about us?")}</form>
            <script>const held = () => Object.fromEntries([...document.querySelectorAll("input, select")].filter((e) => e.type !== "radio" || e.checked).map((e) => [e.name.slice(6), e.value]).filter((x) => x[1]));
              window.saved = held(); document.addEventListener("change", () => { window.saved = held(); });
              window.__doPostBack = () => { const now = new URLSearchParams(held()); setTimeout(() => location.assign("/?" + now), 700); };</script>`;
        },
      },
      url,
      [[/country of birth/i, "Nigeria"], [/state or region/i, "Enugu"], [/family name/i, "Okafor"], [/given names/i, "Ada"], [/applied to us before/i, "No"], [/town of birth/i, "Nsukka"], [/level of study/i, "Postgraduate taught"], [/hear about us/i, "A friend"]],
    );
    expect(first.fields).toHaveLength(7);
    // all on one look at the page, but for the question that only came with the country
    expect(saved).toEqual({ country: "Nigeria", family: "Okafor", given: "Ada", before: "No", town: "Nsukka", level: "Postgraduate taught", found: "A friend" });
  }, 60_000);

  it.each([
    ["a new page", (now: string) => `location.assign("/?" + ${now})`],
    ["the form, drawn again under a turning wheel", (now: string) => `const w = document.createElement("div"); w.className = "spinner"; w.textContent = "Processing"; document.body.prepend(w); const k = ${now}; setTimeout(() => { w.remove(); draw(k); }, 5200)`],
  ])("a server that takes its time to send %s", async (_, go) => {
    const { saved } = await answerAt(
      {
        "/": async (q) => {
          if (q.size) await new Promise((r) => setTimeout(r, 5200));
          return `<!doctype html><title>Details</title><h1>Details</h1><form id="f" onsubmit="return false"></form><script>
            const held = () => Object.fromEntries([...document.querySelectorAll("#f [name]")].map((e) => [e.name, e.value]).filter((x) => x[1]));
            const draw = (v) => { document.querySelector("#f").innerHTML = '<p><label for="c">Country of birth *</label><select id="c" name="country" onchange="submitAction_win0(this.form)"><option value="">Select</option>' + ["Ghana", "Nigeria"].map((x) => "<option" + (v.country === x ? " selected" : "") + ">" + x + "</option>").join("") + '</select></p>' + [["town", "Town of birth"], ["family", "Family name"]].map(([n, l]) => '<p><label for="' + n + '">' + l + ' *</label><input id="' + n + '" name="' + n + '" value="' + (v[n] || "") + '"></p>').join(""); window.saved = held(); };
            draw(Object.fromEntries(new URLSearchParams(location.search))); document.addEventListener("change", () => { window.saved = held(); });
            window.submitAction_win0 = () => { ${go(_.startsWith("a new") ? "new URLSearchParams(held())" : "held()")} };</script>`;
        },
      },
      "/",
      [[/country/i, "Nigeria"], [/town/i, "Nsukka"], [/family/i, "Okafor"]],
    );
    expect(saved).toEqual({ country: "Nigeria", town: "Nsukka", family: "Okafor" });
  }, 60_000);

  it("a question that comes in between, on a form that numbers its boxes", async () => {
    const { saved } = await answer(
      `<div id="all"></div>`,
      `const v = {}; const draw = () => { const qs = ["Nationality", ...(v["Nationality"] ? ["Second nationality"] : []), "Family name", "Given names"];
         $("#all").innerHTML = qs.map((q, i) => '<p><label for="q' + i + '">' + q + ' *</label><input name="q' + i + '" id="q' + i + '" value="' + (v[q] || "") + '"></p>').join("");
         document.querySelectorAll("#all input").forEach((e, i) => e.addEventListener("change", () => { v[qs[i]] = e.value; Object.assign(saved, v); setTimeout(draw, 150); })); };
       draw();`,
      [[/^nationality/i, "Nigerian"], [/family/i, "Okafor"], [/given/i, "Ada"]],
    );
    expect(saved).toEqual({ Nationality: "Nigerian", "Family name": "Okafor", "Given names": "Ada" });
  }, 60_000);

  it("a form drawn again by its own script after every answer, with the same question asked twice", async () => {
    const { saved } = await answer(
      `<div id="all"></div>`,
      `const names = ["family", "given", "town", "street", "school0", "school1", "phone"], says = { family: "Family name", given: "Given names", town: "Town", street: "Street", school0: "Name of school", school1: "Name of school", phone: "Phone number" }, v = {};
       const draw = () => { $("#all").innerHTML = names.map((n) => '<p><label for="' + n + '">' + says[n] + ' *</label><input name="' + n + '" id="' + n + '" value="' + (v[n] || "") + '"></p>').join("");
         for (const e of document.querySelectorAll("#all input")) e.addEventListener("change", () => { v[e.name] = e.value; Object.assign(saved, v); setTimeout(draw, 150); }); };
       draw();`,
      [[/family/i, "Okafor"], [/given/i, "Ada"], [/town/i, "Enugu"], [/street/i, "12 Ogui Road"], [/name of school/i, "Queen's School"], [/phone/i, "+234 803 555 0142"]],
      undefined,
      2,
    );
    expect(saved).toEqual({ family: "Okafor", given: "Ada", town: "Enugu", street: "12 Ogui Road", school0: "Queen's School", school1: "Queen's School", phone: "+2348035550142" });
  }, 60_000);

  it("power pages: a locked box with a window of records to tick, and a date that wants no leading noughts", async () => {
    const { saved } = await answerAt(
      {
        "/": () => page(
          `<table class="section"><tr><td class="cell lookup form-control-cell"><div class="info required"><label for="country_name" id="country_label">Country of citizenship</label></div><div class="control"><div class="input-group"><input type="text" class="lookup form-control" name="country_name" id="country_name" aria-label="Country of citizenship" readonly><input type="hidden" id="country"><span class="input-group-btn"><button type="button" title="Clear lookup field" aria-label="Clear lookup field" class="btn clearlookupfield">×</button><button type="button" class="btn launchentitylookup" title="Launch lookup modal" aria-label="Country of citizenship Launch lookup modal"><span class="fa fa-search">🔍</span></button></span></div></div></td></tr>
           <tr><td><div class="info required"><label for="dob_date">Date of birth</label></div><div class="control"><div class="input-append input-group datetimepicker"><input type="text" class="form-control" id="dob_date" placeholder="M/D/YYYY" data-date-format="M/D/YYYY" aria-label="Date of birth"></div></div></td></tr>
           <tr><td><div class="info required"><label for="lvl">Level of study</label></div><div class="control"><select class="form-control form-select picklist" id="lvl"><option value="" label=" "></option><option value="1">Undergraduate</option><option value="2">Postgraduate taught</option></select></div></td></tr></table>
           <section class="modal modal-lookup" role="dialog" aria-label="Lookup records" style="display:none;position:fixed;left:60px;top:40px;width:640px;height:560px;overflow:auto;background:#fff;border:1px solid"><header><h2>Lookup records</h2><button type="button" class="close" aria-label="Close">×</button></header><div class="input-group"><input class="query form-control" placeholder="Search" aria-label="To search on partial text, use the asterisk (*) wildcard character."><button type="button" class="btn" id="find" title="Search Results" aria-label="Search Results">🔍</button></div><table class="table"><thead><tr><th></th><th>Name</th><th>ISO code</th></tr></thead><tbody></tbody></table><footer><button type="button" class="primary btn" id="use">Select</button><button type="button" class="cancel btn">Cancel</button><button type="button" class="remove-value btn">Remove value</button></footer></section>`,
          `const m = $(".modal-lookup"); let chosen = null; const draw = (s) => { chosen = null; m.querySelector("tbody").innerHTML = "<tr><td colspan=3>Loading…</td></tr>"; setTimeout(() => { m.querySelector("tbody").innerHTML = COUNTRIES.filter((c) => c.toLowerCase().includes(s.toLowerCase().replace(/\\*/g, ""))).slice(0, 10).map((c) => '<tr data-name="' + c + '"><td><span role="checkbox" class="fa" aria-checked="false" tabindex="0" style="display:inline-block;width:14px;height:14px;border:1px solid"></span></td><td>' + c + "</td><td>" + c.slice(0, 2).toUpperCase() + "</td></tr>").join("");
             for (const r of m.querySelectorAll("tbody tr")) r.onclick = () => { m.querySelectorAll("[role=checkbox]").forEach((x) => x.setAttribute("aria-checked", "false")); r.querySelector("[role=checkbox]").setAttribute("aria-checked", "true"); chosen = r.dataset.name; }; }, 200); };
           $(".launchentitylookup").onclick = () => { m.style.display = "block"; draw(""); }; $("#find").onclick = () => draw(m.querySelector(".query").value); $("#use").onclick = () => { if (!chosen) return; $("#country_name").value = chosen; saved.country = chosen; m.style.display = "none"; }; for (const b of m.querySelectorAll(".close, .cancel")) b.onclick = () => (m.style.display = "none");
           $("#dob_date").onchange = (e) => { const r = e.target.value.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/); saved.dob = r && r[1] <= 12 ? r[3] + "-" + r[1].padStart(2, "0") + "-" + r[2].padStart(2, "0") : "bad"; }; $("#lvl").onchange = (e) => (saved.level = e.target.value);`,
        ),
      },
      "/",
      [[/citizenship/i, "Nigeria"], [/date of birth/i, "1994-03-04"], [/level of study/i, "Postgraduate taught"]],
    );
    expect(saved).toEqual({ country: "Nigeria", dob: "1994-03-04", level: "2" });
  }, 60_000);

  it("workday: lists that are buttons, a search that waits for Enter, a date in three little boxes", async () => {
    const { saved, last } = await answerAt(
      {
        "/": () => page(
          `<div data-automation-id="formField-country"><label for="i5">Country of Citizenship<span>*</span></label><div><button type="button" id="i5" aria-haspopup="listbox" aria-label="Country of Citizenship Select One Required" value="">Select One</button></div></div>
           <div data-automation-id="formField-school"><label for="i6">School or University<span>*</span></label><div data-automation-id="multiSelectContainer" style="border:1px solid;width:340px;min-height:34px"><ul role="listbox" data-automation-id="selectedItemList" style="margin:0;padding:0;list-style:none"></ul><input id="i6" data-automation-id="searchBox" placeholder="Search" enterkeyhint="search" autocomplete="off"><span data-automation-id="promptIcon">☰</span></div></div>
           <div data-automation-id="formField-start"><fieldset><legend>First Year Attended<span>*</span></legend><div data-automation-id="dateInputWrapper" style="border:1px solid;width:120px"><div data-automation-id="dateSectionMonth" style="display:inline"><input id="mm" aria-label="Month" role="spinbutton" placeholder="MM" maxlength="2" style="width:30px"></div>/<div data-automation-id="dateSectionDay" style="display:inline"><input id="dd" aria-label="Day" role="spinbutton" placeholder="DD" maxlength="2" style="width:30px"></div>/<div data-automation-id="dateSectionYear" style="display:inline"><input id="yy" aria-label="Year" role="spinbutton" placeholder="YYYY" maxlength="4" style="width:40px"></div></div></fieldset></div>`,
          `const pop = (el, items, take) => { const m = menuAt(el); m.innerHTML = '<ul role="listbox" style="margin:0;padding:0"></ul>'; const out = (e) => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("mousedown", out); } }; document.addEventListener("mousedown", out); for (const t of items) { const o = document.createElement("li"); o.setAttribute("role", "option"); o.dataset.automationId = "promptOption"; o.textContent = t; o.onclick = () => { take(t); m.remove(); }; m.firstChild.append(o); } if (!items.length) m.textContent = "No Items."; };
           $("#i5").onclick = () => pop($("#i5"), ["Select One", ...COUNTRIES], (t) => { $("#i5").textContent = t; saved.country = t; });
           const schools = ["University of Lagos", "University of Lagos - College of Medicine", "University of Leeds"]; $("#i6").onkeydown = (e) => { if (e.key !== "Enter") return; const s = $("#i6").value.toLowerCase(); setTimeout(() => pop($("#i6").parentElement, schools.filter((x) => x.toLowerCase().includes(s)), (t) => { $("#i6").value = ""; saved.school = t; $("[data-automation-id=selectedItemList]").innerHTML = '<li role="option" data-automation-id="selectedItem"><p>' + t + "</p></li>"; }), 250); };
           $("#i6").onblur = () => { $("#i6").value = ""; }; for (const k of ["mm", "dd", "yy"]) $("#" + k).oninput = (e) => (saved[k] = e.target.value);`,
        ),
      },
      "/",
      [[/citizenship/i, "Nigeria"], [/school or university/i, "University of Lagos"], [/first year attended/i, "2012-10-01"]],
    );
    expect(saved).toEqual({ country: "Nigeria", school: "University of Lagos", mm: "10", dd: "01", yy: "2012" });
    expect(last.fields.filter((f) => f.required).map((f) => f.label)).toEqual([]);
  }, 60_000);

  it("sits e:vision: a month in letters, and a choice that sends the page back to the server", async () => {
    const got: Record<string, string> = {};
    const form = (q: URLSearchParams) => {
      for (const k of ["title", "dob", "res", "name"]) if (q.get(k)) got[k] = q.get(k)!;
      return page(
        `<form action="/urd/sits.urd/run/siw_ipp_app" method="get" class="sv-form-horizontal"><div class="sv-form-group"><label class="sv-col-sm-4 sv-control-label" for="t">Title <span class="sv-mandatory">*</span></label><div class="sv-col-sm-8"><select id="t" name="title" onchange="this.form.submit()"><option value="">Please select...</option>${["Miss", "Mr", "Mrs", "Mx"].map((x) => `<option${got.title === x ? " selected" : ""}>${x}</option>`).join("")}</select></div></div>
         <div class="sv-form-group"><label class="sv-control-label" for="n">Family name <span class="sv-mandatory">*</span></label><div><input id="n" name="name" value="${got.name ?? ""}"></div></div>
         <div class="sv-form-group"><label class="sv-control-label" for="b">Date of birth (DD/MMM/YYYY) <span class="sv-mandatory">*</span></label><div><input id="b" name="dob" maxlength="11" value="${got.dob ?? ""}"></div></div>
         <div class="sv-form-group"><label class="sv-control-label" for="r">Country of permanent residence <span class="sv-mandatory">*</span></label><div><select id="r" name="res"><option value="">Please select...</option><option value="2000">United Kingdom (not Channel Islands)</option><option value="1674" ${got.res ? "selected" : ""}>Nigeria</option><option value="1673">Niger</option></select></div></div></form>`,
        `for (const e of document.querySelectorAll("input, select")) { saved[e.name] = e.value; e.addEventListener("change", () => (saved[e.name] = e.value)); }`,
      );
    };
    const { saved } = await answerAt({ "/urd/sits.urd/run/siw_ipp_app": form }, "/urd/sits.urd/run/siw_ipp_app", [[/^title/i, "Miss"], [/family name/i, "Okafor"], [/date of birth/i, "1994-03-14"], [/permanent residence/i, "Nigeria"]], undefined, 2);
    expect(saved).toEqual({ title: "Miss", name: "Okafor", dob: "14/Mar/1994", res: "1674" });
  }, 60_000);

  it("hisinone and other german systems: drawn lists over hidden ones, dates with dots", async () => {
    const { saved } = await answerAt(
      {
        "/": () => page(
          `<div class="labelItemLine"><label id="nat_label" for="nat_focus" class="form-label">Staatsangehörigkeit <span class="mandatory">*</span></label><div id="nat" class="ui-selectonemenu ui-widget ui-state-default" style="border:1px solid;width:300px;height:30px;position:relative"><div class="ui-helper-hidden-accessible" style="position:absolute;clip:rect(0 0 0 0);width:1px;height:1px;overflow:hidden"><input id="nat_focus" type="text" autocomplete="off" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="nat_label"></div><div class="ui-helper-hidden-accessible" style="position:absolute;clip:rect(0 0 0 0);width:1px;height:1px;overflow:hidden"><select id="nat_input" name="nat_input" tabindex="-1" aria-hidden="true"><option value="">Bitte auswählen</option><option value="232">Nigeria</option><option value="238">Niger</option><option value="000">Deutschland</option></select></div><label id="nat_text" class="ui-selectonemenu-label">Bitte auswählen</label><div class="ui-selectonemenu-trigger" style="position:absolute;right:0;top:0"><span class="ui-icon ui-icon-triangle-1-s">▾</span></div></div></div>
           <div class="labelItemLine"><label for="geb_input">Geburtsdatum <span class="mandatory">*</span></label><span id="geb" class="ui-calendar"><input id="geb_input" name="geb_input" type="text" class="ui-inputfield hasDatepicker" placeholder="TT.MM.JJJJ"></span></div>
           <div class="labelItemLine"><span id="hzb_l">Hochschulzugangsberechtigung im Ausland erworben? *</span><table role="radiogroup" class="ui-selectoneradio" aria-labelledby="hzb_l"><tr><td><div class="ui-radiobutton"><div class="ui-helper-hidden-accessible" style="position:absolute;clip:rect(0 0 0 0)"><input id="h0" name="hzb" type="radio" value="true"></div><div class="ui-radiobutton-box" style="width:16px;height:16px;border:1px solid;border-radius:50%"><span class="ui-radiobutton-icon"></span></div></div></td><td><label for="h0">Ja</label></td><td><div class="ui-radiobutton"><div class="ui-helper-hidden-accessible" style="position:absolute;clip:rect(0 0 0 0)"><input id="h1" name="hzb" type="radio" value="false"></div><div class="ui-radiobutton-box" style="width:16px;height:16px;border:1px solid;border-radius:50%"><span class="ui-radiobutton-icon"></span></div></div></td><td><label for="h1">Nein</label></td></tr></table></div>`,
          `$("#nat").onclick = () => { if ($("#nat_panel")) return; const m = menuAt($("#nat")); m.id = "nat_panel"; m.className += " ui-selectonemenu-panel"; m.innerHTML = '<div class="ui-selectonemenu-items-wrapper"><ul class="ui-selectonemenu-items" role="listbox">' + [...$("#nat_input").options].map((o) => '<li class="ui-selectonemenu-item ui-selectonemenu-list-item" role="option" data-label="' + o.text + '">' + o.text + "</li>").join("") + "</ul></div>"; m.querySelectorAll("li").forEach((li, i) => (li.onclick = () => { $("#nat_input").selectedIndex = i; $("#nat_text").textContent = li.textContent; saved.nat = $("#nat_input").value; m.remove(); })); };
           document.addEventListener("mousedown", (e) => { const p = $("#nat_panel"); if (p && !p.contains(e.target) && !$("#nat").contains(e.target)) p.remove(); });
           $("#geb_input").onchange = (e) => (saved.geb = e.target.value); for (const r of document.querySelectorAll("[name=hzb]")) r.onchange = () => (saved.hzb = r.value); document.querySelectorAll(".ui-radiobutton-box").forEach((b) => (b.onclick = () => b.parentElement.querySelector("input").click()));`,
        ),
      },
      "/",
      [[/staatsangeh/i, "Nigeria"], [/geburtsdatum/i, "1994-03-14"], [/hochschulzugang/i, "Ja"]],
    );
    expect(saved).toEqual({ nat: "232", geb: "14.03.1994", hzb: "true" });
  }, 60_000);

  it("slate: a birthday in three lists, a school that suggests itself, a question that appears after another", async () => {
    const { saved } = await answerAt(
      {
        "/apply/frm": () => page(
          `<form class="form" onsubmit="return false"><div class="form_question form_date" data-type="date"><fieldset><legend class="form_label">Birthdate</legend><div class="form_responses"><select aria-label="Month" id="bm"><option value=""></option>${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((m, i) => `<option value="${i + 1}">${m}</option>`).join("")}</select><select aria-label="Day" id="bd"><option value=""></option>${Array.from({ length: 31 }, (_, i) => `<option>${i + 1}</option>`).join("")}</select><select aria-label="Year" id="by"><option value=""></option>${Array.from({ length: 60 }, (_, i) => `<option>${2012 - i}</option>`).join("")}</select></div></fieldset></div>
           <div class="form_question"><div class="form_label" id="l2">Institution</div><div class="form_responses"><input type="text" id="inst" aria-labelledby="l2" autocomplete="off" data-lookup="school"></div></div>
           <div class="form_question form_radio"><fieldset><legend class="form_label">Have you ever studied in the United States?</legend><div class="form_responses"><div class="form_response"><input type="radio" id="y" name="us" value="1"><label for="y">Yes</label></div><div class="form_response"><input type="radio" id="n" name="us" value="0"><label for="n">No</label></div></div></fieldset></div>
           <div class="form_question" id="why" style="display:none"><label class="form_label" for="w">Where will you live while you study?</label><div class="form_responses"><input id="w"></div></div></form>`,
          `for (const k of ["bm", "bd", "by"]) $("#" + k).onchange = (e) => (saved[k] = e.target.value);
           let m; $("#inst").addEventListener("keyup", () => { m?.remove(); const s = $("#inst").value.toLowerCase(); if (s.length < 3) return; setTimeout(() => { m?.remove(); m = menuAt($("#inst")); m.className += " suggest"; for (const [n, c] of [["University of Lagos", "Lagos, Nigeria"], ["University of Lagos College of Medicine", "Lagos, Nigeria"], ["Lagos State University", "Ojo, Nigeria"]].filter((x) => x[0].toLowerCase().includes(s))) { const o = document.createElement("div"); o.innerHTML = "<div>" + n + "</div>"; o.title = c; o.onmousedown = () => { $("#inst").value = n; saved.inst = n; m.remove(); }; m.append(o); } }, 180); }); $("#inst").onblur = () => setTimeout(() => m?.remove(), 80);
           document.querySelectorAll("[name=us]").forEach((r) => (r.onchange = () => { saved.us = r.value; $("#why").style.display = r.value === "0" ? "" : "none"; })); $("#w").onchange = (e) => (saved.live = e.target.value);`,
        ),
      },
      "/apply/frm",
      [[/birthdate/i, "1994-03-14"], [/institution/i, "University of Lagos"], [/studied in the united/i, "No"], [/where will you live/i, "On campus"]],
      undefined,
      2,
    );
    expect(saved).toEqual({ bm: "3", bd: "14", by: "1994", inst: "University of Lagos", us: "0", live: "On campus" });
  }, 60_000);

  it("google forms, which small schools and scholarships use: nothing on it is a real list, choice or tick box", async () => {
    const q = (title: string, inner: string) => `<div role="listitem" style="border:1px solid #ddd;margin:14px 0;padding:14px;position:relative"><div role="heading" aria-level="3"><span>${title}</span><span aria-label="Required question"> *</span></div>${inner}</div>`;
    const { saved } = await answerAt(
      {
        "/": () => page(
          `<div role="list">${q("Full name", `<div><input type="text" class="whsOnd" aria-label="Your answer" id="nm" required><div aria-hidden="true">Your answer</div></div>`)}
           ${q("Country of citizenship", `<div role="listbox" tabindex="0" aria-expanded="false" id="lb" style="width:240px;height:40px;border:1px solid;overflow:hidden"><div role="presentation"><div role="option" aria-selected="true" data-value="" tabindex="0"><span>Choose</span></div>${["Ghana", "Kenya", "Niger", "Nigeria"].map((c) => `<div role="option" aria-selected="false" data-value="${c}" style="display:none"><span>${c}</span></div>`).join("")}</div></div>`)}
           ${q("Programme level", `<div role="radiogroup" aria-label="Programme level">${["Undergraduate", "Masters", "PhD"].map((x) => `<label style="display:block"><div role="radio" aria-label="${x}" data-value="${x}" aria-checked="false" tabindex="0" style="display:inline-block;width:18px;height:18px;border:2px solid;border-radius:50%"></div><span dir="auto">${x}</span></label>`).join("")}</div>`)}
           ${q("Declaration", `<div role="list"><label style="display:block"><div role="checkbox" aria-label="I confirm my answers are true" aria-checked="false" tabindex="0" style="display:inline-block;width:16px;height:16px;border:2px solid"></div><span>I confirm my answers are true</span></label></div>`)}</div>`,
          `$("#nm").oninput = (e) => (saved.name = e.target.value);
           const lb = $("#lb"); lb.onclick = (e) => { if (lb.getAttribute("aria-expanded") === "true") return; lb.setAttribute("aria-expanded", "true"); const p = menuAt(lb); p.setAttribute("role", "presentation"); for (const o of lb.querySelectorAll("[role=option]")) { const c = o.cloneNode(true); c.style.display = "block"; c.onclick = () => { lb.querySelectorAll("[role=option]").forEach((x) => { const on = x.dataset.value === c.dataset.value; x.setAttribute("aria-selected", String(on)); x.style.display = on ? "" : "none"; }); saved.country = c.dataset.value; lb.setAttribute("aria-expanded", "false"); p.remove(); }; p.append(c); } };
           document.addEventListener("mousedown", (e) => { const p = document.querySelector(".menu"); if (p && !p.contains(e.target)) { p.remove(); lb.setAttribute("aria-expanded", "false"); } });
           for (const r of document.querySelectorAll("[role=radio]")) r.onclick = () => { document.querySelectorAll("[role=radio]").forEach((x) => x.setAttribute("aria-checked", String(x === r))); saved.level = r.dataset.value; }; $("[role=checkbox]").onclick = (e) => { const on = e.target.getAttribute("aria-checked") !== "true"; e.target.setAttribute("aria-checked", String(on)); saved.sure = on; };`,
        ),
      },
      "/",
      [[/full name/i, "Ada Okafor"], [/citizenship/i, "Nigeria"], [/programme level/i, "Masters"], [/i confirm/i, true]],
    );
    expect(saved).toEqual({ name: "Ada Okafor", country: "Nigeria", level: "Masters", sure: true });
  }, 60_000);
});
