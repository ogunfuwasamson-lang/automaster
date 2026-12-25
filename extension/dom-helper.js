(() => {
  if (window.__am) return;
  const textOf = (el) => (el ? (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() : "");
  // portals built from web components (salesforce experience sites, many modern forms) keep their fields inside
  // shadow roots, where document.querySelectorAll can't see. these look through every open shadow root too.
  // a salesforce application page nests thousands of components: the form sits far below the first few hundred
  // roots, so the walk goes deep (bounded by count and time) and is cached briefly, since one scan asks many times
  let rootCache = null, rootAt = 0;
  const roots = () => {
    const now = Date.now();
    if (rootCache && now - rootAt < 250) return rootCache;
    const out = [document];
    for (let i = 0; i < out.length && out.length < 20000 && Date.now() - now < 1500; i++) for (const el of out[i].querySelectorAll("*")) if (el.shadowRoot) out.push(el.shadowRoot);
    rootCache = out; rootAt = Date.now();
    return out;
  };
  // salesforce's lightning sites (and other lwc pages) fake shadow dom in javascript: they rewrite the page's own
  // querySelectorAll so components' insides are hidden from it, though the fields are ordinary elements on the page.
  // a tree walker reads the real document, so walk it (and every real shadow root) and match selectors ourselves
  let elCache = null, elAt = 0;
  const elements = () => {
    const now = Date.now();
    if (elCache && now - elAt < 250) return elCache;
    const out = [], seen = new Set(), queued = new Set();
    const queue = [document];
    for (let i = 0; i < queue.length && out.length < 150000 && Date.now() - now < 2500; i++) {
      let w;
      try { w = document.createTreeWalker(queue[i], 1); } catch (e) { continue; } // a faked shadow root isn't a real node
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!seen.has(n)) { seen.add(n); out.push(n); }
        const sr = n.shadowRoot;
        if (sr && !queued.has(sr)) { queued.add(sr); queue.push(sr); }
      }
    }
    // belt and braces: anything the ordinary search finds that the walk missed
    for (const r of roots()) for (const n of r.querySelectorAll("*")) if (!seen.has(n)) { seen.add(n); out.push(n); }
    elCache = out; elAt = Date.now();
    return out;
  };
  const matches = (el, sel) => { try { return el.matches(sel); } catch (e) { return false; } };
  const all = (sel) => elements().filter((el) => matches(el, sel));
  const one = (sel) => { for (const el of elements()) if (matches(el, sel)) return el; return null; };
  // the radio buttons that answer the same question as this one
  const radioGroup = (el) => {
    const q = 'input[type="radio"][name="' + CSS.escape(el.name) + '"]';
    let g = [];
    try { g = [...rootOf(el).querySelectorAll(q)]; } catch (e) {}
    return g.includes(el) ? g : all(q).filter((x) => x.form === el.form);
  };
  const rootOf = (el) => (el && el.getRootNode ? el.getRootNode() : document);
  const deepText = () => {
    const rs = roots();
    const parts = [document.body ? document.body.innerText : ""];
    let n = parts[0].length;
    for (const r of rs.slice(1)) { if (n > 40000) break; const t = r.textContent || ""; parts.push(t); n += t.length; }
    return parts.join(" ").replace(/\s+/g, " ");
  };
  const visible = (el) => {
    if (!el || el.disabled || el.readOnly || el.type === "hidden") return false;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0 || el.type === "radio" || el.type === "checkbox" || el.type === "file";
  };
  let seq = 0;
  const idOf = (el) => el.getAttribute("data-am-id") || (el.setAttribute("data-am-id", "f" + (++seq) + "_" + Math.random().toString(36).slice(2, 6)), el.getAttribute("data-am-id"));
  // validation messages sit next to fields ("Answer is required"): they're never the question
  const stripErr = (t) => (t || "").replace(/\b[\w ]{0,40}\b(is|are) (required|mandatory|missing|invalid)\b\.?/gi, " ").replace(/\bthis (field|question) is required\b\.?|\bplease (enter|select|choose|complete|provide)\b[^.]{0,40}\.?|\brequired field\b\.?|\binvalid (entry|value|format)\b\.?/gi, " ").replace(/\s+/g, " ").trim();
  // the words the page's own code ties to a control: its label, the label round it, what names it, and (unless bare)
  // its placeholder and title
  const tied = (el, bare) => {
    const parts = [];
    // the same words said twice (a label, and again as the box's name) count once
    const add = (t) => { const f = " " + flat(t) + " "; if (t && !parts.some((p) => (" " + flat(p) + " ").includes(f) && f.trim())) parts.push(t); };
    const say = (l) => (l && l.querySelector("i, mat-icon, [aria-hidden]") ? drawn(l, 300) : textOf(l));
    if (el.id) { const q = 'label[for="' + CSS.escape(el.id) + '"]'; const l = rootOf(el).querySelector(q) || one(q); if (l) add(say(l)); }
    const wrap = el.closest("label"); if (wrap) add(say(wrap));
    const by = el.getAttribute("aria-labelledby");
    if (by) add(by.split(/\s+/).filter((i) => i !== el.id).map((i) => say(rootOf(el).getElementById ? rootOf(el).getElementById(i) : document.getElementById(i))).join(" "));
    for (const a of bare ? ["aria-label"] : ["aria-label", "placeholder", "title"]) {
      const t = el.getAttribute(a);
      // "Search" or "Select..." in a box that has a question already adds nothing to it
      if (t && !(a !== "aria-label" && parts.length && NOTHING.test(t))) add(t);
    }
    return stripErr(parts.join(" ").replace(/\s+/g, " ").trim());
  };
  const labelFor = (el) => {
    let own = tied(el);
    // a bare "Month"/"Day"/"Year" or very short label means little alone: prefix the row's question.
    // not for radio/checkbox options ("Yes", "No"): those are answers, their question comes from groupLabel.
    // (only for labels that say nothing alone: "Email", "City" or "Phone" are complete questions)
    if ((!own || own.replace(/[^a-z]/gi, "").length <= 2 || /^(day|month|year|dd|mm|yy|yyyy|select|choose|please select|-+)\b/i.test(own.trim())) && el.type !== "radio" && el.type !== "checkbox") {
      let ctx = "";
      // 1. nearest ancestor with a little text of its own (minus this field's own option text)
      const mine = textOf(el);
      let a = el.parentElement;
      for (let i = 0; i < 4 && a && !ctx; i++, a = a.parentElement) {
        const t = stripErr((mine ? without(textOf(a), mine) : textOf(a)).replace(/\s+/g, " ").trim());
        if (t && t.length <= 120) ctx = t;
        else if (t.length > 120) break;
      }
      // 2. the row's label element (slate's .form_label, a legend, a th)
      if (!ctx) {
        const row = el.closest(".form_question, .form-group, .field, .question, fieldset, tr, li") || (el.parentElement && el.parentElement.closest("div, p, span"));
        const q = row && row.querySelector(".form_label, legend, label:not([for]), th, .label, h3, h4");
        ctx = q ? stripErr(textOf(q)) : "";
      }
      if (ctx && !own.toLowerCase().includes(ctx.toLowerCase())) own = (ctx + " " + own).trim();
    }
    return own.slice(0, 300);
  };
  // the heading of the section a box sits in: its fieldset's legend, else the nearest heading above it on the page
  const HEADING = "h1, h2, h3, h4, h5, h6, legend, [role='heading'], .form_header, .form_question_header, .section-title, .section-header";
  const sectionOf = (el) => {
    const fs = el.closest("fieldset");
    const lg = fs && fs.querySelector("legend");
    if (lg && textOf(lg)) return textOf(lg);
    const doc = el.ownerDocument || document;
    if (!doc.body || !doc.body.contains(el)) return "";
    const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
    w.currentNode = el;
    for (let i = 0; i < 400 && w.previousNode(); i++) {
      const n = w.currentNode;
      if (n.matches && n.matches(HEADING)) { const t = textOf(n); if (t && t.length <= 120) return t; }
    }
    return "";
  };
  // a name, email or phone box in a section about someone else (a parent, a guardian, an emergency contact): the
  // section says whose. "First name" alone reads as the applicant's own, and mcgill's parents got the applicant's name
  const OTHER_PERSON = /\b(parents?|guardians?|mother|father|step-?(mother|father)|emergency|next of kin|spouse|partner|sponsor|sibling|brother|sister|family members?|contact person|m[eè]re|p[eè]re|tuteur|tutrice|conjoint)\b/i;
  const PERSONAL = /\b(name|nom|pr[eé]nom|e-?mail|courriel|phone|t[eé]l[eé]phone|mobile|occupation|profession|education|relationship|lien|birth|deceased|living|alive)\b/i;
  const inSection = (el, label) => {
    if (!label || !PERSONAL.test(label) || OTHER_PERSON.test(label)) return label;
    const sec = sectionOf(el);
    return sec && OTHER_PERSON.test(sec) ? (sec.slice(0, 80) + ": " + label).slice(0, 300) : label;
  };
  // an answer's words taken out of a longer text, whole words only: "No" isn't in "Not sure yet"
  const without = (t, words) => {
    const letter = (c) => !!c && /[\p{L}\p{N}]/u.test(c);
    let out = "", from = 0;
    for (let i = t.indexOf(words); words && i >= 0; i = t.indexOf(words, from)) {
      const end = i + words.length;
      const inside = (letter(t[i - 1]) && letter(words[0])) || (letter(t[end]) && letter(words[words.length - 1]));
      out += t.slice(from, i) + (inside ? words : " ");
      from = end;
    }
    return out + t.slice(from);
  };
  // a radio group's question: the nearest ancestor text once the option labels are taken out
  // (stirling puts several questions in one block; the first ancestor with its own short text is the question)
  const groupLabel = (radio) => {
    const group = radioGroup(radio);
    // the longest first: "Yes" comes out of "Yes, more than one" only after that whole answer has gone
    const opts = group.map((g) => labelFor(g) || g.value).filter(Boolean).sort((a, b) => b.length - a.length);
    const fs = radio.closest("fieldset");
    let p = radio.parentElement;
    for (let i = 0; i < 6 && p; i++, p = p.parentElement) {
      let t = textOf(p);
      const full = t;
      for (const o of opts) t = without(t, o);
      t = stripErr(t.replace(/\s+/g, " ").trim());
      // "Part-time or Full-time *" minus its options leaves "or *": keep the whole line instead
      if (t && t.replace(/[^a-z]/gi, "").length < 5 && full.length <= 160) t = full;
      if (t && t.length <= 160) return t;
      if (t.length > 160) break;
    }
    if (fs && fs.querySelector("legend")) return textOf(fs.querySelector("legend"));
    return radio.name || "";
  };

  // a list is empty when nothing real is chosen: a blank value, or a placeholder shown ("Select…", "-- choose --").
  // not merely "the first option": manchester's "acting on behalf of applicants?" starts on No, its first option,
  // and looked unanswered for ever
  const PLACEHOLDER = { test: (t) => /^\s*(-+\s*)?(select|choose|please (select|choose)|pick|none selected|--+)\b|^\s*$/i.test(t) || CHOOSE.test(t) };
  const isEmpty = (el) => el.tagName === "SELECT" ? (el.selectedIndex < 0 || !el.value || PLACEHOLDER.test((el.options[el.selectedIndex] || {}).text || "")) : el.type === "checkbox" ? !el.checked : el.type === "file" ? !(el.files && el.files.length) : !String(el.value || "").trim();
  const typeOf = (el) => el.tagName === "SELECT" ? "select" : el.tagName === "TEXTAREA" ? "textarea" : (el.type || "text").toLowerCase();

  const byId = (id) => one('[data-am-id="' + id + '"]');

  // ---- reading around a control
  const lower = (t) => String(t || "").toLowerCase();
  const flat = (t) => lower(t).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9+]+/g, " ").trim();
  const letters = (t) => String(t || "").replace(/[^\p{L}]/gu, "").length;
  const clsOf = (el) => (el && typeof el.className === "string" ? el.className : (el && el.getAttribute && el.getAttribute("class")) || "");
  const roleOf = (el) => lower(el.getAttribute && el.getAttribute("role"));
  // one step out the way the page is drawn: through a slot into the component that shows it, and out of a shadow root
  const outOf = (el) => el.assignedSlot || el.parentElement || (el.getRootNode && el.getRootNode().host) || null;
  const within = (el, box) => { for (let n = el, i = 0; n && i < 90; n = outOf(n), i++) if (n === box) return true; return false; };
  const hiddenEl = (el) => { const s = getComputedStyle(el); return s.display === "none" || s.visibility === "hidden"; };
  // on the page and big enough to see or press, whatever it is made of
  const shown = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 3 || r.height < 3 || r.right + scrollX < 0) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.02;
  };
  // inside something the page clips away (chosen keeps its closed list full size behind a clip)
  const clipped = (el) => {
    for (let n = el, i = 0; n && i < 7; n = outOf(n), i++) {
      const s = getComputedStyle(n);
      if (s.position === "absolute" && /rect\((0px|1px|0|1),? (0px|1px|0|1),? (0px|1px|0|1),? (0px|1px|0|1)\)/.test(s.clip)) return true;
      if (/inset\((100|50)%/.test(s.clipPath || "")) return true;
      if (Number(s.opacity) === 0) return true;
    }
    return false;
  };
  // there, but kept out of sight: the native box behind a drawn one, or a trap for robots
  const veiled = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return s.display === "none" || s.visibility === "hidden" || r.width < 3 || r.height < 3 || Number(s.opacity) < 0.05 || r.right + scrollX < 0 || clipped(el); };
  const SKIP_TAG = /^(script|style|noscript|template|option|optgroup|datalist|svg|head|link|meta)$/i;
  const kidsOf = (n) => (n.shadowRoot ? n.shadowRoot.childNodes : n.tagName === "SLOT" && n.assignedNodes && n.assignedNodes().length ? n.assignedNodes() : n.childNodes);
  // the words in an element as drawn, web components' slots included (innerText leaves those out)
  function drawn(el, max) {
    let t = "", n = 0;
    const go = (x) => {
      if (++n > 600 || t.length > (max || 400)) return;
      if (x.nodeType === 3) { t += x.nodeValue; return; }
      if (x.nodeType !== 1 || SKIP_TAG.test(x.tagName) || hiddenEl(x) || iconic(x)) return;
      const block = !/^(inline|contents)/.test(getComputedStyle(x).display);
      if (block) t += " ";
      for (const k of kidsOf(x)) go(k);
      if (block) t += " ";
    };
    for (const k of kidsOf(el)) go(k);
    return t.replace(/[\u200b\ufeff]/g, "").replace(/\s+/g, " ").trim();
  }
  const FORMATY = /^[\s([]*(e\.?g\.?|format:?)?\s*(d{1,2}|j{1,2}|t{1,2}|g{1,2}|m{1,4}|y{2,4}|a{2,4})([\s./,-]+(d{1,2}|j{1,4}|t{1,2}|g{1,2}|m{1,4}|y{2,4}|a{2,4}))*[\s)\]]*$|^\W*(day|month|year|jour|mois|ann[eé]e|tag|monat|jahr|d[ií]a|mes|a[nñ]o)([\s./-]+(day|month|year|jour|mois|ann[eé]e|tag|monat|jahr|d[ií]a|mes|a[nñ]o)){1,2}\W*$/i;
  // the picture-letters icon fonts draw from words ("arrow_drop_down", "event") aren't words on the page
  const ICON = /(^|[\s_-])(material-icons|material-symbols[\w-]*|mat-icon|q-icon|notranslate|icon-ligature)([\s_-]|$)/i;
  const iconic = (el) => (ICON.test(clsOf(el)) || el.tagName === "MAT-ICON" || (/^(I|SPAN)$/.test(el.tagName) && el.getAttribute("aria-hidden") === "true")) && /^[a-z][a-z0-9_]*$/.test((el.textContent || "").trim()) && !/\s/.test((el.textContent || "").trim());
  // words that ask nothing by themselves: "Select...", "-- Choose --", "dd/mm/yyyy", "Browse", "Nothing selected"
  const NOTHING = /^[\W_]*((please |click to |tap to )?(select|choose|pick|search|type|enter|start typing|browse|open|toggle|add|attach|upload|drop|drag|tap|click|loading)( (an?|the|your|one|some|from|or|&|and|to|for|here|below|file|files|document|option|options|item|items|value|date|a date|list|select|choose|search|type|browse|typing|drop|drag|upload|them|menu|dropdown|calendar|datepicker|date picker|filter|results|please|more|any|of|these|answer|text|yours?))*|nothing( is)? selected|none( selected)?|no (file|files|option|date|selection|results?)( (chosen|selected|found|yet))?|value|option|options|combobox|date|input|text|filter|datepicker|required|optional|undefined|null|untitled|(your|short|long|enter your|type your) (answer|response|text)( here)?|(rich )?text editor.*|editor( editing area)?.*|editing area.*|(date|time|text|search|select|drop ?down|combo|list|input|file) ?-?(picker|input|field|box|area|control|menu|trigger)s?( input| field| box)?)[\W_]*$/i;
  // the same prompts in the other languages forms are written in: "Bitte auswählen", "Choisissez votre pays", "Seleccione..."
  const CHOOSE = /^[^\p{L}\p{N}]*((bitte|veuillez|merci de|por favor|per favore|alstublieft|gelieve|v[aä]nligen|prosz[eę]|pros[ií]m|k[eé]rj[uü]k|l[uü]tfen|v[aă] rug[aă]m)[\s,]+)?((aus)?w[aä]hlen?|ausw[aä]hlen|auswahl|s[eé]lectionne[rz]?|choisi(r|ssez|s)|seleccion(e|a|ar)|elija|elige|elegir|escoja|escoge|escoger|selezion(a|are|i)|scegli(ere|ete)?|selecion(e|a|ar)|escolha|escolher|selecteer|selecteren|kies|kiezen|maak (een|uw|je) keuze|v[aä]lj|v[aæ]lg|velg|valitse|wybierz|vyberte|vybrat|v[aá]lasszon|v[aá]lassz|se[cç]in(iz)?|se[cç]|selecta[tț]i|alege[tț]i|επιλ[εέ]ξτε|выберите|выбрать|оберіть|виберіть)(?![\p{L}])|^[^\p{L}\p{N}]*(请选择|請選擇|选择|選択|選んで|선택|اختر)/iu;
  const SEEK = /^[^\p{L}\p{N}]*(suchen?|rechercher?|buscar|busque|cerca|pesquisar?|zoek(en)?|s[oö]k|s[øo]g|szukaj|hledat|keres[eé]s|tippen|eingeben|saisi(r|ssez)|tapez|escriba|digite|digita|typ|skriv|kirjoita|wpisz|zadejte|yaz[ıi]n|搜索|検索|검색)(?![\p{L}])/iu;
  // ...and with nothing after them but "an option", "from the list": they ask nothing by themselves
  const BLANK = new RegExp("(" + CHOOSE.source + "|" + SEEK.source + ")(['’\\s]*(sie|eine?[nr]?|aus|der|liste|option(en)?|eintrag|wert|une?|dans|la|le|valeur|[eé]l[eé]ment|un|una|opci[oó]n|de|valor|elemento|lista|opzione|voce|valore|dalla|uma|op[cç][aã]o|een|optie|waarde|ett|en|alternativ|v[aä]rde|mulighed|verdi|vaihtoehto|opcj[eę]|warto[sś][cć]|mo[zž]nost|hodnotu|bir|se[cç]enek|o|op[tț]iune|вариант|значение|してください|ください|하세요|하십시오|해\\s?주세요))*[^\\p{L}\\p{N}]*$|^[^\\p{L}\\p{N}]*(keine auswahl|nichts ausgew[aä]hlt|aucune? (s[eé]lection|choix)|non s[eé]lectionn[eé]|sin seleccionar|sin selecci[oó]n|nessuna? selezione|non selezionato|nenhum selecionado|geen (selectie|keuze)|niets geselecteerd|inget valt|ingen (valgt|valg)|nie wybrano|nevybr[aá]no|se[cç]ilmedi|keine datei ausgew[aä]hlt|aucun fichier( choisi| s[eé]lectionn[eé])?|ning[uú]n archivo( seleccionado)?|nessun file( selezionato)?|geen bestand( gekozen)?|未选择(任何)?文件|ファイル未選択|(ihre|votre|su|la tua|uw) (antwort|r[eé]ponse|respuesta|risposta|antwoord)|pflichtfeld|obligatoire|obligatorio|verplicht)[^\\p{L}\\p{N}]*$", "iu");
  const weak = (t) => { const x = String(t || "").replace(/[*:\s]+$/g, "").trim(); return letters(x) < 2 || NOTHING.test(x) || BLANK.test(x) || FORMATY.test(x) || /^[\W_]*\d{1,4}[./-]\d{1,2}[./-]\d{1,4}[\W_]*$/.test(x); };
  // a prompt that names what to choose ("Select your country"): something, but the question itself says it better
  const PROMPT = { test: (t) => /^[\W_]*(please )?(select|choose|pick|search|type|start typing|find|enter)\b/i.test(t) || CHOOSE.test(t) || SEEK.test(t) };
  // anything a person answers with or presses, whatever it is made of
  const CONTROL = 'input, select, textarea, button, [role="combobox"], [role="listbox"], [role="checkbox"], [role="radio"], [role="switch"], [role="spinbutton"], [role="slider"], [role="textbox"], [role="button"], [contenteditable="true"], [contenteditable=""], iframe, trix-editor';
  const HELPY = /^\W*(help|info(rmation)?|more info|what'?s this|clear( all| selection)?|open|close|toggle|show|hide|calendar|choose date.*|change date.*|.{0,2})\W*$/i;
  const isControl = (el) => {
    if (!matches(el, CONTROL) || el.type === "hidden") return false;
    // a help or calendar button between a label and its box doesn't part them
    if (el.tagName === "BUTTON" || roleOf(el) === "button") return !hiddenEl(el) && !HELPY.test(textOf(el) || el.getAttribute("aria-label") || "");
    return !hiddenEl(el) && el.getAttribute("aria-hidden") !== "true";
  };
  const LABELISH = /(^|[\s_-])(label|legend|title|question|caption|heading|prompt|lbl|qtext)/i;
  const HEAD_TAG = /^H[1-4]$/;
  const esc = (t) => t.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
  const less = (t, list) => { for (const o of list || []) if (o) t = t.replace(new RegExp("(^|[^\\p{L}\\p{N}])" + esc(o) + "(?![\\p{L}\\p{N}])", "gu"), "$1 "); return t.replace(/\s+/g, " ").trim(); };
  let budget = 0; // when this look must stop reading around controls (huge pages)
  // the words a person reads as the question of these elements (one box, or all of a question's options). walks out one
  // step at a time; at each step takes the words since the control before it, or failing that the words just after it
  function wordsAround(group, opts) {
    const none = { t: "", level: 99, head: false };
    if (budget && Date.now() > budget) return none;
    const first = group[0];
    const box = (g) => group.every((x) => within(x, g));
    let a = outOf(first);
    while (a && (!box(a) || group.includes(a))) a = outOf(a); // from outside all of them: words inside a drawn list are its answer
    let later = null;
    const prefer = opts && opts.after;
    for (let level = 0; a && level < 16; level++, a = outOf(a)) {
      if (a.nodeType !== 1 || a.tagName === "HTML") break;
      const before = [], after = [];
      let at = 0, n = 0, stop = false;
      const add = (list, t, node) => {
        let b = outOf(node);
        while (b && b !== a && /^(inline|contents)$/.test(getComputedStyle(b).display) && b.tagName !== "LABEL") b = outOf(b);
        const last = list[list.length - 1];
        if (last && last.b === b) last.t += t;
        else list.push({ t, b });
      };
      const go = (x) => {
        if (stop || ++n > 3000) { stop = true; return; }
        if (x.nodeType === 3) {
          if (!/\S/.test(x.nodeValue)) return;
          const p = x.parentElement;
          if (p && hiddenEl(p)) return;
          if (at === 0) add(before, x.nodeValue, x); else if (at === 1) add(after, x.nodeValue, x);
          return;
        }
        if (x.nodeType !== 1 || SKIP_TAG.test(x.tagName) || iconic(x)) return;
        if (group.includes(x)) { at = 1; if (group.length > 1) after.length = 0; return; }
        const c = x.tagName === "LABEL" ? x.control : null;
        const another = !!c && !group.some((g) => within(c, g) || within(g, c) || within(c, outOf(g) || g)) && (/^(radio|checkbox)$/.test(c.type) || !veiled(c));
        if (another || (isControl(x) && !group.some((g) => within(g, x)))) {
          if (at === 0) before.length = 0; else stop = true;
          return;
        }
        if (getComputedStyle(x).display === "none") return;
        const line = /^(BR|HR|P|DIV|LI|TR|TD|TH|LABEL)$/.test(x.tagName);
        if (line && x.tagName === "BR") { if (at === 0) before.push({ t: "", b: null }); else after.push({ t: "", b: null }); return; }
        for (const k of kidsOf(x)) { go(k); if (stop) return; }
      };
      for (const k of kidsOf(a)) { go(k); if (stop) break; }
      const tidy = (t) => less(stripErr(t.replace(/[\u200b\ufeff]/g, "").replace(/\s+/g, " ").trim()), opts && opts.without);
      let q = "", head = false;
      for (let i = before.length - 1; i >= 0; i--) {
        const t = tidy(before[i].t);
        if (!t || (weak(t) && !/[()]/.test(t))) continue;
        const b = before[i].b;
        const isHead = !!b && HEAD_TAG.test(b.tagName);
        // enough already, and what stands above is a heading, or the last question's note
        if (letters(q) >= 3 && (isHead || q.length + t.length > 170 || t.length > 90)) break;
        head = !q && isHead;
        q = (t + " " + q).trim();
        if (letters(t) >= 3 && b && (/^(LABEL|LEGEND|TH|DT)$/.test(b.tagName) || LABELISH.test(clsOf(b)))) break;
      }
      const f = after.length ? after.map((x) => ({ t: tidy(x.t), b: x.b })).find((x) => x.t) : null;
      if (prefer && f && letters(f.t) >= 1) return { t: f.t.slice(0, 220), level, head: false };
      if (letters(q) >= 2) {
        // words after the box one step in, and only a heading before it further out: a label drawn after its box
        if (later && (head || level - later.level > 2)) return later;
        return { t: q.slice(-220).trim(), level, head };
      }
      if (!later && f && !(opts && opts.before) && letters(f.t) >= 2 && !weak(f.t)) {
        later = { t: f.t.slice(0, 220), level, head: false };
        if (f.b && (f.b.tagName === "LABEL" || LABELISH.test(clsOf(f.b)))) return later;
      }
      if (n > 3000) break;
    }
    return later || none;
  }

  // ---- the controls that only look like controls
  const LISTY = /(^|[^a-z])(select2?|chosen|choices|selectize|combobox|combo|dropdown|multiselect|autocomplete|typeahead|picker|lookup|cascader|autosuggest)(?!-(none|text|all|auto|contain)\b)/i;
  // "startDate" is a date; "candidate" and "validate" aren't
  const camel = (t) => String(t || "").replace(/([a-z])([A-Z])/g, "$1 $2");
  const DATEWORD = /(^|[^a-z])(date|dates|dob|calendar|flatpickr|pikaday|birthday|birthdate)([^a-z]|$)|date-?(time)?-?(picker|box|field|input|edit|select)|calendar/i;
  const datey = (t) => DATEWORD.test(camel(t));
  const SELECTY = /(^|[\s_-])select([\s_-]|$)(?<!select-)|(^|\s)[a-z]+-select(\s|$|--)/i;
  const EDITY = /(^|[\s_-])(cke|tox|mce|ql|quill|note-editor|trix|tiptap|prosemirror|editor|wysiwyg|redactor|fr-box|jodit|ck-editor|lexical|slate|draftjs|draft)/i;
  const DATE_WORDS = /\b(date|birth|birthdate|dob|d\.o\.b|birthday|geburtsdatum|naissance|fecha|nacimiento)\b/i;
  const asksDate = (t) => /\b(dates?|birth ?date|dob|d\.o\.b|birthday|geburtsdatum|fecha|datum)\b/i.test(t) && !/\b(city|country|place|town|state|province|region|up to date)\b/i.test(t);
  const others = (box, but) => [...box.querySelectorAll('input:not([type="hidden"]), select, textarea')].filter((x) => !but.includes(x) && !within(x, but[0]) && !veiled(x)).length;
  // the box drawn round a list or date control: its border, or the outermost thing named like one
  function frameRound(el) {
    let best = el;
    let some = null;
    for (let n = el, i = 0; n && i < 7; n = outOf(n), i++) {
      if (n.nodeType !== 1 || /^(FORM|FIELDSET|BODY|TD|TR|TABLE|UL|OL|MAIN|SECTION)$/.test(n.tagName)) break;
      const r = n.getBoundingClientRect();
      if (r.height > 150 || (n !== el && others(n, [el]) > 0)) break;
      const s = getComputedStyle(n);
      const lined = parseFloat(s.borderBottomWidth) > 0 && s.borderBottomStyle !== "none" && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.borderBottomColor);
      const named = LISTY.test(clsOf(n)) || SELECTY.test(clsOf(n)) || roleOf(n) === "combobox";
      if (n !== el && !named && n.querySelector('label, legend, h1, h2, h3, h4, h5, h6, [role="heading"]')) break;
      if (n.tagName === "LABEL" && !named) break;
      if (r.width > 20 && (lined || named)) best = n;
      if (!some && r.width > 40 && r.height > 14 && shown(n)) some = n;
      if (n.tagName === "LABEL") break;
    }
    // nothing drawn round it that says so: the first thing out from it that can be seen
    return best === el && some && (veiled(el) || el.getBoundingClientRect().width < 30) ? some : best;
  }
  const inBox = new WeakMap(); // a control -> the box drawn round it, kept so it stays the same once it holds an answer
  const boxFor = (el) => { let b = inBox.get(el); if (!b || !b.isConnected) { b = frameRound(el); inBox.set(el, b); } return b; };
  // what the page draws in place of a native box it keeps out of sight
  function faceOf(el, like) {
    const tries = [];
    if (el.id) {
      const i = CSS.escape(el.id);
      for (const q of ["#" + i + "_chosen", "#cke_" + i, '[data-id="' + i + '"]', "#select2-" + i + "-container", "#" + i + "-ts-control", "#" + i + "-selectized", "#" + i + "-button"]) { const hit = one(q); if (hit) tries.push(hit); }
    }
    for (let p = el.parentElement, i = 0; p && i < 2; p = p.parentElement, i++) if (like.test(clsOf(p)) && others(p, [el]) <= 1 && p.getBoundingClientRect().height < (like === EDITY ? 2000 : 150)) tries.push(p);
    for (let n = el.nextElementSibling, i = 0; n && i < 3; n = n.nextElementSibling, i++) tries.push(n);
    for (let n = el.previousElementSibling, i = 0; n && i < 2; n = n.previousElementSibling, i++) tries.push(n);
    const like2 = (n) => like.test(clsOf(n)) || (n.firstElementChild && like.test(clsOf(n.firstElementChild)));
    const hit = tries.find((n) => shown(n) && n.tagName !== "LABEL" && (like === EDITY ? !!editIn(n) : like2(n) || matches(n, '[role="combobox"], [aria-haspopup]') || !!n.querySelector('[role="combobox"], [aria-haspopup="listbox"]')));
    if (!hit) return null;
    return like === LISTY ? frameRound(hit) : hit;
  }
  // the part of an editor that takes the words: an editable element, or a frame with one
  function editIn(box) {
    const c = [box, ...box.querySelectorAll('[contenteditable="true"], [contenteditable=""], iframe')].filter((x) => (x.tagName === "IFRAME" ? !!bodyOf(x) : x.isContentEditable && roleOf(x) !== "spinbutton"));
    return c.find(shown) || null;
  }
  // the page's own document inside an editor's frame, when it's an editor
  function bodyOf(frame) {
    try {
      const d = frame.contentDocument;
      if (!d || !d.body) return null;
      if (d.designMode === "on" || d.body.isContentEditable) return d.body;
      return d.querySelector('[contenteditable="true"]');
    } catch (e) { return null; }
  }
  // the whole editor round its writing part (toolbar and all), so its buttons aren't taken for other questions
  function editorRound(el) {
    let best = el;
    for (let n = outOf(el), i = 0; n && i < 9; n = outOf(n), i++) {
      if (n.nodeType !== 1 || /^(FORM|FIELDSET|BODY|MAIN)$/.test(n.tagName)) break;
      const bar = n.querySelector('[role="toolbar"], [class*="toolbar" i]');
      if (EDITY.test(clsOf(n)) || (bar && !within(el, bar))) { if ([...n.querySelectorAll("label, legend")].some((l) => shown(l) && !l.closest('[class*="tool" i], [role="toolbar"]') && textOf(l))) break; best = n; }
    }
    // a toolbar drawn just above, as its own element (quill, trix)
    return best;
  }
  const barAbove = (el) => { const p = el.previousElementSibling; return p && (roleOf(p) === "toolbar" || /toolbar/i.test(clsOf(p)) || p.tagName === "TRIX-TOOLBAR") ? p : null; };

  const FADED = /(placeholder|default(?!-)|empty|watermark|prompt|ghost)/i;
  const askedOf = new WeakMap(); // a control -> the words of its question, so they're never read as its answer
  // the answer a control shows now ("" while it shows only its prompt)
  function shows(el) {
    if (!el) return "";
    if (el.tagName === "SELECT") {
      const f = inBox.get(el);
      const o = [...el.selectedOptions].filter((x) => x.value !== "" && !PLACEHOLDER.test(x.text)).map((x) => x.text.trim()).join(", ");
      return !f || f === el ? o : words(f, el) || o;
    }
    if (el.tagName === "IFRAME") { const b = bodyOf(el); return b ? (b.innerText || "").trim() : ""; }
    if (el.isContentEditable && roleOf(el) !== "spinbutton") return (el.innerText || "").replace(/\u200b/g, "").trim();
    const v = "value" in el && typeof el.value === "string" ? el.value.trim() : "";
    const isSearch = el.type === "search" || /search|filter/i.test(clsOf(el));
    if (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && v && !isSearch)) return FORMATY.test(v) || /_{2,}/.test(v) || (NOTHING.test(v) && el.readOnly) ? "" : v;
    return words(boxFor(el), el) || (isSearch ? "" : v);
  }
  // what was chosen, kept inside the box as a short list of its own (workday's "items selected"), not the list to choose from
  const pills = (x, box) => { const o = inside(x, '[role="option"], li'); return o.length > 0 && o.length <= 12 && !o.some((y) => y.getAttribute("aria-selected") === "false") && x.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom + 2 && !/^(absolute|fixed)$/.test(getComputedStyle(x).position); };
  // the words in a drawn control that aren't its prompt or its question
  function words(box, el) {
    const out = [];
    let n = 0;
    const go = (x, faded) => {
      if (++n > 500) return;
      if (x.nodeType === 3) { const t = x.nodeValue.replace(/[\u200b\ufeff]/g, "").trim(); if (t && !faded && !(x.parentElement && hiddenEl(x.parentElement))) out.push(t); return; }
      if (x.nodeType !== 1 || SKIP_TAG.test(x.tagName) || hiddenEl(x) || iconic(x)) return;
      if ((/^(menu|tooltip|dialog|status|alert|log)$/.test(roleOf(x)) || (roleOf(x) === "listbox" && !(x !== box && pills(x, box)))) || x.getAttribute("aria-live") || (x.getAttribute("aria-hidden") === "true" && /icon|arrow|caret/i.test(clsOf(x)))) return;
      if (/^(LABEL|LEGEND)$/.test(x.tagName) && x !== box) return;
      // its list, hanging open under it
      if (x !== box && x.childElementCount > 1 && /^(absolute|fixed)$/.test(getComputedStyle(x).position) && x.getBoundingClientRect().top >= box.getBoundingClientRect().bottom - 6) return;
      if (x.tagName === "BUTTON" && x !== box && HELPY.test(textOf(x))) return;
      const f = faded || FADED.test(clsOf(x)) || x.hasAttribute("data-placeholder") || /placeholder/i.test(x.id || "");
      if (x.tagName === "INPUT" && x !== box) { if (x.type !== "hidden" && x.type !== "search" && !veiled(x) && x.value && !/search|filter/i.test(clsOf(x))) out.push(x.value); return; }
      for (const k of kidsOf(x)) go(k, f);
    };
    go(box, false);
    let t = out.join(" ").replace(/\s+/g, " ").trim();
    if (!/[\p{L}\p{N}]/u.test(t)) return ""; // only a drawn arrow or glass
    const q = el && askedOf.get(el);
    if (q) { if (flat(t) === flat(q)) return ""; if (flat(t).startsWith(flat(q)) && flat(q)) t = less(t, [q.trim(), q.replace(/[\s*:]+$/, "")]).replace(/^[\s*:]+/, ""); }
    if (/^[\W_]*(please )?(select|choose|pick)\b/i.test(t) || CHOOSE.test(t) || (PROMPT.test(t) && /(\.{2,}|…)\W*$/.test(t))) return "";
    return weak(t) && !/^\d+$/.test(t) ? (letters(t) === 1 ? t : "") : t.slice(0, 200);
  }
  const SITE = '#onetrust-consent-sdk, #onetrust-banner-sdk, [id*="cookie" i], [class*="cookie" i], [aria-label*="cookie" i], [id*="consent" i], [class*="consent" i], form[role="search"], [role="search"]';
  // cookie banners and site search aren't part of the application. a form's own "I consent" box is, whatever its id says
  const offSite = (el) => {
    let off = null;
    try { off = el.closest(SITE); } catch (e) { return false; }
    if (!off) return false;
    if (off === el || (off.querySelectorAll("input, select, textarea").length === 1 && !/cookie/i.test(off.id + " " + clsOf(off) + " " + textOf(off)) && !/search/i.test(roleOf(off)))) return false;
    return true;
  };
  const offForm = (el) => { try { return offSite(el) || !!el.closest('nav, header [role="menu"], [role="navigation"], [role="tablist"], [role="toolbar"], [class*="toolbar" i], trix-toolbar, footer, [role="menubar"]'); } catch (e) { return false; } };
  const ON = /(^|[\s_-])(active|selected|checked|on|current|chosen|pressed|ticked)([\s_-]|$)/i;
  function isOn(el) {
    if (el.tagName === "INPUT") return !!el.checked;
    for (const a of ["aria-checked", "aria-pressed", "aria-selected"]) { const v = el.getAttribute(a); if (v !== null) return v === "true"; }
    const s = el.getAttribute("data-state");
    if (s) return /^(checked|on|active|selected)$/.test(s);
    if (typeof el.checked === "boolean") return el.checked;
    const inner = el.querySelector('input[type="checkbox"], input[type="radio"]');
    if (inner) return inner.checked;
    return ON.test(clsOf(el)) || picked.has(el);
  }
  // how it looks, to tell whether pressing it changed anything when nothing says so
  const looks = (el) => { const s = getComputedStyle(el); return clsOf(el) + "|" + (el.getAttribute("style") || "") + "|" + s.backgroundColor + "|" + s.borderColor + "|" + s.color + "|" + (el.innerHTML || "").length + "|" + isOn(el); };
  const picked = new WeakSet(); // drawn options pressed on this page, for the ones that show it only by colour

  // the name a drawn control gives itself
  const ownName = (el) => {
    const root = el.getRootNode();
    const by = (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter((i) => i && i !== el.id).map((i) => (root.getElementById && root.getElementById(i)) || one("#" + CSS.escape(i))).filter((x) => x && !within(x, el)).map((x) => drawn(x, 220)).join(" ").trim();
    let lab = "";
    if (el.id) { const l = (root.querySelector && root.querySelector('label[for="' + CSS.escape(el.id) + '"]')) || one('label[for="' + CSS.escape(el.id) + '"]'); if (l) lab = drawn(l, 220); }
    const wrap = !by && !lab && el.closest && el.closest("label");
    return stripErr(by || lab || (wrap ? drawn(wrap, 220) : "") || el.getAttribute("aria-label") || el.getAttribute("label") || "");
  };
  // some lists take their answer for a name once they have one (aria-label="Bachelor's degree"): the question is still
  // the one read when it was empty
  const answered = (label, el) => { const v = askedOf.has(el) && flat(shows(el)); return !!v && flat(label) === v && flat(askedOf.get(el)) !== v; };
  const starred = (label, els) => /\*/.test(label) || els.some((e) => e.getAttribute("aria-required") === "true" || e.required === true || e.hasAttribute("required") || !!e.closest('[aria-required="true"], .required, .mandatory, .slds-is-required, .is-required')) || els.some((e) => { const h = e.getRootNode && e.getRootNode().host; return !!h && h.hasAttribute("required"); });

  // which part of a date a small box holds, from what it says of itself or the choices it gives
  const PART = [["year", /\b(years?|yyyy|yy|jahr|ann[eé]e|a[nñ]o|anno|ano|jaar|aaaa|jjjj)\b/i], ["month", /\b(months?|mm|mmm|monat|mois|mes|m[eê]s|mese|maand)\b/i], ["day", /\b(days?|dd|tag|jour|d[ií]a|giorno|dag|jj|tt)\b/i]];
  const split = (t) => String(t || "").replace(/[_\-.[\]]+|(?<=[a-z])(?=[A-Z])/g, " ");
  function partOf(el, said) {
    if (el.tagName === "SELECT") {
      const o = [...el.options].map((x) => x.text.trim());
      const nums = o.filter((x) => /^\d{1,2}$/.test(x)).map(Number);
      if (o.filter((x) => /^(19|20)\d\d$/.test(x)).length >= 2) return "year";
      if (o.filter((x) => MONTHS[flat(x)]).length >= 10 || (nums.length === 12 && Math.max(...nums) === 12)) return "month";
      if (nums.length >= 28 && Math.max(...nums) === 31) return "day";
      return null;
    }
    const t = [said, el.getAttribute("aria-label"), el.getAttribute("data-type"), el.getAttribute("placeholder"), el.getAttribute("title"), split(el.getAttribute("name")), split(el.id)].filter(Boolean).join(" ");
    for (const [p, re] of PART) if (re.test(t)) return p;
    const max = Number(el.getAttribute("aria-valuemax"));
    if (max === 12) return "month";
    if (max >= 28 && max <= 31) return "day";
    if (max >= 1900) return "year";
    return null;
  }
  // month names in the page's language and the common ones, to their numbers
  const MONTHS = (() => {
    const m = {};
    for (const l of [document.documentElement.lang, "en", "fr", "de", "es", "it", "nl", "pt"]) for (const f of ["long", "short"]) for (let i = 0; i < 12; i++) {
      try { const k = flat(new Intl.DateTimeFormat(l || "en", { month: f }).format(new Date(2021, i, 15))); if (k && !m[k]) m[k] = i + 1; } catch (e) {}
    }
    m.sept = 9;
    return m;
  })();
  // the order a page writes its dates in, from words like (MM/DD/YYYY): ["month","day","year"]
  function orderIn(t) {
    const m = String(t || "").match(/\b(d{1,2}|j{1,2}|t{1,2}|g{1,2}|m{1,4}|y{2,4}|a{4})\s?[\s./-]\s?(d{1,2}|t{1,2}|g{1,2}|m{1,4})\s?[\s./-]\s?(d{1,2}|j{4}|y{2,4}|a{4})\b/i);
    if (!m) return null;
    const p = (g) => (/^m/i.test(g) ? "month" : /^(y|a{3})/i.test(g) || /^j{4}$/i.test(g) ? "year" : "day");
    const o = [p(m[1]), p(m[2]), p(m[3])];
    return new Set(o).size === 3 ? o : null;
  }

  // ---- native radio buttons: the words of each choice, tied to it or only beside it
  const RADIO = 'input[type="radio"]';
  const nameless = (el) => { let c = null; for (let n = outOf(el), i = 0; n && i < 9; n = outOf(n), i++) if (n.nodeType === 1 && inside(n, RADIO).length > 1) { c = n; break; } return c ? inside(c, RADIO).filter((x) => x.name === el.name) : [el]; };
  const groupOf = (el) => {
    const g = el.name ? radioGroup(el) : [];
    // each button in a component of its own: the others stand beside it
    return g.length > 1 || (el.name && el.getRootNode() === document) ? g : nameless(el);
  };
  // a table of radio buttons ("Excellent / Good / Fair" across the top): each in its own cell of the question's row
  const acrossRow = (group) => { const c = group.map((g) => g.closest("td, th")); return group.length > 1 && c.every(Boolean) && new Set(c).size === c.length && c.every((x) => x.parentElement === c[0].parentElement); };
  function headOf(el) {
    const c = el.closest("td, th"), row = c.parentElement, t = c.closest("table");
    const own = textOf(c);
    if (own) return own;
    const i = [...row.children].indexOf(c);
    for (const r of t ? t.rows : []) { if (r === row) break; const h = r.cells[i]; if (h && !h.querySelector("input, select, textarea")) { const x = textOf(h); if (x) return x; } }
    return "";
  }
  const optWords = new WeakMap();
  function optionText(g) {
    const own = tied(g);
    if (own) return own;
    const c = optWords.get(g);
    if (c) return c;
    const group = groupOf(g);
    const last = group[group.length - 1];
    let t = acrossRow(group) ? headOf(g) : "";
    if (!t) {
      // "( ) Male ( ) Female" or "Male ( ) Female ( )": the last one says which side the words are on
      const side = wordsAround([last], { after: true });
      t = (side.t && side.level < 3 ? wordsAround([g], { after: true }).t : wordsAround([g]).t) || g.value;
    }
    optWords.set(g, t);
    return t;
  }
  // a tick box or radio kept out of sight behind its own drawn label
  const pressable = (el) => { const l = (el.labels && el.labels[0]) || el.closest("label"); if (l && shown(l)) return true; const p = el.parentElement; return !!p && shown(p) && p.getBoundingClientRect().height < 80 && getComputedStyle(el).display !== "none"; };

  // ---- file boxes
  const FILE_ELSEWHERE = /^\W*((datei(en)?|dokumente?|fichiers?|documents?|archivos?|ficheros?|documentos?|ficheiros?|arquivos?|files?|bestand(en)?|fil(er)?|tiedosto|pliki?|soubor(y)?|f[aá]jl|dosya)\s.{0,24}(ausw[aä]hlen|w[aä]hlen|hochladen|hinzuf[uü]gen|kiezen|uploaden|selecteren|toevoegen|kiv[aá]laszt[aá]sa|felt[oö]lt[eé]se|se[cç]|y[uü]kle)|(choisir|s[eé]lectionner|t[eé]l[eé]verser|joindre|ajouter|d[eé]poser|elegir|seleccionar|subir|cargar|adjuntar|a[nñ]adir|scegli|seleziona|carica|allega|aggiungi|escolher|selecionar|carregar|anexar|kies|selecteer|v[aä]lj|ladda upp|l[aä]gg till|v[aæ]lg|velg|last opp|valitse|wybierz|prze[sś]lij|dodaj|za[lł][aą]cz|vyberte|nahr[aá]t)\s.{0,16}(fichiers?|documents?|archivos?|ficheros?|documentos?|files?|ficheiros?|arquivos?|documenti?|bestand(en)?|fil(er)?|dokument\w*|tiedosto|pliki?|soubor\w*)|durchsuchen|hochladen|parcourir|t[eé]l[eé]verser|examinar|sfoglia|bladeren|bl[aä]ddra|gennemse|przegl[aą]daj|proch[aá]zet|g[oö]zat|选择文件|上传文件|ファイルを選択|파일 선택)\W*$/iu;
  const FILEY_EN = /^[\W_]*(or )?((please )?(choose|select|browse|upload|attach|add|pick)( for)?( an?| your| the| this| from)?( [\w'’é]+){0,3} (files?|documents?|pdf|computer|device|cv|r[eé]sum[eé]|transcripts?|certificates?|statements?|photos?|images?|attachments?)( .{0,30})?|(browse|upload|attach|attachment)s?( .{0,25})?|drag.{0,40}(drop|here|upload).{0,60}|drop.{0,40}(here|upload|browse|file).{0,40})[\W_]*$/i;
  const FILEY = { test: (t) => FILEY_EN.test(t) || FILE_ELSEWHERE.test(t) };
  // the words that only tell how to add a file: "Drag & drop your files or browse", "No file chosen", "PDF, max 5 MB"
  const HOWTO = /\b(or )?(please )?(select|choose|browse|drag|drop|upload|attach|add|pick)\b[^.?!*]{0,60}?\b(files?|documents?|here|upload|browse|computer|device)\b|\bno files? (chosen|selected|uploaded)( yet)?\b|\bbrowse\b|\bpowered by \w+|\b(max(imum)?|up to|size|limit)\b[^.]{0,30}\b(mb|kb)\b\.?|\b(accepted|allowed|supported)?\s*(file )?(types?|formats?)?:?\s*\b(pdf|docx?|jpe?g|png|rtf|odt|txt)\b[\s,/|and]*/gi;
  const FILE_NAME = /(^|[\s"'(])[\w][\w\-(). ]{1,80}\.(pdf|docx?|rtf|odt|jpe?g|png|heic|tiff?)\b/i;
  const given = new WeakSet(); // boxes a file was handed to on this page
  // what a person presses to open a hidden file box
  function openerOf(el) {
    const l = (el.labels && el.labels[0]) || el.closest("label");
    if (l && shown(l)) return l;
    for (let n = el.parentElement, i = 0; n && i < 6; n = n.parentElement, i++) {
      if (/^(BODY|FORM|MAIN)$/.test(n.tagName) || n.getBoundingClientRect().height > 420 || n.querySelectorAll('input[type="file"]').length > 1) break;
      const b = [...n.querySelectorAll('button, [role="button"], label, [tabindex="0"], [class*="drop" i], [class*="upload" i], a')].find((x) => shown(x) && !within(el, x));
      if (b) return b;
      if (shown(n) && n.getBoundingClientRect().height < 400 && /drop|upload/i.test(clsOf(n))) return n;
    }
    return null;
  }
  // the whole thing drawn round a file box: outward while there's nothing in it but how to add a file
  function fileRound(el) {
    let best = el;
    for (let n = outOf(el), i = 0; n && i < 9; n = outOf(n), i++) {
      if (n.nodeType !== 1 || /^(FORM|FIELDSET|BODY|TABLE|MAIN)$/.test(n.tagName) || inside(n, 'input[type="file"]').length > 1 || others(n, [el])) break;
      if (letters(drawn(n, 400).replace(HOWTO, " ").replace(/(^|[^\p{L}])(or|and|here|to|your|an?|the|files?|from|click)(?![\p{L}])/giu, " ")) > 1) break;
      best = n;
    }
    return best;
  }
  const fileShown = (el) => { for (let n = el, i = 0; n && i < 5; n = outOf(n), i++) { if (n.querySelectorAll && n.querySelectorAll('input[type="file"]').length > 1) return false; if (n.getBoundingClientRect().height > 420) return false; const t = n.nodeType === 1 ? textOf(n) : ""; if (FILE_NAME.test(t.replace(/\b(e\.?g\.?|for example)[^.]*\.\w+/gi, ""))) return true; } return false; };

  const pointed = (el) => { for (let n = el, i = 0; n && i < 3; n = outOf(n), i++) if (n.nodeType === 1 && (getComputedStyle(n).cursor === "pointer" || n.hasAttribute("onclick") || n.getAttribute("tabindex") === "0" || n.tagName === "BUTTON")) return n; return null; };
  // what opens a window to search in, beside a box: "Look up Country", "Launch lookup modal", a magnifying glass
  const SEEKS = /look[\s_-]?up|\bprompt\b|ps_?prompt|magnif|value ?help|nachschlagen|suchhilfe/i;
  function seekerOf(el) {
    const r = el.getBoundingClientRect();
    for (let n = outOf(el), i = 0; n && i < 4; n = outOf(n), i++) {
      if (n.nodeType !== 1 || others(n, [el])) break;
      for (const b of n.querySelectorAll('a, button, img, [role="button"], input[type="image"], input[type="button"]')) {
        const c = b.getBoundingClientRect();
        if (!shown(b) || c.left < r.left || Math.abs(c.top + c.bottom - r.top - r.bottom) > 52) continue;
        const pic = b.querySelector("img");
        if (/^\W*(clear|remove|delete)\b/i.test(b.getAttribute("aria-label") || b.getAttribute("title") || "")) continue;
        if (SEEKS.test([b.getAttribute("aria-label"), b.title, b.alt, b.id, clsOf(b), pic && pic.alt, pic && pic.title, textOf(b)].join(" "))) return b.closest('a, button, [role="button"]') || b;
      }
    }
    return null;
  }

  const kept = new WeakMap(); // a list -> what it offers, once it has been opened and read
  const lists = new WeakSet(); // home-made lists found while they were empty
  const sets = new Map(); // a drawn choice's id -> its options' elements
  const ACTION = /^\W*(save|next|continue|back|previous|cancel|submit|add|remove|edit|delete|upload|browse|choose file|help|log ?(in|out)|sign ?(in|up|out)|register|apply|start|view|print|download|search|clear|reset|close|open|menu|more|home|ok|okay|done|finish|update|create|send|share|copy|expand|collapse|show|hide|skip|exit|details|bold|italic|underline|learn more|read more|get started)\b/i;

  // ---- every question on the page: the native boxes, and the ones drawn out of other things
  const NOISE = /^\W*(on|off|yes|no|oui|non|ja|nein|s[ií])(\W+(on|off|yes|no|oui|non|ja|nein|s[ií]))?\W*$/i;
  function items() {
    budget = Date.now() + 2500;
    const out = [];
    const taken = []; // boxes whose insides are already spoken for
    const isTaken = (el) => taken.some((t) => within(el, t));
    // the boxes in an editor's own row of buttons (heading size, font) ask nothing
    const inTools = (e) => { const t = e.closest('[role="toolbar"], [class*="toolbar" i], trix-toolbar'); return !!t && t.querySelectorAll('button, [role="button"]').length > 2; };
    const natives = all("input, textarea, select").filter((e) => !e.disabled && !offSite(e) && !inTools(e));
    // a calendar's own month and year boxes aren't questions
    const inCalendar = (el) => {
      const c = el.closest('[class*="calendar" i], [class*="datepicker" i], [class*="picker-panel" i], .pika-single');
      if (!c || !(el.tagName === "SELECT" ? /^(month|year)$/.test(partOf(el) || "") : /^((19|20)\d\d|\d{1,2})$/.test(String(el.value || "").trim()))) return false;
      return [...c.querySelectorAll("td, button, span, div, a")].filter((x) => x.childElementCount === 0 && /^\d{1,2}$/.test((x.textContent || "").trim())).length >= 20;
    };
    const put = (el, o) => {
      if (o.label) askedOf.set(el, o.label);
      out.push({ el, ...o, filled: typeof o.filled === "function" ? o.filled() : !!o.filled });
    };
    // the question of a box: what's tied to it, else the words around it
    const question = (el, around) => {
      const whole = tied(el);
      const named = tied(el, true); // without its placeholder
      if (answered(named, el)) return askedOf.get(el);
      if (!weak(named) && !PROMPT.test(named)) return whole;
      const hint = weak(whole) ? "" : whole;
      const a = wordsAround(around || [el]);
      if (!hint) return a.t || labelFor(el);
      const near = a.t && !a.head && a.level <= 3 && a.t.length <= 110;
      if (!near) return hint;
      // the placeholder may be the whole question ("City where you live"), or an example or prompt under one drawn apart
      return flat(a.t).includes(flat(hint)) ? a.t : flat(hint).includes(flat(a.t)) ? hint : a.t + " " + hint;
    };

    // native boxes kept out of sight behind a drawn list or an editor: one question each, worked through what's drawn
    const faces = new Map();
    for (const el of natives) {
      const tag = el.tagName;
      if ((tag !== "SELECT" && tag !== "TEXTAREA") || !veiled(el)) continue;
      const f = faceOf(el, tag === "SELECT" ? LISTY : EDITY);
      if (f) { faces.set(el, f); taken.push(f); if (tag === "SELECT") inBox.set(el, f); }
    }

    // one date asked in two or three small boxes: whose question it is, and which box is which part
    const partOfDate = new Map();
    const small = natives.filter((e) => (e.tagName === "SELECT" || /^(text|tel|number)$/.test(typeOf(e))) && (visible(e) || faces.has(e)) && (!isTaken(e) || faces.has(e)));
    const tiny = (x) => {
      if (x.tagName !== "SELECT") return (x.maxLength > 0 && x.maxLength <= 4) || x.getBoundingClientRect().width <= 110;
      const o = [...x.options].filter((y) => y.value !== "");
      return o.length > 1 && o.filter((y) => /^\d{1,4}$/.test(y.text.trim()) || MONTHS[flat(y.text)] || /^\d{1,2}\W+\p{L}+$/u.test(y.text.trim())).length >= o.length * 0.7;
    };
    for (const el of small) {
      if (partOfDate.has(el) || !tiny(el)) continue;
      for (let a = el.parentElement, i = 0; a && i < 6; a = a.parentElement, i++) {
        const g = small.filter((x) => within(x, a));
        if (g.length < 2) continue;
        if (g.length > 3 || !g.every(tiny)) break;
        let parts = g.map((x) => partOf(x, tied(x)));
        const around = wordsAround(g);
        if (g.length === 3 && (parts.some((p) => !p) || new Set(parts).size < 3)) {
          const len = g.map((x) => x.maxLength);
          const o = orderIn(around.t) || orderIn(textOf(a)) || orderIn(g.map((x) => x.placeholder || "").join("/"));
          if (o && DATE_WORDS.test(around.t + " " + textOf(a)) && !(len[0] === 4 && o[0] !== "year")) parts = o;
        }
        if (parts.every(Boolean) && new Set(parts).size === g.length && parts.includes("year") && !weak(around.t)) g.forEach((x, k) => partOfDate.set(x, { part: parts[k], q: around.t, group: g }));
        break;
      }
    }
    const PARTWORD = { day: "Day", month: "Month", year: "Year" };

    const groups = new Set();
    for (const el of natives) {
      const type = typeOf(el);
      if (/^(hidden|submit|button|reset|image|range|color)$/.test(type) || (!faces.has(el) && (el.getAttribute("aria-hidden") === "true" || (el.closest('[aria-hidden="true"]') && veiled(el))))) continue;
      if (type === "radio") {
        const group = groupOf(el);
        if (groups.has(group[0]) || isTaken(el)) continue;
        groups.add(group[0]);
        const live = group.filter((g) => !g.disabled && (visible(g) || pressable(g)));
        if (!live.length) continue;
        const options = live.map(optionText);
        let label = live.every((g) => tied(g)) ? groupLabel(live[0]) : "";
        if (!label || label === el.name || options.includes(label) || weak(less(label, options))) {
          const named = ownName(live[0].closest('[role="radiogroup"], fieldset') || live[0].parentElement);
          label = (weak(named) || options.includes(named) ? "" : named) || wordsAround(live, { without: options }).t || label || el.name;
        }
        put(live[0], { label, type, name: el.name || undefined, options, required: starred(label, live), filled: group.some((g) => g.checked) });
        continue;
      }
      if (isTaken(el) && !faces.has(el)) continue;
      if (type === "checkbox") {
        if (!visible(el) && !pressable(el)) continue;
        let label = tied(el);
        if (letters(label) < 2 || NOISE.test(label)) { const a = wordsAround([el], { after: true }), b = wordsAround([el]); label = (NOISE.test(a.t) || !a.t ? b.t : a.t) || label; }
        put(el, { label, type, name: el.name || undefined, required: el.required || el.getAttribute("aria-required") === "true" || /\*\s*$|\*\s*\(/.test(label), filled: el.checked });
        continue;
      }
      if (type === "file") {
        const opener = visible(el) && !veiled(el) ? el : openerOf(el);
        if (!opener) continue;
        const box = opener === el ? el : (() => { let n = el; while (n && !within(opener, n)) n = outOf(n); return n || el; })();
        const own = tied(el);
        let label = own;
        if (weak(own) || FILEY.test(own)) {
          // "Browse" and "Drop a file here" ask nothing: the words above them do
          const a = wordsAround([fileRound(opener)], { before: true }).t;
          label = a || own || drawn(opener, 120);
        }
        put(el, { label, type, name: el.name || undefined, required: el.required || starred(label, [el]), filled: !isEmpty(el) || given.has(el) || fileShown(box) });
        continue;
      }
      const date = partOfDate.get(el);
      if (el.tagName === "SELECT") {
        const face = faces.get(el);
        if ((!face && !visible(el)) || inCalendar(el)) continue;
        const real = [...el.options].filter((o) => o.value !== "" && !PLACEHOLDER.test(o.text));
        const label = date ? date.q + " " + PARTWORD[date.part] : question(el, face ? [el, face] : undefined);
        put(el, { label, type, part: date && date.part, how: face ? "list" : undefined, many: el.multiple || undefined, name: el.name || undefined, autocomplete: el.autocomplete || undefined,
          options: real.length > (face ? 1 : -1) ? [...el.options].map((o) => o.text.trim()) : kept.get(el), required: el.required || starred(label, [el]), filled: face ? !!shows(el) || !isEmpty(el) : !isEmpty(el) });
        continue;
      }
      if (el.tagName === "TEXTAREA") {
        const face = faces.get(el);
        const edit = face && editIn(face);
        if (edit) { taken.push(edit); put(edit, { label: question(el, [el, face]), type, how: "rich", name: el.name || undefined, required: starred(tied(el), [el]), filled: () => !!shows(edit) }); continue; }
        if (!visible(el)) continue;
        const label = question(el);
        put(el, { label, type, name: el.name || undefined, maxLength: el.maxLength > 0 && el.maxLength < 1000 ? el.maxLength : undefined, required: el.required || el.getAttribute("aria-required") === "true" || (/\*/.test(label) && label.length < 200), filled: !isEmpty(el) });
        continue;
      }
      // a box to type in, or one that only looks it
      const near = clsOf(el) + " " + clsOf(el.parentElement);
      const pops = el.getAttribute("aria-haspopup") || "";
      const roled = roleOf(el) === "combobox" || !!el.closest('[role="combobox"]') || /^(list|both)$/i.test(el.getAttribute("aria-autocomplete") || "");
      const combo = roled || (type !== "tel" && (/^(listbox|true)$/.test(pops) || (LISTY.test(near) && !datey(near)) || /^\W*(search|start typing|begin typing|type to (search|find))\b/i.test(el.getAttribute("placeholder") || "") || !!el.closest('[class*="select2" i], [class*="react-select" i], [class*="combobox" i], [class*="autocomplete" i], [class*="typeahead" i]')));
      if (type === "search" && !combo) continue; // the site's own search
      const box = boxFor(el);
      const locked = el.readOnly || el.getAttribute("aria-readonly") === "true" || keysOf(el) === "none";
      // answered from a window of its own (peoplesoft's codes, power pages' records)
      if (!roled && type === "text" && shown(el) && seekerOf(el)) {
        const label = question(el);
        if (!datey(near + " " + el.id) && !asksDate(label)) { put(el, { label, type: "text", how: "lookup", name: el.name || undefined, required: el.required || starred(label, [el]), filled: !isEmpty(el) }); continue; }
      }
      const oneTime = /one-time-code/.test(el.autocomplete || "");
      const h0 = el.getRootNode().host;
      const faint = !!h0 && shown(h0) && el.getBoundingClientRect().width > 60 && !weak(tied(el, true));
      if (veiled(el) && !oneTime && !faint ? !((combo || locked) && shown(box) && !clipped(box)) : !(visible(el) || locked)) continue;
      if (inCalendar(el)) continue;
      const label = date ? date.q + " " + PARTWORD[date.part] : question(el, combo || locked ? [box] : undefined);
      const host = el.getRootNode().host;
      const hint = el.getAttribute("placeholder") || "";
      const dates = !date && type !== "tel" && pops !== "listbox" && (datey(near + " " + el.id + " " + el.name + " " + (host ? host.tagName + " " + clsOf(host) : "")) || FORMATY.test(hint) || asksDate(label) || /^(date|month)/.test(type));
      const data = el.getAttribute("list") && one("#" + CSS.escape(el.getAttribute("list")));
      const say = { label, name: el.name || undefined, autocomplete: el.autocomplete || undefined, required: el.required || starred(label, [el]) };
      if (data) { put(el, { ...say, type: "text", how: "datalist", combo: true, options: [...data.querySelectorAll("option")].map((o) => o.value || o.text).slice(0, 400), filled: !isEmpty(el) }); continue; }
      if (dates && (combo || locked)) {
        put(el, { ...say, type: "text", how: "date", filled: () => !!shows(el) });
        if (box !== el) taken.push(box);
        continue;
      }
      if (locked) {
        // can't be typed in: a list to open, or a box the page works out by itself
        if (!combo && !PROMPT.test(hint)) continue;
        put(el, { ...say, type: "select", how: "list", aria: true, options: kept.get(el), filled: () => !!shows(el) });
        if (box !== el) taken.push(box);
        continue;
      }
      if (combo && getComputedStyle(el).display === "none") {
        // the drawn list keeps its answer in a box nobody can type in
        put(el, { ...say, type: "select", how: "list", aria: true, options: kept.get(el), filled: () => !!shows(el) });
        if (box !== el) taken.push(box);
        continue;
      }
      if (combo) {
        put(el, { ...say, type: "text", how: "list", combo: true, options: kept.get(el), many: el.getAttribute("aria-multiselectable") === "true" || undefined, filled: () => !!shows(el) });
        if (box !== el) taken.push(box);
        continue;
      }
      const tel = type === "tel" || /\b(phone|mobile|telephone|t[eé]l[eé]phone|cell)\b/i.test(label);
      // a country code of its own beside a phone box is part of the phone's question, unless it has a label
      if (tel) { const c = codeBeside(el); if (c && (weak(ownName(c)) || /flag|country|phone/i.test(ownName(c)) && !/\bcode\b/i.test(ownName(c)))) taken.push(c); }
      const v = String(el.value || "").trim();
      const blank = !v || FORMATY.test(v) || /_{2,}/.test(v) || (tel && v.replace(/\D/g, "").length <= 4 && /^[+()\d\s-]*$/.test(v));
      put(el, { ...say, type, how: dates && type === "text" ? "date" : tel ? "tel" : undefined, part: date && date.part, maxLength: el.maxLength > 0 && el.maxLength < 1000 ? el.maxLength : undefined,
        required: el.required || el.getAttribute("aria-required") === "true" || /\*/.test(label) && label.length < 200, filled: !blank });
    }

    // dropdowns that are a button, or a box with a role, opening a list (lightning's comboboxes, most new kits)
    const mine = (el) => out.some((x) => within(x.el, el) || within(el, x.el));
    for (const el of all('[role="combobox"], [aria-haspopup="listbox"]')) {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.disabled || isTaken(el) || offForm(el) || !shown(el) || mine(el)) continue;
      const box = boxFor(el);
      let label = less(tied(el), [textOf(el)]) || ownName(el);
      if (answered(label, el)) label = askedOf.get(el);
      if (weak(label) || PROMPT.test(label)) label = wordsAround([box]).t || label;
      if (label) askedOf.set(el, label);
      put(el, { label, type: "select", how: "list", aria: true, options: kept.get(el) || ariaOptions(el), name: el.getAttribute("name") || undefined, required: starred(label, [el]), filled: () => !!shows(el) });
      taken.push(box);
    }
    // tick boxes and switches made of something else
    for (const el of all('[role="checkbox"], [role="switch"]')) {
      if (el.tagName === "INPUT" || isTaken(el) || offForm(el) || !shown(el) || el.getAttribute("aria-disabled") === "true" || mine(el)) continue;
      let label = ownName(el);
      if (letters(label) < 2 || NOISE.test(label)) label = drawn(el, 220);
      if (letters(label) < 2 || NOISE.test(label)) { const a = wordsAround([el], { after: true }), b = wordsAround([el]); label = a.t && !NOISE.test(a.t) && a.level <= b.level ? a.t : b.t || a.t; }
      put(el, { label, type: "checkbox", how: "tick", required: starred(label, [el]), filled: isOn(el) });
    }
    // one of several, made of something else: radio roles, pressed buttons, an open list
    const choice = (group, holder) => {
      const options = group.map((g) => (roleOf(g) === "radio" && letters(drawn(g, 160)) < 1 ? ownName(g) : drawn(g, 160) || ownName(g)) || g.getAttribute("value") || "").map((t) => t.replace(/\s+/g, " ").trim());
      if (options.filter(Boolean).length < 2) return;
      let label = holder ? ownName(holder) : "";
      if (weak(label) || options.includes(label)) label = wordsAround(group, { without: options }).t;
      if (!label) return;
      const id = idOf(group[0]);
      sets.set(id, group.map((g, i) => ({ el: g, text: options[i] })));
      put(group[0], { label, type: "radio", how: "choice", options, required: starred(label, holder ? [holder, ...group] : group), filled: group.some(isOn) });
      group.forEach((g) => taken.push(g));
    };
    const heldBy = (el, role, sel) => { for (let n = outOf(el), i = 0; n && i < 12; n = outOf(n), i++) { if (roleOf(n) === role) return n; if (i < 6 && sel && inside(n, sel).length > 1) return n; } return null; };
    const byHolder = (sel, role) => {
      const m = new Map();
      for (const el of all(sel)) {
        if (el.tagName === "INPUT" || isTaken(el) || offForm(el) || !shown(el) || el.getAttribute("aria-disabled") === "true" || mine(el)) continue;
        const h = heldBy(el, role, sel);
        if (h) m.set(h, [...(m.get(h) || []), el]);
      }
      return m;
    };
    for (const [h, g] of byHolder('[role="radio"]', "radiogroup")) if (g.length > 1) choice(g, h);
    for (const [h, g] of byHolder('button[aria-pressed], [role="button"][aria-pressed]', "group")) if (g.length > 1 && g.length < 12 && !g.some((x) => ACTION.test(drawn(x, 60)))) choice(g, h);
    for (const el of all('[role="listbox"]')) {
      if (isTaken(el) || offForm(el) || !shown(el) || clipped(el) || mine(el) || all('[aria-controls="' + CSS.escape(el.id || "-") + '"], [aria-owns="' + CSS.escape(el.id || "-") + '"]').length) continue;
      const g = inside(el, '[role="option"]').filter(shown);
      if (g.length > 1 && g.length < 60) choice(g, el);
    }
    // a date drawn as separate little day, month and year parts in one frame
    for (const el of all('[role="spinbutton"]')) {
      if (el.tagName === "INPUT" || isTaken(el) || !shown(el) || offForm(el)) continue;
      let h = outOf(el);
      for (let i = 0; h && i < 6 && inside(h, '[role="spinbutton"]').length < 2; h = outOf(h), i++);
      const seg = h ? inside(h, '[role="spinbutton"]').filter((x) => x.tagName !== "INPUT") : [];
      if (seg.length < 2 || !seg.some((x) => partOf(x) === "year")) continue;
      const box = boxFor(h);
      let label = ownName(roleOf(h) === "group" ? h : heldBy(el, "group") || h);
      if (weak(label)) label = wordsAround([box]).t;
      put(h, { label, type: "text", how: "parts", required: starred(label, [h, el]), filled: seg.every((x) => x.hasAttribute("aria-valuenow") || /\d/.test(textOf(x))) });
      taken.push(h);
    }
    // editors with bold and italic buttons, and plain boxes the page lets you write in
    for (const el of all('[contenteditable="true"], [contenteditable=""], iframe')) {
      if (isTaken(el) || !shown(el) || clipped(el) || (el.tagName === "IFRAME" ? !bodyOf(el) : roleOf(el) === "spinbutton" || offForm(el)) || mine(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 18 || r.width < 80) continue;
      const round = editorRound(el);
      const bar = barAbove(round) || barAbove(el);
      let label = ownName(el);
      if (weak(label)) label = wordsAround(bar ? [bar, round] : [round]).t;
      put(el, { label, type: "textarea", how: "rich", required: starred(label, [el]), filled: () => !!shows(el) });
      taken.push(round);
    }

    // ---- things a school's own developers drew, with nothing to say what they are
    const leaves = elements().filter((e) => e.childElementCount === 0 && !SKIP_TAG.test(e.tagName) && !/^(INPUT|SELECT|TEXTAREA|A|LABEL|IFRAME|BR|HR|IMG)$/.test(e.tagName));
    // a list: a prompt ("Select country", "-- Choose --") in a box that takes a press
    const holdsList = (e) => { const b = frameRound(pointed(e) || e); return LISTY.test(clsOf(b)) || inside(b, 'li, [class*="item" i], [class*="option" i], [data-value]').filter((x) => !shown(x)).length > 1; };
    const prompts = leaves.filter((e) => { const t = (e.textContent || "").trim(); return t.length < 60 && PROMPT.test(t) && !FILEY.test(t) && !/\b(files?|documents?|date)\b/i.test(t) && (/[….]{1,3}\W*$|^\W*-/.test(t) || t.split(/\s+/).length > 1 || holdsList(e)); });
    for (const e of prompts) {
      const p = pointed(e);
      if (!p || !shown(e) || isTaken(e) || offForm(e) || mine(p) || e.closest("a[href], [type=submit]") || prompts.filter((x) => x.textContent === e.textContent).length > 6) continue;
      const box = frameRound(p);
      const q = wordsAround([box]);
      if (!q.t || q.level > 5) continue;
      inBox.set(box, box); lists.add(box);
      put(box, { label: q.t, type: "select", how: "list", aria: true, options: kept.get(box), required: starred(q.t, [box]), filled: false });
      taken.push(box);
    }
    for (const el of elements()) if (lists.has(el) && !isTaken(el) && shown(el)) { const q = askedOf.get(el) || wordsAround([el]).t; put(el, { label: q, type: "select", how: "list", aria: true, options: kept.get(el), required: starred(q, [el]), filled: !!words(el, el) }); taken.push(el); }
    // one of several: a row of short buttons or cards after a question
    const rows = new Map();
    for (const e of all('button, [role="button"], [class*="pill" i], [class*="chip" i], [class*="card" i], [class*="option" i], [class*="choice" i], [class*="tile" i], [class*="toggle" i], [onclick], [tabindex="0"]')) {
      if (e.tagName === "INPUT" || e.tagName === "A" || e.type === "submit" && e.form && !/pill|chip|option|choice|toggle/i.test(clsOf(e)) || isTaken(e) || offForm(e) || mine(e)) continue;
      const p = outOf(e);
      if (p) rows.set(p, [...(rows.get(p) || []), e]);
    }
    for (const [, g] of rows) {
      if (g.length < 2 || g.length > 9 || !g.every((x) => shown(x) && (getComputedStyle(x).cursor === "pointer" || x.tagName === "BUTTON"))) continue;
      const t = g.map((x) => drawn(x, 90));
      if (t.some((x) => !x || x.length > 60 || ACTION.test(x) || /^[\W\d]*$/.test(x)) || new Set(t).size < g.length) continue;
      const kind = (x) => x.tagName + "|" + clsOf(x).split(/\s+/).filter((c) => c && !ON.test(c)).sort().join(".");
      if (new Set(g.map(kind)).size > 1) continue;
      const q = wordsAround(g, { without: t });
      if (q.level > 3 || letters(q.t) < 4 || (q.head && !/\?|\*/.test(q.t))) continue;
      choice(g, null);
    }
    // a tick box: a small empty square before a sentence that agrees to something
    const real = all('input[type="radio"], input[type="checkbox"], [role="radio"], [role="checkbox"], [role="switch"], [role="menuitemradio"]');
    const halfOf = (e) => { for (let n = e, i = 0; n && i < 4; n = outOf(n), i++) { if (n.nodeType === 1 && n.getBoundingClientRect().height > 70) break; if (real.some((x) => within(x, n))) return true; } return false; };
    for (const e of leaves) {
      const r = e.getBoundingClientRect();
      if (r.width < 9 || r.width > 34 || Math.abs(r.width - r.height) > 4 || (e.textContent || "").trim().length > 1 || !pointed(e) || !shown(e) || isTaken(e) || offForm(e) || mine(e) || halfOf(e)) continue;
      const s = getComputedStyle(e);
      if (parseFloat(s.borderTopWidth) < 1 && !/check|tick/i.test(clsOf(e))) continue;
      const a = wordsAround([e], { after: true });
      if (a.level > 3 || !/\b(i|we|my|yes|agree|confirm|certify|consent|accept|declare|understand|authori[sz]e)\b/i.test(a.t)) continue;
      put(e, { label: a.t, type: "checkbox", how: "tick", required: /\*/.test(a.t), filled: isOn(e) });
      taken.push(e);
    }
    // somewhere to drop a file, or a button that opens the file picker, with no file box of its own to be seen
    for (const e of all('button, [role="button"], [class*="dropzone" i], [class*="drop-zone" i], [class*="drop_zone" i], [class*="uploader" i], [class*="file-upload" i], [class*="fileupload" i]')) {
      const zone = /drop|upload/i.test(clsOf(e)) && !/^(BUTTON|A)$/.test(e.tagName);
      if (!shown(e) || isTaken(e) || offForm(e) || mine(e) || e.querySelector('input[type="file"]') || (!zone && !FILEY.test(drawn(e, 90))) || (zone && !/\b(drop|drag|upload|browse|choose|select)\b/i.test(textOf(e)) && !fileShown(e))) continue;
      const round = fileRound(e);
      const a = wordsAround([round], { before: true });
      const own = drawn(e, 90);
      const label = a.t && a.level <= 6 ? a.t : own;
      // a button and a drop area under the same words are one question
      const near = (() => { for (let n = outOf(e), i = 0; n && i < 4; n = outOf(n), i++) if (n.nodeType === 1 && n.getBoundingClientRect().height < 300 && out.some((x) => x.type === "file" && within(x.el, n) && (flat(x.label) === flat(label) || within(x.el, round)))) return true; return false; })();
      if (near) continue;
      put(e, { label, type: "file", how: "opener", required: starred(a.t, [e]), filled: given.has(e) || fileShown(e) });
      taken.push(e);
    }

    // in the order a person meets them, components' insides where the component stands
    const at = new Map(elements().map((e, i) => [e, i]));
    const path = (el) => { const p = []; for (let n = el; n; n = n.getRootNode && n.getRootNode().host) p.unshift(at.has(n) ? at.get(n) : 1e9); return p; };
    for (const x of out) x.path = path(x.el);
    out.sort((a, b) => { for (let i = 0; i < Math.max(a.path.length, b.path.length); i++) { const d = (a.path[i] ?? -1) - (b.path[i] ?? -1); if (d) return d; } return 0; });
    // the same words over two boxes (parent 1's and parent 2's "First name"): the later ones are numbered, counted over
    // filled and empty boxes alike so a box keeps its number whatever is filled
    const times = {};
    for (const x of out) {
      x.label = String(x.label || "").replace(/\s+/g, " ").trim().slice(0, 300);
      if (x.type === "checkbox") continue;
      x.label = inSection(x.el, x.label);
      if (!x.label || x.aria) continue;
      const k = x.label.toLowerCase();
      times[k] = (times[k] || 0) + 1;
      if (times[k] > 1) x.label += " (" + times[k] + ")";
    }
    budget = 0;
    return out.slice(0, 250);
  }

  // ---- a list being worked: what was on the page before it opened, and what it offers now
  let before = new WeakSet();
  let begunAt = null; // where the list being worked was pressed
  const OPTIONISH = '[role="option"], [role="menuitemradio"], [role="treeitem"]';
  const LINEISH = 'li, [role="menuitem"], [class*="option" i], [class*="item" i], [class*="result" i], [data-value], [data-option]';
  const inside = (box, sel) => elements().filter((x) => x !== box && matches(x, sel) && within(x, box));
  const stayed = new Map(); // a list that wouldn't shut after it was read: still its own question's, not part of the page
  const stillOut = (id) => { const l = stayed.get(id); if (l && l.isConnected && shown(l)) return l; stayed.delete(id); return null; };
  const nowOn = (id) => { elCache = null; before = new WeakSet(); const own = stillOut(id); for (const e of elements()) if (shown(e) && !clipped(e) && !(own && within(e, own))) before.add(e); };
  function begin(id) {
    nowOn(id);
    const el = byId(id);
    if (!el) return null;
    const box = boxFor(el);
    // where to press: the control itself when a press on it opens the list, else the part of the box made for it
    let press0 = el;
    if (el.tagName === "SELECT" || !shown(el) || clipped(el) || (el.tagName === "INPUT" && (el.type === "search" || el.getBoundingClientRect().width < 12))) press0 = [...box.querySelectorAll('[role="combobox"], [aria-haspopup], [tabindex="0"], [class*="selection" i], [class*="control" i], [class*="toggle" i], button')].find((x) => x !== el && shown(x) && !clipped(x)) || box;
    (box || el).scrollIntoView({ block: "center", inline: "nearest" });
    begunAt = idOf(press0);
    return { press: begunAt, box: idOf(box), shows: shows(el), open: el.getAttribute("aria-expanded") === "true" || !!stillOut(id) };
  }
  const controlled = (el) => {
    const out = [];
    const box = boxFor(el);
    for (const n of [el, box, ...box.querySelectorAll("[aria-controls], [aria-owns]")]) for (const a of ["aria-controls", "aria-owns"]) for (const i of (n.getAttribute(a) || "").split(/\s+/)) {
      const r = i && n.getRootNode();
      const l = i && ((r.getElementById && r.getElementById(i)) || one("#" + CSS.escape(i)));
      if (l && !out.includes(l)) out.push(l);
    }
    return out;
  };
  function choices(id) {
    elCache = null;
    const el = byId(id);
    if (!el) return { opts: [], busy: false, none: false, box: null, gone: true };
    const ok = (o) => shown(o) && !clipped(o);
    const fresh = (o) => !before.has(o);
    const box = boxFor(el);
    const lists0 = controlled(el).filter(ok);
    let c = lists0.flatMap((l) => inside(l, OPTIONISH)).filter(ok);
    if (!c.length) c = all(OPTIONISH).filter((o) => ok(o) && (fresh(o) || within(o, box)));
    if (!c.length) c = [...lists0.flatMap((l) => inside(l, LINEISH)), ...all(LINEISH).filter(fresh)].filter((o, i, a) => ok(o) && a.indexOf(o) === i);
    // no names at all: the lines that weren't there before the press, taken as a list when several alike sit together
    if (!c.length) {
      const by = new Map();
      for (const e of elements()) {
        if (e.childElementCount > 2 || before.has(e) || !ok(e) || SKIP_TAG.test(e.tagName)) continue;
        const t = drawn(e, 120);
        if (!t || t.length > 90) continue;
        const p = outOf(e);
        by.set(p, [...(by.get(p) || []), e]);
      }
      c = [...by.values()].filter((g) => g.length >= 2).sort((a, b) => b.length - a.length)[0] || [];
    }
    // the answer a control already shows, drawn like one of its options: not a choice on offer
    if (c.some(fresh) && !c.every(fresh)) c = c.filter((o) => fresh(o) || !within(o, box));
    if (c.length === 1 && within(c[0], box) && !lists0.length && flat(drawn(c[0], 200)) === flat(shows(el))) c = [];
    // a line inside a line (a component round its own text): the outer one, once. a wrapper round several lines isn't one
    const set = new Set(c);
    const text = new Map(c.map((o) => [o, drawn(o, 200)]));
    c = c.filter((o) => { for (let n = outOf(o), i = 0; n && i < 6; n = outOf(n), i++) if (set.has(n) && text.get(n) === text.get(o)) return false; return true; });
    const wraps = new Set();
    for (const o of c) for (let n = outOf(o), i = 0; n && i < 6; n = outOf(n), i++) if (set.has(n) && text.get(n) !== text.get(o)) wraps.add(n);
    c = c.filter((o) => !wraps.has(o));
    let busy = !!all('[aria-busy="true"]').find((x) => fresh(x) && ok(x));
    const opts = [];
    let none = false; // the list itself says nothing matches what was typed
    for (const o of c.slice(0, 500)) {
      const t = (text.get(o) || o.getAttribute("aria-label") || o.getAttribute("text") || "").trim();
      if (/^(loading|searching|fetching|please wait|chargement|recherche en cours|laden|l[aä]dt|wird geladen|suche l[aä]uft|cargando|buscando|caricamento|carregando|a carregar|bezig met|laddar|henter|laster|ładowanie|na[cč][ií]t[aá]n[ií]|y[uü]kleniyor|加载中|読み込み中|로딩)/i.test(t)) { busy = true; continue; }
      if (/^((no (results?|match(es)?|matching|options?|data|items?|records?|entries)|nothing found|not found|aucune?|keine?|nichts gefunden|sin (resultados|coincidencias)|no se (encontr|han encontrado)\w*|no hay|nessun[ao]?|nenhum[ao]?|sem resultados|geen (resultaten|opties)|inga (resultat|tr[aä]ffar)|ingen (resultater|treff|resultat)|ei tuloksia|brak( wynik[oó]w)?|nic nenalezeno|[zž][aá]dn[eé]|nincs|sonu[cç] (yok|bulunamad[ıi]))(?![\p{L}])|无结果|没有|未找到|該当|見つかりません|결과가 없)/iu.test(t)) { none = true; continue; }
      if (!t || /^(please enter \d|type \d|start typing|continue typing|\d+ results? )\b/i.test(t)) continue;
      opts.push({ id: idOf(o), text: t.slice(0, 200), on: isOn(o), off: o.getAttribute("aria-disabled") === "true" || /(^|[\s_-])disabled/.test(clsOf(o)) });
    }
    if (!opts.length && [...document.querySelectorAll('[class*="loading" i], [class*="searching" i], [class*="spinner" i]')].some((x) => ok(x) && fresh(x))) busy = true;
    if (!opts.length && !none) none = all('[class*="no-result" i], [class*="noresult" i], [class*="no-option" i], [class*="nooption" i], [class*="empty" i], [role="listbox"], [role="status"], li').some((x) => fresh(x) && ok(x) && /^(no (results?|match(es)?|matching|options?|data|items?|records?|entries)|nothing found|not found)\b/i.test(textOf(x)));
    return { opts, busy, none, box: typeBox(el), partial: c.length > 0 && longer(c[0]) };
  }
  // a dropdown of the site's own languages ("Deutsch", "English"), each in its own words. (a question about languages
  // on a page in German offers "Englisch")
  const OWN_NAMES = /^\W*(deutsch|fran[cç]ais|espa[nñ]ol|castellano|italiano|portugu[eê]s|nederlands|svenska|dansk|norsk|suomi|polski|[cč]e[sš]tina|magyar|t[uü]rk[cç]e|rom[aâ]n[aă]|ελληνικά|русский|українська|中文|简体中文|日本語|한국어|العربية)/i;
  function tongue() {
    for (const el of all("select")) {
      if (el.disabled || (!visible(el) && !boxFor(el))) continue;
      const o = [...el.options];
      const en = o.find((x) => /^\W*english(\W|$)/i.test(x.text));
      if (!en || en.selected || o.length > 40 || !o.some((x) => OWN_NAMES.test(x.text))) continue;
      el.value = en.value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    return false;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // the list once it has settled: open, loaded, and different from what it was (was: how it looked before typing)
  async function look(id, ms, was) {
    const t0 = Date.now();
    let last = "", still = 0, c = null;
    for (;;) {
      c = choices(id);
      if (c.gone) break;
      const sig = c.opts.length + ":" + c.opts.slice(0, 4).map((o) => o.text).join("|") + "|" + (c.opts.length ? c.opts[c.opts.length - 1].text : "");
      still = sig === last ? still + 1 : 0;
      last = sig;
      const t = Date.now() - t0;
      if (c.opts.length && !c.busy && still >= 2 && (was === undefined || was === null || sig !== was || t > 900)) break;
      if (c.none && !c.busy && still >= 8) break;
      if (t > ms && (!c.busy || t > ms + 5000)) break;
      await wait(60);
    }
    return { ...c, sig: last };
  }
  // where to type to search the list: a box that came with it, the box that has the cursor, or the control itself
  function typeBox(el) {
    const can = (x) => x && x.tagName === "INPUT" && !x.readOnly && !x.disabled && /^(text|search|tel|)$/.test(x.type) && keysOf(x) !== "none" && x.getAttribute("aria-readonly") !== "true" && x.getAttribute("aria-hidden") !== "true";
    let a = document.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    if (can(a) && (a === el || !before.has(a) || within(a, boxFor(el)))) return idOf(a);
    const came = elements().find((x) => can(x) && !before.has(x) && shown(x));
    if (came) return idOf(came);
    if (can(el)) return idOf(el);
    const inner = [...boxFor(el).querySelectorAll("input")].find((x) => can(x) && getComputedStyle(x).display !== "none");
    return inner ? idOf(inner) : null;
  }
  // the part of a list that scrolls, when there's more of it than is drawn
  function scroller(o) {
    for (let n = outOf(o), i = 0; n && i < 8; n = outOf(n), i++) if (n.nodeType === 1 && n.scrollHeight > n.clientHeight + 4 && /(auto|scroll|overlay)/.test(getComputedStyle(n).overflowY) && n !== document.body && n !== document.documentElement) return n;
    return null;
  }
  const longer = (o) => { const s = o && scroller(o); return !!s && s.scrollTop + s.clientHeight < s.scrollHeight - 4; };
  // further down a list that only draws what's in view, or loads more as it is scrolled. some redraw only once the list
  // has been still for a moment, so it waits to see other choices. null: that was all of it. top: back up to its start
  async function more(id, optId, top) {
    const o = byId(optId);
    const s = o && scroller(o);
    if (!s) return null;
    let c = choices(id);
    const says = (x) => x.opts.map((y) => y.text).join("|");
    const was = says(c);
    if (top && !s.scrollTop) return c;
    // the last one drawn comes to the top, so none is stepped over
    const last = c.opts.length && byId(c.opts[c.opts.length - 1].id);
    const step = last ? last.getBoundingClientRect().top - s.getBoundingClientRect().top - 4 : 0;
    s.scrollTop = top ? 0 : s.scrollTop + Math.max(40, s.clientHeight * 0.85, step);
    s.dispatchEvent(new Event("scroll"));
    for (const t0 = Date.now(); Date.now() - t0 < (c.busy ? 4000 : 480);) {
      await wait(45);
      c = choices(id);
      if (c.opts.length && says(c) !== was) return c;
    }
    return top ? c : null;
  }
  // every option of a list too long to draw at once, top to bottom
  async function readAll(id, ms) {
    const end = Date.now() + ms;
    const seen = new Map();
    let c = choices(id);
    for (;;) {
      for (const o of c.opts) if (!seen.has(o.text)) seen.set(o.text, o);
      if (!c.opts.length || Date.now() > end || seen.size > 400) break;
      const n = await more(id, c.opts[0].id);
      if (!n) break;
      c = n;
    }
    return [...seen.keys()];
  }
  // a press with everything a hand makes, for a control a plain click doesn't move
  function press(id) {
    const el = typeof id === "string" ? byId(id) : id;
    if (!el) return false;
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    // what a finger would land on inside it (components listen on their insides)
    let hit = document.elementFromPoint(x, y);
    while (hit && hit.shadowRoot) { const inner = hit.shadowRoot.elementFromPoint(x, y); if (!inner || inner === hit) break; hit = inner; }
    const link = hit && hit.closest && hit.closest("a[href]");
    const t = hit && within(hit, el) && !(link && link !== el && within(link, el)) ? hit : el;
    const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, pointerType: "mouse", pointerId: 1, isPrimary: true, width: 1, height: 1, detail: 1 };
    for (const k of ["pointerover", "pointerenter", "pointermove"]) t.dispatchEvent(new PointerEvent(k, o));
    for (const k of ["mouseover", "mouseenter", "mousemove"]) t.dispatchEvent(new MouseEvent(k, o));
    t.dispatchEvent(new PointerEvent("pointerdown", { ...o, buttons: 1, pressure: 0.5 }));
    const go = t.dispatchEvent(new MouseEvent("mousedown", { ...o, buttons: 1 }));
    if (go) {
      let f = t;
      while (f && !(f.matches && f.matches('input, textarea, select, button, a[href], [tabindex], [contenteditable="true"]'))) f = outOf(f);
      if (f && f.focus) enter(f);
      else quit();
    }
    t.dispatchEvent(new PointerEvent("pointerup", o));
    t.dispatchEvent(new MouseEvent("mouseup", o));
    if (t.isConnected) { if (t.click) t.click(); else t.dispatchEvent(new MouseEvent("click", o)); }
    return true;
  }
  function key(el, k, type) {
    const code = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, Delete: 46, ArrowDown: 40, ArrowUp: 38, End: 35 }[k] || (k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0);
    return el.dispatchEvent(new KeyboardEvent(type || "keydown", { key: k, code: k.length === 1 && /[a-z]/i.test(k) ? "Key" + k.toUpperCase() : /^\d$/.test(k) ? "Digit" + k : k === " " ? "Space" : k, keyCode: type === "keypress" ? k.charCodeAt(0) : code, which: type === "keypress" ? k.charCodeAt(0) : code, charCode: type === "keypress" ? k.charCodeAt(0) : 0, bubbles: true, cancelable: true, composed: true }));
  }
  const putRaw = (el, v) => Object.getOwnPropertyDescriptor(el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set.call(el, v);
  const deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  // the cursor goes into a box, or out of one. a browser only tells the page in front where its cursor is, and many controls
  // do nothing until they've heard: to a page that isn't in front (another tab, another screen of the app) it's said here
  let on = null;
  // the cursor in a box brings a phone's keyboard up, over the page and the app, though nobody is going to type. there
  // (__am.quiet) the box asks for none while the agent's cursor is in it. what the site itself asked for is put back when
  // the cursor leaves, and at once when a finger comes down on the box
  const hushed = new Map();
  const keysOf = (el) => (hushed.has(el) ? hushed.get(el) : el.getAttribute("inputmode"));
  function hush(el) {
    if (!window.__am || !window.__am.quiet || hushed.has(el)) return;
    hushed.set(el, el.getAttribute("inputmode"));
    el.setAttribute("inputmode", "none");
    for (const t of ["blur", "pointerdown"]) el.addEventListener(t, theirs, true);
  }
  function theirs(e) { if (e.isTrusted) unhush(e.currentTarget); }
  function unhush(el) {
    if (!hushed.has(el)) return;
    const was = hushed.get(el);
    hushed.delete(el);
    for (const t of ["blur", "pointerdown"]) el.removeEventListener(t, theirs, true);
    if (was === null) el.removeAttribute("inputmode"); else el.setAttribute("inputmode", was);
  }
  // the ones the cursor has left without the page being told
  const settle = () => { const a = deepActive(); for (const x of [...hushed.keys()]) if (x !== a && x.ownerDocument.activeElement !== x) unhush(x); };
  function enter(el) {
    const doc = el.ownerDocument;
    const now = () => (doc === document ? deepActive() : doc.activeElement);
    const from = now();
    if (from === el && (on === el || doc.hasFocus())) return;
    let heard = false;
    const ear = () => { heard = true; };
    hush(el);
    el.addEventListener("focus", ear, true);
    el.focus({ preventScroll: true });
    el.removeEventListener("focus", ear, true);
    settle();
    if (now() !== el) return;
    if (!heard && !doc.hasFocus()) {
      const left = on && on !== el && on.isConnected ? on : from !== el && from !== doc.body ? from : null;
      if (left) tell(left, ["blur", "focusout"], el);
      tell(el, ["focus", "focusin"], left);
    }
    on = el;
  }
  function quit(el) {
    const t = el || deepActive();
    if (!t || t === document.body || !t.blur) return;
    let heard = false;
    const ear = () => { heard = true; };
    t.addEventListener("blur", ear, true);
    t.blur();
    t.removeEventListener("blur", ear, true);
    if (!heard && !t.ownerDocument.hasFocus()) tell(t, ["blur", "focusout"], null);
    on = null;
    settle();
  }
  const tell = (el, kinds, other) => { const W = el.ownerDocument.defaultView || window; for (const k of kinds) el.dispatchEvent(new W.FocusEvent(k, { bubbles: /in|out/.test(k), composed: true, relatedTarget: other || null })); };
  // typing, one key at a time, over whatever is there. stays in the box: the list it searches is still open
  async function type(id, text, keep) {
    const el = byId(id);
    if (!el) return false;
    enter(el);
    if (el.isContentEditable) { write(id, text); return true; }
    if (!keep) {
      try { el.select(); } catch (e) {}
      if (el.value) {
        if (key(el, "Backspace") && el.value) { putRaw(el, ""); el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "deleteContentBackward" })); }
        key(el, "Backspace", "keyup");
      }
      try { if (el.value && /[_dmyDMY]/.test(el.value)) el.setSelectionRange(0, 0); } catch (e) {}
    }
    for (const ch of text) {
      const had = el.value;
      const go = key(el, ch) && key(el, ch, "keypress");
      if (go && el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, composed: true, data: ch, inputType: "insertText" }))) {
        // at the cursor: an input mask moves it past its own slashes
        let s = el.value.length, e = s;
        try { if (el.selectionStart !== null) { s = el.selectionStart; e = el.selectionEnd; } } catch (x) {}
        if (!(el.maxLength > 0 && el.value.length - (e - s) >= el.maxLength)) {
          putRaw(el, el.value.slice(0, s) + ch + el.value.slice(e));
          try { el.setSelectionRange(s + 1, s + 1); } catch (x) {}
          el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, data: ch, inputType: "insertText" }));
        }
      }
      key(el, ch, "keyup");
      if (had !== el.value) await wait(8);
    }
    return true;
  }
  // leave a control: what was typed is taken, an open list closes
  function leave(id, how) {
    const el = byId(id);
    const a = deepActive();
    const t = a && a !== document.body ? a : el;
    if (!t) return false;
    if (how) { key(t, how); key(t, how, "keyup"); }
    if (how !== "Enter" && how !== "ArrowDown") { if ("value" in t) t.dispatchEvent(new Event("change", { bubbles: true })); quit(t); }
    return true;
  }
  // some forms go back to the school's server after an answer, which draws them again or sends a whole new page:
  // peoplesoft's submitAction, .net's __doPostBack, java's ajax, oracle's apex
  const SENDS = /submitAction|__doPostBack|\.submit\s*\(|\b(mojarra|myfaces|jsf|faces|PrimeFaces|RichFaces|A4J|Wicket|apex)\b[\w.]*\s*\(/;
  // "processing…", a turning wheel: the server is still at work
  const signs = () => all('[aria-busy="true"], [id^="WAIT_"], [id*="updateprogress" i], [class*="loading" i], [class*="spinner" i], [class*="processing" i]').filter((x) => visible(x) && getComputedStyle(x).visibility !== "hidden");
  let watch = null; // what has happened to the page since the answer
  addEventListener("beforeunload", () => { if (watch) watch.going = Date.now(); });
  function eye() {
    if (watch) watch.mo.disconnect();
    const w = { last: 0, going: 0, signs: new Set(signs()), mo: new MutationObserver(() => { w.last = Date.now(); }) };
    w.mo.observe(document.documentElement, { subtree: true, childList: true });
    return (watch = w);
  }
  // is this box still on the page, and does its answer go to the server? then the page is watched from before it's given
  function standing(id) {
    const el = byId(id);
    if (!el || !el.isConnected) return "gone";
    const says = (x) => ["onchange", "onclick", "onblur"].map((a) => x.getAttribute(a) || "").join(" ");
    if (!(el.type === "radio" && el.name ? radioGroup(el) : [el]).some((x) => SENDS.test(says(x)))) return "here";
    eye();
    return "sends";
  }
  // until the form has been drawn again, or the page goes and this with it. ms: how long that may take to start
  function reply(ms) {
    const w = watch || eye(), start = Date.now();
    return new Promise((done) => {
      const t = setInterval(() => {
        const now = Date.now(), over = now - start > ms + 5000;
        if (w.going) { if (now - w.going < 20000) return; }
        else if (!over && ((w.last ? now - w.last < 500 : now - start < ms) || signs().some((x) => !w.signs.has(x)))) return;
        clearInterval(t); w.mo.disconnect(); if (watch === w) watch = null; done(true);
      }, 60);
    });
  }
  function setNative(id, text) {
    const el = byId(id);
    if (!el || el.tagName !== "SELECT") return false;
    const o = [...el.options].find((x) => x.text.trim() === text) || [...el.options].find((x) => flat(x.text) === flat(text));
    if (!o) return false;
    if (el.multiple) o.selected = true; else el.selectedIndex = o.index;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  // did the control take this answer? waits a moment for it to show
  async function took(id, text, was, ms) {
    const end = Date.now() + ms;
    const want = flat(text);
    let s = "", near = 0;
    for (;;) {
      const el = byId(id);
      if (!el) return { ok: false, shows: "", gone: true };
      s = shows(el);
      const f = flat(s);
      if (f && f === want) return { ok: true, shows: s };
      // its words with others round them, the start of them ("Nigeria" for "Nigeria (NG)") or as many as fit, once it has
      // settled. never "Niger" for "Nigeria"
      const close = f && s !== was && ((" " + f + " ").includes(" " + want + " ") || (f.length > 2 && (want.startsWith(f + " ") || (/(\u2026|\.\.\.)\s*$/.test(s) && want.startsWith(f)))));
      if (!close) near = 0; else if (!near) near = Date.now(); else if (Date.now() - near > 170) return { ok: true, shows: s };
      if (el.tagName === "SELECT" && [...el.selectedOptions].some((o) => flat(o.text) === want)) return { ok: true, shows: s || text };
      if (Date.now() > end) return { ok: false, shows: s, changed: !!f && s !== was };
      await wait(60);
    }
  }
  const keep = (id, options) => { const el = byId(id); if (el && options && options.length) kept.set(el, options.slice(0, 400)); return true; };
  const isOpen = (id) => { const el = byId(id); if (!el) return false; const c = choices(id); return el.getAttribute("aria-expanded") === "true" || (c.opts.length > 0 && c.opts.some((o) => { const e = byId(o.id); return e && !before.has(e); })); };
  // close a list that is still open. inside a pop-up window Escape would close the window too, so it comes last there
  async function shut(id) {
    const el = byId(id);
    if (!el || !isOpen(id)) return true;
    const modal = el.closest('[role="dialog"], dialog, [aria-modal="true"], .modal');
    for (const how of modal ? ["leave", "again", "Escape"] : ["Escape", "leave", "outside", "again"]) {
      if (how === "Escape") leave(id, "Escape");
      else if (how === "leave") leave(id);
      else if (how === "again") press(begunAt || id);
      else press(document.querySelector("h1, h2, legend, label") || document.body);
      for (let i = 0; i < 6; i++) { await wait(60); if (!isOpen(id)) { stayed.delete(id); return true; } }
    }
    const left = choices(id).opts.map((o) => byId(o.id)).filter(Boolean);
    let l = left[0];
    while (l && !(l !== left[0] && left.every((o) => within(o, l)))) l = outOf(l);
    if (l && l !== document.body && l !== document.documentElement && !within(el, l)) stayed.set(id, l);
    return false;
  }
  // ---- a window that opens over the form to search for one answer: what's in it. all: it's a page of its own
  const seeker = (id) => { nowOn(); const el = byId(id); const b = el && seekerOf(el); return b ? idOf(b) : null; };
  function seek(whole) {
    elCache = null;
    const here = elements().filter((e) => shown(e) && (whole || !before.has(e)));
    const say = (e) => (e.getAttribute("aria-label") || (e.tagName === "INPUT" ? e.value : textOf(e)) || e.title || "").replace(/\s+/g, " ").trim();
    const buttons = here.filter((e) => matches(e, 'button, a, [role="button"], input[type="submit"], input[type="button"], input[type="image"]'));
    const called = (re) => { const b = buttons.find((e) => re.test(say(e)) || (e.title && re.test(e.title))); return b ? idOf(b) : null; };
    const boxes = here.filter((e) => e.tagName === "INPUT" && /^(text|search|)$/.test(e.type) && !e.readOnly && !e.disabled);
    const named = (e) => tied(e) + " " + (e.name || "") + " " + (e.placeholder || "");
    const box = boxes.find((e) => /descr|name|search|keyword/i.test(named(e)) && !/\bcode\b/i.test(tied(e))) || boxes[0];
    // "Search by: Country code | Description": by its name
    const by = here.find((e) => e.tagName === "SELECT" && [...e.options].some((o) => /descr|name/i.test(o.text)) && e.options.length < 9);
    const rows = [];
    for (const r of here) {
      if (!matches(r, 'tr, [role="row"], li, [role="option"]') || r.querySelector("tr, li, table") || rows.length > 400) continue;
      const cells = [...r.querySelectorAll('td, [role="gridcell"], [role="cell"]')];
      const said = (cells.length ? cells : [r]).map(textOf).filter((t) => t && t.length < 160);
      if (!said.length || (r.tagName === "TR" && !cells.length)) continue;
      const link = [...r.querySelectorAll("a, button")].find((a) => shown(a) && said.includes(textOf(a)));
      const tick = r.querySelector('input[type="radio"], input[type="checkbox"], [role="checkbox"], [role="radio"]');
      if (!link && !tick && !pointed(r) && !r.hasAttribute("onclick") && !cells.some((c) => c.hasAttribute("onclick")) && !(cells.length && whole)) { if (!cells.length) continue; }
      rows.push({ id: idOf(link || (tick && shown(tick) ? tick : cells[0] || r)), cells: said });
    }
    return { box: box ? idOf(box) : null, by: by ? { id: idOf(by), text: ([...by.options].find((o) => /descr|name/i.test(o.text)) || {}).text } : null, rows,
      go: called(/^\W*(look ?up|search( results)?|find|go|filter|suchen?|rechercher|buscar)\W*$/i), done: called(/^\W*(select|ok|okay|choose|done|apply|add|ausw[aä]hlen|[uü]bernehmen|valider|aceptar)\W*$/i),
      cancel: called(/^\W*(cancel|close|back|return|abbrechen|annuler|cancelar|×|x)\W*$/i), sig: rows.length + ":" + rows.slice(0, 4).map((x) => x.cells.join(" ")).join("|"), text: textOf(document.body).length };
  }
  // the arrow at the side of a list, for lists that don't open when their box is pressed
  function opener(id) {
    const el = byId(id);
    if (!el) return null;
    const box = boxFor(el);
    for (const b of [box, outOf(box)]) {
      if (!b || b.nodeType !== 1) continue;
      const hit = [...b.querySelectorAll('button, [role="button"], [class*="arrow" i], [class*="caret" i], [class*="chevron" i], [class*="trigger" i], [class*="toggle" i], [class*="indicator" i], [class*="icon" i], svg, i')].filter((x) => shown(x) && !within(el, x) && !/clear|remove|delete/i.test(clsOf(x) + (x.getAttribute("aria-label") || "")) && x.getBoundingClientRect().width < 60);
      if (hit.length) return idOf(hit[hit.length - 1]);
    }
    return null;
  }

  // ---- one of several, drawn: which element is this answer, and did pressing it take
  const chooseIn = (id, text) => { const s = sets.get(id); const hit = s && (s.find((o) => o.text === text) || s.find((o) => flat(o.text) === flat(text))); return hit && hit.el.isConnected ? { id: idOf(hit.el), on: isOn(hit.el) } : null; };
  const lookOf = (id) => { const el = byId(id); return el ? looks(el) : ""; };
  async function turned(id, was, ms) {
    const end = Date.now() + ms;
    for (;;) {
      const el = byId(id);
      if (!el) return { on: false, gone: true };
      if (isOn(el)) return { on: true };
      // nothing says so, but it looks different: taken as pressed
      const said = ["aria-checked", "aria-pressed", "aria-selected", "data-state"].some((a) => el.hasAttribute(a)) || typeof el.checked === "boolean" || !!el.querySelector('input[type="checkbox"], input[type="radio"]');
      if (!said && was && looks(el) !== was) { picked.add(el); return { on: true, byLook: true }; }
      if (Date.now() > end) return { on: false };
      await wait(50);
    }
  }

  // an answer of several lines in an editor (a statement box with bold and italic buttons), as if typed
  function write(id, text) {
    const host = byId(id);
    if (!host) return "";
    const el = host.tagName === "IFRAME" ? bodyOf(host) : host;
    if (!el) return "";
    const doc = el.ownerDocument;
    const win = doc.defaultView || window;
    const same = () => flat(el.innerText).replace(/ /g, "") === flat(text).replace(/ /g, "");
    const paras = String(text).split(/\n+/).filter((p) => p.trim());
    enter(el);
    const whole = () => { const s = doc.getSelection(); const r = doc.createRange(); r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); };
    whole();
    if ((el.innerText || "").trim()) doc.execCommand("delete");
    paras.forEach((p, i) => { if (i) doc.execCommand("insertParagraph"); doc.execCommand("insertText", false, p); });
    if (!same()) {
      whole();
      const dt = new win.DataTransfer();
      dt.setData("text/plain", paras.join("\n\n"));
      dt.setData("text/html", paras.map((p) => "<p>" + p.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</p>").join(""));
      el.dispatchEvent(new win.ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
    }
    if (!same()) {
      while (el.firstChild) el.firstChild.remove();
      for (const p of paras) { const x = doc.createElement("p"); x.textContent = p; el.appendChild(x); }
    }
    el.dispatchEvent(new win.InputEvent("input", { bubbles: true, composed: true, inputType: "insertText" }));
    el.dispatchEvent(new win.KeyboardEvent("keyup", { key: "End", bubbles: true, composed: true }));
    el.dispatchEvent(new win.Event("change", { bubbles: true }));
    quit(el);
    return (el.innerText || "").trim();
  }

  // ---- dates
  // what a date box says about itself: how it wants the date written, and what it holds
  function dateLook(id) {
    const el = byId(id);
    if (!el) return null;
    const box = boxFor(el);
    const near = [askedOf.get(el) || ""];
    for (const i of (el.getAttribute("aria-describedby") || "").split(/\s+/)) { const d = i && one("#" + CSS.escape(i)); if (d) near.push(drawn(d, 200)); }
    let wrap = box;
    for (let n = outOf(box), i = 0; n && i < 5; n = outOf(n), i++) { if (n.nodeType !== 1 || n.getBoundingClientRect().height > 190 || others(n, [el]) > 0) break; wrap = n; }
    if (wrap !== el) near.push(drawn(wrap, 300));
    const attrs = [];
    for (const n of [el, box, el.parentElement, el.getRootNode().host]) if (n && n.attributes) for (const a of n.attributes) if (/format|mask|pattern/i.test(a.name) && a.value.length < 60) attrs.push(a.value);
    return { type: el.type || "", readOnly: !!el.readOnly || keysOf(el) === "none", placeholder: el.getAttribute("placeholder") || "", value: "value" in el ? String(el.value || "") : "", near: near.join(" ").slice(0, 600), attrs: attrs.join(" "), lang: document.documentElement.lang || "", maxLength: el.maxLength > 0 ? el.maxLength : 0, bad: el.getAttribute("aria-invalid") === "true" || /(^|[\s_-])(is-invalid|error|invalid)([\s_-]|$)/i.test(clsOf(el) + " " + clsOf(box)) || !!(el.getRootNode().host && el.getRootNode().host.hasAttribute("invalid")) };
  }
  function readDate(t) {
    if (!t) return null;
    const iso = String(t).match(/\b((?:19|20)\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (iso) return { y: +iso[1], m: +iso[2], d: +iso[3] };
    const w = flat(t).split(" ");
    const y = w.find((x) => /^(19|20)\d\d$/.test(x));
    const m = w.map((x) => MONTHS[x]).find(Boolean);
    const d = w.map((x) => x.match(/^(\d{1,2})(st|nd|rd|th|er)?$/)).find(Boolean);
    return y && m ? { y: +y, m, d: d ? +d[1] : null } : null;
  }
  const attrDate = (e, stop) => {
    for (let n = e, i = 0; n && i < 3 && n !== stop; n = outOf(n), i++) {
      for (const a of ["aria-label", "title", "data-title", "datetime", "data-iso", "data-date", "data-day", "data-timestamp", "data-time", "data-value"]) {
        const v = n.getAttribute && n.getAttribute(a);
        if (!v) continue;
        if (/^-?\d{9,14}$/.test(v)) { const u = new Date(Number(v) * (v.replace("-", "").length <= 10 ? 1000 : 1)); return u.getUTCHours() === 0 && u.getUTCMinutes() === 0 ? { y: u.getUTCFullYear(), m: u.getUTCMonth() + 1, d: u.getUTCDate() } : { y: u.getFullYear(), m: u.getMonth() + 1, d: u.getDate() }; }
        const r = readDate(v);
        if (r && r.d) return r;
      }
      const ds = n.dataset || {};
      const Y = ds.year || ds.pikaYear, M = ds.month || ds.pikaMonth;
      if (/^\d{4}$/.test(Y || "") && /^\d{1,2}$/.test(M || "")) return { y: +Y, m: +M + 1, d: null };
    }
    return null;
  };
  const NEXT = /(^|[\s_-])(next|forward|right|suivant|siguiente|n[aä]chst\w*|volgende)|^\s*[›»>→▶❯]+\s*$/i;
  const PREV = /(^|[\s_-])(prev(ious)?|back|left|pr[eé]c[eé]dent|anterior|vorherig\w*|vorige)|^\s*[‹«<←◀❮]+\s*$/i;
  const YEARLY = /(year|super|double|jahr|ann[eé]e|a[nñ]o|jaar|dbl|fast)|^\s*(«|»|<<|>>)\s*$/i;
  // the calendar on the page: its month and year, how to turn its pages, and its days
  // typed: a date was just typed in the box, and the question is where the calendar opened for it
  function cal(typed) {
    elCache = null;
    const els = elements();
    const seen = (e) => shown(e) && !clipped(e);
    // the words of the smallest thing that holds them, once ("14" in a button in a cell)
    const tiny = els.filter((e) => !SKIP_TAG.test(e.tagName) && e.childElementCount === 0 && e.shadowRoot === null && (e.textContent || "").trim().length && (e.textContent || "").trim().length <= 14);
    const nums = tiny.filter((e) => /^\s*\d{1,2}\.?\s*$/.test(e.textContent) && Number.parseInt(e.textContent, 10) >= 1 && Number.parseInt(e.textContent, 10) <= 31 && seen(e));
    const num = (e) => Number.parseInt(e.textContent, 10);
    // where a finger would land on it: not a page of the calendar waiting off to the side, or scrolled out of its window
    const atop = (e) => {
      const r = e.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      let hit = document.elementFromPoint(x, y);
      while (hit && hit.shadowRoot) { const i = hit.shadowRoot.elementFromPoint(x, y); if (!i || i === hit) break; hit = i; }
      return !!hit && (within(hit, e) || (within(e, hit) && (hit.textContent || "").length < 60 && hit.getBoundingClientRect().width < 420));
    };
    const marked = (e) => { for (let n = e, i = 0; n && i < 4 && (count.get(n) || 0) < 28; n = outOf(n), i++) if (n.getAttribute("aria-selected") === "true" || n.getAttribute("aria-pressed") === "true" || (/(^|[\s_-])(selected|is-selected|active)([\s_-]|$)/i.test(clsOf(n) + " " + (n.getAttribute("part") || "")) && !/today/i.test(clsOf(n)))) return true; return false; };
    const count = new Map();
    for (const e of nums) for (let n = outOf(e), i = 0; n && i < 9; n = outOf(n), i++) count.set(n, (count.get(n) || 0) + 1);
    // the day the keyboard would start from: a calendar that scrolls through several months at once puts it on the date
    // that was typed, long before it counts as chosen
    const starts = typed ? nums.filter((e) => { for (let n = e, i = 0; n && i < 3 && (count.get(n) || 0) < 28; n = outOf(n), i++) if (n.getAttribute("tabindex") === "0") return true; return false; }) : [];
    // the month being looked at, of however many are drawn: the one holding the chosen day, one that just came up, one in sight
    let grid = null, best = -1;
    for (const e of nums.filter((x) => num(x) === 15)) {
      let g = null;
      for (let n = outOf(e), i = 0; n && i < 9 && !g; n = outOf(n), i++) if ((count.get(n) || 0) >= 28) g = n;
      const score = g ? (nums.some((x) => within(x, g) && marked(x)) ? 4 : 0) + (before.has(e) ? 0 : 2) + (atop(e) ? 3 : 0) + (starts.length === 1 && within(starts[0], g) ? 8 : 0) : -1;
      if (score > best) { best = score; grid = g; }
    }
    const big = (() => {
      // the year or month page of a calendar: years, or month names, laid out to press
      // a list of years that scrolls holds them all: the ones out of sight are only a scroll away
      const scroller = (e) => { for (let n = outOf(e), i = 0; n && i < 8; n = outOf(n), i++) if (n.nodeType === 1 && n.scrollHeight > n.clientHeight + 8 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n; return null; };
      const top = (list, least) => { const t = list.filter(atop); if (t.length < least) return list; const s = scroller(t[0]); return s ? list.filter((e) => within(e, s)) : t; };
      const ys = top(tiny.filter((e) => /^\s*(19|20)\d\d\s*$/.test(e.textContent) && e.tagName !== "OPTION" && !before.has(e) && seen(e)), 7);
      const ms = top(tiny.filter((e) => MONTHS[flat(e.textContent)] && e.tagName !== "OPTION" && !before.has(e) && seen(e)), 12);
      return { years: ys.length >= 7 ? ys.map((e) => ({ id: idOf(e), n: Number(e.textContent) })) : [], months: ms.length >= 12 && ms.length <= 26 ? ms.slice(-12).map((e) => ({ id: idOf(e), n: MONTHS[flat(e.textContent)] })) : [] };
    })();
    // years or months laid over the days (the days are still there, underneath)
    const over = (() => {
      if (!grid || (!big.years.length && !big.months.length)) return false;
      const d = nums.find((e) => within(e, grid) && num(e) === 15);
      const r = d.getBoundingClientRect();
      let hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      while (hit && hit.shadowRoot) { const i = hit.shadowRoot.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!i || i === hit) break; hit = i; }
      return !!hit && !within(hit, grid) && !within(d, hit);
    })();
    if (!grid || over) {
      if (!big.years.length && !big.months.length) return null;
      const e = byId((big.years[0] || big.months[0]).id);
      let n = e;
      for (let i = 0; n && i < 11; i++) { const t = turns(n, null); if (t.next || t.nextYear) break; n = outOf(n); }
      const head = big.years.length ? null : tiny.find((x) => /^\s*(19|20)\d\d\s*$/.test(x.textContent) && x.tagName !== "OPTION" && seen(x) && atop(x));
      return { fresh: true, days: [], ...big, y: head ? Number(head.textContent) : null, m: null, title: head ? idOf(head) : null, chosen: null, ...turns(n || e, null) };
    }
    const mine = nums.filter((e) => within(e, grid));
    const a = mine.findIndex((e) => num(e) === 1);
    const b = mine.findIndex((e, i) => i > a + 20 && num(e) === 1);
    const month = mine.slice(a, b < 0 ? undefined : b);
    const heads = [];
    let root = grid, ySel = null, mSel = null, yBox = null;
    for (let n = outOf(grid), i = 0; n && i < 7; n = outOf(n), i++) {
      root = n;
      const selects = inside(n, "select").filter((x) => !within(x, grid) && !hiddenEl(x));
      ySel = selects.find((x) => [...x.options].filter((o) => /^(19|20)\d\d/.test(o.text.trim())).length >= 2) || null;
      mSel = selects.find((x) => x !== ySel && x.options.length >= 1 && [...x.options].every((o) => MONTHS[flat(o.text)] || /^\d{1,2}$/.test(o.text.trim()))) || null;
      yBox = inside(n, "input").find((x) => !within(x, grid) && shown(x) && /^(19|20)\d\d$/.test(x.value)) || null;
      const heading = els.filter((e) => within(e, n) && !within(e, grid) && !SKIP_TAG.test(e.tagName) && e.childElementCount <= 4 && (e.textContent || "").trim().length <= 40 && (/\b(19|20)\d\d\b/.test(e.textContent) || flat(e.textContent).split(" ").some((w) => MONTHS[w])) && shown(e));
      if (ySel || yBox || heading.length) { heads.push(...heading); break; }
    }
    const told = (month[14] && attrDate(month[14], outOf(grid))) || {};
    const text = heads.map((h) => h.textContent).join(" ");
    // its heading, when it names one month and one year; else what a day says of itself
    const only = (list) => { const u = [...new Set(list)]; return u.length === 1 ? u[0] : null; };
    const hy = only((text.match(/\b(19|20)\d\d\b/g) || []).map(Number));
    const hm = only(flat(text).split(" ").map((w) => MONTHS[w]).filter(Boolean));
    const y = (ySel ? Number(ySel.options[ySel.selectedIndex].text.trim().slice(0, 4)) : yBox ? Number(yBox.value) : hy || told.y) || null;
    const m = (mSel ? MONTHS[flat(mSel.options[mSel.selectedIndex].text)] || Number(mSel.options[mSel.selectedIndex].text) : hm || told.m) || null;
    // what to press to leave the days for the years: the heading's own button, the year part first
    const leaf = heads.filter((h) => !heads.some((x) => x !== h && within(x, h)));
    const title = leaf.find((h) => /^\D{0,3}(19|20)\d\d\D{0,3}$/.test(h.textContent.trim())) || leaf.find((h) => /\b(19|20)\d\d\b/.test(h.textContent)) || leaf[0];
    const on = month.find(marked);
    // the day it holds, wherever that is among the months it draws
    const held = on ? null : mine.concat(nums).filter((e) => !within(e, grid) || !month.includes(e)).find((e) => marked(e) && (attrDate(e, null) || {}).d);
    return {
      fresh: !before.has(grid) || month.some((e) => !before.has(e)), y, m, days: month.map((e, i) => ({ id: idOf(e), n: i + 1 })), years: [], months: [], chosen: on ? { y, m, d: num(on) } : held ? attrDate(held, null) : null,
      ySel: ySel ? idOf(ySel) : null, mSel: mSel ? idOf(mSel) : null, yBox: yBox ? idOf(yBox) : null, title: title ? idOf(title) : null, ...turns(root, grid), done: doneButton(root),
    };
  }
  function turns(root, grid) {
    const out = { prev: null, next: null, prevYear: null, nextYear: null };
    if (!root) return out;
    const can = elements().filter((e) => within(e, root) && !(grid && within(e, grid)) && shown(e) && (matches(e, 'button, a, [role="button"], th, [onclick]') || getComputedStyle(e).cursor === "pointer") && textOf(e).length <= 20);
    const name = (e) => [e.getAttribute("aria-label"), e.getAttribute("title"), clsOf(e).replace(/([a-z])([A-Z])/g, "$1 $2"), textOf(e), e.getAttribute("data-action"), e.getAttribute("data-handler"), e.getAttribute("slot"), e.getAttribute("part")].filter(Boolean).join(" ");
    for (const e of can) {
      if (e.disabled || e.getAttribute("aria-disabled") === "true") continue;
      const nm = name(e);
      const yearly = YEARLY.test(nm) && !/month/i.test(nm);
      if (PREV.test(nm) && !NEXT.test(nm)) out[yearly ? "prevYear" : "prev"] ||= idOf(e);
      else if (NEXT.test(nm) && !PREV.test(nm)) out[yearly ? "nextYear" : "next"] ||= idOf(e);
    }
    // two or four arrows with no names at all: the outer pair turns years
    if (!out.prev && !out.next && !out.prevYear) {
      const bare = can.filter((e) => !/\d/.test(textOf(e)) && letters(textOf(e)) === 0 && !can.some((x) => x !== e && within(x, e)) && e.getBoundingClientRect().width <= 60);
      if (bare.length === 2) { out.prev = idOf(bare[0]); out.next = idOf(bare[1]); }
      else if (bare.length === 4) { out.prevYear = idOf(bare[0]); out.prev = idOf(bare[1]); out.next = idOf(bare[2]); out.nextYear = idOf(bare[3]); }
    }
    return out;
  }
  const doneButton = (root) => { for (let n = root, i = 0; n && i < 7 && (i < 2 || !before.has(n)); n = outOf(n), i++) { const b = n.nodeType === 1 && inside(n, 'button, [role="button"]').find((x) => shown(x) && !before.has(x) && /^\W*(ok|okay|done|apply|set|select|confirm|choose)\W*$/i.test(textOf(x))); if (b) return idOf(b); } return null; };
  // a calendar's month list, whether it says "Mar", "March" or "03"
  function setMonth(id, n) {
    const el = byId(id);
    if (!el || el.tagName !== "SELECT") return false;
    const o = [...el.options].find((x) => MONTHS[flat(x.text)] === n) || [...el.options].find((x) => /^\d{1,2}$/.test(x.text.trim()) && Number(x.text) === n);
    if (!o) return false;
    el.selectedIndex = o.index;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  // turn a calendar's page n times
  async function turn(id, n) {
    let el = byId(id);
    for (let i = 0; i < n && el; i++) {
      press(el);
      await wait(12);
      if (!el.isConnected) { await wait(30); el = byId(id); }
    }
    await wait(80);
    return true;
  }
  // the button beside a date box that opens its calendar
  function calButton(id) {
    const el = byId(id);
    if (!el) return null;
    for (let n = outOf(el), i = 0; n && i < 5; n = outOf(n), i++) {
      if (n.nodeType !== 1) continue;
      if (others(n, [el]) > 0 || n.getBoundingClientRect().height > 200) break;
      const c = inside(n, 'button, a, [role="button"], [class*="addon" i], [class*="calendar" i], [class*="icon" i], [class*="picker" i], [class*="trigger" i], i, svg, img').filter((x) => x !== el && !within(el, x) && shown(x) && x.getBoundingClientRect().width <= 80 && !/clear|remove/i.test(clsOf(x) + (x.getAttribute("aria-label") || "")));
      const hit = c.find((x) => datey(clsOf(x) + " " + (x.getAttribute("aria-label") || "") + " " + (x.getAttribute("title") || "") + " " + (x.getAttribute("name") || ""))) || c[c.length - 1];
      if (hit) { let b = hit; for (let k = outOf(hit), j = 0; k && j < 3 && k !== n; k = outOf(k), j++) if (matches(k, 'button, a, [role="button"]')) b = k; return idOf(b); }
    }
    return null;
  }
  const partsOf = (id) => { const g = byId(id); return g ? inside(g, '[role="spinbutton"]').filter(shown).map((e) => ({ id: idOf(e), part: partOf(e), now: e.getAttribute("aria-valuenow") || "", text: e.getAttribute("aria-valuetext") || textOf(e) })) : []; };
  async function typePart(id, digits) {
    const el = byId(id);
    if (!el) return "";
    enter(el);
    await wait(20);
    try { const s = document.getSelection(); const r = document.createRange(); r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); } catch (e) {}
    for (const ch of digits) {
      enter(el);
      if (key(el, ch)) {
        const went = el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, composed: true, data: ch, inputType: "insertText" }));
        if (went && el.isContentEditable) document.execCommand("insertText", false, ch);
      }
      key(el, ch, "keyup");
      await wait(25);
    }
    return el.getAttribute("aria-valuenow") || textOf(el);
  }

  // ---- a phone box with a country code of its own beside it
  function codeBeside(el) {
    for (let n = outOf(el), i = 0; n && i < 4; n = outOf(n), i++) {
      if (n.nodeType !== 1) continue;
      if (n.getBoundingClientRect().height > 130) break;
      const c = [...n.querySelectorAll('select, [role="combobox"], [aria-haspopup], button, [class*="flag" i], [class*="country" i], [class*="dial" i]')].filter((x) => x !== el && !within(el, x) && (shown(x) || x.tagName === "SELECT"));
      const hit = c.find((x) => x.tagName === "SELECT" && x.options.length > 20) || c.find((x) => /flag|country|dial|\+\d/i.test(clsOf(x) + " " + (x.getAttribute("aria-label") || "") + " " + (x.getAttribute("title") || "") + " " + textOf(x)));
      if (hit) return hit;
      if (others(n, [el]) > 0) break;
    }
    return null;
  }
  function telLook(id) {
    const el = byId(id);
    if (!el) return null;
    const c = codeBeside(el);
    const native = !!c && c.tagName === "SELECT";
    let say = "";
    if (c) { const near = c.parentElement; say = [native ? (c.options[c.selectedIndex] || {}).text : "", textOf(c), c.getAttribute("title"), c.getAttribute("aria-label"), near ? textOf(near) : "", near ? near.getAttribute("title") : ""].filter(Boolean).join(" "); }
    return { value: String(el.value || ""), codeId: c ? idOf(c) : null, native, code: (say.match(/\+\s?(\d{1,4})/) || [])[1] || "", says: say.slice(0, 200), options: native ? [...c.options].map((o) => o.text.trim()) : [], values: native ? [...c.options].map((o) => o.value) : [] };
  }

  // ---- sections folded shut with questions inside
  function folded() {
    const out = [];
    const holds = (p) => p && [...p.querySelectorAll("input:not([type=hidden]), select, textarea")].some((x) => !x.disabled && isEmpty(x) && !x.getClientRects().length);
    for (const e of all('[aria-expanded="false"], summary, .collapsed, [data-toggle="collapse"], [data-bs-toggle="collapse"]')) {
      if (!shown(e) || offForm(e) || /^(combobox|menuitem|listbox)$/.test(roleOf(e)) || /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) || e.getAttribute("aria-haspopup")) continue;
      if (e.tagName === "SUMMARY") { const d = e.parentElement; if (d && !d.open && holds(d)) out.push({ id: idOf(e), label: textOf(e).slice(0, 80) }); continue; }
      const c = e.getAttribute("aria-controls") || (e.getAttribute("data-target") || e.getAttribute("data-bs-target") || e.getAttribute("href") || "").replace(/^#/, "");
      let p = c && /^[\w:.-]+$/.test(c) ? one("#" + CSS.escape(c)) : null;
      for (let n = e, i = 0; !p && n && i < 3; n = n.parentElement, i++) { const s = n.nextElementSibling; if (s && holds(s)) p = s; }
      if (holds(p) && !p.getClientRects().length || holds(p) && p.getBoundingClientRect().height < 3) out.push({ id: idOf(e), label: textOf(e).slice(0, 80) });
    }
    return out.slice(0, 12);
  }
  const gave = (id) => { const el = byId(id); if (el) given.add(el); return !!el; };

  // the questions on the page: the ones still to answer, or every one
  const listOf = (found, includeFilled) => found.filter((x) => includeFilled || !x.filled).slice(0, 150).map((x) => ({
    id: idOf(x.el), label: x.label, type: x.type, how: x.how, combo: x.combo, aria: x.aria, many: x.many, part: x.part || undefined, name: x.name, autocomplete: x.autocomplete, options: x.options, maxLength: x.maxLength, required: !!x.required,
  }));
  const fields = (includeFilled) => listOf(items(), includeFilled);
  // the options of a button-dropdown's list, if the list is on the page
  function ariaOptions(el) {
    const ctl = el.getAttribute("aria-controls") || el.getAttribute("aria-owns");
    const list = ctl ? one("#" + CSS.escape(ctl)) : null;
    const opts = list ? [...list.querySelectorAll('[role="option"]')] : [];
    return opts.map((o) => (o.getAttribute("aria-label") || o.getAttribute("data-value") && textOf(o) || textOf(o)).trim()).filter(Boolean).slice(0, 400);
  }
  // after opening a button-dropdown: its options (the controlled list, or any list now showing)
  function openOptions(id) {
    const el = one('[data-am-id="' + id + '"]');
    const own = el ? ariaOptions(el) : [];
    if (own.length) return own;
    return [...all('[role="option"]')].filter(visible).map((o) => textOf(o).trim()).filter(Boolean).slice(0, 400);
  }
  // anything a person would click: real buttons and links, tabs, and the clickable divs some portals use
  // ("Create account" as a <div onclick> or a tab). a generic clickable that wraps a real button is skipped.
  const CLICKABLE = 'button, input[type="submit"], input[type="button"], a, [role="button"], [role="tab"], [role="link"], [role="menuitem"], summary';
  // a button with no text (an icon, or a peoplesoft button whose words are in its id): name it from the picture's alt
  // text, or from words in its id or name ("CIBAA_REG_WRK_SUBMIT_PB" -> "submit"), so the agents can press it
  const ACTION_WORDS = /(submit|register|create|sign_?up|save|next|continue|proceed|apply|login|log_?in|sign_?in)/i;
  function unnamed(b) {
    const img = b.querySelector && b.querySelector("img[alt], svg title, [aria-label]");
    const alt = img ? (img.getAttribute("alt") || img.getAttribute("aria-label") || img.textContent || "").trim() : "";
    if (alt) return alt;
    const key = (b.id || "") + " " + (b.getAttribute("name") || "") + " " + (typeof b.className === "string" ? b.className : "");
    const m = key.match(ACTION_WORDS);
    return m ? m[1].replace(/_/g, " ").toLowerCase().replace(/^(log|sign) ?(in|up)$/, "$1 $2") : "";
  }
  function buttons() {
    const real = [...all(CLICKABLE)];
    const generic = [...all('[onclick], [tabindex="0"]')].filter((e) => !e.matches(CLICKABLE) && !e.querySelector(CLICKABLE) && textOf(e).length <= 60 && !e.closest(CLICKABLE));
    return [...real, ...generic].filter(visible)
      .map((b) => ({ id: idOf(b), label: ((b.tagName === "INPUT" ? b.value : textOf(b)) || b.getAttribute("aria-label") || b.getAttribute("title") || unnamed(b)).trim().slice(0, 80), link: b.tagName === "A", href: b.tagName === "A" ? b.href : undefined, row: rowOf(b) }))
      .filter((b) => b.label);
  }
  // the short line a button sits on in a checklist ("Personal details   Incomplete   Edit"): how the portal marks
  // each section, which a section's button rarely says itself. only short rows; a whole page is no row
  function rowOf(b) {
    const r = b.closest('tr, li, [role="row"], [role="listitem"], .card, .panel, .list-group-item, .section-item, .checklist-item');
    if (!r) return undefined;
    const t = textOf(r).replace(/\s+/g, " ").trim();
    const marks = [...r.querySelectorAll('[class*="complete" i], [class*="status" i], [class*="check" i], [aria-label], img[alt], [title]')]
      .map((e) => ((typeof e.className === "string" ? e.className : "") + " " + (e.getAttribute("aria-label") || "") + " " + (e.getAttribute("alt") || "") + " " + (e.getAttribute("title") || "")).replace(/\s+/g, " ").trim())
      .filter((x) => /complete|incomplete|progress|started|done|required|check/i.test(x))
      .slice(0, 3)
      .join(" ");
    const out = (t + (marks ? " [" + marks + "]" : "")).slice(0, 220);
    return t.length <= 160 ? out : undefined;
  }
  // what sits at a point on screen, for checking a click chosen from a screenshot before making it
  function at(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const c = el.closest(CLICKABLE) || el;
    return { tag: c.tagName.toLowerCase(), label: ((c.tagName === "INPUT" ? c.value : textOf(c)) || c.getAttribute("aria-label") || "").slice(0, 80), href: c.tagName === "A" ? c.href : null };
  }
  // a native dropdown at a point on screen (its open list never shows in a screenshot): takes the choice with these words,
  // or says what the choices are, for the engine to tell which one is the answer
  function selectAt(x, y, value) {
    let el = document.elementFromPoint(x, y);
    while (el && el.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
    const sel = el && (el.tagName === "SELECT" ? el : el.closest("label, div, td, li") && el.closest("label, div, td, li").querySelector("select"));
    if (!sel || sel.tagName !== "SELECT") return null;
    const opts = [...sel.options].filter((o) => o.text.trim() && !o.disabled);
    const hit = opts.find((o) => o.text.trim() === value) || opts.find((o) => flat(o.text) === flat(value));
    if (!hit) return { options: opts.slice(0, 1000).map((o) => o.text.trim()) };
    sel.value = hit.value;
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    sel.dispatchEvent(new Event("blur", { bubbles: true }));
    return { chose: hit.text.trim() };
  }
  function setValue(el, v) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }
  function apply(f) {
    const el = one('[data-am-id="' + f.id + '"]');
    if (!el) return false;
    if (f.action === "fill") {
      // words never go into a button's or a tick box's hidden value: the school would be sent them as if they were a choice
      if (/^(radio|checkbox|file|button|submit|image|reset)$/.test(el.type) || (el.maxLength > 0 && f.value.length > el.maxLength)) return false;
      setValue(el, f.value); return true;
    }
    if (f.action === "choose") {
      // already showing that answer: leave it. re-choosing fires change, and peoplesoft reloads the page on every change
      if (el.tagName === "SELECT") { const o = [...el.options].find((x) => x.text.trim() === f.option); if (!o) return false; if (el.value === o.value && el.selectedIndex === o.index) return true; el.value = o.value; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); return true; }
      const group = groupOf(el);
      const hit = group.find((g) => optionText(g) === f.option) || group.find((g) => (labelFor(g) || g.value) === f.option);
      if (!hit) return false; hit.click(); return true;
    }
    if (f.action === "check") { if (!el.checked) el.click(); return el.checked; }
    return false;
  }
  // big enough to see and not hidden (payment and bot-check scripts put invisible frames on ordinary pages)
  const inView = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width >= 40 && r.height >= 30 && c.visibility !== "hidden" && c.display !== "none" && Number(c.opacity) !== 0 && r.bottom > -200; };
  // a bot check the page is waiting on: one in view that nobody has answered. an invisible one (google's badge in the
  // corner, on ku leuven's and many slate sites) runs by itself and says so if it refuses, so it isn't a stop; one the
  // applicant has ticked keeps its box on the page, and used to look unanswered for ever
  function botCheck() {
    const answered = all('textarea[name="g-recaptcha-response"], [name="h-captcha-response"], [name="cf-turnstile-response"], [name="frc-captcha-solution"], [name="frc-captcha-response"]').some((e) => String(e.value || "").length > 24);
    if (answered) return false;
    for (const e of all('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="challenges.cloudflare"], iframe[src*="friendlycaptcha"], .g-recaptcha, .h-captcha, .cf-turnstile, .frc-captcha, [data-sitekey]')) {
      if (e.tagName === "BUTTON" || e.tagName === "INPUT" || e.getAttribute("data-size") === "invisible") continue;
      if (/size=invisible/i.test(e.getAttribute("src") || "") || e.closest(".grecaptcha-badge")) continue;
      if (inView(e)) return true;
    }
    return false;
  }
  // a page to pay on: card boxes or a payment provider's frame, or a page that talks of cards and is about paying (a
  // heading, a Pay button). "the fee can be paid by credit card" in a page's notes isn't one
  // ("Hong Kong I.D. Card Number" on hkust's forgot-password page is not a payment card either, nov 2026: it stopped a
  // run as "pay the fee" before the account existed)
  const CARDS = /kreditkarte|kartennummer|debitkarte|lastschriftverfahren|carte (bancaire|de cr[eé]dit)|num[eé]ro de (la )?carte bancaire|tarjeta de (cr[eé]dito|d[eé]bito)|n[uú]mero de (la )?tarjeta|carta di (credito|debito)|cart[aã]o de (cr[eé]dito|d[eé]bito)|kaartnummer|kreditkort|betalkort|kortnummer|luottokortti|karta kredytowa|karty kredytowej|numer karty|kreditn[ií] karta|[cč][ií]slo karty|bankk[aá]rtya|kredi kart[ıi]|信用卡|クレジットカード|신용카드/i;
  const CARD_BOX = /karteninhaber|kartennummer|pr[uü]f(ziffer|nummer)|g[uü]ltig bis|titulaire de la carte|cryptogramme|date d['’]expiration|num[eé]ro de (la )?carte|titular de la tarjeta|n[uú]mero de (la )?tarjeta|fecha de (vencimiento|caducidad)|c[oó]digo de seguridad|intestatario|numero (della )?carta|codice di sicurezza|titular do cart[aã]o|n[uú]mero do cart[aã]o|kaarthouder|kaartnummer|kortnummer|kortinnehavare|numer karty|[cč][ií]slo karty|kart numaras[ıi]/i;
  function payPage(body) {
    if (one('input[autocomplete^="cc-"]')) return true;
    if (all('iframe[src*="stripe"], iframe[src*="braintree"], iframe[src*="paypal"], iframe[src*="flywire"], iframe[src*="cybersource"], iframe[src*="authorize.net"]').some(inView)) return true;
    const card = /\b(cardholder|card holder|cvv|cvc|credit card|debit card)\b/i.test(body) || CARDS.test(body) || /(?<!\b(?:i\.?\s?d\.?|identity|identification|student|national|hkid|id|insurance)\s)\bcard number\b/i.test(body);
    if (!card) return false;
    if (all("input, select").some((e) => /\b(cardholder|name on card|card type|cvv|cvc|security code|expiry|expiration date)\b/i.test(labelFor(e)) || CARD_BOX.test(labelFor(e)) || /(?<!\b(?:i\.?\s?d\.?|identity|identification|student|national|hkid|id|insurance)\s)\bcard number\b/i.test(labelFor(e)))) return true;
    if ([...all("h1, h2, h3, legend")].some((e) => /\b(pay|payment|checkout)\b|\b(be)?zahl(ung|en)\b|\bpaiement\b|\bpagos?\b|\bpagament[oi]\b|\bbetal(ing|en|ning)\b|\bp[lł]atno[sś][cć]|\bplatba\b|\b[oö]deme\b/i.test(textOf(e)))) return true;
    return [...all(CLICKABLE)].some((e) => visible(e) && /^((pay|make (a )?payment|proceed to payment|continue to payment|checkout|submit (and|&) pay|(jetzt )?(be)?zahlen|zur (zahlung|kasse)|zahlungspflichtig|payer|r[eé]gler|proc[eé]der au paiement|pagar|realizar (el )?pago|paga|procedi al pagamento|(nu )?betalen|afrekenen|betala|betal|zap[lł]a[cć]|zaplatit|fizet[eé]s|[oö]deme yap)(?![a-zà-ž]))/i.test(e.tagName === "INPUT" ? e.value : textOf(e)));
  }
  // the school saying the application is in. not advice about it ("once your application has been submitted you can...",
  // "application submitted: no"), and not an emailed "confirmation code"
  function saysSubmitted(body) {
    const re = /application (has been |was |is )?(successfully )?submitted|thank you for (submitting|applying|your application)|submission (is |was )?(complete|successful)|your application is complete|confirmation number/gi;
    for (let m = re.exec(body); m; m = re.exec(body)) {
      const before = (body.slice(Math.max(0, m.index - 90), m.index).split(/[.!?:]/).pop() || "");
      const after = body.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (/\b(once|after|when|if|until|before|unless|not|cannot|will|to be|whether|as soon as)\b/i.test(before)) continue;
      if (/^\s*[?:]?\s*(no|not|never|pending)\b/i.test(after)) continue;
      return true;
    }
    const other = /((bewerbung|antrag|zulassungsantrag|online-bewerbung)[^.!?]{0,60}(erfolgreich )?(übermittelt|eingereicht|abgeschickt|abgesendet|abgegeben|eingegangen)|(vielen )?dank für (ihre|deine) (online-)?(bewerbung|antragstellung)|(candidature|dossier|demande)[^.!?]{0,40}(bien )?été (bien )?(transmise?|envoyée?|soumise?|déposée?|reçue?|enregistrée?|validée?)|merci (pour|de) (votre|avoir (soumis|envoyé|déposé))[^.!?]{0,20}(candidature|dossier|demande)|(solicitud|postulación|candidatura|inscripción)[^.!?]{0,30}(ha sido |fue |se ha )?(enviada|presentada|registrada|recibida)( con éxito| correctamente)?|gracias por (enviar|presentar) (su|tu) (solicitud|postulación)|(domanda|candidatura)[^.!?]{0,40}(è stata )?(inviata|presentata|trasmessa|registrata)( con successo| correttamente)?|grazie per (aver (inviato|presentato)|la) [^.!?]{0,20}(domanda|candidatura)|(candidatura|inscrição)[^.!?]{0,30}(submetida|enviada|concluída|registada)( com sucesso)?|(aanmelding|aanvraag|sollicitatie)[^.!?]{0,40}(ontvangen|verstuurd|verzonden|ingediend)|bedankt voor (je|uw) (aanmelding|aanvraag)|(ansökan|ansøgning(en)?|søknad(en)?)[^.!?]{0,40}(skickats|inskickad|mottagen|sendt|modtaget|mottatt)|tack för din ansökan|tak for din ansøgning|takk for (din )?søknad(en)?|hakemu(s|ksesi)[^.!?]{0,30}(lähetetty|vastaanotettu)|(podanie|wniosek|zgłoszenie)[^.!?]{0,40}(został[oa]? )?(wysłan[eya]|przyjęt[eya]|złożon[eya])|přihláška[^.!?]{0,30}(odeslána|podána|přijata)|jelentkezés[^.!?]{0,40}(elküldve|beérkezett|sikeres)|başvurunuz[^.!?]{0,40}(alınmıştır|alındı|tamamlandı|gönderildi)|(申请|申請)[^。]{0,12}(已|成功)(提交|递交|送出)|出願[^。]{0,16}(完了|受け付け)|(지원|원서)[^.]{0,16}(완료|제출되었))/gi;
    for (let m = other.exec(body); m; m = other.exec(body)) {
      const near = (body.slice(Math.max(0, m.index - 90), m.index).split(/[.!?:]/).pop() || "") + " " + m[0];
      const after = body.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (/(^|[^\p{L}])(nachdem|sobald|wenn|falls|bevor|nicht|noch|muss|müssen|kann|können|après|une fois|lorsque|dès que|quand|avant|pas|doit|si (votre|ta|su|tu|la)|cuando|una vez|antes|después|no|debe|puede|quando|se (la|il|a|o|sua|tua|la tua)|prima|dopo|non|deve|após|assim que|não|als|nadat|zodra|voordat|niet|moet|när|innan|inte|efter|når|hvis|før|ikke|ennen|ei|jeśli|gdy|nie|pokud|není|nem|eğer|önce|değil)(?![\p{L}])/iu.test(near)) continue;
      if (/^\s*[?:]?\s*(nein|non|no|não|nee|nej|nei|nie|ne|hayır)(?![\p{L}])/iu.test(after)) continue;
      return true;
    }
    return false;
  }
  function snapshot() {
    elCache = null; rootCache = null; // a fresh look, never the list kept for the scans inside one
    const body = (roots().length > 1 ? deepText() : textOf(document.body)).slice(0, 20000);
    const found = items();
    return {
      url: location.href,
      title: document.title,
      lang: (document.documentElement.getAttribute("lang") || "").slice(0, 12),
      body: body.slice(0, 4000),
      captcha: botCheck(),
      payment: payPage(body),
      confirmation: saysSubmitted(body),
      fingerprint: [...all("h1, h2, h3, legend, label")].slice(0, 40).map(textOf).join("|").slice(0, 2000),
      fields: listOf(found, false),
      allFields: listOf(found, true).map((f) => ({ id: f.id, label: f.label, type: f.type, how: f.how, name: f.name, autocomplete: f.autocomplete, required: f.required, aria: f.aria })),
      folded: folded(),
      buttons: buttons(),
      // the browser's own checks (pattern, type, length): a box that breaks one stops the form posting and shows only
      // a tooltip, so the page "comes back" with nothing written on it. calgary's eID form works this way
      errors: [...nativeInvalid(), ...[...all('.error, .errors, [role="alert"], .invalid-feedback, .field-validation-error, .form_error, .validation-message, .has-error .help-block, .alert-danger, .errorMessage, .error-message, .message-container.error, .alert-error, .alert-warning, .notification.is-danger, .toast-error, .msg-error, .error-msg, .errortext, .error-text')]
        .filter(visible).map((e) => textOf(e)).filter((t) => t && t.length < 200)].slice(0, 5),
    };
  }
  function nativeInvalid() {
    const out = [];
    for (const el of all("input, select, textarea")) {
      if (out.length >= 3) break;
      if (!el.willValidate || !el.validity || el.validity.valid || el.validity.valueMissing) continue;
      if (el.type === "hidden" || el.type === "checkbox" || el.type === "radio" || !String(el.value || "").trim() || !visible(el)) continue;
      const why = el.title || el.validationMessage || "not accepted";
      const name = (labelFor(el) || el.name || "a box").split(why).join(" ").replace(/\s+/g, " ").trim().slice(0, 60);
      out.push((name + ": " + why).slice(0, 190));
    }
    return out;
  }
  // numbered marks on everything clickable or typeable in view, drawn over the page for a screenshot ("set of
  // marks"), so the model can point at element 12 instead of guessing pixels
  const MARKABLE = CLICKABLE + ', input:not([type="hidden"]), select, textarea, [role="option"], [role="combobox"], [role="checkbox"], [role="radio"], [role="switch"], [role="listbox"] li, [contenteditable="true"], label[for]';
  function marks(draw) {
    clearMarks();
    const vw = innerWidth, vh = innerHeight;
    const seen = new Set();
    const out = [];
    for (const el of all(MARKABLE + ', [onclick], [tabindex="0"]')) {
      if (out.length >= 90) break;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.right < 0 || r.top > vh || r.left > vw) continue;
      const s = getComputedStyle(el);
      if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) continue;
      // skip an element covered by something else at its centre (a modal, a cookie bar), unless it's the cover itself
      const cx = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1), cy = Math.min(Math.max(r.top + r.height / 2, 1), vh - 1);
      const top = document.elementFromPoint(cx, cy);
      if (top && top !== el && !el.contains(top) && !top.contains(el) && el.type !== "file" && el.type !== "checkbox" && el.type !== "radio") continue;
      const key = Math.round(r.left) + ":" + Math.round(r.top) + ":" + Math.round(r.width);
      if (seen.has(key)) continue;
      seen.add(key);
      const n = out.length + 1;
      el.setAttribute("data-am-mark", String(n));
      const tag = el.tagName.toLowerCase();
      const type = tag === "input" ? (el.type || "text") : tag === "select" ? "select" : tag === "textarea" ? "textarea" : (el.getAttribute("role") || tag);
      const label = (tag === "input" || tag === "select" || tag === "textarea") ? labelFor(el) || el.name || "" : ((tag === "input" ? el.value : textOf(el)) || el.getAttribute("aria-label") || el.getAttribute("title") || "");
      const value = tag === "select" ? (el.options[el.selectedIndex] ? el.options[el.selectedIndex].text : "") : tag === "input" || tag === "textarea" ? (el.type === "password" ? (el.value ? "••••" : "") : el.type === "checkbox" || el.type === "radio" ? (el.checked ? "checked" : "") : String(el.value || "").slice(0, 40)) : "";
      out.push({ n, type, label: label.replace(/\s+/g, " ").trim().slice(0, 70), value, x: Math.round(cx), y: Math.round(cy), w: Math.round(r.width), h: Math.round(r.height) });
    }
    if (draw) {
      const layer = document.createElement("div");
      layer.id = "__am_marks";
      layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
      for (const m of out) {
        const b = document.createElement("div");
        b.style.cssText = "position:fixed;border:2px solid #e11d48;border-radius:3px;left:" + (m.x - m.w / 2) + "px;top:" + (m.y - m.h / 2) + "px;width:" + m.w + "px;height:" + m.h + "px";
        const t = document.createElement("span");
        t.textContent = String(m.n);
        t.style.cssText = "position:absolute;left:-2px;top:-14px;background:#e11d48;color:#fff;font:600 10px/12px Arial,sans-serif;padding:0 3px;border-radius:2px";
        b.appendChild(t);
        layer.appendChild(b);
      }
      document.documentElement.appendChild(layer);
    }
    return out;
  }
  function clearMarks() {
    const l = document.getElementById("__am_marks");
    if (l) l.remove();
  }
  // a cheap fingerprint of what the screen shows, to tell whether a step changed anything
  function sig() {
    // the focused element, even inside a web component, and every field's value: typing into a box inside a shadow
    // root changes neither the page text nor the field count, but it does change this
    let a = document.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    const vals = all("input,select,textarea").map((e) => (e.type === "checkbox" || e.type === "radio" ? (e.checked ? "1" : "0") : (e.value || "").length)).join(",");
    let h = 0;
    for (let i = 0; i < vals.length; i++) h = (h * 31 + vals.charCodeAt(i)) | 0;
    return location.href + "|" + (document.body ? document.body.innerText.length : 0) + "|" + all("input,select,textarea").length + "|" + h + "|" + (a ? a.tagName + (a.getAttribute("data-am-mark") || "") : "") + "|" + scrollY;
  }
  window.__am = {
    paying: () => { elCache = null; rootCache = null; return payPage((roots().length > 1 ? deepText() : textOf(document.body)).slice(0, 20000)); },
    snapshot, apply, fields, at, selectAt, marks, clearMarks, sig, byId, openOptions,
    // controls of any make (runner-controls.ts)
    begin, look, choices, more, readAll, press, enter, type, leave, standing, reply, setNative, took, keep, isOpen, opener, chooseIn, lookOf, turned,
    write, shows: (id) => shows(byId(id)), showsNamed: (name) => { elCache = null; return shows(all("input, select, textarea").find((e) => e.name === name)); },
    tongue,
    searchy: (id) => { const e = byId(id); return !!e && (e.type === "search" || /search|go/.test(e.getAttribute("enterkeyhint") || "") || /search|find/i.test((e.placeholder || "") + " " + e.id + " " + e.name + " " + [...e.attributes].filter((a) => /^data-/.test(a.name)).map((a) => a.value).join(" "))); }, dateLook, cal, turn, setMonth, shut, calButton, partsOf, typePart, telLook, folded, gave, seeker, seek,
  };
})();
