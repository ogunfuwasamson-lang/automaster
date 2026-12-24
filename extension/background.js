// Ivyward for Chrome: built from extension/src by scripts/build-extension.mjs. don't edit by hand.
"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/lib/password-policy.ts
  var SYMBOLS = "!@#$%*?-_";
  var PW = /pass ?word|passphrase|mot de passe|contraseña|kennwort/gi;
  var OTHER_FIELD = /\b(user ?name|user ?id|login (id|name)|e-?mail( address)?|family name|given names?|first name|last name|date of birth)\b/i;
  function aboutPassword(text) {
    const t = text.replace(/\s+/g, " ");
    const parts = [];
    for (const m of t.matchAll(PW)) {
      const from = m.index ?? 0;
      let piece = t.slice(from, from + 260);
      const next = piece.slice(12).search(OTHER_FIELD);
      if (next >= 0) piece = piece.slice(0, next + 12);
      parts.push(piece);
    }
    return parts.join(" ").slice(0, 2e3);
  }
  function passwordPolicy(text) {
    if (!text) return null;
    const t = aboutPassword(text).toLowerCase();
    if (!t || !/(character|letter|digit|number|symbol|special|alphanumeric|alphabet)/.test(t)) return null;
    let min = null;
    let max = null;
    const range = t.match(/(\d{1,2})\s*(?:-|–|—|to|and)\s*(\d{1,3})\s*(?:alphanumeric\s+)?(?:characters?|chars?|letters)/) ?? t.match(/between\s+(\d{1,2})\s+and\s+(\d{1,3})/);
    if (range) {
      min = Number(range[1]);
      max = Number(range[2]);
    }
    const least = t.match(/(?:at least|minimum(?: of)?|min\.?|no (?:fewer|less) than)\s+(\d{1,2})\s*(?:characters?|chars?)/) ?? t.match(/(\d{1,2})\s*(?:characters?|chars?)\s+(?:or more|minimum|at least)/);
    if (least && min == null) min = Number(least[1]);
    const most = t.match(/(?:at most|maximum(?: of)?|max\.?|no more than|up to|not exceed(?:ing)?)\s+(\d{1,3})\s*(?:characters?|chars?)/);
    if (most && max == null) max = Number(most[1]);
    const none = /\b(letters and (numbers|digits) only|only (letters|alphabets?) and (numbers|digits)|alphanumeric( characters)? only|only alphanumeric|(must|should|has to|needs to|shall) (be|contain only|consist of) alphanumeric|no (special )?(characters|symbols)|(special characters|symbols) (are )?not (allowed|permitted|accepted)|must not contain (any )?(special characters|symbols)|cannot contain (special characters|symbols)|consist(ing|s)? (only )?of (letters|alphabets?) and (numbers|digits))\b/.test(t);
    const required2 = !none && /\b(must|should|requires?d?|needs? to|at least|one or more|include)\b[^.;]{0,80}\b(special characters?|symbols?|non-?alphanumeric|punctuation)/.test(t);
    const listed = t.match(/(?:special characters?|symbols?)\s*(?:such as|like|from|:|\()\s*([!-/:-@[-`{-~ ]{2,40})/);
    const allowed2 = listed ? [...new Set(listed[1].replace(/\s+/g, "").split(""))].filter((c) => SYMBOLS.includes(c) || "^&+=.,".includes(c)).join("") : "";
    const symbols = none ? "none" : required2 ? "required" : "allowed";
    if (min == null && max == null && symbols === "allowed") return null;
    const lo = Math.max(8, min ?? 12);
    const hi = Math.max(lo, Math.min(64, max ?? 64));
    return { min: lo, max: hi, symbols, ...allowed2 ? { allowed: allowed2 } : {} };
  }
  function fitsPolicy(pw, p) {
    if (pw.length < p.min || pw.length > p.max) return false;
    if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/[0-9]/.test(pw)) return false;
    const syms = pw.replace(/[A-Za-z0-9]/g, "");
    if (p.symbols === "none" && syms) return false;
    if (p.symbols === "required" && !syms) return false;
    if (p.allowed && [...syms].some((c) => !p.allowed.includes(c))) return false;
    return true;
  }

  // src/lib/portal-platforms.ts
  var SIGNS = [
    // [platform, url, page text]
    ["liaison_cas", /liaisoncas\.com|\.liaisonedu\.com|cas\.liaison|cas\.myliaison\.com/i, /\b(gradcas|businesscas|liaison international)\b/i],
    ["studielink", /studielink\.nl/i, /\bstudielink\b.*\b(enrol|inschrijving|verzoek tot inschrijving)/i],
    ["uni_assist", /uni-assist\.de|my\.uni-assist/i, /\bmy ?assist\b/i],
    ["sits", /sits\.urd|\/urd\/sits|siw_(ipp|lgn|portal|sso)|e-?vision/i, /\b(e:vision|tribal sits)\b/i],
    // not "/admissions/apply": that is any school's how-to-apply page (bu.edu, umass.edu, vt.edu), and it made an
    // information page with a sign-in link in its menu count as an ellucian portal. before slate: an ellucian recruit
    // address (/Apply/Account/Login) would otherwise read as slate's
    ["ellucian", /bwskalog|bwskwpro|elluciancrmrecruit|ellucian/i, /\bellucian\b/i],
    ["slate", /\/apply\/(\?|frm|portal|status|login|account|page)|\/register\/|technolutions|\/account\/(login|register|reset)\?r=/i, /\b(powered by slate|technolutions)\b/i],
    ["peoplesoft", /\/ps[cp]\/|\/psp\/|peoplesoft|\/EMPLOYEE\/|\/CAMPUS\/HRMS|psc\/.*\/c\//i, /\b(peoplesoft|oracle)\b.*\b(campus|self service)\b/i],
    ["collegenet", /collegenet\.com|applyweb\.com|\/cgi-bin\/WebObjects/i, /\bcollegenet\b/i],
    ["salesforce", /\.my\.site\.com|\.force\.com|salesforce-sites|\/s\/(application|login)/i, /\blightning\b/i],
    ["applyyourself", /applyyourself\.com|hobsons|radius\.hobsons|apply\.\w+\.edu\/ayapp/i, /\bapply ?yourself\b/i],
    ["ucas", /ucas\.com/i],
    ["dreamapply", /dreamapply\.com/i, /\bdreamapply\b/i],
    ["kira", /kiratalent\.com/i],
    // known by their address alone: their names turn up on schools' information pages too
    ["etudes_en_france", /pastel\.diplomatie\.gouv\.fr\/etudesenfrance/i],
    ["ecandidat", /\/\/ecandidat[.-]|\/ecandidat(\/|$|\?|#)/i],
    ["studyinfo", /\/\/(www\.)?(opintopolku|studyinfo|studieinfo)\.fi\/(hakemus|oma-opintopolku)/i],
    ["ouac", /\.ouac\.on\.ca\/(?!guide|planning|docs|help|videos|statistics)/i],
    ["common_app", /\/\/(apply|login)\.commonapp\.org/i],
    ["universityadmissions", /\/\/(www\.)?(universityadmissions|antagning)\.se\/(intl|se)\//i],
    ["hisinone", /\/qisserver\/|\/\/hisinone[.-]|\/pages\/(cs\/sys\/portal|startflow)/i],
    ["campusonline", /\/ee\/ui\/ca2\/|\/pl\/ui\/\$ctx|\/wbOnlineApplication/i],
    ["osiris", /\/\/osiris[.-]|\/osiris_(student|aanmeld)|osiris(student|aanmeld)/i],
    ["workday", /\.myworkday(site)?\.com/i],
    ["sm_apply", /\.(smapply\.(io|org)|fluidreview\.com)/i]
  ];
  function platformOf(url, text = "") {
    for (const [p, u, t] of SIGNS) if (u.test(url) || t && t.test(text.slice(0, 6e3))) return p;
    return null;
  }
  function accountUrls(url, text = "") {
    let u;
    try {
      u = new URL(url);
    } catch {
      return null;
    }
    const p = platformOf(url, text);
    if (p === "slate") {
      const back = u.searchParams.get("r") ?? `${u.origin}${/\/portal\//.test(u.pathname) ? u.pathname.replace(/(\/portal\/[^/]+).*/, "$1") : "/apply/"}`;
      const r = encodeURIComponent(back);
      return { create: `${u.origin}/account/register?r=${r}`, signIn: `${u.origin}/account/login?r=${r}&cookie=1` };
    }
    if (p === "salesforce") {
      const at = u.pathname.indexOf("/s/");
      const base = `${u.origin}${at > 0 ? u.pathname.slice(0, at) : ""}`;
      return { create: `${base}/s/login/SelfRegister`, signIn: `${base}/s/login/` };
    }
    return null;
  }
  function pageKey(url, title) {
    let u;
    try {
      u = new URL(url);
    } catch {
      return "";
    }
    const path = u.pathname.toLowerCase().replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g, ":id").replace(/\/\d+(?=\/|$)/g, "/:n").replace(/[^a-z0-9/:._-]+/g, "").slice(0, 120);
    const q = ["page", "cmd", "PAGE", "tab", "section", "step", "frm"].map((k) => u.searchParams.get(k)).filter(Boolean).join(",").toLowerCase().slice(0, 60);
    const t = title.toLowerCase().replace(/\s+/g, " ").replace(/[^a-z /&-]+/g, "").trim().slice(0, 60);
    return `${u.hostname.replace(/^www\./, "")}${path}${q ? `?${q}` : ""}#${t}`;
  }

  // src/lib/labels.ts
  function stripMarkers(label) {
    return label.replace(/\(\s*(required|optional)\s*\)/gi, " ").replace(/\s[-–—]\s*(required|optional)\s*$/i, "").replace(/^\s*(required|optional)\s*[:*-]?\s+/i, "").replace(/\s+(required|optional)\s*\**\s*$/i, "").replace(/\s+/g, " ").trim();
  }
  var MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december";
  function stripOptionRuns(label) {
    return label.replace(new RegExp(`\\b(month\\s+)?((${MONTHS})\\b[\\s,/]*){4,}(\\w{1,3}\\s*$)?`, "gi"), " ").replace(/\b(day|year)?\s*(\b\d{1,4}\b[\s,/]*){6,}/gi, " ").replace(/\b(month|day|year|select|choose)\b(\s+\b(month|day|year|select|choose)\b)*\s*$/i, " ").replace(/\s+/g, " ").trim();
  }
  function cleanLabel(label, options = []) {
    let l = stripOptionRuns(stripMarkers(label.replace(/\s+/g, " ")));
    const tails = [...options, "select", "select one", "choose", "choose one", "please select", "-- select --"].map((o) => o.trim().toLowerCase()).filter(Boolean).sort((a, b) => b.length - a.length);
    for (let guard = 0; guard < 60; guard++) {
      const low = l.toLowerCase();
      const t = tails.find((o) => low.endsWith(` ${o}`) && low.length > o.length + 3);
      if (!t) break;
      l = l.slice(0, l.length - t.length).trim();
    }
    return l.replace(/\s*[*:]+\s*$/, "").trim();
  }

  // src/lib/upload-limits.ts
  var BEFORE = /\b(?:max(?:imum)?\.?(?:\s+(?:allowed|permitted|upload|file))*(?:\s+size)?|(?:allowed|permitted) (?:file )?size|up to|not (?:to )?exceed(?:ing)?|no (?:larger|bigger|more) than|(?:less|smaller) than|under|size limit(?: is| of)?|limit(?:ed)? to|file size(?: limit)?(?: is)?)\s*:?\s*(?:of\s+)?(\d+(?:[.,]\d+)?)\s*(kb|mb|gb|kilobytes?|megabytes?|ko|mo)\b/gi;
  var AFTER = /\b(\d+(?:[.,]\d+)?)\s*(kb|mb|gb|kilobytes?|megabytes?|ko|mo)\s*(?:max(?:imum)?\b|limit\b|or (?:less|smaller)\b|per file\b)/gi;
  var bytes = (n2, unit) => {
    const v = Number(n2.replace(",", "."));
    const u = unit.toLowerCase();
    const mult = u.startsWith("g") ? 1e9 : u.startsWith("m") ? 1e6 : 1e3;
    return Math.round(v * mult);
  };
  function sizeLimit(text) {
    if (!text) return null;
    let best = null;
    for (const re of [BEFORE, AFTER]) {
      for (const m of text.matchAll(re)) {
        const b = bytes(m[1], m[2]);
        if (b < 2e4 || b > 2e8) continue;
        if (best == null || b < best) best = b;
      }
    }
    return best;
  }
  var TOO_LARGE = /\b(too (large|big)|exceeds? (the )?(max(imum)?|allowed|permitted|size)|(file )?size (is )?(too|exceeds|larger|greater)|larger than (the )?(max(imum)?|allowed|limit)|maximum (upload |file )?size (is |of )?(exceeded|\d)|fichier (est )?trop (volumineux|lourd)|datei (ist )?zu gro(ß|ss))/i;
  function nextLimit(current, said) {
    const stated = sizeLimit(said);
    if (stated) return stated;
    if (!current) return 19e5;
    return Math.max(25e4, Math.round(current / 2));
  }
  function imageOnly(accept) {
    const a = (accept ?? "").toLowerCase();
    if (!a.trim()) return false;
    if (/pdf|doc|word|officedocument|text\/|\*\/\*|^\s*\*\s*$/.test(a)) return false;
    return /image\/|\.(jpe?g|png|gif|bmp|webp|tiff?|heic)\b/.test(a);
  }

  // src/lib/other-languages.ts
  var plain = (t) => t.toLowerCase().replace(/ß/g, "ss").replace(/ø/g, "o").replace(/æ/g, "ae").replace(/ł/g, "l").replace(/ı/g, "i").normalize("NFKD").replace(/[\u0300-\u036f\u3099\u309a]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  var SAYS = {
    next: "weiter|n\xE4chste|n\xE4chste seite|n\xE4chster schritt|zum n\xE4chsten schritt|weiter zum n\xE4chsten schritt|\xE9tape suivante|page suivante|siguiente|paso siguiente|avanti|successivo|prosegui|procedi|seguinte|pr\xF3ximo|pr\xF3xima|pr\xF3xima p\xE1gina|pr\xF3ximo passo|avan\xE7ar|volgende|volgende stap|volgende pagina|verder|n\xE4sta|n\xE4sta steg|n\xE4sta sida|n\xE6ste|n\xE6ste trin|neste|neste steg|neste side|seuraava|seuraava sivu|dalej|nast\u0119pny|nast\u0119pna|nast\u0119pna strona|nast\u0119pny krok|dal\u0161\xED|\u010Falej|tov\xE1bb|k\xF6vetkez\u0151|ileri|sonraki|sonraki ad\u0131m|urm\u0103torul|urm\u0103toarea|\xEEnainte|\u03B5\u03C0\u03CC\u03BC\u03B5\u03BD\u03BF|\u03B5\u03C0\u03CC\u03BC\u03B5\u03BD\u03B7|\u0434\u0430\u043B\u0435\u0435|\u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439|\u0432\u043F\u0435\u0440\u0451\u0434|\u0434\u0430\u043B\u0456|\u4E0B\u4E00\u6B65|\u4E0B\u4E00\u9875|\u4E0B\u4E00\u9801|\u6B21\u3078|\u6B21\u3078\u9032\u3080|\uB2E4\uC74C|\uB2E4\uC74C \uB2E8\uACC4|\u0627\u0644\u062A\u0627\u0644\u064A",
    continue: "fortfahren|fortsetzen|poursuivre|continuar|continua|doorgaan|forts\xE4tt|forts\xE6t|fortsett|jatka|kontynuuj|pokra\u010Dovat|pokra\u010Dova\u0165|folytat\xE1s|devam|devam et|continu\u0103|\u03C3\u03C5\u03BD\u03AD\u03C7\u03B5\u03B9\u03B1|\u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C|\u7EE7\u7EED|\u7E7C\u7E8C|\u7D9A\u3051\u308B|\u7D9A\u884C|\uACC4\uC18D|\u0645\u062A\u0627\u0628\u0639\u0629",
    "save and continue": "speichern und weiter|speichern weiter|speichern und fortfahren|sichern und weiter|enregistrer et continuer|enregistrer et poursuivre|enregistrer et suivant|enregistrer et passer \xE0 l'\xE9tape suivante|sauvegarder et continuer|valider et continuer|guardar y continuar|guardar y siguiente|salva e continua|salva e prosegui|guardar e continuar|gravar e continuar|salvar e continuar|opslaan en doorgaan|opslaan en verder|opslaan en volgende|spara och forts\xE4tt|spara och g\xE5 vidare|gem og forts\xE6t|gem og g\xE5 videre|lagre og fortsett|lagre og g\xE5 videre|tallenna ja jatka|zapisz i kontynuuj|zapisz i przejd\u017A dalej|zapisz i dalej|ulo\u017Eit a pokra\u010Dovat|ment\xE9s \xE9s tov\xE1bb|kaydet ve devam et|kaydet ve ilerle|salveaz\u0103 \u0219i continu\u0103|\u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0438 \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C|\u4FDD\u5B58\u5E76\u7EE7\u7EED|\u4FDD\u5B58\u5E76\u4E0B\u4E00\u6B65|\u4FDD\u5B58\u3057\u3066\u6B21\u3078|\u4FDD\u5B58\u3057\u3066\u7D9A\u3051\u308B|\uC800\uC7A5\uD558\uACE0 \uACC4\uC18D|\uC800\uC7A5 \uD6C4 \uB2E4\uC74C|\u062D\u0641\u0638 \u0648\u0645\u062A\u0627\u0628\u0639\u0629",
    save: "speichern|zwischenspeichern|sichern|enregistrer|sauvegarder|guardar|grabar|salva|gravar|salvar|opslaan|bewaren|spara|gem|lagre|tallenna|zapisz|ulo\u017Eit|ulo\u017Ei\u0165|ment\xE9s|kaydet|salveaz\u0103|\u03B1\u03C0\u03BF\u03B8\u03AE\u03BA\u03B5\u03C5\u03C3\u03B7|\u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C|\u0437\u0431\u0435\u0440\u0435\u0433\u0442\u0438|\u4FDD\u5B58|\u5B58\u6A94|\u5132\u5B58|\uC800\uC7A5|\u062D\u0641\u0638",
    back: "zur\xFCck|retour|pr\xE9c\xE9dent|\xE9tape pr\xE9c\xE9dente|atr\xE1s|volver|regresar|anterior|indietro|precedente|voltar|terug|vorige|tillbaka|f\xF6reg\xE5ende|tilbage|forrige|tilbake|takaisin|edellinen|wstecz|powr\xF3t|poprzedni|zp\u011Bt|p\u0159edchoz\xED|vissza|el\u0151z\u0151|geri|\xF6nceki|\xEEnapoi|\u03C0\u03AF\u03C3\u03C9|\u043D\u0430\u0437\u0430\u0434|\u8FD4\u56DE|\u4E0A\u4E00\u6B65|\u623B\u308B|\uC774\uC804|\uB4A4\uB85C|\u0631\u062C\u0648\u0639|\u0627\u0644\u0633\u0627\u0628\u0642",
    "sign in": "anmelden|jetzt anmelden|einloggen|zum login|zur anmeldung|anmeldung|se connecter|me connecter|je me connecte|connectez vous|connexion|s'identifier|identification|ouvrir une session|ouvrez une session|iniciar sesi\xF3n|inicia sesi\xF3n|inicie sesi\xF3n|ingresar|acceder|accedi|entra|entrar|iniciar sess\xE3o|aceder|fazer login|inloggen|logga in|log ind|log p\xE5|logg inn|logg p\xE5|kirjaudu|kirjaudu sis\xE4\xE4n|zaloguj|zaloguj si\u0119|logowanie|p\u0159ihl\xE1sit|p\u0159ihl\xE1sit se|p\u0159ihl\xE1\u0161en\xED|prihl\xE1si\u0165 sa|bejelentkez\xE9s|bel\xE9p\xE9s|giri\u015F|giri\u015F yap|oturum a\xE7|autentificare|conectare|\u03C3\u03CD\u03BD\u03B4\u03B5\u03C3\u03B7|\u03B5\u03AF\u03C3\u03BF\u03B4\u03BF\u03C2|\u0432\u043E\u0439\u0442\u0438|\u0432\u0445\u043E\u0434|\u0443\u0432\u0456\u0439\u0442\u0438|\u767B\u5F55|\u767B\u5165|\u30ED\u30B0\u30A4\u30F3|\u30B5\u30A4\u30F3\u30A4\u30F3|\uB85C\uADF8\uC778|\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644|\u062F\u062E\u0648\u0644",
    "create account": "konto erstellen|konto anlegen|account erstellen|account anlegen|benutzerkonto erstellen|benutzerkonto anlegen|neues konto erstellen|neues konto anlegen|neues benutzerkonto anlegen|registrieren|jetzt registrieren|neu registrieren|sich registrieren|registrierung|zur registrierung|selbstregistrierung|cr\xE9er un compte|cr\xE9er mon compte|cr\xE9ez votre compte|cr\xE9er votre compte|nouveau compte|s'inscrire|m'inscrire|je m'inscris|inscrivez vous|crear cuenta|crear una cuenta|crear mi cuenta|crear usuario|nueva cuenta|nuevo usuario|registrarse|registrarme|reg\xEDstrese|reg\xEDstrate|registrati|registrazione|crea account|crea un account|nuovo utente|criar conta|criar uma conta|criar a minha conta|registar|registar se|cadastre se|cadastrar|cadastrar se|novo utilizador|novo usu\xE1rio|registreren|account aanmaken|een account aanmaken|maak een account aan|account maken|nieuw account|skapa konto|skapa ett konto|skapa anv\xE4ndarkonto|registrera|registrera dig|registrera konto|opret konto|opret bruger|opret en konto|opret profil|registrer|registrer dig|opprett konto|opprett bruker|opprett en konto|registrer deg|ny bruker|luo tili|luo k\xE4ytt\xE4j\xE4tunnus|rekister\xF6idy|za\u0142\xF3\u017C konto|utw\xF3rz konto|zarejestruj|zarejestruj si\u0119|rejestracja|vytvo\u0159it \xFA\u010Det|zalo\u017Eit \xFA\u010Det|registrovat|registrovat se|registrace|vytvori\u0165 \xFA\u010Det|regisztr\xE1ci\xF3|regisztr\xE1lok|fi\xF3k l\xE9trehoz\xE1sa|kay\u0131t ol|\xFCye ol|hesap olu\u015Ftur|yeni kay\u0131t|yeni hesap olu\u015Ftur|creare cont|creeaz\u0103 cont|crea\u021Bi un cont|\xEEnregistrare|\u03B5\u03B3\u03B3\u03C1\u03B1\u03C6\u03AE|\u03B4\u03B7\u03BC\u03B9\u03BF\u03C5\u03C1\u03B3\u03AF\u03B1 \u03BB\u03BF\u03B3\u03B1\u03C1\u03B9\u03B1\u03C3\u03BC\u03BF\u03CD|\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u044F|\u0437\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u043E\u0432\u0430\u0442\u044C\u0441\u044F|\u0441\u043E\u0437\u0434\u0430\u0442\u044C \u0430\u043A\u043A\u0430\u0443\u043D\u0442|\u0437\u0430\u0440\u0435\u0454\u0441\u0442\u0440\u0443\u0432\u0430\u0442\u0438\u0441\u044F|\u6CE8\u518C|\u8A3B\u518A|\u521B\u5EFA\u8D26\u6237|\u65B0\u898F\u767B\u9332|\u30A2\u30AB\u30A6\u30F3\u30C8\u4F5C\u6210|\u30A2\u30AB\u30A6\u30F3\u30C8\u3092\u4F5C\u6210|\uD68C\uC6D0\uAC00\uC785|\uACC4\uC815 \uB9CC\uB4E4\uAE30|\u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628|\u062A\u0633\u062C\u064A\u0644 \u062D\u0633\u0627\u0628 \u062C\u062F\u064A\u062F",
    "forgot password": "passwort vergessen|kennwort vergessen|zugangsdaten vergessen|haben sie ihr passwort vergessen|mot de passe oubli\xE9|j'ai oubli\xE9 mon mot de passe|vous avez oubli\xE9 votre mot de passe|olvid\xF3 su contrase\xF1a|olvid\xE9 mi contrase\xF1a|has olvidado tu contrase\xF1a|olvidaste tu contrase\xF1a|recuperar contrase\xF1a|password dimenticata|hai dimenticato la password|recupera password|esqueceu se da palavra passe|esqueceu a senha|esqueci a minha senha|esqueci minha senha|recuperar senha|recuperar palavra passe|wachtwoord vergeten|gl\xF6mt l\xF6senord|gl\xF6mt l\xF6senordet|gl\xF6mt ditt l\xF6senord|glemt adgangskode|glemt kodeord|glemt passord|unohditko salasanan|unohtuiko salasana|zapomnia\u0142em has\u0142a|nie pami\u0119tam has\u0142a|nie pami\u0119tasz has\u0142a|zapomn\u011Bli jste heslo|zapomenut\xE9 heslo|elfelejtett jelsz\xF3|elfelejtettem a jelszavam|\u015Fifremi unuttum|parolam\u0131 unuttum|am uitat parola|\u03BE\u03B5\u03C7\u03AC\u03C3\u03B1\u03C4\u03B5 \u03C4\u03BF\u03BD \u03BA\u03C9\u03B4\u03B9\u03BA\u03CC|\u0437\u0430\u0431\u044B\u043B\u0438 \u043F\u0430\u0440\u043E\u043B\u044C|\u5FD8\u8BB0\u5BC6\u7801|\u5FD8\u8A18\u5BC6\u78BC|\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5FD8\u308C\u305F\u65B9|\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u304A\u5FD8\u308C\u3067\u3059\u304B|\uBE44\uBC00\uBC88\uD638 \uCC3E\uAE30|\u0646\u0633\u064A\u062A \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631",
    submit: "absenden|abschicken|einreichen|abgeben|senden|soumettre|envoyer|transmettre|enviar|invia|inoltra|submeter|indienen|verzenden|versturen|skicka|skicka in|indsend|send inn|l\xE4het\xE4|wy\u015Blij|prze\u015Blij|odeslat|odosla\u0165|elk\xFCld\xE9s|bek\xFCld\xE9s|k\xFCld\xE9s|g\xF6nder|trimite|trimite\u021Bi|\u03C5\u03C0\u03BF\u03B2\u03BF\u03BB\u03AE|\u03B1\u03C0\u03BF\u03C3\u03C4\u03BF\u03BB\u03AE|\u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C|\u043D\u0430\u0434\u0456\u0441\u043B\u0430\u0442\u0438|\u63D0\u4EA4|\u9001\u51FA|\u9012\u4EA4|\u9001\u4FE1|\u9001\u4FE1\u3059\u308B|\u63D0\u51FA|\u63D0\u51FA\u3059\u308B|\uC81C\uCD9C|\uC81C\uCD9C\uD558\uAE30|\u0625\u0631\u0633\u0627\u0644",
    "submit application": "je soumets mon dossier|presentar solicitud|presentar la solicitud|presenta domanda|presenta la domanda|finalizar solicitud|finalizar inscripci\xF3n|finalizar inscri\xE7\xE3o|finalizar candidatura|concluir candidatura|definitief indienen|skicka ans\xF6kan|skicka in ans\xF6kan|skicka in din ans\xF6kan|send ans\xF8gning|send ans\xF8gningen|indsend ans\xF8gning|send s\xF8knad|send s\xF8knaden|send inn s\xF8knad|send inn s\xF8knaden|lever s\xF8knad|l\xE4het\xE4 hakemus|z\u0142\xF3\u017C podanie|z\u0142\xF3\u017C wniosek|z\u0142\xF3\u017C zg\u0142oszenie|wy\u015Blij podanie|wy\u015Blij wniosek|wy\u015Blij zg\u0142oszenie|odeslat p\u0159ihl\xE1\u0161ku|podat p\u0159ihl\xE1\u0161ku|odeslat \u017E\xE1dost|odosla\u0165 prihl\xE1\u0161ku|jelentkez\xE9s elk\xFCld\xE9se|jelentkez\xE9s bek\xFCld\xE9se|ba\u015Fvuruyu g\xF6nder|ba\u015Fvurumu g\xF6nder|ba\u015Fvuruyu tamamla|ba\u015Fvurumu tamamla|ba\u015Fvuruyu onayla|trimite cererea|depune dosarul|\u03C5\u03C0\u03BF\u03B2\u03BF\u03BB\u03AE \u03B1\u03AF\u03C4\u03B7\u03C3\u03B7\u03C2|\u043F\u043E\u0434\u0430\u0442\u044C \u0437\u0430\u044F\u0432\u043B\u0435\u043D\u0438\u0435|\u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u0437\u0430\u044F\u0432\u043B\u0435\u043D\u0438\u0435|\u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u0437\u0430\u044F\u0432\u043A\u0443|\u63D0\u4EA4\u7533\u8BF7|\u63D0\u4EA4\u7533\u8ACB|\u9012\u4EA4\u7533\u8BF7|\u786E\u8BA4\u63D0\u4EA4|\u78BA\u8A8D\u9001\u51FA|\u51FA\u9858\u3059\u308B|\u7533\u8ACB\u3059\u308B|\u51FA\u9858\u3092\u78BA\u5B9A\u3059\u308B|\uC9C0\uC6D0\uC11C \uC81C\uCD9C|\uC6D0\uC11C \uC81C\uCD9C|\uCD5C\uC885 \uC81C\uCD9C|\u062A\u0642\u062F\u064A\u0645 \u0627\u0644\u0637\u0644\u0628|\u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0637\u0644\u0628",
    "apply now": "jetzt bewerben|online bewerben|jetzt online bewerben|online bewerbung|zur bewerbung|zur online bewerbung|zum bewerbungsportal|bewerbungsportal|candidater|candidater en ligne|je candidate|postuler|postuler en ligne|postulez maintenant|d\xE9poser une candidature|d\xE9poser ma candidature|faire une demande d'admission|solicitar admisi\xF3n|postular|postular ahora|post\xFAlate|inscr\xEDbete|candidati|candidati ora|candidatar se|inscreva se|candidate se|direct aanmelden|meld je aan|meld je nu aan|schrijf je in|nu aanmelden|ans\xF6k|ans\xF6k nu|ans\xF6k h\xE4r|g\xF6r en ans\xF6kan|ans\xF8g|ans\xF8g nu|s\xF8g nu|s\xF8g om optagelse|s\xF8k n\xE5|s\xF8k her|s\xF8k opptak|hae nyt|t\xE4yt\xE4 hakemus|aplikuj|aplikuj teraz|rekrutuj si\u0119|podej p\u0159ihl\xE1\u0161ku|jelentkezem|jelentkez\xE9s most|ba\u015Fvur|hemen ba\u015Fvur|ba\u015Fvuru yap|online ba\u015Fvuru|aplic\u0103|aplic\u0103 acum|\u03C5\u03C0\u03BF\u03B2\u03AC\u03BB\u03B5\u03C4\u03B5 \u03B1\u03AF\u03C4\u03B7\u03C3\u03B7|\u043F\u043E\u0434\u0430\u0442\u044C \u0437\u0430\u044F\u0432\u043A\u0443|\u043F\u043E\u0434\u0430\u0442\u044C \u0437\u0430\u044F\u0432\u043A\u0443 \u043E\u043D\u043B\u0430\u0439\u043D|\u7ACB\u5373\u7533\u8BF7|\u5728\u7EBF\u7533\u8BF7|\u7F51\u4E0A\u7533\u8BF7|\u7DB2\u4E0A\u7533\u8ACB|\u7ACB\u5373\u5831\u540D|\u51FA\u9858|\u51FA\u9858\u306F\u3053\u3061\u3089|\u30AA\u30F3\u30E9\u30A4\u30F3\u51FA\u9858|\uC9C0\uC6D0\uD558\uAE30|\uC6D0\uC11C\uC811\uC218|\uC628\uB77C\uC778 \uC9C0\uC6D0|\u0642\u062F\u0645 \u0627\u0644\u0622\u0646|\u0627\u0644\u062A\u0642\u062F\u064A\u0645 \u0627\u0644\u0622\u0646",
    "start application": "bewerbung starten|bewerbung beginnen|antrag starten|antrag beginnen|commencer ma candidature|d\xE9marrer ma candidature|commencer la candidature|d\xE9buter ma demande|iniciar solicitud|comenzar solicitud|iniciar candidatura|inizia la domanda|inizia domanda|start aanmelding|starta ans\xF6kan|p\xE5b\xF6rja ans\xF6kan|start ans\xF8gning|start s\xF8knad|aloita hakemus|rozpocznij rekrutacj\u0119|zah\xE1jit p\u0159ihl\xE1\u0161ku|jelentkez\xE9s ind\xEDt\xE1sa|ba\u015Fvuruya ba\u015Fla|ba\u015Fvuruyu ba\u015Flat|\u5F00\u59CB\u7533\u8BF7|\u958B\u59CB\u7533\u8ACB|\u51FA\u9858\u958B\u59CB|\uCD9C\uC6D0 \uC2DC\uC791",
    "start a new application": "neue bewerbung|neue bewerbung anlegen|neue bewerbung starten|neuer antrag|neuen antrag anlegen|neuen antrag erstellen|antrag hinzuf\xFCgen|bewerbungsantrag hinzuf\xFCgen|nouvelle candidature|cr\xE9er une candidature|nouvelle demande|nueva solicitud|nuova domanda|nuova candidatura|nova candidatura|nieuwe aanmelding|nieuwe aanvraag|ny ans\xF6kan|ny ans\xF8gning|ny s\xF8knad|uusi hakemus|nowe zg\u0142oszenie|nowe podanie|nov\xE1 p\u0159ihl\xE1\u0161ka|\xFAj jelentkez\xE9s|yeni ba\u015Fvuru|cerere nou\u0103|\u03BD\u03AD\u03B1 \u03B1\u03AF\u03C4\u03B7\u03C3\u03B7|\u043D\u043E\u0432\u0430\u044F \u0437\u0430\u044F\u0432\u043A\u0430|\u65B0\u5EFA\u7533\u8BF7|\u65B0\u589E\u7533\u8ACB|\u65B0\u898F\u51FA\u9858|\uC0C8 \uC9C0\uC6D0\uC11C",
    "continue application": "bewerbung fortsetzen|bewerbung bearbeiten|antrag bearbeiten|antrag fortsetzen|reprendre ma candidature|continuer ma candidature|compl\xE9ter ma candidature|compl\xE9ter mon dossier|continuar solicitud|continuar la solicitud|continuar candidatura|riprendi domanda|aanmelding hervatten|verder met aanmelding|forts\xE4tt ans\xF6kan|forts\xE6t ans\xF8gning|fortsett s\xF8knad|jatka hakemusta|kontynuuj rekrutacj\u0119|pokra\u010Dovat v p\u0159ihl\xE1\u0161ce|ba\u015Fvuruya devam et|\u7EE7\u7EED\u7533\u8BF7|\u51FA\u9858\u3092\u7D9A\u3051\u308B",
    pay: "bezahlen|jetzt bezahlen|zahlen|zur zahlung|zur kasse|zahlungspflichtig bestellen|kostenpflichtig bestellen|payer|payer maintenant|proc\xE9der au paiement|effectuer le paiement|paiement|r\xE9gler|r\xE9gler les frais|pagar|pagar ahora|realizar pago|realizar el pago|proceder al pago|ir al pago|paga|paga ora|procedi al pagamento|effettua il pagamento|efetuar pagamento|proceder ao pagamento|betalen|nu betalen|afrekenen|naar betaling|betala|till betalning|betal|g\xE5 til betaling|maksa|siirry maksamaan|zap\u0142a\u0107|p\u0142atno\u015B\u0107|przejd\u017A do p\u0142atno\u015Bci|zaplatit|platba|fizet\xE9s|\xF6de|\xF6deme yap|pl\u0103te\u0219te|\u03C0\u03BB\u03B7\u03C1\u03C9\u03BC\u03AE|\u043E\u043F\u043B\u0430\u0442\u0438\u0442\u044C|\u043E\u043F\u043B\u0430\u0442\u0430|\u652F\u4ED8|\u4ED8\u6B3E|\u7F34\u8D39|\u7E73\u8CBB|\u652F\u6255\u3046|\u304A\u652F\u6255\u3044|\uACB0\uC81C|\uACB0\uC81C\uD558\uAE30|\u062F\u0641\u0639|\u0627\u0644\u062F\u0641\u0639",
    "withdraw application": "bewerbung zur\xFCckziehen|antrag zur\xFCckziehen|antrag zur\xFCcknehmen|bewerbung stornieren|retirer ma candidature|annuler ma candidature|abandonner ma candidature|se d\xE9sister|retirar solicitud|anular solicitud|cancelar solicitud|ritira domanda|annulla domanda|retirar candidatura|anular candidatura|cancelar candidatura|aanmelding intrekken|aanvraag intrekken|\xE5terkalla ans\xF6kan|ta tillbaka ans\xF6kan|dra tillbaka ans\xF6kan|tr\xE6k ans\xF8gning tilbage|tr\xE6k ans\xF8gningen tilbage|trekk s\xF8knad|trekk s\xF8knaden|peru hakemus|wycofaj podanie|wycofaj zg\u0142oszenie|wycofaj wniosek|zru\u0161it p\u0159ihl\xE1\u0161ku|st\xE1hnout p\u0159ihl\xE1\u0161ku|jelentkez\xE9s visszavon\xE1sa|ba\u015Fvuruyu iptal et|ba\u015Fvuruyu geri \xE7ek|\u043E\u0442\u043E\u0437\u0432\u0430\u0442\u044C \u0437\u0430\u044F\u0432\u043A\u0443|\u64A4\u56DE\u7533\u8BF7|\u53D6\u6D88\u7533\u8BF7|\u51FA\u9858\u3092\u53D6\u308A\u6D88\u3059|\uC9C0\uC6D0 \uCDE8\uC18C",
    delete: "l\xF6schen|antrag l\xF6schen|bewerbung l\xF6schen|entfernen|supprimer|effacer|eliminar|borrar|elimina|cancella|rimuovi|apagar|excluir|remover|verwijderen|wissen|ta bort|radera|slet|fjern|slett|poista|usu\u0144|smazat|odstranit|odstr\xE1ni\u0165|t\xF6rl\xE9s|sil|kald\u0131r|\u0219terge|\u03B4\u03B9\u03B1\u03B3\u03C1\u03B1\u03C6\u03AE|\u0443\u0434\u0430\u043B\u0438\u0442\u044C|\u0432\u0438\u0434\u0430\u043B\u0438\u0442\u0438|\u5220\u9664|\u522A\u9664|\u524A\u9664|\uC0AD\uC81C|\u062D\u0630\u0641",
    "log out": "abmelden|ausloggen|se d\xE9connecter|me d\xE9connecter|d\xE9connexion|cerrar sesi\xF3n|salir|esci|disconnetti|sair|terminar sess\xE3o|encerrar sess\xE3o|uitloggen|afmelden|logga ut|log ud|logg ut|logg av|kirjaudu ulos|wyloguj|wyloguj si\u0119|odhl\xE1sit|odhl\xE1sit se|odhl\xE1si\u0165 sa|kijelentkez\xE9s|\xE7\u0131k\u0131\u015F|\xE7\u0131k\u0131\u015F yap|oturumu kapat|deconectare|\u03B1\u03C0\u03BF\u03C3\u03CD\u03BD\u03B4\u03B5\u03C3\u03B7|\u0432\u044B\u0439\u0442\u0438|\u0432\u044B\u0445\u043E\u0434|\u9000\u51FA|\u9000\u51FA\u767B\u5F55|\u767B\u51FA|\u6CE8\u9500|\u30ED\u30B0\u30A2\u30A6\u30C8|\uB85C\uADF8\uC544\uC6C3|\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062E\u0631\u0648\u062C",
    cancel: "abbrechen|annuler|cancelar|annulla|annuleren|avbryt|annuller|peruuta|anuluj|zru\u0161it|zru\u0161i\u0165|m\xE9gse|iptal|vazge\xE7|anuleaz\u0103|\u03B1\u03BA\u03CD\u03C1\u03C9\u03C3\u03B7|\u043E\u0442\u043C\u0435\u043D\u0430|\u53D6\u6D88|\u30AD\u30E3\u30F3\u30BB\u30EB|\uCDE8\uC18C|\u0625\u0644\u063A\u0627\u0621",
    search: "suchen|suche|suche starten|rechercher|chercher|recherche|buscar|cerca|pesquisar|procurar|zoeken|zoek|s\xF6k|s\xF8g|s\xF8k|etsi|szukaj|wyszukaj|hledat|vyhledat|h\u013Eada\u0165|keres\xE9s|ara|caut\u0103|\u03B1\u03BD\u03B1\u03B6\u03AE\u03C4\u03B7\u03C3\u03B7|\u043F\u043E\u0438\u0441\u043A|\u043D\u0430\u0439\u0442\u0438|\u641C\u7D22|\u641C\u5C0B|\u67E5\u8BE2|\u691C\u7D22|\uAC80\uC0C9|\u0628\u062D\u062B",
    select: "ausw\xE4hlen|\xFCbernehmen|s\xE9lectionner|choisir|seleccionar|elegir|escoger|seleziona|scegli|selecionar|escolher|selecteren|kiezen|v\xE4lj|v\xE6lg|velg|valitse|wybierz|vybrat|vybra\u0165|kiv\xE1laszt\xE1s|se\xE7|selecteaz\u0103|\u03B5\u03C0\u03B9\u03BB\u03BF\u03B3\u03AE|\u0432\u044B\u0431\u0440\u0430\u0442\u044C|\u9009\u62E9|\u9078\u64C7|\u9078\u629E|\uC120\uD0DD|\u0627\u062E\u062A\u064A\u0627\u0631",
    "choose file": "datei ausw\xE4hlen|datei w\xE4hlen|dateien ausw\xE4hlen|choisir un fichier|choisir le fichier|s\xE9lectionner un fichier|elegir archivo|elegir un archivo|seleccionar archivo|scegli file|scegli un file|seleziona file|escolher ficheiro|escolher arquivo|selecionar ficheiro|selecionar arquivo|bestand kiezen|kies bestand|bestand selecteren|v\xE4lj fil|v\xE6lg fil|velg fil|valitse tiedosto|wybierz plik|vybrat soubor|vyberte soubor|f\xE1jl kiv\xE1laszt\xE1sa|dosya se\xE7|alege fi\u0219ierul|\u03B5\u03C0\u03B9\u03BB\u03BF\u03B3\u03AE \u03B1\u03C1\u03C7\u03B5\u03AF\u03BF\u03C5|\u0432\u044B\u0431\u0440\u0430\u0442\u044C \u0444\u0430\u0439\u043B|\u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0444\u0430\u0439\u043B|\u9009\u62E9\u6587\u4EF6|\u9078\u64C7\u6A94\u6848|\u30D5\u30A1\u30A4\u30EB\u3092\u9078\u629E|\uD30C\uC77C \uC120\uD0DD|\u0627\u062E\u062A\u0631 \u0645\u0644\u0641",
    browse: "durchsuchen|parcourir|examinar|explorar|sfoglia|procurar ficheiro|bladeren|bl\xE4ddra|gennemse|bla gjennom|selaa|przegl\u0105daj|proch\xE1zet|tall\xF3z\xE1s|g\xF6zat|r\u0103sfoire|\u043E\u0431\u0437\u043E\u0440|\u6D4F\u89C8|\u700F\u89BD|\u53C2\u7167|\uCC3E\uC544\uBCF4\uAE30|\u0627\u0633\u062A\u0639\u0631\u0627\u0636",
    upload: "hochladen|datei hochladen|dokument hochladen|dokumente hochladen|t\xE9l\xE9verser|t\xE9l\xE9verser un fichier|t\xE9l\xE9verser un document|charger|joindre|joindre un fichier|d\xE9poser un fichier|d\xE9poser un document|subir|subir archivo|subir documento|cargar|cargar archivo|adjuntar|adjuntar archivo|carica|carica file|carica documento|allega|carregar|carregar ficheiro|carregar arquivo|anexar|anexar ficheiro|uploaden|bestand uploaden|document uploaden|ladda upp|ladda upp fil|upload fil|last opp|last opp fil|l\xE4het\xE4 tiedosto|prze\u015Blij plik|dodaj plik|za\u0142\u0105cz plik|nahr\xE1t|nahr\xE1t soubor|felt\xF6lt\xE9s|f\xE1jl felt\xF6lt\xE9se|y\xFCkle|dosya y\xFCkle|\xEEncarc\u0103|\xEEncarc\u0103 fi\u0219ier|\u03BC\u03B5\u03C4\u03B1\u03C6\u03CC\u03C1\u03C4\u03C9\u03C3\u03B7|\u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C|\u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0444\u0430\u0439\u043B|\u4E0A\u4F20|\u4E0A\u50B3|\u4E0A\u4F20\u6587\u4EF6|\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9|\uC5C5\uB85C\uB4DC|\u062A\u062D\u0645\u064A\u0644 \u0645\u0644\u0641|\u0631\u0641\u0639 \u0645\u0644\u0641",
    add: "hinzuf\xFCgen|neu hinzuf\xFCgen|weitere hinzuf\xFCgen|weiteren eintrag hinzuf\xFCgen|ajouter|en ajouter un autre|a\xF1adir|agregar|a\xF1adir otro|agregar otro|aggiungi|adicionar|acrescentar|adicionar outro|toevoegen|l\xE4gg till|l\xE4gg till fler|tilf\xF8j|legg til|lis\xE4\xE4|dodaj|dodaj kolejny|p\u0159idat|p\u0159idat dal\u0161\xED|prida\u0165|hozz\xE1ad\xE1s|ekle|yeni ekle|adaug\u0103|\u03C0\u03C1\u03BF\u03C3\u03B8\u03AE\u03BA\u03B7|\u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C|\u0434\u043E\u0434\u0430\u0442\u0438|\u6DFB\u52A0|\u65B0\u589E|\u8FFD\u52A0|\u8FFD\u52A0\u3059\u308B|\uCD94\uAC00|\u0625\u0636\u0627\u0641\u0629",
    edit: "bearbeiten|\xE4ndern|modifier|\xE9diter|editar|modificar|modifica|alterar|bewerken|wijzigen|redigera|\xE4ndra|rediger|endre|muokkaa|edytuj|zmie\u0144|upravit|upravi\u0165|szerkeszt\xE9s|d\xFCzenle|editeaz\u0103|\u03B5\u03C0\u03B5\u03BE\u03B5\u03C1\u03B3\u03B1\u03C3\u03AF\u03B1|\u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C|\u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C|\u7F16\u8F91|\u7DE8\u8F2F|\u4FEE\u6539|\u7DE8\u96C6|\uC218\uC815|\u062A\u0639\u062F\u064A\u0644|\u062A\u062D\u0631\u064A\u0631",
    confirm: "best\xE4tigen|confirmer|valider|confirmar|validar|conferma|bevestigen|bekr\xE4fta|bekr\xE6ft|bekreft|vahvista|potwierd\u017A|zatwierd\u017A|potvrdit|potvrdi\u0165|meger\u0151s\xEDt\xE9s|onayla|confirm\u0103|\u03B5\u03C0\u03B9\u03B2\u03B5\u03B2\u03B1\u03AF\u03C9\u03C3\u03B7|\u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C|\u043F\u0456\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u0438|\u786E\u8BA4|\u78BA\u8A8D|\u78BA\u8A8D\u3059\u308B|\uD655\uC778|\u062A\u0623\u0643\u064A\u062F",
    verify: "\xFCberpr\xFCfen|pr\xFCfen|code pr\xFCfen|code best\xE4tigen|v\xE9rifier|v\xE9rifier le code|verificar|verificar c\xF3digo|verifica|verifica codice|verifi\xEBren|verifiera|bekr\xE6ft kode|zweryfikuj|ov\u011B\u0159it|ellen\u0151rz\xE9s|do\u011Frula|verific\u0103|\u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C|\u9A8C\u8BC1|\u9A57\u8B49|\u691C\u8A3C|\u8A8D\u8A3C\u3059\u308B|\uC778\uC99D|\u062A\u062D\u0642\u0642",
    "send code": "code senden|code anfordern|code zusenden|code erneut senden|best\xE4tigungscode senden|envoyer le code|envoyer un code|recevoir un code|recevoir le code|renvoyer le code|enviar c\xF3digo|enviar el c\xF3digo|solicitar c\xF3digo|invia codice|invia il codice|richiedi codice|enviar o c\xF3digo|code versturen|code verzenden|code aanvragen|skicka kod|skicka koden|send kode|send koden|l\xE4het\xE4 koodi|wy\u015Blij kod|odeslat k\xF3d|zaslat k\xF3d|k\xF3d k\xFCld\xE9se|kod g\xF6nder|kodu g\xF6nder|trimite codul|\u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u043A\u043E\u0434|\u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u043A\u043E\u0434|\u53D1\u9001\u9A8C\u8BC1\u7801|\u83B7\u53D6\u9A8C\u8BC1\u7801|\u8A8D\u8A3C\u30B3\u30FC\u30C9\u3092\u9001\u4FE1|\uC778\uC99D\uBC88\uD638 \uC804\uC1A1|\u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0631\u0645\u0632",
    close: "schlie\xDFen|fermer|cerrar|chiudi|fechar|sluiten|st\xE4ng|luk|lukk|sulje|zamknij|zav\u0159\xEDt|zavrie\u0165|bez\xE1r\xE1s|kapat|\xEEnchide|\u03BA\u03BB\u03B5\u03AF\u03C3\u03B9\u03BC\u03BF|\u0437\u0430\u043A\u0440\u044B\u0442\u044C|\u0437\u0430\u043A\u0440\u0438\u0442\u0438|\u5173\u95ED|\u95DC\u9589|\u9589\u3058\u308B|\uB2EB\uAE30|\u0625\u063A\u0644\u0627\u0642",
    accept: "akzeptieren|alle akzeptieren|ich stimme zu|zustimmen|einverstanden|accepter|tout accepter|j'accepte|aceptar|aceptar todo|aceptar todas|acepto|accetta|accetta tutti|accetto|aceitar|aceitar todos|aceito|accepteren|alles accepteren|akkoord|acceptera|godk\xE4nn|godk\xE4nn alla|jag accepterar|accepter alle|jeg accepterer|godta|godta alle|jeg godtar|hyv\xE4ksy|hyv\xE4ksy kaikki|hyv\xE4ksyn|akceptuj|akceptuj\u0119|zaakceptuj|p\u0159ijmout|souhlas\xEDm|p\u0159ijmout v\u0161e|elfogadom|elfogad\xE1s|kabul et|kabul ediyorum|accept toate|sunt de acord|\u03B1\u03C0\u03BF\u03B4\u03BF\u03C7\u03AE|\u043F\u0440\u0438\u043D\u044F\u0442\u044C|\u0441\u043E\u0433\u043B\u0430\u0441\u0435\u043D|\u63A5\u53D7|\u540C\u610F|\u540C\u610F\u3059\u308B|\uB3D9\uC758|\uB3D9\uC758\uD569\uB2C8\uB2E4|\u0645\u0648\u0627\u0641\u0642|\u0623\u0648\u0627\u0641\u0642"
  };
  var MEANS = /* @__PURE__ */ new Map();
  for (const [english, list] of Object.entries(SAYS)) for (const p of list.split("|")) if (plain(p) && !MEANS.has(plain(p))) MEANS.set(plain(p), english);
  var MY = "(?:den |die |das |ihren? |meinen? |diesen? |deinen? |ma |mon |la |le |l |cette |ce |votre |el |su |mi |esta |il |questa |a |o |minha |de |je |jouw |uw |mijn |din |min |ansokan |swoje |svou |basvuru )?";
  var THING = "(?:online |elektronische[ns]? )?(?:antrag|bewerbung|zulassungsantrag|bewerbungsantrag|bewerbungsunterlagen|candidature|dossier|demande(?: d admission)?|solicitud(?: de admision)?|postulacion|candidatura|domanda(?: di ammissione)?|inscricao|inscripcion|aanmelding|aanvraag|sollicitatie|formular|formulaire|formulario|modulo)";
  var HOW = "(?: (?:jetzt|online|endgultig|verbindlich|elektronisch|final|kostenpflichtig|definitivement|definitivamente|definitief|nu))*";
  var SENDS = [
    new RegExp(`^${MY}${THING}${HOW} (?:abgeben|absenden|abschicken|einreichen|senden|ubermitteln|versenden|indienen|verzenden|versturen)$`),
    new RegExp(`^(?:je )?(?:soumettre|soumets|transmettre|transmets|envoyer|envoie|valider|valide|deposer|finaliser|cloturer|enviar|presentar|remitir|finalizar|submeter|invia|inviare|inoltra|presenta|trasmetti|chiudi)(?: definitivement)? ${MY}${THING}${HOW}$`),
    /^(?:verbindlich|endgultig|definitiv) (?:abgeben|absenden|abschicken|einreichen|senden)$/,
    /^(?:conferma e invia|confirmer et (?:envoyer|soumettre|transmettre)|confirmar y enviar|confirmar e enviar|bestatigen und (?:absenden|abschicken|einreichen|senden)|bevestigen en (?:indienen|versturen|verzenden))$/,
    /^(?:senden|absenden|abschicken|einreichen|envoyer|soumettre|enviar|invia) (?:und|et|y|e) (?:bezahlen|payer|pagar|paga)$/
  ];
  function inEnglish(label) {
    const p = plain(label);
    if (!p || p.length > 90) return null;
    return MEANS.get(p) ?? (SENDS.some((r) => r.test(p)) ? "submit application" : null);
  }
  var ENGLISH_WORDS = /^(the|and|of|your|you|are|with|this|have|has|from|will|please|be|that|or|if|not|is|to)$/;
  var OTHER_WORDS = /^(und|der|das|bitte|sie|ihre?n?|ihr|fur|nicht|oder|eine[nrs]?|mit|wird|wurde|ist|zur|zum|bei|et|les|des|votre|vos|vous|est|une|avec|dans|sur|veuillez|aux|ou|el|los|las|del|por|para|una|con|su|sus|favor|es|esta|usted|il|di|della|dei|per|sono|questo|nel|gli|che|os|uma|voce|seu|sua|nao|um|em|dos|ao|het|een|van|voor|uw|niet|zijn|bij|jouw|och|att|det|som|din|ditt|av|og|til|ikke|du|deg|har|ja|on|sinun|tai|ole|sie|sa|oraz|nie|prosze|twoj|dla|jest|w|z|na|pro|jsou|vase|prosim|es|az|egy|hogy|kerjuk|ve|icin|lutfen|bir|ile|olan|si|pentru|din|este|sau)$/;
  var LATIN = new RegExp("\\p{Script=Latin}", "gu");
  var LETTER = new RegExp("\\p{L}", "gu");
  function foreignPage(text, lang = "") {
    const t = text.slice(0, 6e3);
    const letters2 = t.match(LETTER)?.length ?? 0;
    const latin = t.match(LATIN)?.length ?? 0;
    if (letters2 > 40 && latin < letters2 * 0.5) return true;
    const words2 = plain(t).split(" ");
    const en = words2.filter((w) => ENGLISH_WORDS.test(w)).length;
    const other = words2.filter((w) => OTHER_WORDS.test(w)).length;
    if (en + other >= 4) return other > en * 1.5;
    return /^(?!en\b)[a-z]{2,3}\b/i.test(lang.trim());
  }
  var ENGLISH_WAY = /^(?:(?:view |switch |change |read )?(?:this (?:page|site) )?(?:in |to )?english|english (?:version|site|page|language)|en|eng|en (?:gb|us)|englisch|englische version|auf englisch|anglais|version anglaise|en anglais|ingles|en ingles|version en ingles|em ingles|inglese|in inglese|versione inglese|engels|in het engels|engelska|pa engelska|in english|engelsk|pa engelsk|englanti|englanniksi|angielski|po angielsku|anglicky|anglictina|angol|angolul|ingilizce|engleza|αγγλικα|английский|англійська|英文|英语|英語|english英語|영어|الانجليزية|الإنجليزية)$/;
  var isEnglishWay = (label, link = false) => {
    const p = plain(label);
    if (/^eng?$/.test(p)) return link || /^\W*(EN|En|ENG|Eng)\W*$/.test(label);
    return ENGLISH_WAY.test(p) || /^(?:language|sprache|langue|idioma|lingua|taal|sprak|sprog)? ?(?:switch to |select |choose |wechseln zu )?english(?: uk| us| gb)?$/.test(p);
  };
  var LANGUAGES = /^(?:(?:select |choose |change |switch )?(?:site |page |your )?languages?|sprache|sprachen|sprache (?:wahlen|auswahlen|andern)|sprachauswahl|langues?|choisir (?:la |une )?langue|changer (?:de|la) langue|idiomas?|cambiar idioma|elegir idioma|lingue?|scegli lingua|cambia lingua|alterar idioma|taal|taal (?:kiezen|wijzigen)|sprak|byt sprak|sprog|vaelg sprog|velg sprak|kieli|valitse kieli|jezyk|wybierz jezyk|jazyk|zmenit jazyk|nyelv|nyelvvalasztas|dil|dil sec(?:in|iniz)?|limba|γλωσσα|язык|语言|語言|言語|언어|اللغة)(?: (?:de|deu|deutsch|fr|fra|francais|es|esp|espanol|it|ita|italiano|pt|por|portugues|nl|nld|nederlands|sv|swe|svenska|da|dan|dansk|no|nor|norsk|fi|fin|suomi|pl|pol|polski|cs|ces|cestina|hu|hun|magyar|tr|tur|turkce))?$|^(?:deutsch|francais|espanol|italiano|portugues|nederlands|svenska|dansk|norsk|suomi|polski|cestina|magyar|turkce)$/;
  var isLanguageMenu = (label) => LANGUAGES.test(plain(label)) || /^\W*(DE|DEU|FR|FRA|ES|ESP|IT|ITA|PT|NL|NLD|SV|SWE|FI|FIN|PL|POL|CS|CZ|HU|TR)\W*$/.test(label);
  var OWN_NUMBER = /passeport|pasaporte|passaport|paspoort|reisepass|paszport|pasaport|útlevél|cestovn\S*\s*pas(u|em)?\b|\bpass-?\s?(nr|nummer|number)\b|passnummer|pasnummer|passinumero|διαβατ[ηή]ρ|паспорт|护照|護照|旅券|パスポート|여권|جواز|personalausweis|ausweis-?(nr|nummer)|carte\s*(nationale\s*)?d['’]identit[eé]|documento\s*(nacional\s*)?de\s*identidad|(n[uú]mero|n[º°]|documento|doc\.?)\s*(de\s*|del\s*)?dni\b|\bdni\s*(\/|n[uú]m|\()|^\W*dni\W*$|carta\s*d['’]identit[aà]|codice\s*fiscale|cart[aã]o\s*de\s*cidad[aã]o|bilhete\s*de\s*identidade|identiteits(kaart|bewijs)|\bbsn\b|burgerservicenummer|person-?nummer|\bcpr-?\s*(nummer|nr)\b|henkil[oö]tunnus|dow[oó]d\S*\s*osobist|\bpesel\b|rodn[eé]\s*[cč][ií]slo|ob[cč]ansk\S*\s*pr[uů]kaz|szem[eé]lyi\s*igazolv[aá]ny|\btc\s*kimlik|kimlik\s*(no|numaras)|\bcnp\b|\bcpf\b|\bnif\b|身份证|身份證|マイナンバー|주민등록번호|رقم\s*الهوية|s[eé]curit[eé]\s*sociale|sozialversicherung|seguridad\s*social|steuer-?(id|nummer|identifikation)/i;
  var OWN_SECRET = /passwort|kennwort|mot\s*de\s*passe|contrase[nñ]a|palavra-?\s?passe|\bsenha\b|wachtwoord|l[oö]senord|adgangskode|kodeord|passord|salasana|has[lł]o\b|\bheslo\b|jelsz[oó]|[sş]ifre|\bparola\b(?!\s*chiave)|parolă|κωδικ[οό]ς\s*πρ[οό]σβασης|пароль|密码|密碼|パスワード|비밀번호|كلمة\s*المرور|karten-?(nummer|inhaber)|pr[uü]f(ziffer|nummer)|num[eé]ro\s*de\s*(la\s*)?carte\b|n[uú]mero\s*de\s*(la\s*)?tarjeta|numero\s*(della\s*)?carta\b|n[uú]mero\s*do\s*cart[aã]o|kaartnummer|cryptogramme|kontonummer|num[eé]ro\s*de\s*compte|n[uú]mero\s*de\s*cuenta|unterschrift|handtekening|underskrift|allekirjoitus|podpis\b|al[aá][ií]r[aá]s|\bimza\b/i;

  // src/lib/never-fill.ts
  var IN_ENGLISH = /passport|national\s*id|\bnin\b|\bssn\b|social\s*security|tax\s*id|\bbvn\b|password|passcode|\bpin\b|security\s*(question|answer)|card\s*(number|holder)|\bcvv\b|\bcvc\b|expir|iban|account\s*number|routing|signature/i;
  var NEVER_FILL = new RegExp([IN_ENGLISH, OWN_NUMBER, OWN_SECRET].map((r) => r.source).join("|"), "i");

  // src/lib/portal-check.ts
  var FOR = {
    undergrad: /\b(bachelor'?s?|undergraduate|b\.?sc|bsc|first[- ]year|freshm[ae]n)\b/i,
    master: /\b(master'?s?|postgraduate taught|pgt|m\.?sc|msc)\b/i,
    doctoral: /\b(doctoral|ph\.?d|doctorate|pgr|postgraduate research|research degrees?)\b/i
  };
  var ELSEWHERE = /\b(exchange|visiting|study abroad (students|programme)|erasmus incoming|short courses?|summer school|continuing education|executive education|alumni|staff|employees?)\b|dutch[- ]diploma|domestic (students|applicants)|home (students|applicants)|(eu|eea)[- ]students only/i;
  function wrongAudience(text, level) {
    let raw = text;
    try {
      raw = decodeURIComponent(text);
    } catch {
    }
    const t = raw.replace(/[-_/]+/g, " ");
    if (ELSEWHERE.test(t)) return true;
    if (level === "other") return false;
    const others = Object.keys(FOR).filter((l) => l !== level);
    return others.some((l) => FOR[l].test(t)) && !FOR[level].test(t);
  }

  // src/lib/site-trust.ts
  var OPEN_HOSTING = [
    "my.site.com",
    "force.com",
    "my.salesforce.com",
    "my.salesforce-sites.com",
    "secure.force.com",
    "powerappsportals.com",
    "microsoftcrmportals.com",
    "dynamics.com",
    "azurewebsites.net",
    "cloudapp.net",
    "azurefd.net",
    "web.core.windows.net",
    "b2clogin.com",
    "ciamlogin.com",
    "onmicrosoft.com",
    "sharepoint.com",
    "herokuapp.com",
    "herokudns.com",
    "github.io",
    "gitlab.io",
    "netlify.app",
    "vercel.app",
    "pages.dev",
    "workers.dev",
    "web.app",
    "firebaseapp.com",
    "appspot.com",
    "run.app",
    "cloudfunctions.net",
    "amazonaws.com",
    "cloudfront.net",
    "awsapps.com",
    "amplifyapp.com",
    "onrender.com",
    "fly.dev",
    "railway.app",
    "surge.sh",
    "glitch.me",
    "replit.app",
    "repl.co",
    "ngrok.io",
    "ngrok-free.app",
    "trycloudflare.com",
    "wordpress.com",
    "blogspot.com",
    "wixsite.com",
    "wixstudio.com",
    "weebly.com",
    "webflow.io",
    "squarespace.com",
    "myshopify.com",
    "godaddysites.com",
    "carrd.co",
    "notion.site",
    "framer.website",
    "framer.app",
    "strikingly.com",
    "jimdosite.com",
    "ucraft.net",
    "bubbleapps.io",
    "softr.app",
    "typeform.com",
    "jotform.com",
    "formstack.com",
    "zoho.com",
    "zohopublic.com",
    "youcanbook.me",
    "zoom.us",
    "hubspotpagebuilder.com",
    "hs-sites.com",
    "unbounce.com"
  ];
  var OPEN = new RegExp(`(?:^|\\.)([^.]+\\.(?:${OPEN_HOSTING.map((h) => h.replace(/[.]/g, "\\.")).join("|")}))$`, "i");
  var OPEN_BASE = new RegExp(`(?:^|\\.)(?:${OPEN_HOSTING.map((h) => h.replace(/[.]/g, "\\.")).join("|")})$`, "i");
  var PLATFORMS = /(^|\.)(liaisoncas\.com|liaisonedu\.com|myliaison\.com|technolutions\.net|technolutions\.com|collegenet\.com|applyweb\.com|applyyourself\.com|embark\.com|elluciancrmrecruit\.com|studylink\.com|kiratalent\.com|studielink\.nl|uni-assist\.de|ucas\.com|commonapp\.org|dreamapply\.com|ouac\.on\.ca|educationplannerbc\.ca|applyalberta\.ca|universityadmissions\.se|antagning\.se|parcoursup\.fr|monmaster\.gouv\.fr|campusfrance\.org|mobility-online\.de|tribalsits\.com|omnivox\.ca)$/i;
  function hostRoot(host) {
    const parts = host.toLowerCase().split(".").filter(Boolean);
    const cc = parts.length >= 3 && /^(ac|co|edu|gov|org|com)$/.test(parts[parts.length - 2]) && parts[parts.length - 1].length === 2;
    return parts.slice(cc ? -3 : -2).join(".");
  }
  var clean = (host) => host.toLowerCase().replace(/\.$/, "").replace(/:\d+$/, "");
  function hostOfUrl(url) {
    try {
      const u = new URL(url ?? "");
      return u.protocol === "https:" || u.protocol === "http:" ? clean(u.hostname) : "";
    } catch {
      return "";
    }
  }
  var openHosting = (host) => OPEN_BASE.test(clean(host));
  var applicationPlatform = (host) => PLATFORMS.test(clean(host));
  function siteOf(host) {
    const h = clean(host);
    return h.match(OPEN)?.[1] ?? hostRoot(h);
  }
  var sameSite = (a, b) => !!a && !!b && siteOf(a) === siteOf(b);

  // src/lib/intake.ts
  var SEASON = { fall: "Fall", autumn: "Fall", automne: "Fall", spring: "Spring", printemps: "Spring", summer: "Summer", "\xE9t\xE9": "Summer", ete: "Summer", winter: "Winter", hiver: "Winter" };
  var TERM_RE = /\b(fall|autumn|automne|spring|printemps|summer|été|ete|winter|hiver)\b[\s\-/]*(?:[a-zé]+\s*)?(?:term|semester|intake|session|entry)?[\s\-/]*(20\d\d)\b/gi;
  var termLabel = (t) => `${t.season} ${t.year}`;
  function parseTerm(text) {
    return termsIn(text)[0] ?? null;
  }
  function termsIn(text) {
    const out = [];
    for (const m of `${text ?? ""}`.matchAll(TERM_RE)) {
      const season = SEASON[m[1].toLowerCase()];
      if (season) out.push({ season, year: Number(m[2]) });
    }
    return out;
  }

  // src/lib/engine-words.ts
  var STEP_OF = /(?:\b(?:step|page|section|part|stage|schritt|seite|abschnitt|partie|paso|p[aá]gina|secci[oó]n|passo|passaggio|fase|sezione|stap|pagina|steg|sida|trin|side|vaihe|krok|strona)|étape)\s+(\d{1,2})\s*(?:of|\/|von|sur|de|di|van|av|af|z|ze)\s*(\d{1,2})\b/i;
  function stepOf(body) {
    const m = body.slice(0, 4e3).match(STEP_OF);
    if (!m) return null;
    const at = Number(m[1]);
    const of = Number(m[2]);
    return of >= 2 && of <= 40 && at >= 1 && at <= of ? { at, of } : null;
  }
  function fileWant(state, box) {
    const accept = box?.accept ?? "";
    const image = imageOnly(accept);
    const pdf = !image && (!!state?.pdfOnly || /pdf/i.test(accept) && !/(doc|word|officedocument|\*)/i.test(accept));
    const limits = [state?.maxBytes ?? null, sizeLimit(box?.text)].filter((x) => !!x);
    return { pdf, image, maxBytes: limits.length ? Math.min(...limits) : null };
  }
  var OFF_SITE = /(^|\.)(duo\.nl|gov\.uk|canada\.ca|studentaid\.gov|fafsa\.gov|travel\.state\.gov|uscis\.gov|homeaffairs\.gov\.au|immigration\.govt\.nz|vfsglobal\.com|ind\.nl|nuffic\.nl|studyinholland\.nl|campusfrance\.org|daad\.de|ielts\.org|ets\.org|mba\.com|toefl\.org)$/i;
  var offSite = (url, portalUrl) => {
    try {
      const h = new URL(url).hostname;
      const p = portalUrl ? new URL(portalUrl).hostname : "";
      return OFF_SITE.test(h) && h !== p;
    } catch {
      return false;
    }
  };
  function onApplicationSite(url, portalUrl, state) {
    const host = hostOfUrl(url);
    if (!host) return true;
    const own2 = [portalUrl, state.portal?.ok ? state.portal.url : null].map((x) => hostOfUrl(x)).filter(Boolean);
    if (own2.some((h) => sameSite(h, host)) || applicationPlatform(host) || IDP_HOST.test(host)) return true;
    const names = own2.filter((h) => !openHosting(h)).map((h) => hostRoot(h).split(".")[0]).filter((n2) => n2.length >= 3);
    return openHosting(host) && names.some((n2) => host.split(".")[0].includes(n2));
  }
  var NOT_DONE = /\b(in ?complete|not (yet )?(started|complete[d]?|submitted)|in progress|to do|required|missing|outstanding|0 ?%|action needed|non complété|à compléter|unvollständig|nicht (begonnen|ausgefüllt|vollständig)|in bearbeitung|ausstehend|incomplet|à faire|en cours|incomplet[oa]|pendiente|sin completar|da completare|pendente|onvolledig|niet (ingevuld|gestart)|ofullständig|ikke (påbegyndt|udfyldt|utfylt)|niekompletne|neúplné)(?![\p{L}])/iu;
  var DONE_MARK = /(^|\s)(complete[d]?|done|finished|submitted|vollständig|erledigt|abgeschlossen|terminée?|complété|complet|completad[oa]|completo|completat[oa]|voltooid|volledig|klar|udfyldt|utfylt|✓|✔)(\s|$)/i;
  var SECTION_SKIP = /\b(pay|payment|submit|sign ?out|log ?out|delete|withdraw|help|faq|contact|recommend(er|ation)s?|referees?|print|download|preview)\b/i;
  function nextSection(s2, opened = []) {
    for (const b of s2.buttons) {
      const label = clean2(b.label);
      const row = (b.row ?? "").replace(/\s+/g, " ").trim();
      if (!label || label.length > 70 || SECTION_SKIP.test(label) || FINAL.test(label)) continue;
      const ctx = row && row.length <= 160 ? row : label;
      if (!NOT_DONE.test(ctx)) continue;
      if (DONE_MARK.test(ctx.replace(NOT_DONE, " "))) continue;
      if (opened.filter((x) => x === label).length >= 2) continue;
      return { id: b.id, label };
    }
    return null;
  }
  function goingRound(ring) {
    const last = ring.slice(-12);
    if (last.length < 9) return null;
    const count = /* @__PURE__ */ new Map();
    for (const k of last) count.set(k, (count.get(k) ?? 0) + 1);
    if (count.size < 2 || count.size > 4 || [...count.values()].some((n2) => n2 < 3)) return null;
    return [...count.keys()].sort();
  }
  var SECURITY_QA = /^\W*(security\s+)?(question|answer)\s*#?\d\W*$|\byour answer\b.{0,40}\bquestion\s*#?\d|\bsecurity (question|answer)|\b(secret|challenge|recovery) (question|answer)/i;
  var EARLIER_SUBMIT = "Submit was already pressed on an earlier run, but no confirmation was seen: check the portal and your email for the school's receipt first";
  var pressedBefore = (state, goal) => state.submitEarlier && !goal ? [EARLIER_SUBMIT] : [];
  var FINAL = /^(submit( (my|the|your))?( application)?|submit (and|&) pay|sign (and|&) submit|submit now|final submit)$/i;
  var NEXT = /^(save (and|&) (continue|next)|next( page| section| step)?|continue( to .{0,30})?|proceed|save (and|&) proceed|go to next|save and go to next|suivant|continuer)\b/i;
  var START = /^(start|begin|continue|resume) (my |an |your |a new |new )?application\b.{0,20}$|^apply( now| online| today| here)?( for (this|the) program.{0,30})?$|^start( here| now)?$|^(how to )?apply to (this|the) program$/i;
  var CREATE = /^((create|register|sign up)( for| an| a| new| my| your)*( account| profile| login| here| e-?id| user ?id| username| applicant account)?|new (user|applicant)s?|first.?time (user|applicant)s?.*|create (a )?login|(get|request) (an? )?(e-?id|account))[?!.]*$/i;
  var SIGNIN = /^(sign in|log ?in|login|continue|next|submit)$/i;
  var CREATE_SUBMIT = /^(create( (an |my )?account)?|register|sign up|continue|submit|next|(set|save|create|update|change|choose) (my |your |a )?password|save|activate( (my )?account)?|finish|complete( registration)?|confirm)$/i;
  var LEAD_PAGE = /request[-_ ]?(more[-_ ])?info(rmation)?|\b(rfi|inquiry|enquiry|enquire|inquire|brochure|newsletter|subscribe|contact[-_ ]us|stay[-_ ]in[-_ ]touch|keep[-_ ]me[-_ ]informed)\b/i;
  var CREATE_LOOSE = /^(create|register|sign ?up|submit|continue|next|proceed|save|activate|finish|complete|confirm|get started|join|request)\b.{0,40}$|\b(create|register)\b.{0,20}\b(account|e-?id|profile|login|user)\b/i;
  var VERIFY_BTN = /^(verify|confirm|submit|continue|next|activate|log ?in|login|sign in)$/i;
  var asksForPassword = (note) => /\b(choose|pick|select|reply with|send( us| me)?|provide|tell (us|me)|decide on|set|enter)\b.{0,80}\bpass(word|code)\b|\bpassword (you|they)('d| would)? (want|like|prefer)\b|\b(pick|choose|select|answer)\b.{0,40}\b(security|recovery) questions?\b/i.test(note);
  var asksForCode = (note) => /\b(verification|security|confirmation|one[- ]time|access|activation)\s+(code|link|pin)\b/i.test(note) && /\b(e-?mail|inbox|sent|spam)\b/i.test(note);
  var asksForIdentity = (note) => /\b(passport|identity (card|document|number|check)|id card|national id|identification (number|document))\b/i.test(note);
  var handoffReason = (note, otherwise = "stuck") => asksForPassword(note) ? "account" : asksForCode(note) ? "verification" : asksForIdentity(note) ? "personal" : otherwise;
  var CHANGE_PW = /(change (your )?password|must change|password (has )?expired|choose a new password|changer (votre )?mot de passe|nouveau mot de passe)/i;
  var SIGNUP_WORDS = /(create (an |your )?account|register|sign up|new user|confirm password|re-?enter password)/i;
  var CHECK_EMAIL = /(check your (e-?mail|inbox)|verify your e-?mail|we('ve| have) sent (you )?(an? )?(e-?mail|code|link)|activation (link|e-?mail)|confirm your e-?mail)/i;
  var CODE_LABEL = /(verification|security|confirmation|access|one.?time|activation)?\s*(code|pin|otp|passcode)\b/i;
  var REGISTER_PAGE = /(regist|create.?(an.?)?account|sign.?up|new.?user)/i;
  var LOGIN_LINK = /^(log ?in|login|sign ?in)( here| now)?$|^returning (users?|applicants?)/i;
  var FORGOT = /(forgot|forgotten|reset|lost|recover|change)\b.{0,25}(password|login|details|credentials|pin)|(password|login) (reset|recovery|help)|trouble (signing|logging) in|can'?t (sign|log) ?in/i;
  var RESET_BTN = /^(send|reset|submit|continue|next|request|email me|recover|go|ok|confirm)\b/i;
  var NO_ACCOUNT = /(no (account|user|record)s? (was |were )?(found|exists?|matches|associated)|(not|isn'?t) (found|registered|recogni[sz]ed)|does(n'?t| not) (exist|match)|unknown (user|email|account))/i;
  var APPLY_STRONG = /^(apply( now| online| today| here| directly)?( for (this|the) (program(me)?|course|degree))?|start (my |an |your |a new |new |the )?application|begin (my |an |your )?application|online application( form| portal| system)?|application (portal|form|system)|apply (via|through|using) .{2,30}|submit (an|your) application|apply to (this|the) (program(me)?|course)|(go to|access) (the )?(online )?application( portal)?)\b/i;
  var APPLY_WEAK = /\b(how to apply|apply|applying|application process|admissions? process|ready to apply)\b/i;
  var NOT_APPLY = /\b(news|events?|blog|podcast|webinars?|open days?|visit|tour|chat|faq|request (info|information|a prospectus)|brochure|prospectus|fees?|funding|accommodation|housing|jobs?|careers?|vacanc|staff|alumni|donate|giving|search|menu|cookies?|privacy)\b/i;
  var SIGN_WORDS = /\b(log ?-?in|login|log ?on|logon|sign ?-?in)\b|^(returning|existing) (users?|applicants?|accounts?)\b|already (have|registered|created)( an)? account|access (my|your) (application|account|portal)/i;
  var NOT_MINE = /\b(sign ?-?up|register|create|new (user|applicant)|log ?out|sign ?out|faculty|staff|employees?|recommend(er|ers|ation)|referees?|reviewers?|admin(istrator)?|current students?|alumni|partners?|agents?|counsell?ors?|google|facebook|linkedin|apple|microsoft|github|forgot|reset|help|trouble)\b/i;
  function isSignIn(label) {
    const l = label.replace(/\s+/g, " ").trim();
    return l.length > 0 && l.length <= 48 && SIGN_WORDS.test(l) && !NOT_MINE.test(l);
  }
  var BLOCK_TITLE = /^(access denied|forbidden|403\b|request (blocked|rejected)|attention required|just a moment|pardon our interruption|are you a (robot|human)|you have been blocked|blocked)/i;
  var BLOCK_BODY = /(unusual traffic from your|automated (requests|queries|access)|request (was|has been) (blocked|rejected)|verify (that )?you are (a )?human|checking (if the site connection is secure|your browser before)|enable javascript and cookies to continue|performing security verification|verif(y|ies) (that )?you are not a bot|security service to protect against malicious bots)/i;
  var isBlockPage = (s2) => BLOCK_TITLE.test(s2.title.trim()) || BLOCK_BODY.test(s2.body.slice(0, 800));
  function isCodeBox(f) {
    return /^(text|tel|number|search|)$/.test(f.type) && CODE_LABEL.test(f.label) && !/zip|postal|area|country|permanent|course|program|programme|subject|school|institution|promo|discount|coupon|referral|invite|tax|sort|swift|bank|do you have|have you/i.test(f.label);
  }
  function classify(s2) {
    if (s2.confirmation) return "confirmation";
    if (s2.captcha || /error generating captcha token|captcha (verification|validation) failed|recaptcha (verification )?failed/i.test(`${s2.body.slice(0, 4e3)} ${(s2.errors ?? []).join(" ")}`)) return "captcha";
    if (s2.payment) return "payment";
    const pw = s2.allFields.filter((f) => f.type === "password");
    const code = s2.allFields.find((f) => isCodeBox(f));
    if (pw.length >= 2 || pw.length === 1 && SIGNUP_WORDS.test(s2.body.slice(0, 3e3)) && s2.allFields.length >= 4) return "signup";
    if (pw.length === 1) return "login";
    if (code && s2.allFields.length <= 3) return "verify_code";
    if (CHECK_EMAIL.test(s2.body) && s2.fields.length <= 1) return "check_email";
    return "form";
  }
  var couldBeSubmitted = (state) => !!state.submitClicked || insideApplication(state) && !!(state.paymentAt || state.reviewHeld);
  var GIVEN = /\b(?:(?:confirmation|reference|application|submission|tracking|applicant|candidate|receipt|registration)\s*(?:number|no\b\.?|id\b|code|ref\b\.?|#)|(?:reference|ref))\s*(?:is\b)?\s*[:#=]?\s*([A-Z0-9](?:[A-Z0-9]|[-_/.](?=[A-Z0-9])){3,27})(?![A-Z0-9])/gi;
  function confirmationNumber(body) {
    for (const m of body.matchAll(GIVEN)) {
      const n2 = m[1];
      const after = body.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 4);
      if (!/\d/.test(n2) || /^[a-z]+$/.test(n2)) continue;
      if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(n2) || /^\s*(am|pm|%)\b/i.test(after) || /^(19|20)\d\d$/.test(n2)) continue;
      return n2;
    }
    return null;
  }
  var IDP_HOST = /(^|\.)(login\.microsoftonline\.com|login\.live\.com|account\.live\.com|account\.microsoft\.com|accounts\.google\.com|myaccount\.google\.com|appleid\.apple\.com|idmsa\.apple\.com|login\.yahoo\.com|facebook\.com|linkedin\.com|okta\.com|auth0\.com)$/i;
  var DEAD_END = /an error has occurred that has stopped this transaction|(your |the )?session (has )?(timed out|expired)|has timed out due to inactivity|this page has expired|page (is )?no longer (valid|available)/i;
  var LOGIN_REFUSED = /\b(invalid|incorrect|wrong|not recogni[sz]ed|unrecogni[sz]ed|unknown (user|login|e-?mail|account|username|id)|failed|does not exist|doesn't exist|no account|not match|identifiant (inconnu|invalide)|mot de passe (invalide|incorrect))/i;
  var EMAIL_EXISTS = /\b(e-?mail|email address|courriel)\b[^.!?]{0,80}\b(is |has )?(already )(been )?(registered|in use|used|taken|assigned|associated|linked|on file|exists?)\b|\b(an )?account (with|for|using) (this|that|the) e-?mail( address)? (already )?exists|\b(e-?mail|courriel)\b[^.!?]{0,60}\bdéjà (utilisé|associé|enregistré)/i;
  var LOCKED = /\b(temporarily (blocked|locked|disabled|suspended)|too many (failed |unsuccessful |login |sign-?in )?(attempts|tries|requests)|account (has been |is )?(temporarily )?(locked|blocked)|try again (in|after) \d+\s*(min|hour)|rate limit(ed)?)\b/i;
  function lockMinutes(text) {
    const m = text.match(/(?:in|after)\s+(\d+)\s*(min|minute|hour|hr)/i);
    if (!m) return 30;
    const n2 = Number(m[1]) * (/^h/i.test(m[2]) ? 60 : 1);
    return Math.min(Math.max(n2 + 2, 5), 24 * 60);
  }
  var DOWN = /\b(scheduled maintenance|undergoing maintenance|down for maintenance|temporarily unavailable|service unavailable|503 service|502 bad gateway|504 gateway|site is currently (down|offline|unavailable)|system is (currently )?(unavailable|offline|down))\b/i;
  var CLOSED = /\b(applications? (are|is) (now )?closed|(application )?deadline (has )?passed|no longer (accepting|taking) applications|not (currently |yet )?(accepting|open for) applications|applications? (will )?(open|opens) (on|in)\b|this (term|intake|program(me)?) is (closed|not available))/i;
  var ALREADY_SUBMITTED = /\b(you have already submitted|application (has )?already been submitted|already submitted (an|this|your) application)\b/i;
  function saysAlreadySubmitted(text) {
    for (const m of text.matchAll(new RegExp(ALREADY_SUBMITTED.source, "gi"))) {
      const before = text.slice(Math.max(0, m.index - 90), m.index).split(/[.!?:\n]/).pop() ?? "";
      if (!/\b(if|once|when|after|unless|whether|should|in case|applicants who|those who|students who)\b/i.test(before)) return true;
    }
    return false;
  }
  var PDF_ONLY = /\b(only pdf|pdf (files? )?only|must be (in )?(a )?pdf|upload (a |your )?pdf|accepted (file )?(format|type)s?:? pdf\b(?!\s*,)|file type (is )?not (allowed|supported|accepted)|invalid file (type|format))/i;
  function safeFileName(name) {
    const dot = name.lastIndexOf(".");
    const ext = dot > 0 ? name.slice(dot).toLowerCase().replace(/[^a-z0-9.]/g, "").slice(0, 6) : "";
    const base = (dot > 0 ? name.slice(0, dot) : name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/_+/g, "_").replace(/^[_.]+|[_.]+$/g, "");
    return `${(base || "document").slice(0, 60 - ext.length)}${ext}`;
  }
  var ADD_ANOTHER = /^(add|save and add|add (an)?other|add new|\+)\s*(another|more|new|an?)?\s*(education|qualification|school|institution|degree|academic|employment|work|job|experience|position|employer)\b|^add another$/i;
  var USERNAME_TAKEN = /^(?!.*e-?mail).*((user ?name|e-?id|user ?id|login( ?id| ?name)?|account name)\b.{0,60}\b(already (been )?(taken|exists?|in use|registered|used)|(is )?(not available|unavailable|taken))|already (taken|in use))/i;
  function withNumber(name, n2) {
    const dot = name.lastIndexOf(".");
    if (dot > 0) return `${name.slice(0, dot).replace(/\d+$/, "")}${n2}${name.slice(dot)}`;
    return `${name.replace(/\d+$/, "")}${n2}`;
  }
  var clean2 = (l) => {
    const t = asWritten(l);
    return inEnglish(t) ?? t;
  };
  var asWritten = (l) => l.replace(/[\u2190-\u21ff\u2794-\u27bf›»<>←→]+/g, " ").split(/\s+\/\s+|\s+\|\s+/)[0].replace(/\s+/g, " ").trim();
  var here = (u) => u.replace(/#.*$/, "").replace(/\/$/, "");
  var goesSomewhere = (s2, b) => !b.href || /^javascript:/i.test(b.href) ? true : here(b.href) !== here(s2.url);
  function bestApply(s2, visited = []) {
    let best;
    for (const b of s2.buttons) {
      const l = clean2(b.label);
      if (!l || l.length > 70 || !goesSomewhere(s2, b)) continue;
      if (b.href && visited.includes(here(b.href))) continue;
      let score = APPLY_STRONG.test(l) ? 10 : START.test(l) ? 9 : APPLY_WEAK.test(l) ? 3 : 0;
      if (!score) continue;
      if (NOT_APPLY.test(l)) score -= 8;
      if (b.href && /(^|[./])(apply|applygrad|gradapply|admissions?|application|portal|slate|ucas|enligne|register)[./-]/i.test(b.href.replace(/^https?:\/\//, ""))) score += 3;
      if (!best || score > best.score) best = { b, score };
    }
    return best && best.score >= 3 ? best.b : void 0;
  }
  var ASKED_BUTTON = /\b(?:remember to|please|you must|make sure (?:you|to)|click|press|select|use)\s+(?:the\s+)?["“'‘]([^"”'’]{3,40})["”'’]/gi;
  function namedButton(s2, state) {
    const text = s2.body.slice(0, 8e3) + " " + (s2.errors ?? []).join(" ");
    const asked = [...text.matchAll(ASKED_BUTTON)].map((m) => m[1].trim().toLowerCase());
    for (const m of text.matchAll(/\b([a-z]+?)\d*\s+(?:is|are)\s+required\b/gi)) {
      const word = m[1].toLowerCase();
      if (word.length < 4) continue;
      const add = s2.buttons.find((b2) => new RegExp(`^(add|enter|update|edit)( an?| your| new)? ${word}`, "i").test(clean2(b2.label)));
      if (add) asked.push(clean2(add.label).toLowerCase());
    }
    if (!asked.length) return void 0;
    const key = `${(state.lastFingerprint ?? "").slice(0, 60)}#${state.navClicks ?? 0}`;
    const done = new Set(state.pressedAsked ?? []);
    const b = s2.buttons.find((x) => asked.includes(clean2(x.label).toLowerCase()) && !done.has(`${key}|${clean2(x.label).toLowerCase()}`) && !risky(x.label) && !FINAL.test(clean2(x.label)));
    if (b) state.pressedAsked = [...done, `${key}|${clean2(b.label).toLowerCase()}`].slice(-30);
    return b;
  }
  var DATE_COMPLAINT = /(does not understand the date|invalid date|not a valid date|enter a valid date|date (is )?(invalid|in the wrong format)|date format)/i;
  var SEC_Q = /\b(security|secret|memorable|challenge)?\s*question\b/i;
  var SEC_A = /\b(security|secret|memorable|challenge)?\s*answer\b/i;
  var isSecAnswer = (label) => SEC_A.test(label) && (!SEC_Q.test(label) || /\banswer\b[\s\S]*\bquestion\b/i.test(label));
  function dateAs(iso, context) {
    const [y, m, d] = iso.split("-");
    const spelled = context.match(/\b(dd|mm|yyyy)([\/.\- ])(dd|mm)\2(yyyy|yy|dd)\b/i);
    if (spelled) {
      const parts = [spelled[1], spelled[3], spelled[4]].map((p) => p.toLowerCase());
      const val = (p) => p === "dd" ? d : p === "mm" ? m : p === "yy" ? y.slice(2) : y;
      return parts.map(val).join(spelled[2]);
    }
    const ex = context.match(/\b(?:example|e\.g\.|eg|format|for example)[^0-9]{0,20}(\d{1,2})([\/.\-])(\d{1,2})\2(\d{4})\b/i);
    if (ex) {
      const first = Number(ex[1]);
      const second = Number(ex[3]);
      if (second > 12) return [m, d, y].join(ex[2]);
      if (first > 12) return [d, m, y].join(ex[2]);
    }
    if (/\/ps[cp]\//i.test(context)) return [m, d, y].join("/");
    return iso;
  }
  var WRONG_PROGRAM = /\b(is for|for the|belongs to)\b.{0,80}\b(not|rather than|instead of)\b|\b(wrong|different|another|other) (program|programme|degree|course|application|term|intake|cycle|semester|session)\b|\bnot (the|for) (right|correct|same) (program|programme|degree|course|term|intake|cycle)\b/i;
  function otherTerm(body, want) {
    if (!want) return null;
    const near2 = termsIn(body.slice(0, 3e4)).filter((t) => Math.abs(t.year - want.year) <= 1);
    if (!near2.length || near2.some((t) => t.season === want.season && t.year === want.year)) return null;
    return near2[0];
  }
  var DETAIL = {
    date_of_birth: "date of birth",
    dob_month: "date of birth",
    dob_day: "date of birth",
    dob_year: "date of birth",
    phone: "phone",
    address_line1: "address",
    address_line2: "address",
    city: "city",
    state: "state/province",
    postal_code: "postal code",
    country: "country",
    gender: "gender",
    citizenship: "citizenship"
  };
  function missingNote(keys) {
    const labels = [...new Set(keys.map((k) => DETAIL[k] ?? (k.startsWith("rec") ? "recommenders" : k.startsWith("edu") ? "education history" : k.startsWith("work") ? "work history" : k.replace(/_/g, " "))))];
    return labels.length ? `add your ${labels.slice(0, 4).join(", ")} in Profile, under Details for application forms, then choose Try again` : "";
  }
  var insideApplication = (state) => !!(state.signedIn || state.accountAt || (state.formPages?.length ?? 0) > 0);
  var realFields = (s2) => s2.allFields.filter((f) => f.type !== "search" && f.type !== "hidden" && f.type !== "checkbox" && !/\b(search|newsletter|subscribe|stay (informed|in touch|updated)|updates|keep me posted)\b/i.test(f.label)).length;
  var forThisLevel = (buttons, level) => !level || level === "other" ? buttons : buttons.filter((b) => !wrongAudience(b.label.replace(/\s+/g, " ").trim(), level));
  var isBlank = (s2) => {
    const text = s2.body.replace(/\s+/g, " ").trim();
    return !s2.allFields.length && !s2.buttons.length && (text.length < 3 || /^(loading|please wait|one moment|just a moment)\W*$/i.test(text));
  };
  var insideForm = (s2) => s2.fields.filter((f) => f.type !== "search" && !/\bsearch\b/i.test(f.label)).length >= 3;
  var DANGEROUS = /\b(pay|payment|checkout|delete|remove|withdraw|cancel (my |the )?application|deactivate|unsubscribe|sign out|log ?out)\b/i;
  var risky = (label) => DANGEROUS.test(label) || DANGEROUS.test(clean2(label));

  // node_modules/zod/v4/core/util.js
  var util_exports = {};
  __export(util_exports, {
    BIGINT_FORMAT_RANGES: () => BIGINT_FORMAT_RANGES,
    CONSTANT_CATCH: () => CONSTANT_CATCH,
    Class: () => Class,
    NUMBER_FORMAT_RANGES: () => NUMBER_FORMAT_RANGES,
    aborted: () => aborted,
    allowsEval: () => allowsEval,
    assert: () => assert,
    assertEqual: () => assertEqual,
    assertIs: () => assertIs,
    assertNever: () => assertNever,
    assertNotEqual: () => assertNotEqual,
    assignProp: () => assignProp,
    attachSchema: () => attachSchema,
    base64ToUint8Array: () => base64ToUint8Array,
    base64urlToUint8Array: () => base64urlToUint8Array,
    cached: () => cached,
    captureStackTrace: () => captureStackTrace,
    cleanEnum: () => cleanEnum,
    cleanRegex: () => cleanRegex,
    clone: () => clone,
    cloneDef: () => cloneDef,
    codePointLength: () => codePointLength,
    constantCatch: () => constantCatch,
    createTransparentProxy: () => createTransparentProxy,
    defineLazy: () => defineLazy,
    defineLazyInternal: () => defineLazyInternal,
    derived: () => derived,
    esc: () => esc,
    escapeRegex: () => escapeRegex,
    explicitlyAborted: () => explicitlyAborted,
    extend: () => extend,
    finalizeIssue: () => finalizeIssue,
    floatSafeRemainder: () => floatSafeRemainder,
    getElementAtPath: () => getElementAtPath,
    getEnumValues: () => getEnumValues,
    getLengthableOrigin: () => getLengthableOrigin,
    getParsedType: () => getParsedType,
    getSizableOrigin: () => getSizableOrigin,
    hexToUint8Array: () => hexToUint8Array,
    hide: () => hide,
    installLazyProp: () => installLazyProp,
    isObject: () => isObject,
    isPlainObject: () => isPlainObject,
    issue: () => issue,
    joinValues: () => joinValues,
    jsonStringifyReplacer: () => jsonStringifyReplacer,
    members: () => members,
    merge: () => merge,
    mergeDefs: () => mergeDefs,
    normalizeParams: () => normalizeParams,
    nullish: () => nullish,
    numKeys: () => numKeys,
    objectClone: () => objectClone,
    omit: () => omit,
    optionalKeys: () => optionalKeys,
    own: () => own,
    parsedType: () => parsedType,
    partial: () => partial,
    pick: () => pick,
    prefixIssues: () => prefixIssues,
    primitiveTypes: () => primitiveTypes,
    promiseAllObject: () => promiseAllObject,
    propertyKeyTypes: () => propertyKeyTypes,
    randomString: () => randomString,
    rawShape: () => rawShape,
    required: () => required,
    safeExtend: () => safeExtend,
    shallowClone: () => shallowClone,
    sizeCaps: () => sizeCaps,
    slugify: () => slugify,
    stringifyPrimitive: () => stringifyPrimitive,
    toZod: () => toZod,
    uint8ArrayToBase64: () => uint8ArrayToBase64,
    uint8ArrayToBase64url: () => uint8ArrayToBase64url,
    uint8ArrayToHex: () => uint8ArrayToHex,
    unwrapMessage: () => unwrapMessage
  });
  function assertEqual(val) {
    return val;
  }
  function assertNotEqual(val) {
    return val;
  }
  function toZod() {
    return (schema) => schema;
  }
  function assertIs(_arg) {
  }
  function assertNever(_x) {
    throw new Error("Unexpected value in exhaustive check");
  }
  function assert(_) {
  }
  function getEnumValues(entries) {
    const numericValues = Object.values(entries).filter((v) => typeof v === "number");
    const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
    return values;
  }
  function joinValues(array2, separator = "|") {
    return array2.map((val) => stringifyPrimitive(val)).join(separator);
  }
  function jsonStringifyReplacer(_, value) {
    if (typeof value === "bigint")
      return value.toString();
    return value;
  }
  var Cached = class {
    constructor(getter) {
      this._getter = getter;
      this._value = void 0;
    }
    get value() {
      const getter = this._getter;
      if (getter !== void 0) {
        this._value = getter();
        this._getter = void 0;
      }
      return this._value;
    }
  };
  function cached(getter) {
    return new Cached(getter);
  }
  function nullish(input) {
    return input === null || input === void 0;
  }
  function cleanRegex(source) {
    const start = source.startsWith("^") ? 1 : 0;
    const end = source.endsWith("$") ? source.length - 1 : source.length;
    return source.slice(start, end);
  }
  function floatSafeRemainder(val, step) {
    const ratio = val / step;
    const roundedRatio = Math.round(ratio);
    const tolerance = 4 * Number.EPSILON * Math.max(Math.abs(ratio), 1);
    if (Math.abs(ratio - roundedRatio) < tolerance)
      return 0;
    return ratio - roundedRatio;
  }
  var EVALUATING = /* @__PURE__ */ Symbol("evaluating");
  function defineLazy(object2, key, getter) {
    let value = void 0;
    Object.defineProperty(object2, key, {
      get() {
        if (value === EVALUATING) {
          return void 0;
        }
        if (value === void 0) {
          value = EVALUATING;
          value = getter();
        }
        return value;
      },
      set(v) {
        Object.defineProperty(object2, key, {
          value: v
          // configurable: true,
        });
      },
      configurable: true
    });
  }
  function objectClone(obj) {
    return Object.create(Object.getPrototypeOf(obj), Object.getOwnPropertyDescriptors(obj));
  }
  function assignProp(target, prop, value) {
    Object.defineProperty(target, prop, {
      value,
      writable: true,
      enumerable: true,
      configurable: true
    });
  }
  function rawShape(def) {
    const desc = Object.getOwnPropertyDescriptor(def, "shape");
    return desc?.get ? desc.get.raw : desc?.value;
  }
  function sourceShape(schema) {
    return rawShape(schema._zod.def) ?? schema._zod.def.shape;
  }
  function deferProp(target, key, getter) {
    Object.defineProperty(target, key, {
      get() {
        const value = getter();
        assignProp(this, key, value);
        return value;
      },
      enumerable: true,
      configurable: true
    });
  }
  function putProp(target, key, value) {
    if (key in target)
      assignProp(target, key, value);
    else
      target[key] = value;
  }
  function mirrorShape(target, source, keys, wrap) {
    const raw = sourceShape(source);
    for (const key of keys) {
      const desc = Object.getOwnPropertyDescriptor(raw, key);
      if (!desc.enumerable)
        continue;
      if (desc.get) {
        deferProp(target, key, () => {
          const value = source._zod.def.shape[key];
          return wrap ? wrap(value, key) : value;
        });
      } else
        putProp(target, key, wrap ? wrap(desc.value, key) : desc.value);
    }
  }
  function mirrorProps(target, source) {
    for (const key of Reflect.ownKeys(source)) {
      const desc = Object.getOwnPropertyDescriptor(source, key);
      if (!desc.enumerable)
        continue;
      if (desc.get)
        deferProp(target, key, () => source[key]);
      else
        putProp(target, key, desc.value);
    }
  }
  function mergeDefs(...defs) {
    const mergedDescriptors = {};
    for (const def of defs) {
      const descriptors = Object.getOwnPropertyDescriptors(def);
      Object.assign(mergedDescriptors, descriptors);
    }
    return Object.defineProperties({}, mergedDescriptors);
  }
  function cloneDef(schema) {
    return mergeDefs(schema._zod.def);
  }
  function getElementAtPath(obj, path) {
    if (!path)
      return obj;
    return path.reduce((acc, key) => acc?.[key], obj);
  }
  function promiseAllObject(promisesObj) {
    const keys = Object.keys(promisesObj);
    const promises = keys.map((key) => promisesObj[key]);
    return Promise.all(promises).then((results) => {
      const resolvedObj = {};
      for (let i = 0; i < keys.length; i++) {
        resolvedObj[keys[i]] = results[i];
      }
      return resolvedObj;
    });
  }
  function randomString(length = 10) {
    const chars = "abcdefghijklmnopqrstuvwxyz";
    let str = "";
    for (let i = 0; i < length; i++) {
      str += chars[Math.floor(Math.random() * chars.length)];
    }
    return str;
  }
  function esc(str) {
    return JSON.stringify(str);
  }
  function slugify(input) {
    return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
  }
  var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {
  };
  function isObject(data) {
    return typeof data === "object" && data !== null && !Array.isArray(data);
  }
  var allowsEval = /* @__PURE__ */ cached(() => {
    if (globalConfig.jitless) {
      return false;
    }
    if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) {
      return false;
    }
    try {
      const F = Function;
      new F("");
      return true;
    } catch (_) {
      return false;
    }
  });
  function isPlainObject(o) {
    if (isObject(o) === false)
      return false;
    const ctor = o.constructor;
    if (ctor === void 0)
      return true;
    if (typeof ctor !== "function")
      return true;
    const prot = ctor.prototype;
    if (isObject(prot) === false)
      return false;
    if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
      return false;
    }
    return true;
  }
  function shallowClone(o) {
    if (isPlainObject(o))
      return { ...o };
    if (Array.isArray(o))
      return [...o];
    if (o instanceof Map)
      return new Map(o);
    if (o instanceof Set)
      return new Set(o);
    return o;
  }
  function numKeys(data) {
    let keyCount = 0;
    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        keyCount++;
      }
    }
    return keyCount;
  }
  var getParsedType = (data) => {
    const t = typeof data;
    switch (t) {
      case "undefined":
        return "undefined";
      case "string":
        return "string";
      case "number":
        return Number.isNaN(data) ? "nan" : "number";
      case "boolean":
        return "boolean";
      case "function":
        return "function";
      case "bigint":
        return "bigint";
      case "symbol":
        return "symbol";
      case "object":
        if (Array.isArray(data)) {
          return "array";
        }
        if (data === null) {
          return "null";
        }
        if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
          return "promise";
        }
        if (typeof Map !== "undefined" && data instanceof Map) {
          return "map";
        }
        if (typeof Set !== "undefined" && data instanceof Set) {
          return "set";
        }
        if (typeof Date !== "undefined" && data instanceof Date) {
          return "date";
        }
        if (typeof File !== "undefined" && data instanceof File) {
          return "file";
        }
        return "object";
      default:
        throw new Error(`Unknown data type: ${t}`);
    }
  };
  var propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
  var primitiveTypes = /* @__PURE__ */ new Set([
    "string",
    "number",
    "bigint",
    "boolean",
    "symbol",
    "undefined"
  ]);
  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function clone(inst, def, params) {
    const cl = new inst._zod.constr(def ?? inst._zod.def);
    if (!def || params?.parent)
      cl._zod.parent = inst;
    return cl;
  }
  function normalizeParams(_params) {
    const params = _params;
    if (!params)
      return {};
    if (typeof params === "string")
      return { error: () => params };
    if (params?.message !== void 0) {
      if (params?.error !== void 0)
        throw new Error("Cannot specify both `message` and `error` params");
      params.error = params.message;
    }
    delete params.message;
    if (typeof params.error === "string")
      return { ...params, error: () => params.error };
    return params;
  }
  function createTransparentProxy(getter) {
    let target;
    return new Proxy({}, {
      get(_, prop, receiver) {
        target ?? (target = getter());
        return Reflect.get(target, prop, receiver);
      },
      set(_, prop, value, receiver) {
        target ?? (target = getter());
        return Reflect.set(target, prop, value, receiver);
      },
      has(_, prop) {
        target ?? (target = getter());
        return Reflect.has(target, prop);
      },
      deleteProperty(_, prop) {
        target ?? (target = getter());
        return Reflect.deleteProperty(target, prop);
      },
      ownKeys(_) {
        target ?? (target = getter());
        return Reflect.ownKeys(target);
      },
      getOwnPropertyDescriptor(_, prop) {
        target ?? (target = getter());
        return Reflect.getOwnPropertyDescriptor(target, prop);
      },
      defineProperty(_, prop, descriptor) {
        target ?? (target = getter());
        return Reflect.defineProperty(target, prop, descriptor);
      }
    });
  }
  function stringifyPrimitive(value) {
    if (typeof value === "bigint")
      return value.toString() + "n";
    if (typeof value === "string")
      return `"${value}"`;
    return `${value}`;
  }
  function optionalKeys(shape) {
    return Object.keys(shape).filter((k) => {
      return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
    });
  }
  var NUMBER_FORMAT_RANGES = /* @__PURE__ */ (() => ({
    safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
    int32: [-2147483648, 2147483647],
    uint32: [0, 4294967295],
    float32: [-34028234663852886e22, 34028234663852886e22],
    float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
  }))();
  var BIGINT_FORMAT_RANGES = {
    int64: [/* @__PURE__ */ BigInt("-9223372036854775808"), /* @__PURE__ */ BigInt("9223372036854775807")],
    uint64: [/* @__PURE__ */ BigInt(0), /* @__PURE__ */ BigInt("18446744073709551615")]
  };
  function pick(schema, mask) {
    const currDef = schema._zod.def;
    const checks = currDef.checks;
    const hasChecks = checks && checks.length > 0;
    if (hasChecks) {
      throw new Error(".pick() cannot be used on object schemas containing refinements");
    }
    const newShape = {};
    mirrorShape(newShape, schema, maskedKeys(schema, mask));
    return clone(schema, mergeDefs(currDef, { shape: newShape, checks: [] }));
  }
  function maskedKeys(schema, mask) {
    const raw = sourceShape(schema);
    const keys = [];
    for (const key of Reflect.ownKeys(mask)) {
      if (!Object.getOwnPropertyDescriptor(raw, key)?.enumerable) {
        throw new Error(`Unrecognized key: "${String(key)}"`);
      }
      if (mask[key])
        keys.push(key);
    }
    return keys;
  }
  function omit(schema, mask) {
    const currDef = schema._zod.def;
    const checks = currDef.checks;
    const hasChecks = checks && checks.length > 0;
    if (hasChecks) {
      throw new Error(".omit() cannot be used on object schemas containing refinements");
    }
    const omitted = new Set(maskedKeys(schema, mask));
    const newShape = {};
    mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)).filter((key) => !omitted.has(key)));
    return clone(schema, mergeDefs(currDef, { shape: newShape, checks: [] }));
  }
  function extend(schema, shape) {
    if (!isPlainObject(shape)) {
      throw new Error("Invalid input to extend: expected a plain object");
    }
    const checks = schema._zod.def.checks;
    const hasChecks = checks && checks.length > 0;
    if (hasChecks) {
      const existingShape = sourceShape(schema);
      for (const key of Reflect.ownKeys(shape)) {
        if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) {
          throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
        }
      }
    }
    return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
  }
  function extended(schema, shape) {
    const newShape = {};
    mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)));
    mirrorProps(newShape, shape);
    return newShape;
  }
  function safeExtend(schema, shape) {
    if (!isPlainObject(shape)) {
      throw new Error("Invalid input to safeExtend: expected a plain object");
    }
    return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
  }
  function merge(a, b) {
    if (!b?._zod?.def) {
      throw new Error("Invalid input to merge: expected an object schema. To merge a plain shape, use `.extend()`.");
    }
    if (a._zod.def.checks?.length) {
      throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
    }
    const newShape = {};
    mirrorShape(newShape, a, Reflect.ownKeys(sourceShape(a)));
    mirrorShape(newShape, b, Reflect.ownKeys(sourceShape(b)));
    const def = mergeDefs(a._zod.def, {
      shape: newShape,
      get catchall() {
        return b._zod.def.catchall;
      },
      checks: b._zod.def.checks ?? []
    });
    return clone(a, def);
  }
  function partial(Class2, schema, mask, name = "partial") {
    const currDef = schema._zod.def;
    const checks = currDef.checks;
    const hasChecks = checks && checks.length > 0;
    if (hasChecks) {
      throw new Error(`.${name}() cannot be used on object schemas containing refinements`);
    }
    const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
    const newShape = {};
    mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), Class2 && ((value, key) => selected && !selected.has(key) ? value : new Class2({ type: "optional", innerType: value })));
    return clone(schema, mergeDefs(schema._zod.def, { shape: newShape, checks: [] }));
  }
  function required(Class2, schema, mask) {
    const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
    const newShape = {};
    mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), (value, key) => (
      // overwrite with non-optional
      selected && !selected.has(key) ? value : new Class2({ type: "nonoptional", innerType: value })
    ));
    return clone(schema, mergeDefs(schema._zod.def, { shape: newShape }));
  }
  function aborted(x, startIndex = 0) {
    if (x.aborted === true)
      return true;
    for (let i = startIndex; i < x.issues.length; i++) {
      if (x.issues[i]?.continue !== true) {
        return true;
      }
    }
    return false;
  }
  function explicitlyAborted(x, startIndex = 0) {
    if (x.aborted === true)
      return true;
    for (let i = startIndex; i < x.issues.length; i++) {
      if (x.issues[i]?.continue === false) {
        return true;
      }
    }
    return false;
  }
  function prefixIssues(path, issues) {
    return issues.map((iss) => {
      var _a3;
      (_a3 = iss).path ?? (_a3.path = []);
      iss.path.unshift(path);
      return iss;
    });
  }
  function unwrapMessage(message) {
    return typeof message === "string" ? message : message?.message;
  }
  function sizeCaps(defChecks) {
    const caps = [];
    for (const ch of defChecks ?? []) {
      const d = ch._zod.def;
      if (!/_(length|size)$|_equals$/.test(d.check))
        break;
      const max = d.maximum ?? d.length ?? d.size;
      if (max >= 0)
        caps.push([max, ch]);
    }
    return caps;
  }
  function attachSchema(issues, start, inst) {
    var _a3;
    for (let i = start; i < issues.length; i++) {
      (_a3 = issues[i]).schema ?? (_a3.schema = inst);
    }
  }
  function finalizeIssue(iss, ctx, config2) {
    var _a3;
    const traits = iss.inst?._zod?.traits;
    if (traits?.has("$ZodType")) {
      if (traits.has("$ZodCheck"))
        (_a3 = iss).schema ?? (_a3.schema = iss.inst);
      else
        iss.schema = iss.inst;
    }
    const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
    const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config2.customError?.(iss)) ?? unwrapMessage(config2.localeError?.(iss)) ?? "Invalid input";
    const full = {};
    for (const k of Object.keys(iss)) {
      if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__")
        continue;
      full[k] = iss[k];
    }
    full.path ?? (full.path = []);
    full.message = message;
    if (ctx?.reportInput) {
      full.input = iss.input;
    }
    return full;
  }
  function getSizableOrigin(input) {
    if (input instanceof Set)
      return "set";
    if (input instanceof Map)
      return "map";
    if (input instanceof File)
      return "file";
    return "unknown";
  }
  var highSurrogate = /[\uD800-\uDBFF]/;
  function codePointLength(str) {
    const units = str.length;
    if (!highSurrogate.test(str))
      return units;
    let count = units;
    for (let i = 0; i < units - 1; i++) {
      if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320) {
        count--;
        i++;
      }
    }
    return count;
  }
  function getLengthableOrigin(input) {
    if (Array.isArray(input))
      return "array";
    if (typeof input === "string")
      return "string";
    return "unknown";
  }
  function parsedType(data) {
    const t = typeof data;
    switch (t) {
      case "number": {
        return Number.isNaN(data) ? "nan" : "number";
      }
      case "object": {
        if (data === null) {
          return "null";
        }
        if (Array.isArray(data)) {
          return "array";
        }
        const obj = data;
        if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor) {
          return obj.constructor.name;
        }
      }
    }
    return t;
  }
  function issue(...args) {
    const [iss, input, inst] = args;
    if (typeof iss === "string") {
      return {
        message: iss,
        code: "custom",
        input,
        inst
      };
    }
    return { ...iss };
  }
  function cleanEnum(obj) {
    return Object.entries(obj).filter(([k, _]) => {
      return Number.isNaN(Number.parseInt(k, 10));
    }).map((el) => el[1]);
  }
  function base64ToUint8Array(base642) {
    const binaryString = atob(base642);
    const bytes2 = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes2[i] = binaryString.charCodeAt(i);
    }
    return bytes2;
  }
  function uint8ArrayToBase64(bytes2) {
    let binaryString = "";
    for (let i = 0; i < bytes2.length; i++) {
      binaryString += String.fromCharCode(bytes2[i]);
    }
    return btoa(binaryString);
  }
  function base64urlToUint8Array(base64url2) {
    const base642 = base64url2.replace(/-/g, "+").replace(/_/g, "/");
    const padding = "=".repeat((4 - base642.length % 4) % 4);
    return base64ToUint8Array(base642 + padding);
  }
  function uint8ArrayToBase64url(bytes2) {
    return uint8ArrayToBase64(bytes2).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
  }
  function hexToUint8Array(hex) {
    const cleanHex = hex.replace(/^0x/, "");
    if (cleanHex.length % 2 !== 0) {
      throw new Error("Invalid hex string length");
    }
    const bytes2 = new Uint8Array(cleanHex.length / 2);
    for (let i = 0; i < cleanHex.length; i += 2) {
      bytes2[i / 2] = Number.parseInt(cleanHex.slice(i, i + 2), 16);
    }
    return bytes2;
  }
  function uint8ArrayToHex(bytes2) {
    return Array.from(bytes2).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  var Class = class {
    constructor(..._args) {
    }
  };
  function members(proto, table) {
    for (const key in table) {
      const desc = Object.getOwnPropertyDescriptor(table, key);
      if (desc.get)
        Object.defineProperty(proto, key, { ...desc, enumerable: false });
      else
        defineBound(proto, key, desc.value);
    }
  }
  function own(inst, key, value, enumerable = true) {
    Object.defineProperty(inst, key, { configurable: true, writable: true, enumerable, value });
    return value;
  }
  function hide(inst, key, value) {
    return own(inst, key, value, false);
  }
  // @__NO_SIDE_EFFECTS__
  function derived(computes, table) {
    for (const key in computes) {
      const compute = computes[key];
      Object.defineProperty(table, key, {
        configurable: true,
        enumerable: true,
        get() {
          return own(this, key, compute(this));
        },
        set(value) {
          own(this, key, value);
        }
      });
    }
    return table;
  }
  function defineBound(proto, key, fn) {
    Object.defineProperty(proto, key, {
      configurable: true,
      get() {
        return this == null ? fn : own(this, key, fn.bind(this));
      },
      set(value) {
        own(this, key, value);
      }
    });
  }
  function claim(inst, sentinel) {
    const proto = Object.getPrototypeOf(inst);
    return sentinel in proto ? void 0 : proto;
  }
  var installing;
  var broke = false;
  var breaker = {
    configurable: true,
    get() {
      broke = true;
      return void 0;
    }
  };
  function defineLazyInternal(inst, key, compute) {
    const proto = Object.getPrototypeOf(inst._zod);
    if (key in proto && installing !== inst._zod) {
      installing = void 0;
      return;
    }
    installing = inst._zod;
    Object.defineProperty(proto, key, {
      configurable: true,
      get() {
        Object.defineProperty(this, key, breaker);
        const outer = broke;
        broke = false;
        try {
          const value = compute(this);
          if (broke)
            delete this[key];
          else
            Object.defineProperty(this, key, { configurable: true, writable: true, value });
          broke = broke || outer;
          return value;
        } catch (err) {
          delete this[key];
          broke = broke || outer;
          throw err;
        }
      },
      set(value) {
        Object.defineProperty(this, key, { configurable: true, writable: true, value });
      }
    });
  }
  function installLazyProp(inst, key, make, enumerable) {
    const proto = claim(inst, key);
    if (!proto)
      return;
    Object.defineProperty(proto, key, {
      configurable: true,
      get() {
        const desc = { configurable: true, writable: true, enumerable, value: void 0 };
        Object.defineProperty(this, key, desc);
        desc.value = make(this);
        Object.defineProperty(this, key, desc);
        return desc.value;
      },
      set(value) {
        Object.defineProperty(this, key, { configurable: true, writable: true, enumerable, value });
      }
    });
  }
  var CONSTANT_CATCH = "~constantCatch";
  function constantCatch(value) {
    const fn = () => value;
    fn[CONSTANT_CATCH] = true;
    return fn;
  }

  // node_modules/zod/v4/core/core.js
  var _a;
  var _zodDesc = { value: void 0, enumerable: false };
  var _E = "captureStackTrace" in Error ? Error : null;
  function newError(Definition) {
    const E = _E;
    if (E) {
      const saved = E.stackTraceLimit;
      if (typeof saved === "number") {
        try {
          E.stackTraceLimit = 0;
        } catch {
          _E = null;
          return new Definition();
        }
        try {
          return new Definition();
        } finally {
          E.stackTraceLimit = saved;
        }
      }
    }
    return new Definition();
  }
  // @__NO_SIDE_EFFECTS__
  function $constructor(name, initializer3, proto, params) {
    const zodProto = {};
    function Internals(def) {
      this.def = def;
      this.constr = _;
      this.traits = /* @__PURE__ */ new Set();
    }
    Internals.prototype = zodProto;
    const protoMembers = proto;
    const initialized = protoMembers && /* @__PURE__ */ new WeakSet();
    function init(inst, def) {
      if (!inst._zod) {
        _zodDesc.value = new Internals(def);
        try {
          Object.defineProperty(inst, "_zod", _zodDesc);
        } finally {
          _zodDesc.value = void 0;
        }
      } else if (inst._zod.traits.has(name)) {
        return;
      }
      inst._zod.traits.add(name);
      initializer3(inst, def);
      if (initialized) {
        const own2 = Object.getPrototypeOf(inst);
        const ctorProto = inst._zod.constr.prototype;
        let up = own2;
        while (up && up !== ctorProto)
          up = Object.getPrototypeOf(up);
        const target = up ?? own2;
        if (!initialized.has(target)) {
          initialized.add(target);
          members(target, protoMembers);
        }
      }
      const proto2 = _.prototype;
      for (const k in proto2) {
        if (!Object.prototype.hasOwnProperty.call(proto2, k))
          continue;
        if (!(k in inst)) {
          inst[k] = proto2[k].bind(inst);
        }
      }
    }
    const Parent = params?.Parent ?? Object;
    class Definition extends Parent {
    }
    Object.defineProperty(Definition, "name", { value: name });
    function _(def) {
      const inst = params?.Parent ? newError(Definition) : this;
      init(inst, def);
      const deferred = inst._zod.deferred;
      if (deferred) {
        for (const fn of deferred) {
          fn();
        }
        inst._zod.deferred = void 0;
      }
      const pp = globalThis.__zod_globalConfig?.postProcessor;
      if (pp)
        pp(inst);
      return inst;
    }
    Object.defineProperty(_, "init", { value: init });
    Object.defineProperty(_, Symbol.hasInstance, {
      value: (inst) => {
        if (params?.Parent && inst instanceof params.Parent)
          return true;
        return inst?._zod?.traits?.has(name);
      }
    });
    Object.defineProperty(_, "name", { value: name });
    return _;
  }
  var $ZodAsyncError = class extends Error {
    constructor() {
      super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
    }
  };
  var $ZodEncodeError = class extends Error {
    constructor(name) {
      super(`Encountered unidirectional transform during encode: ${name}`);
      this.name = "ZodEncodeError";
    }
  };
  (_a = globalThis).__zod_globalConfig ?? (_a.__zod_globalConfig = {});
  var globalConfig = globalThis.__zod_globalConfig;
  function config(newConfig) {
    if (newConfig)
      Object.assign(globalConfig, newConfig);
    return globalConfig;
  }

  // node_modules/zod/v4/core/errors.js
  function _getMessage() {
    const internals = this._zod;
    internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
    return internals.message;
  }
  function _setMessage(value) {
    this._zod.message = value;
  }
  var _messageDesc = {
    get: _getMessage,
    set: _setMessage,
    enumerable: true,
    configurable: true
  };
  var _issuesDesc = { value: void 0, enumerable: false };
  var _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
  var initializer = (inst, def) => {
    inst.name = "$ZodError";
    _issuesDesc.value = def;
    Object.defineProperty(inst, "issues", _issuesDesc);
    _issuesDesc.value = void 0;
    Object.defineProperty(inst, "message", _messageDesc);
    const proto = Object.getPrototypeOf(inst);
    if (!_installedToString.has(proto)) {
      _installedToString.add(proto);
      Object.defineProperty(proto, "toString", {
        configurable: true,
        enumerable: false,
        get() {
          const value = () => this.message;
          Object.defineProperty(this, "toString", { value, configurable: true, writable: true });
          return value;
        },
        set(value) {
          Object.defineProperty(this, "toString", { value, configurable: true, writable: true });
        }
      });
    }
  };
  var $ZodError = $constructor("$ZodError", initializer);
  var $ZodRealError = $constructor("$ZodError", initializer, void 0, {
    Parent: Error
  });
  function node(obj, key, make) {
    if (!Object.prototype.hasOwnProperty.call(obj, key)) {
      if (key === "__proto__") {
        Object.defineProperty(obj, key, { value: make(), writable: true, enumerable: true, configurable: true });
      } else {
        obj[key] = make();
      }
    }
    return obj[key];
  }
  function flattenError(error2, mapper = (issue2) => issue2.message) {
    const fieldErrors = {};
    const formErrors = [];
    for (const sub of error2.issues) {
      if (sub.path.length > 0) {
        node(fieldErrors, sub.path[0], () => []).push(mapper(sub));
      } else {
        formErrors.push(mapper(sub));
      }
    }
    return { formErrors, fieldErrors };
  }
  function formatError(error2, mapper = (issue2) => issue2.message) {
    const fieldErrors = { _errors: [] };
    const processError = (error3, path = []) => {
      for (const issue2 of error3.issues) {
        if (issue2.code === "invalid_union" && issue2.errors.length) {
          issue2.errors.map((issues) => processError({ issues }, [...path, ...issue2.path]));
        } else if (issue2.code === "invalid_key") {
          processError({ issues: issue2.issues }, [...path, ...issue2.path]);
        } else if (issue2.code === "invalid_element") {
          processError({ issues: issue2.issues }, [...path, ...issue2.path]);
        } else {
          const fullpath = [...path, ...issue2.path];
          if (fullpath.length === 0) {
            fieldErrors._errors.push(mapper(issue2));
          } else {
            let curr = fieldErrors;
            let i = 0;
            while (i < fullpath.length) {
              const el = fullpath[i];
              const terminal = i === fullpath.length - 1;
              if (el === "_errors") {
                if (terminal)
                  curr._errors.push(mapper(issue2));
                i++;
                continue;
              }
              if (!Object.prototype.hasOwnProperty.call(curr, el)) {
                Object.defineProperty(curr, el, {
                  value: { _errors: [] },
                  enumerable: true,
                  writable: true,
                  configurable: true
                });
              }
              const node2 = curr[el];
              if (terminal) {
                node2._errors.push(mapper(issue2));
              }
              curr = node2;
              i++;
            }
          }
        }
      }
    };
    processError(error2);
    return fieldErrors;
  }

  // node_modules/zod/v4/core/parse.js
  function finalizeParams(callee, params) {
    return { callee: params?.callee ?? callee, Err: params?.Err };
  }
  var _parse = (_Err) => {
    const fn = (schema, value, _ctx, _params) => {
      const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
      const result = schema._zod.run({ value, issues: [] }, ctx);
      if (result instanceof Promise) {
        throw new $ZodAsyncError();
      }
      if (result.issues.length) {
        const e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
        captureStackTrace(e, _params?.callee ?? fn);
        throw e;
      }
      return result.value;
    };
    return fn;
  };
  var _parseAsync = (_Err) => {
    const fn = async (schema, value, _ctx, params) => {
      const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
      let result = schema._zod.run({ value, issues: [] }, ctx);
      if (result instanceof Promise)
        result = await result;
      if (result.issues.length) {
        const e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
        captureStackTrace(e, params?.callee ?? fn);
        throw e;
      }
      return result.value;
    };
    return fn;
  };
  var _safeParse = (_Err) => (schema, value, _ctx) => {
    const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
    const result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise) {
      throw new $ZodAsyncError();
    }
    return result.issues.length ? failure(_Err, result.issues, ctx) : { success: true, data: result.value };
  };
  function failure(Err, issues, ctx) {
    let error2;
    return {
      success: false,
      get error() {
        if (!error2) {
          error2 = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config())));
          issues = void 0;
          ctx = void 0;
        }
        return error2;
      },
      set error(e) {
        error2 = e;
        issues = void 0;
        ctx = void 0;
      }
    };
  }
  var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
    const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
    let result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise)
      result = await result;
    return result.issues.length ? failure(_Err, result.issues, ctx) : { success: true, data: result.value };
  };
  var COMPILE_INVALID = /* @__PURE__ */ Symbol.for("zod.compile.invalid");
  var COMPILE_FALLBACK = /* @__PURE__ */ Symbol.for("zod.compile.fallback");
  var validate = ((schema, value, _ctx) => {
    const validator = schema._zod.bag.validator;
    if (validator !== void 0) {
      if (validator(value) !== COMPILE_INVALID)
        return true;
      if (validator.definite === true && _ctx === void 0)
        return false;
    }
    return validateFallback(schema, value, _ctx);
  });
  function validateFallback(schema, value, _ctx) {
    const ctx = _ctx ? { ..._ctx, async: false, abortEarly: true } : { async: false, abortEarly: true };
    const fallbackRun = schema._zod.bag.fallbackRun;
    let result;
    if (fallbackRun) {
      ctx[COMPILE_FALLBACK] = true;
      result = fallbackRun({ value, issues: [] }, ctx);
    } else {
      result = schema._zod.run({ value, issues: [] }, ctx);
    }
    if (result instanceof Promise) {
      throw new $ZodAsyncError();
    }
    return result.issues.length === 0;
  }
  var validateAsync = async (schema, value, _ctx) => {
    const ctx = _ctx ? { ..._ctx, async: true, abortEarly: true } : { async: true, abortEarly: true };
    let result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise)
      result = await result;
    return result.issues.length === 0;
  };
  var _encode = (_Err) => {
    const parse2 = _parse(_Err);
    const fn = (schema, value, _ctx, _params) => {
      const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
      return parse2(schema, value, ctx, finalizeParams(fn, _params));
    };
    return fn;
  };
  var _decode = (_Err) => {
    const parse2 = _parse(_Err);
    const fn = (schema, value, _ctx, _params) => {
      return parse2(schema, value, _ctx, finalizeParams(fn, _params));
    };
    return fn;
  };
  var _encodeAsync = (_Err) => {
    const parseAsync2 = _parseAsync(_Err);
    const fn = async (schema, value, _ctx, _params) => {
      const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
      return await parseAsync2(schema, value, ctx, finalizeParams(fn, _params));
    };
    return fn;
  };
  var _decodeAsync = (_Err) => {
    const parseAsync2 = _parseAsync(_Err);
    const fn = async (schema, value, _ctx, _params) => {
      return await parseAsync2(schema, value, _ctx, finalizeParams(fn, _params));
    };
    return fn;
  };
  var _safeEncode = (_Err) => (schema, value, _ctx) => {
    const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
    return _safeParse(_Err)(schema, value, ctx);
  };
  var _safeDecode = (_Err) => (schema, value, _ctx) => {
    return _safeParse(_Err)(schema, value, _ctx);
  };
  var _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
    const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
    return _safeParseAsync(_Err)(schema, value, ctx);
  };
  var _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
    return _safeParseAsync(_Err)(schema, value, _ctx);
  };

  // node_modules/zod/v4/core/regexes.js
  var cuid = /^[cC][0-9a-z]{6,}$/;
  var cuid2 = /^[0-9a-z]+$/;
  var ulid = /^[0-7][0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{25}$/;
  var xid = /^[0-9a-vA-V]{20}$/;
  var ksuid = /^[A-Za-z0-9]{27}$/;
  var nanoid = /^[a-zA-Z0-9_-]{21}$/;
  function nanoidOfLength(length) {
    return new RegExp(`^[a-zA-Z0-9_-]{${length}}$`);
  }
  var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
  var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
  var uuid = (version2) => {
    if (!version2)
      return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
    return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version2}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
  };
  var email = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
  var _emoji = `^(?=[\\s\\S]*[\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u20E3])[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$`;
  function emoji() {
    return new RegExp(_emoji, "u");
  }
  var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
  var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
  var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
  var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
  var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
  var base64url = /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/;
  var httpProtocol = /^https?$/;
  var e164 = /^\+[1-9]\d{6,14}$/;
  var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
  function anchor(source) {
    return new RegExp(`^${source}$`);
  }
  var date = /* @__PURE__ */ anchor(dateSource);
  function timeSource(args) {
    const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
    const regex = typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : args.seconds ? `${hhmm}:[0-5]\\d(?:\\.\\d+)?` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
    return regex;
  }
  function time(args) {
    return new RegExp(`^${timeSource(args)}$`);
  }
  function datetime(args) {
    const opts = ["Z"];
    if (args.offset)
      opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
    const qualified = `${timeSource({ precision: args.precision, seconds: true })}(?:${opts.join("|")})`;
    const timeRegex = args.local ? `${qualified}|${timeSource({ precision: args.precision })}` : qualified;
    return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
  }
  var anyString = /^[\s\S]{0,}$/;
  var number = /^-?\d+(?:\.\d+)?$/;
  var boolean = /^(?:true|false)$/i;
  var lowercase = /^[^A-Z]*$/;
  var uppercase = /^[^a-z]*$/;

  // node_modules/zod/v4/core/checks.js
  var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
    var _a3;
    inst._zod ?? (inst._zod = {});
    inst._zod.def = def;
    (_a3 = inst._zod).onattach ?? (_a3.onattach = []);
  });
  var _whenHasLength = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  };
  var numericOriginMap = {
    number: "number",
    bigint: "bigint",
    object: "date"
  };
  var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
    $ZodCheck.init(inst, def);
    const origin = numericOriginMap[typeof def.value];
    inst._zod.check = (payload) => {
      if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
        return;
      }
      payload.issues.push({
        origin: numericOriginMap[typeof payload.value] ?? origin,
        code: "too_big",
        maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
        input: payload.value,
        inclusive: def.inclusive,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
    $ZodCheck.init(inst, def);
    const origin = numericOriginMap[typeof def.value];
    inst._zod.check = (payload) => {
      if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
        return;
      }
      payload.issues.push({
        origin: numericOriginMap[typeof payload.value] ?? origin,
        code: "too_small",
        minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
        input: payload.value,
        inclusive: def.inclusive,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
    $ZodCheck.init(inst, def);
    inst._zod.check = (payload) => {
      if (typeof payload.value !== typeof def.value)
        throw new Error("Cannot mix number and bigint in multiple_of check.");
      const isMultiple = typeof payload.value === "bigint" ? (
        // `value % 0n` throws, and nothing is a multiple of zero — the number branch already fails this way via NaN
        def.value !== BigInt(0) && payload.value % def.value === BigInt(0)
      ) : floatSafeRemainder(payload.value, def.value) === 0;
      if (isMultiple)
        return;
      payload.issues.push({
        origin: typeof payload.value,
        code: "not_multiple_of",
        divisor: def.value,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
    $ZodCheck.init(inst, def);
    def.format = def.format || "float64";
    const isInt = def.format?.includes("int");
    const origin = isInt ? "int" : "number";
    const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
    inst._zod.check = (payload) => {
      const input = payload.value;
      if (isInt) {
        if (!Number.isInteger(input)) {
          payload.issues.push({
            expected: origin,
            format: def.format,
            code: "invalid_type",
            continue: false,
            input,
            inst
          });
          return;
        }
        if (!Number.isSafeInteger(input)) {
          if (input > 0) {
            payload.issues.push({
              input,
              code: "too_big",
              maximum: Number.MAX_SAFE_INTEGER,
              note: "Integers must be within the safe integer range.",
              inst,
              origin,
              inclusive: true,
              continue: !def.abort
            });
          } else {
            payload.issues.push({
              input,
              code: "too_small",
              minimum: Number.MIN_SAFE_INTEGER,
              note: "Integers must be within the safe integer range.",
              inst,
              origin,
              inclusive: true,
              continue: !def.abort
            });
          }
          return;
        }
      }
      if (input < minimum) {
        payload.issues.push({
          origin: "number",
          input,
          code: "too_small",
          minimum,
          inclusive: true,
          inst,
          continue: !def.abort
        });
      }
      if (input > maximum) {
        payload.issues.push({
          origin: "number",
          input,
          code: "too_big",
          maximum,
          inclusive: true,
          inst,
          continue: !def.abort
        });
      }
    };
  });
  var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
    var _a3;
    $ZodCheck.init(inst, def);
    (_a3 = inst._zod.def).when ?? (_a3.when = _whenHasLength);
    inst._zod.check = (payload) => {
      const input = payload.value;
      const units = input.length;
      const length = typeof input === "string" && units > def.maximum ? codePointLength(input) : units;
      if (length <= def.maximum)
        return;
      const origin = getLengthableOrigin(input);
      payload.issues.push({
        origin,
        code: "too_big",
        maximum: def.maximum,
        inclusive: true,
        input,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
    var _a3;
    $ZodCheck.init(inst, def);
    (_a3 = inst._zod.def).when ?? (_a3.when = _whenHasLength);
    inst._zod.check = (payload) => {
      const input = payload.value;
      const units = input.length;
      const length = typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units;
      if (length >= def.minimum)
        return;
      const origin = getLengthableOrigin(input);
      payload.issues.push({
        origin,
        code: "too_small",
        minimum: def.minimum,
        inclusive: true,
        input,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
    var _a3;
    $ZodCheck.init(inst, def);
    (_a3 = inst._zod.def).when ?? (_a3.when = _whenHasLength);
    inst._zod.check = (payload) => {
      const input = payload.value;
      const units = input.length;
      const length = typeof input === "string" && units >= def.length && units <= def.length * 2 ? codePointLength(input) : units;
      if (length === def.length)
        return;
      const origin = getLengthableOrigin(input);
      const tooBig = length > def.length;
      payload.issues.push({
        origin,
        ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
        inclusive: true,
        exact: true,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
    var _a3, _b;
    $ZodCheck.init(inst, def);
    if (def.pattern)
      (_a3 = inst._zod).check ?? (_a3.check = (payload) => {
        def.pattern.lastIndex = 0;
        if (def.pattern.test(payload.value))
          return;
        payload.issues.push({
          origin: "string",
          code: "invalid_format",
          format: def.format,
          input: payload.value,
          ...def.pattern ? { pattern: def.pattern.toString() } : {},
          inst,
          continue: !def.abort
        });
      });
    else
      (_b = inst._zod).check ?? (_b.check = () => {
      });
  });
  var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
    $ZodCheckStringFormat.init(inst, def);
    inst._zod.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: "regex",
        input: payload.value,
        pattern: def.pattern.toString(),
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
    def.pattern ?? (def.pattern = lowercase);
    $ZodCheckStringFormat.init(inst, def);
  });
  var $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
    def.pattern ?? (def.pattern = uppercase);
    $ZodCheckStringFormat.init(inst, def);
  });
  var $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
    $ZodCheck.init(inst, def);
    const escapedRegex = escapeRegex(def.includes);
    const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position},}${escapedRegex}` : escapedRegex);
    def.pattern = pattern;
    inst._zod.check = (payload) => {
      if (payload.value.includes(def.includes, def.position))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: "includes",
        includes: def.includes,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
    $ZodCheck.init(inst, def);
    const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
    def.pattern ?? (def.pattern = pattern);
    inst._zod.check = (payload) => {
      if (payload.value.startsWith(def.prefix))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: "starts_with",
        prefix: def.prefix,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
    $ZodCheck.init(inst, def);
    const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
    def.pattern ?? (def.pattern = pattern);
    inst._zod.check = (payload) => {
      if (payload.value.endsWith(def.suffix))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: "ends_with",
        suffix: def.suffix,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
    $ZodCheck.init(inst, def);
    inst._zod.check = (payload) => {
      payload.value = def.tx(payload.value);
    };
  });

  // node_modules/zod/v4/core/doc.js
  var Doc = class {
    constructor(args = [], closed = {}) {
      this.content = [];
      this.indent = 0;
      this.args = args;
      this.closed = closed;
    }
    // the compiler catches a child's throw and keeps writing into this doc, so the indent has to unwind with it
    indented(fn) {
      this.indent += 1;
      try {
        fn(this);
      } finally {
        this.indent -= 1;
      }
    }
    write(arg) {
      if (typeof arg === "function") {
        arg(this, { execution: "sync" });
        arg(this, { execution: "async" });
        return;
      }
      const content = arg;
      const lines = content.split("\n").filter((x) => x);
      const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
      const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
      for (const line of dedented) {
        this.content.push(line);
      }
    }
    compile() {
      const F = Function;
      const content = this?.content ?? [``];
      const factory = new F(...Object.keys(this.closed), `return function (${this.args.join(", ")}) {
${content.join("\n")}
};`);
      return factory(...Object.values(this.closed));
    }
  };

  // node_modules/zod/v4/core/versions.js
  var version = {
    major: 4,
    minor: 6,
    patch: 7
  };

  // node_modules/zod/v4/core/schemas.js
  var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
    var _a3;
    inst ?? (inst = {});
    inst._zod.def = def;
    inst._zod.bag = inst._zod.bag || {};
    inst._zod.version = version;
    const defChecks = inst._zod.def.checks;
    const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
    for (const ch of checks) {
      for (const fn of ch._zod.onattach) {
        fn(inst);
      }
    }
    if (checks.length === 0) {
      (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
      inst._zod.deferred?.push(() => {
        inst._zod.run = inst._zod.parse;
      });
    } else {
      const runChecks = (payload, checks2, ctx) => {
        if (payload.memo)
          return payload;
        let isAborted = aborted(payload);
        let asyncResult;
        for (const ch of checks2) {
          if (ch._zod.def.when) {
            if (explicitlyAborted(payload))
              continue;
            const shouldRun = ch._zod.def.when(payload);
            if (!shouldRun)
              continue;
          } else if (isAborted) {
            continue;
          }
          const currLen = payload.issues.length;
          const _ = ch._zod.check(payload);
          if (_ instanceof Promise && ctx?.async === false) {
            throw new $ZodAsyncError();
          }
          if (asyncResult || _ instanceof Promise) {
            asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
              await _;
              const nextLen = payload.issues.length;
              if (nextLen === currLen)
                return;
              attachSchema(payload.issues, currLen, inst);
              if (!isAborted)
                isAborted = aborted(payload, currLen);
            });
          } else {
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              continue;
            attachSchema(payload.issues, currLen, inst);
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          }
        }
        if (asyncResult) {
          return asyncResult.then(() => {
            return payload;
          });
        }
        return payload;
      };
      const handleCanaryResult = (canary, payload, ctx) => {
        if (aborted(canary)) {
          canary.aborted = true;
          return canary;
        }
        const checkResult = runChecks(payload, checks, ctx);
        if (checkResult instanceof Promise) {
          if (ctx.async === false)
            throw new $ZodAsyncError();
          return checkResult.then((checkResult2) => inst._zod.parse(checkResult2, ctx));
        }
        return inst._zod.parse(checkResult, ctx);
      };
      inst._zod.run = (payload, ctx) => {
        if (ctx.skipChecks) {
          return inst._zod.parse(payload, ctx);
        }
        if (ctx.direction === "backward") {
          const canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: true });
          if (canary instanceof Promise) {
            return canary.then((canary2) => {
              return handleCanaryResult(canary2, payload, ctx);
            });
          }
          return handleCanaryResult(canary, payload, ctx);
        }
        const result = inst._zod.parse(payload, ctx);
        if (result instanceof Promise) {
          if (ctx.async === false)
            throw new $ZodAsyncError();
          return result.then((result2) => runChecks(result2, checks, ctx));
        }
        return runChecks(result, checks, ctx);
      };
    }
  }, {
    // Wrappers extend this by installing a richer factory over it; reading it eagerly would defeat the laziness.
    get "~standard"() {
      return hide(this, "~standard", standardProps(this));
    },
    set "~standard"(value) {
      own(this, "~standard", value);
    }
  });
  var toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value };
  async function validateAsync2(inst, value) {
    const ctx = { async: true };
    return toStandardResult(await inst._zod.run({ value, issues: [] }, ctx), ctx);
  }
  function standardProps(inst) {
    return {
      validate: (value) => {
        const ctx = { async: false };
        try {
          const r = inst._zod.run({ value, issues: [] }, ctx);
          if (!(r instanceof Promise))
            return toStandardResult(r, ctx);
        } catch (_) {
        }
        return validateAsync2(inst, value);
      },
      vendor: "zod",
      version: 1
    };
  }
  var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.pattern = def.pattern ?? anyString;
    inst._zod.parse = (payload, _) => {
      if (def.coerce)
        try {
          payload.value = String(payload.value);
        } catch (_2) {
        }
      if (typeof payload.value === "string")
        return payload;
      payload.issues.push({
        expected: "string",
        code: "invalid_type",
        input: payload.value,
        inst
      });
      return payload;
    };
  });
  var $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
    $ZodCheckStringFormat.init(inst, def);
    $ZodString.init(inst, def);
  });
  var $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
    def.pattern ?? (def.pattern = guid);
    $ZodStringFormat.init(inst, def);
  });
  var $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
    if (def.version) {
      const versionMap = {
        v1: 1,
        v2: 2,
        v3: 3,
        v4: 4,
        v5: 5,
        v6: 6,
        v7: 7,
        v8: 8
      };
      const v = versionMap[def.version];
      if (v === void 0)
        throw new Error(`Invalid UUID version: "${def.version}"`);
      def.pattern ?? (def.pattern = uuid(v));
    } else
      def.pattern ?? (def.pattern = uuid());
    $ZodStringFormat.init(inst, def);
  });
  var $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
    def.pattern ?? (def.pattern = email);
    $ZodStringFormat.init(inst, def);
  });
  var URL_BAD_FORMAT = 1;
  var URL_UNPARSEABLE = 2;
  function canParseURL(input) {
    try {
      if (typeof URL !== "undefined" && typeof URL.canParse === "function")
        return URL.canParse(input);
      new URL(input);
      return true;
    } catch {
      return false;
    }
  }
  function validateURL(trimmed, def) {
    if (!("normalize" in def) && !("hostname" in def) && !("protocol" in def)) {
      return canParseURL(trimmed) || URL_UNPARSEABLE;
    }
    return parseURLObject(trimmed, def);
  }
  function parseURLObject(trimmed, def) {
    if (!def.normalize && def.protocol?.source === httpProtocol.source && !/^https?:\/\//i.test(trimmed)) {
      return URL_BAD_FORMAT;
    }
    try {
      if (typeof URL !== "undefined") {
        const URLStatic = URL;
        if (typeof URLStatic.parse === "function")
          return URLStatic.parse(trimmed) ?? URL_UNPARSEABLE;
      }
      return new URL(trimmed);
    } catch {
      return URL_UNPARSEABLE;
    }
  }
  var asciiTabOrNewline = /[\t\n\r]/g;
  function stripTabAndNewline(value) {
    return value.replace(asciiTabOrNewline, "");
  }
  function urlHostnameOk(url, hostname) {
    hostname.lastIndex = 0;
    return hostname.test(url.hostname);
  }
  function urlProtocolOk(url, protocol) {
    protocol.lastIndex = 0;
    return protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol);
  }
  var $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
    $ZodStringFormat.init(inst, def);
    inst._zod.check = (payload) => {
      try {
        const trimmed = payload.value.trim();
        const url = validateURL(trimmed, def);
        if (url === URL_BAD_FORMAT) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid URL format",
            input: payload.value,
            inst,
            continue: !def.abort
          });
          return;
        }
        if (url === URL_UNPARSEABLE) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            input: payload.value,
            inst,
            continue: !def.abort
          });
          return;
        }
        if (url === true) {
          payload.value = stripTabAndNewline(trimmed);
          return;
        }
        if (def.hostname && !urlHostnameOk(url, def.hostname)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid hostname",
            pattern: def.hostname.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
        if (def.protocol && !urlProtocolOk(url, def.protocol)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid protocol",
            pattern: def.protocol.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
        payload.value = def.normalize ? url.href : stripTabAndNewline(trimmed);
        return;
      } catch (_) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          input: payload.value,
          inst,
          continue: !def.abort
        });
      }
    };
  });
  var $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
    def.pattern ?? (def.pattern = emoji());
    $ZodStringFormat.init(inst, def);
  });
  var $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
    if (def.length !== void 0 && (!Number.isInteger(def.length) || def.length < 1))
      throw new Error(`Invalid nanoid length: ${def.length}`);
    def.pattern ?? (def.pattern = def.length === void 0 ? nanoid : nanoidOfLength(def.length));
    $ZodStringFormat.init(inst, def);
  });
  var $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
    def.pattern ?? (def.pattern = cuid);
    $ZodStringFormat.init(inst, def);
  });
  var $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
    def.pattern ?? (def.pattern = cuid2);
    $ZodStringFormat.init(inst, def);
  });
  var $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
    def.pattern ?? (def.pattern = ulid);
    $ZodStringFormat.init(inst, def);
  });
  var $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
    def.pattern ?? (def.pattern = xid);
    $ZodStringFormat.init(inst, def);
  });
  var $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
    def.pattern ?? (def.pattern = ksuid);
    $ZodStringFormat.init(inst, def);
  });
  var $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
    def.pattern ?? (def.pattern = datetime(def));
    $ZodStringFormat.init(inst, def);
  });
  var $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
    def.pattern ?? (def.pattern = date);
    $ZodStringFormat.init(inst, def);
  });
  var $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
    def.pattern ?? (def.pattern = time(def));
    $ZodStringFormat.init(inst, def);
  });
  var $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
    def.pattern ?? (def.pattern = duration);
    $ZodStringFormat.init(inst, def);
  });
  var $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
    def.pattern ?? (def.pattern = ipv4);
    $ZodStringFormat.init(inst, def);
  });
  var ipv6Alphabet = /^[0-9a-fA-F:.]+$/;
  function isValidIPv6(value) {
    if (!ipv6Alphabet.test(value))
      return false;
    return canParseURL(`http://[${value}]`);
  }
  var $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
    def.pattern ?? (def.pattern = ipv6);
    $ZodStringFormat.init(inst, def);
    inst._zod.check = (payload) => {
      if (!isValidIPv6(payload.value)) {
        payload.issues.push({
          code: "invalid_format",
          format: "ipv6",
          input: payload.value,
          inst,
          continue: !def.abort
        });
      }
    };
  });
  var $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
    def.pattern ?? (def.pattern = cidrv4);
    $ZodStringFormat.init(inst, def);
  });
  function isValidCIDRv6(value) {
    const parts = value.split("/");
    if (parts.length !== 2)
      return false;
    const [address, prefix] = parts;
    if (!prefix)
      return false;
    const prefixNum = Number(prefix);
    if (`${prefixNum}` !== prefix)
      return false;
    if (prefixNum < 0 || prefixNum > 128)
      return false;
    return isValidIPv6(address);
  }
  var $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
    def.pattern ?? (def.pattern = cidrv6);
    $ZodStringFormat.init(inst, def);
    inst._zod.check = (payload) => {
      if (!isValidCIDRv6(payload.value)) {
        payload.issues.push({
          code: "invalid_format",
          format: "cidrv6",
          input: payload.value,
          inst,
          continue: !def.abort
        });
      }
    };
  });
  function isValidBase64(data) {
    if (data === "")
      return true;
    if (/\s/.test(data))
      return false;
    if (data.length % 4 !== 0)
      return false;
    try {
      atob(data);
      return true;
    } catch {
      return false;
    }
  }
  var base64Charset = /^[0-9a-zA-Z+/]*={0,2}$/;
  var $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
    def.pattern ?? (def.pattern = base64Charset);
    $ZodStringFormat.init(inst, def);
    inst._zod.check = (payload) => {
      if (isValidBase64(payload.value))
        return;
      payload.issues.push({
        code: "invalid_format",
        format: "base64",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  });
  var base64urlCharset = /^[A-Za-z0-9_-]*$/;
  function isValidBase64URL(data) {
    if (!base64urlCharset.test(data))
      return false;
    const base642 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
    const padded = base642.padEnd(Math.ceil(base642.length / 4) * 4, "=");
    return isValidBase64(padded);
  }
  var $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
    def.pattern ?? (def.pattern = base64urlCharset);
    $ZodStringFormat.init(inst, def);
    inst._zod.check = (payload) => {
      if (isValidBase64URL(payload.value))
        return;
      payload.issues.push({
        code: "invalid_format",
        format: "base64url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
    def.pattern ?? (def.pattern = e164);
    $ZodStringFormat.init(inst, def);
  });
  function isValidJWT(token, algorithm = null) {
    try {
      const tokensParts = token.split(".");
      if (tokensParts.length !== 3)
        return false;
      const [header] = tokensParts;
      if (!header)
        return false;
      const parsedHeader = JSON.parse(atob(header));
      if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
        return false;
      if (!parsedHeader.alg)
        return false;
      if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
        return false;
      return true;
    } catch {
      return false;
    }
  }
  var $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
    $ZodStringFormat.init(inst, def);
    inst._zod.check = (payload) => {
      if (isValidJWT(payload.value, def.alg))
        return;
      payload.issues.push({
        code: "invalid_format",
        format: "jwt",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  });
  var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.pattern = number;
    inst._zod.parse = (payload, _ctx) => {
      if (def.coerce)
        try {
          payload.value = Number(payload.value);
        } catch (_) {
        }
      const input = payload.value;
      if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
        return payload;
      }
      const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
      payload.issues.push({
        expected: "number",
        code: "invalid_type",
        input,
        inst,
        ...received ? { received } : {}
      });
      return payload;
    };
  });
  var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
    $ZodCheckNumberFormat.init(inst, def);
    $ZodNumber.init(inst, def);
  });
  var $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.pattern = boolean;
    inst._zod.parse = (payload, _ctx) => {
      if (def.coerce)
        try {
          payload.value = Boolean(payload.value);
        } catch (_) {
        }
      const input = payload.value;
      if (typeof input === "boolean")
        return payload;
      payload.issues.push({
        expected: "boolean",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    };
  });
  var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.parse = (payload) => payload;
  });
  var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.parse = (payload, _ctx) => {
      payload.issues.push({
        expected: "never",
        code: "invalid_type",
        input: payload.value,
        inst
      });
      return payload;
    };
  });
  function capSize(inst, size) {
    const caps = sizeCaps(inst._zod.def.checks);
    if (!caps.length)
      return;
    const cap = Math.min(...caps.map((c) => c[0]));
    const parse2 = inst._zod.parse;
    inst._zod.parse = (payload, ctx) => {
      const n2 = size(payload.value);
      if (n2 > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
        for (const [max, ch] of sizeCaps(inst._zod.def.checks)) {
          if (n2 > max && ch._zod.def.when(payload)) {
            const start = payload.issues.length;
            ch._zod.check(payload);
            payload.issues[start].continue = false;
            attachSchema(payload.issues, start, inst);
            return payload;
          }
        }
      }
      return parse2(payload, ctx);
    };
  }
  var arraySize = (input) => Array.isArray(input) ? input.length : -1;
  function handleArrayResult(result, final, index) {
    if (result.issues.length) {
      final.issues.push(...prefixIssues(index, result.issues));
    }
    final.value[index] = result.value;
  }
  var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
    $ZodType.init(inst, def);
    const memo2 = globalConfig.memoizer;
    memo2?.attach(inst);
    inst._zod.parse = (payload, ctx) => {
      const input = payload.value;
      if (!Array.isArray(input)) {
        payload.issues.push({
          expected: "array",
          code: "invalid_type",
          input,
          inst
        });
        return payload;
      }
      payload.value = memo2 ? memo2.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
      const proms = [];
      const abortEarly = ctx?.abortEarly;
      for (let i = 0; i < input.length; i++) {
        const item = input[i];
        const result = def.element._zod.run({
          value: item,
          issues: []
        }, ctx);
        if (result instanceof Promise) {
          proms.push(result.then((result2) => handleArrayResult(result2, payload, i)));
        } else {
          handleArrayResult(result, payload, i);
          if (abortEarly && result.issues.length !== 0 && aborted(result))
            break;
        }
      }
      if (proms.length) {
        return Promise.all(proms).then(() => payload);
      }
      return payload;
    };
    capSize(inst, arraySize);
  });
  function handlePropertyResult(result, final, key, input, optin, optout) {
    const isPresent = key in input;
    const isOptionalOut = optout === "optional";
    if (!isPresent && isOptionalOut && optin === "optional") {
      return;
    }
    if (result.issues.length) {
      if (optin !== void 0 && isOptionalOut && !isPresent) {
        return;
      }
      final.issues.push(...prefixIssues(key, result.issues));
    }
    if (!isPresent && optin === void 0) {
      if (!result.issues.length) {
        final.issues.push({
          code: "invalid_type",
          expected: "nonoptional",
          input: void 0,
          path: [key]
        });
      }
      return;
    }
    if (result.value === void 0) {
      if (isPresent || optin === "defaulted" && !isOptionalOut) {
        final.value[key] = void 0;
      }
    } else {
      final.value[key] = result.value;
    }
  }
  var NO_SYMBOL_KEYS = [];
  function normalizeDef(def) {
    const keys = Object.keys(def.shape);
    const ownSymbols = Object.getOwnPropertySymbols(def.shape);
    const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
    const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
    for (const k of allKeys) {
      if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) {
        throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
      }
    }
    const okeys = optionalKeys(def.shape);
    return {
      ...def,
      allKeys,
      symbolKeys,
      // string-only: handleCatchall matches it against `for...in`, which never yields a symbol
      keySet: new Set(keys),
      numKeys: keys.length,
      optionalKeys: new Set(okeys)
    };
  }
  function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
    const unrecognized = [];
    const keySet = def.keySet;
    const _catchall = def.catchall._zod;
    const t = _catchall.def.type;
    const optin = _catchall.optin;
    const optout = _catchall.optout;
    let seen = 0;
    for (const key in input) {
      if (abortEarly && payload.issues.length !== seen) {
        if (aborted(payload, seen))
          break;
        seen = payload.issues.length;
      }
      if (keySet.has(key))
        continue;
      if (key === "__proto__") {
        if (t === "never")
          unrecognized.push(key);
        continue;
      }
      if (t === "never") {
        unrecognized.push(key);
        continue;
      }
      const r = _catchall.run({ value: input[key], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r2) => handlePropertyResult(r2, payload, key, input, optin, optout)));
      } else {
        handlePropertyResult(r, payload, key, input, optin, optout);
      }
    }
    if (unrecognized.length) {
      payload.issues.push({
        code: "unrecognized_keys",
        keys: unrecognized,
        input,
        inst,
        // Describes the shape of the input, not the validity of the parsed value, so it never aborts. The parse still fails; the schema's own checks just get to run first, and an enclosing intersection can reconcile the key against a sibling operand.
        continue: true
      });
    }
    if (!proms.length)
      return payload;
    return Promise.all(proms).then(() => {
      return payload;
    });
  }
  var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
    $ZodType.init(inst, def);
    const desc = Object.getOwnPropertyDescriptor(def, "shape");
    const sh = desc?.get ? desc.get.raw : def.shape ?? {};
    if (sh) {
      const get = () => {
        const newSh = { ...sh };
        Object.defineProperty(def, "shape", { value: newSh });
        get.raw = newSh;
        return newSh;
      };
      get.raw = sh;
      Object.defineProperty(def, "shape", { get });
    }
    const _normalized = cached(() => normalizeDef(def));
    defineLazyInternal(inst, "propValues", (zod) => {
      const shape = zod.def.shape;
      const propValues = {};
      for (const key in shape) {
        const field = shape[key]._zod;
        if (field.values) {
          if (!Object.prototype.hasOwnProperty.call(propValues, key)) {
            assignProp(propValues, key, /* @__PURE__ */ new Set());
          }
          for (const v of field.values)
            propValues[key].add(v);
          if (field.optin !== void 0)
            propValues[key].add(void 0);
        }
      }
      return propValues;
    });
    const isObject2 = isObject;
    const catchall = def.catchall;
    let value;
    const memo2 = globalConfig.memoizer;
    memo2?.attach(inst);
    inst._zod.parse = (payload, ctx) => {
      value ?? (value = _normalized.value);
      const input = payload.value;
      if (!isObject2(input)) {
        payload.issues.push({
          expected: "object",
          code: "invalid_type",
          input,
          inst
        });
        return payload;
      }
      payload.value = memo2 ? memo2.alloc(inst, payload, {}, ctx) : {};
      const proms = [];
      const shape = value.shape;
      const abortEarly = ctx?.abortEarly;
      let seen = payload.issues.length;
      for (const key of value.allKeys) {
        if (abortEarly && payload.issues.length !== seen) {
          if (aborted(payload, seen))
            break;
          seen = payload.issues.length;
        }
        if (key === "__proto__")
          continue;
        const el = shape[key];
        const optin = el._zod.optin;
        const optout = el._zod.optout;
        const r = el._zod.run({ value: input[key], issues: [] }, ctx);
        if (r instanceof Promise) {
          proms.push(r.then((r2) => handlePropertyResult(r2, payload, key, input, optin, optout)));
        } else {
          handlePropertyResult(r, payload, key, input, optin, optout);
        }
      }
      if (!catchall) {
        return proms.length ? Promise.all(proms).then(() => payload) : payload;
      }
      return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === true);
    };
  });
  var $ZodObjectJIT = /* @__PURE__ */ $constructor("$ZodObjectJIT", (inst, def) => {
    $ZodObject.init(inst, def);
    const superParse = inst._zod.parse;
    const _normalized = cached(() => normalizeDef(def));
    const memo2 = globalConfig.memoizer;
    const generateFastpass = (shape) => {
      const normalized = _normalized.value;
      const syms = normalized.symbolKeys;
      const doc = new Doc(["payload", "ctx"], { shape, inst, memo: memo2, syms });
      const parseStr = (k) => `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
      const prefixStr = (id, k) => `
          let ${id}_ab = false;
          for (let i = 0; i < ${id}.issues.length; i++) {
            const iss = ${id}.issues[i];
            iss.path = iss.path ? [${k}, ...iss.path] : [${k}];
            payload.issues.push(iss);
            if (iss.continue !== true) ${id}_ab = true;
          }
          if (${id}_ab && ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }`;
      doc.write(`const input = payload.value;`);
      const ids = /* @__PURE__ */ Object.create(null);
      let counter = 0;
      for (const key of normalized.allKeys) {
        ids[key] = `key_${counter++}`;
      }
      doc.write(memo2 ? `const newResult = memo.alloc(inst, payload, {}, ctx);` : `const newResult = {};`);
      for (const key of normalized.allKeys) {
        if (key === "__proto__")
          continue;
        const id = ids[key];
        const k = typeof key === "symbol" ? `syms[${syms.indexOf(key)}]` : esc(key);
        const isPresent = `${k} in input`;
        const schema = shape[key];
        const optin = schema?._zod?.optin;
        const isOptionalIn = optin !== void 0;
        const isOptionalOut = schema?._zod?.optout === "optional";
        doc.write(`const ${id} = ${parseStr(k)};`);
        if (isOptionalIn && isOptionalOut) {
          const assign = optin === "optional" ? `${id}_present` : `${id}.value !== undefined || ${id}_present`;
          doc.write(`
        const ${id}_present = ${isPresent};
        if (!${id}.issues.length || ${id}_present) {
          if (${id}.issues.length) {${prefixStr(id, k)}
          }

          if (${assign}) {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
        } else if (!isOptionalIn) {
          doc.write(`
        const ${id}_present = ${isPresent};
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
          if (ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }
        }

        if (${id}_present) {
          newResult[${k}] = ${id}.value;
        }

      `);
        } else {
          doc.write(`
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
      `);
          if (optin === "defaulted") {
            doc.write(`newResult[${k}] = ${id}.value;`);
          } else {
            doc.write(`
        if (${id}.value !== undefined || ${isPresent}) {
          newResult[${k}] = ${id}.value;
        }
      `);
          }
        }
      }
      doc.write(`payload.value = newResult;`);
      doc.write(`return payload;`);
      return doc.compile();
    };
    let fastpass;
    const isObject2 = isObject;
    const jit = !globalConfig.jitless;
    const allowsEval2 = allowsEval;
    const fastEnabled = jit && allowsEval2.value;
    const catchall = def.catchall;
    let value;
    inst._zod.parse = (payload, ctx) => {
      value ?? (value = _normalized.value);
      const input = payload.value;
      if (!isObject2(input)) {
        payload.issues.push({
          expected: "object",
          code: "invalid_type",
          input,
          inst
        });
        return payload;
      }
      if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
        if (!fastpass)
          fastpass = generateFastpass(def.shape);
        payload = fastpass(payload, ctx);
        if (!catchall)
          return payload;
        return handleCatchall([], input, payload, ctx, value, inst, ctx?.abortEarly === true);
      }
      return superParse(payload, ctx);
    };
  });
  function handleUnionResults(results, final, inst, ctx) {
    for (const result of results) {
      if (result.issues.length === 0) {
        final.value = result.value;
        return final;
      }
    }
    const nonaborted = results.filter((r) => !aborted(r));
    if (nonaborted.length === 1) {
      final.value = nonaborted[0].value;
      return nonaborted[0];
    }
    final.issues.push({
      code: "invalid_union",
      input: final.value,
      inst,
      errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
    });
    return final;
  }
  var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
    $ZodType.init(inst, def);
    defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0);
    defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
    defineLazyInternal(inst, "values", (zod) => {
      if (zod.def.options.every((o) => o._zod.values)) {
        return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
      }
      return void 0;
    });
    defineLazyInternal(inst, "pattern", (zod) => {
      if (zod.def.options.every((o) => o._zod.pattern)) {
        const patterns = zod.def.options.map((o) => o._zod.pattern);
        return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
      }
      return void 0;
    });
    const first = def.options.length === 1 ? def.options[0]._zod.run : null;
    inst._zod.parse = (payload, ctx) => {
      if (first) {
        return first(payload, ctx);
      }
      let async = false;
      const results = [];
      for (const option of def.options) {
        const result = option._zod.run({
          value: payload.value,
          issues: []
        }, ctx);
        if (result instanceof Promise) {
          results.push(result);
          async = true;
        } else {
          if (result.issues.length === 0)
            return result;
          results.push(result);
        }
      }
      if (!async)
        return handleUnionResults(results, payload, inst, ctx);
      return Promise.all(results).then((results2) => {
        return handleUnionResults(results2, payload, inst, ctx);
      });
    };
  });
  var $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.parse = (payload, ctx) => {
      const input = payload.value;
      const left = def.left._zod.run({ value: input, issues: [] }, ctx);
      const right = def.right._zod.run({ value: input, issues: [] }, ctx);
      const async = left instanceof Promise || right instanceof Promise;
      if (async) {
        return Promise.all([left, right]).then(([left2, right2]) => {
          return handleIntersectionResults(payload, left2, right2);
        });
      }
      return handleIntersectionResults(payload, left, right);
    };
  });
  function mergeValues(a, b) {
    if (a === b) {
      return { valid: true, data: a };
    }
    if (a instanceof Date && b instanceof Date && +a === +b) {
      return { valid: true, data: a };
    }
    if (isPlainObject(a) && isPlainObject(b)) {
      const bKeys = Object.keys(b);
      const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
      const newObj = { ...a, ...b };
      if (Object.prototype.hasOwnProperty.call(newObj, "__proto__"))
        delete newObj.__proto__;
      for (const key of sharedKeys) {
        if (key === "__proto__")
          continue;
        const sharedValue = mergeValues(a[key], b[key]);
        if (!sharedValue.valid) {
          return {
            valid: false,
            mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
          };
        }
        newObj[key] = sharedValue.data;
      }
      return { valid: true, data: newObj };
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) {
        return { valid: false, mergeErrorPath: [] };
      }
      const newArray = [];
      for (let index = 0; index < a.length; index++) {
        const itemA = a[index];
        const itemB = b[index];
        const sharedValue = mergeValues(itemA, itemB);
        if (!sharedValue.valid) {
          return {
            valid: false,
            mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
          };
        }
        newArray.push(sharedValue.data);
      }
      return { valid: true, data: newArray };
    }
    return { valid: false, mergeErrorPath: [] };
  }
  function handleIntersectionResults(result, left, right) {
    const unrecKeys = /* @__PURE__ */ new Map();
    let unrecIssue;
    const keyIssues = /* @__PURE__ */ new Map();
    const collect = (iss, side) => {
      let keys;
      if (iss.code === "unrecognized_keys" && !iss.path?.length) {
        unrecIssue ?? (unrecIssue = iss);
        keys = iss.keys;
      } else if (iss.code === "invalid_key" && iss.origin === "record" && iss.path?.length === 1) {
        const k = String(iss.path[0]);
        if (!keyIssues.has(k))
          keyIssues.set(k, iss);
        keys = [k];
      } else {
        return false;
      }
      for (const k of keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k)[side] = true;
      }
      return true;
    };
    for (const iss of left.issues) {
      if (!collect(iss, "l"))
        result.issues.push(iss);
    }
    for (const iss of right.issues) {
      if (!collect(iss, "r"))
        result.issues.push(iss);
    }
    const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
    if (bothKeys.length) {
      const aggregated = unrecIssue ? bothKeys.filter((k) => unrecIssue.keys.includes(k)) : [];
      if (aggregated.length)
        result.issues.push({ ...unrecIssue, keys: aggregated });
      for (const k of bothKeys) {
        if (!aggregated.includes(k) && keyIssues.has(k))
          result.issues.push(keyIssues.get(k));
      }
    }
    const merged = mergeValues(left.value, right.value);
    if (!merged.valid) {
      if (aborted(result))
        return result;
      throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
    }
    result.value = merged.data;
    return result;
  }
  var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
    $ZodType.init(inst, def);
    const values = getEnumValues(def.entries);
    const valuesSet = new Set(values);
    inst._zod.values = valuesSet;
    defineLazyInternal(inst, "pattern", (zod) => {
      const patternValues = getEnumValues(zod.def.entries).filter((k) => propertyKeyTypes.has(typeof k));
      return new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
    });
    inst._zod.parse = (payload, _ctx) => {
      const input = payload.value;
      if (valuesSet.has(input)) {
        return payload;
      }
      payload.issues.push({
        code: "invalid_value",
        values,
        input,
        inst
      });
      return payload;
    };
  });
  var $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.optin = "optional";
    globalConfig.memoizer?.guard(inst);
    inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward") {
        throw new $ZodEncodeError(inst.constructor.name);
      }
      const _out = def.transform(payload.value, payload);
      if (ctx.async) {
        const output = _out instanceof Promise ? _out : Promise.resolve(_out);
        return output.then((output2) => {
          payload.value = output2;
          return payload;
        });
      }
      if (_out instanceof Promise) {
        throw new $ZodAsyncError();
      }
      payload.value = _out;
      return payload;
    };
  });
  function handleOptionalResult(payload, result) {
    payload.value = result.issues.length ? void 0 : result.value;
    return payload;
  }
  var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
    $ZodType.init(inst, def);
    defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
    inst._zod.optout = "optional";
    defineLazyInternal(inst, "values", (zod) => {
      const values = zod.def.innerType._zod.values;
      return values ? /* @__PURE__ */ new Set([...values, void 0]) : void 0;
    });
    defineLazyInternal(inst, "pattern", (zod) => {
      const pattern = zod.def.innerType._zod.pattern;
      return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
    });
    inst._zod.parse = (payload, ctx) => {
      if (payload.value === void 0) {
        if (def.innerType._zod.optin !== "defaulted")
          return payload;
        const result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
        if (result instanceof Promise)
          return result.then((result2) => handleOptionalResult(payload, result2));
        return handleOptionalResult(payload, result);
      }
      return def.innerType._zod.run(payload, ctx);
    };
  });
  var $ZodExactOptional = /* @__PURE__ */ $constructor("$ZodExactOptional", (inst, def) => {
    $ZodOptional.init(inst, def);
    defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
    defineLazyInternal(inst, "pattern", (zod) => zod.def.innerType._zod.pattern);
    inst._zod.parse = (payload, ctx) => {
      return def.innerType._zod.run(payload, ctx);
    };
  });
  var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
    $ZodType.init(inst, def);
    defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
    defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
    defineLazyInternal(inst, "pattern", (zod) => {
      const pattern = zod.def.innerType._zod.pattern;
      return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
    });
    defineLazyInternal(inst, "values", (zod) => {
      return zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0;
    });
    inst._zod.parse = (payload, ctx) => {
      if (payload.value === null)
        return payload;
      return def.innerType._zod.run(payload, ctx);
    };
  });
  var $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.optin = "defaulted";
    defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
    inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward") {
        return def.innerType._zod.run(payload, ctx);
      }
      if (payload.value === void 0) {
        payload.value = def.defaultValue;
        return payload;
      }
      const result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise) {
        return result.then((result2) => handleDefaultResult(result2, def));
      }
      return handleDefaultResult(result, def);
    };
  });
  function handleDefaultResult(payload, def) {
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
    }
    return payload;
  }
  var $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
    $ZodType.init(inst, def);
    inst._zod.optin = "defaulted";
    defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
    inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward") {
        return def.innerType._zod.run(payload, ctx);
      }
      if (payload.value === void 0) {
        payload.value = def.defaultValue;
      }
      return def.innerType._zod.run(payload, ctx);
    };
  });
  var $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
    $ZodType.init(inst, def);
    defineLazyInternal(inst, "values", (zod) => {
      const v = zod.def.innerType._zod.values;
      return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
    });
    inst._zod.parse = (payload, ctx) => {
      const result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise) {
        return result.then((result2) => handleNonOptionalResult(result2, inst));
      }
      return handleNonOptionalResult(result, inst);
    };
  });
  function handleNonOptionalResult(payload, inst) {
    if (!payload.issues.length && payload.value === void 0) {
      payload.issues.push({
        code: "invalid_type",
        expected: "nonoptional",
        input: payload.value,
        inst
      });
    }
    return payload;
  }
  function handleCatchResult(payload, result, def, ctx) {
    if (!result.issues.length) {
      payload.value = result.value;
      if (result.memo)
        payload.memo = true;
      return payload;
    }
    payload.value = def.catchValue({
      ...result,
      value: payload.value,
      error: {
        issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
      },
      input: payload.value
    });
    return payload;
  }
  var $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
    $ZodType.init(inst, def);
    defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
    defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
    defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
    inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward") {
        return def.innerType._zod.run(payload, ctx);
      }
      const result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
      if (result instanceof Promise) {
        return result.then((result2) => handleCatchResult(payload, result2, def, ctx));
      }
      return handleCatchResult(payload, result, def, ctx);
    };
  });
  var $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
    $ZodType.init(inst, def);
    defineLazyInternal(inst, "values", (zod) => zod.def.in._zod.values);
    defineLazyInternal(inst, "optin", (zod) => zod.def.in._zod.optin);
    defineLazyInternal(inst, "optout", (zod) => zod.def.out._zod.optout);
    defineLazyInternal(inst, "propValues", (zod) => zod.def.in._zod.propValues);
    inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward") {
        const right = def.out._zod.run(payload, ctx);
        if (right instanceof Promise) {
          return right.then((right2) => handlePipeResult(right2, def.in, ctx));
        }
        return handlePipeResult(right, def.in, ctx);
      }
      const left = def.in._zod.run(payload, ctx);
      if (left instanceof Promise) {
        return left.then((left2) => handlePipeResult(left2, def.out, ctx));
      }
      return handlePipeResult(left, def.out, ctx);
    };
  });
  function handlePipeResult(left, next, ctx) {
    if (left.issues.some((iss) => iss.code !== "unrecognized_keys")) {
      left.aborted = true;
      return left;
    }
    return next._zod.run({ value: left.value, issues: left.issues }, ctx);
  }
  var $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
    $ZodType.init(inst, def);
    defineLazyInternal(inst, "propValues", (zod) => zod.def.innerType._zod.propValues);
    defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
    defineLazyInternal(inst, "optin", (zod) => zod.def.innerType?._zod?.optin);
    defineLazyInternal(inst, "optout", (zod) => zod.def.innerType?._zod?.optout);
    inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward") {
        return def.innerType._zod.run(payload, ctx);
      }
      const result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise) {
        return result.then(handleReadonlyResult);
      }
      return handleReadonlyResult(result);
    };
  });
  function handleReadonlyResult(payload) {
    if (!payload.memo)
      payload.value = Object.freeze(payload.value);
    return payload;
  }
  var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
    $ZodCheck.init(inst, def);
    $ZodType.init(inst, def);
    inst._zod.parse = (payload, _) => {
      return payload;
    };
    inst._zod.check = (payload) => {
      const input = payload.value;
      const r = def.fn(input);
      if (r instanceof Promise) {
        return r.then((r2) => handleRefineResult(r2, payload, input, inst));
      }
      handleRefineResult(r, payload, input, inst);
      return;
    };
  });
  function handleRefineResult(result, payload, input, inst) {
    if (!result) {
      const _iss = {
        code: "custom",
        input,
        inst,
        // incorporates params.error into issue reporting
        path: [...inst._zod.def.path ?? []],
        // incorporates params.error into issue reporting
        continue: !inst._zod.def.abort
        // params: inst._zod.def.params,
      };
      if (inst._zod.def.params)
        _iss.params = inst._zod.def.params;
      payload.issues.push(issue(_iss));
    }
  }

  // node_modules/zod/v4/core/memoizer.js
  var $ZodCyclicError = class extends Error {
    constructor() {
      super(`Cannot parse a reference cycle that closes through a transform`);
      this.name = "ZodCyclicError";
    }
  };
  var STATE = "~memo";
  var NO_ISSUES = [];
  function isRef(value) {
    return value !== null && typeof value === "object";
  }
  function cloneIssues(issues) {
    return issues.map((iss) => iss.path ? { ...iss, path: iss.path.slice() } : { ...iss });
  }
  var recursive = /* @__PURE__ */ new WeakMap();
  var NONE = 0;
  var ASSUMED = 1;
  var PROVEN = 2;
  function isRecursive(inst, stack, resolve) {
    const cached2 = recursive.get(inst);
    if (cached2 !== void 0)
      return cached2 ? PROVEN : NONE;
    if (stack.has(inst))
      return PROVEN;
    stack.add(inst);
    let result = NONE;
    const check = (child) => {
      if (result !== PROVEN && child?._zod) {
        const answer = isRecursive(child, stack, resolve);
        if (answer > result)
          result = answer;
      }
    };
    const shape = (sh, spread) => {
      let answer = NONE;
      for (const key of Reflect.ownKeys(sh)) {
        const desc = Object.getOwnPropertyDescriptor(sh, key);
        if (spread && !desc.enumerable)
          continue;
        const child = desc.get ? ASSUMED : desc.value?._zod ? isRecursive(desc.value, stack, resolve) : NONE;
        if (child > answer)
          answer = child;
      }
      return answer;
    };
    const merge2 = (answer) => {
      if (answer > result)
        result = answer;
    };
    const def = inst._zod.def;
    const kind = def.type;
    switch (kind) {
      case "object": {
        const raw = rawShape(def);
        merge2(raw ? shape(raw, true) : ASSUMED);
        check(def.catchall);
        break;
      }
      case "array":
        check(def.element);
        break;
      case "tuple":
        for (const el of def.items)
          check(el);
        check(def.rest);
        break;
      case "record":
      case "map":
        check(def.keyType);
        check(def.valueType);
        break;
      case "set":
        check(def.valueType);
        break;
      case "union":
        for (const el of def.options)
          check(el);
        break;
      case "intersection":
        check(def.left);
        check(def.right);
        break;
      case "optional":
      case "nullable":
      case "default":
      case "prefault":
      case "catch":
      case "readonly":
      case "nonoptional":
      case "promise":
      case "success":
        check(def.innerType);
        break;
      case "pipe":
        check(def.in);
        check(def.out);
        break;
      case "function":
        check(def.input);
        check(def.output);
        break;
      // `$ZodLazy` caches its inner on the def, so a resolved edge is followed exactly
      case "lazy": {
        const inner = def._cachedInner ?? (resolve ? inst._zod.innerType : void 0);
        merge2(inner ? isRecursive(inner, stack, false) : ASSUMED);
        break;
      }
      // a leaf by choice: `parts` are regex fragments, not data positions
      case "template_literal":
      // leaves
      case "string":
      case "number":
      case "int":
      case "boolean":
      case "bigint":
      case "symbol":
      case "undefined":
      case "null":
      case "void":
      case "never":
      case "any":
      case "unknown":
      case "date":
      case "nan":
      case "enum":
      case "literal":
      case "file":
      case "transform":
      case "custom":
        break;
      default: {
        kind;
        for (const key in def) {
          const desc = Object.getOwnPropertyDescriptor(def, key);
          if (!desc || desc.get)
            continue;
          const value = desc.value;
          if (!value || typeof value !== "object")
            continue;
          if (value._zod)
            check(value);
          else if (Array.isArray(value))
            for (const el of value)
              check(el);
        }
      }
    }
    stack.delete(inst);
    return settle(inst, result);
  }
  function settle(inst, answer) {
    if (answer !== ASSUMED)
      recursive.set(inst, answer === PROVEN);
    return answer;
  }
  function bucketFor(state, inst) {
    let bucket = state.buckets.get(inst);
    if (!bucket) {
      bucket = /* @__PURE__ */ new WeakMap();
      state.buckets.set(inst, bucket);
    }
    return bucket;
  }
  var handoff;
  var open = [];
  var memo = {
    alloc(_inst, payload, empty) {
      const bucket = handoff;
      if (!bucket)
        return empty;
      handoff = void 0;
      const entry = { value: empty, issues: null };
      bucket.set(payload.value, entry);
      open.push(entry);
      return empty;
    },
    guard(inst) {
      var _a3;
      (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
      inst._zod.deferred.push(() => {
        const base = inst._zod.parse;
        const wrapped = (payload, ctx) => {
          if (ctx.direction !== "backward" && isBackEdge(ctx, payload.value))
            throw new $ZodCyclicError();
          return base(payload, ctx);
        };
        inst._zod.parse = wrapped;
        if (inst._zod.run === base)
          inst._zod.run = wrapped;
      });
    },
    attach(inst) {
      var _a3;
      let isRecursiveInst;
      let rechecked = false;
      let lastCtx;
      let lastBucket;
      (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
      inst._zod.deferred.push(() => {
        const base = inst._zod.parse;
        const wrapped = (payload, ctx) => {
          if (isRecursiveInst === void 0) {
            const walked = isRecursive(inst, /* @__PURE__ */ new Set(), false);
            if (walked === NONE) {
              inst._zod.parse = base;
              if (inst._zod.run === wrapped)
                inst._zod.run = base;
              return base(payload, ctx);
            }
            if (walked === PROVEN || rechecked)
              isRecursiveInst = true;
            else
              rechecked = true;
          }
          const input = payload.value;
          if (!isRef(input))
            return base(payload, ctx);
          let state = ctx[STATE];
          if (!state) {
            state = { buckets: /* @__PURE__ */ new WeakMap(), backEdges: void 0 };
            ctx[STATE] = state;
          }
          let bucket;
          if (lastCtx === ctx) {
            bucket = lastBucket;
          } else {
            bucket = bucketFor(state, inst);
            lastCtx = ctx;
            lastBucket = bucket;
          }
          const hit = bucket.get(input);
          if (hit) {
            payload.value = hit.value;
            if (hit.issues) {
              if (hit.issues.length)
                payload.issues.push(...cloneIssues(hit.issues));
            } else {
              payload.memo = true;
              state.backEdges ?? (state.backEdges = /* @__PURE__ */ new WeakSet());
              state.backEdges.add(hit.value);
            }
            return payload;
          }
          handoff = bucket;
          const depth = open.length;
          const result = base(payload, ctx);
          handoff = void 0;
          const entry = open.length > depth ? open.pop() : void 0;
          if (result instanceof Promise) {
            return result.then((r) => {
              if (entry)
                entry.issues = r.issues.length ? cloneIssues(r.issues) : NO_ISSUES;
              return r;
            });
          }
          if (entry)
            entry.issues = result.issues.length ? cloneIssues(result.issues) : NO_ISSUES;
          return result;
        };
        inst._zod.parse = wrapped;
        if (inst._zod.run === base)
          inst._zod.run = wrapped;
      });
    }
  };
  function memoizer() {
    return memo;
  }
  function isBackEdge(ctx, value) {
    const backEdges = ctx[STATE]?.backEdges;
    return backEdges !== void 0 && isRef(value) && backEdges.has(value);
  }

  // node_modules/zod/v4/locales/en.js
  var error = () => {
    const Sizable = {
      string: { unit: "characters", verb: "to have" },
      file: { unit: "bytes", verb: "to have" },
      array: { unit: "items", verb: "to have" },
      set: { unit: "items", verb: "to have" },
      map: { unit: "entries", verb: "to have" }
    };
    function getSizing(origin) {
      return Sizable[origin] ?? null;
    }
    const FormatDictionary = {
      regex: "input",
      email: "email address",
      url: "URL",
      emoji: "emoji",
      uuid: "UUID",
      uuidv4: "UUIDv4",
      uuidv6: "UUIDv6",
      nanoid: "nanoid",
      guid: "GUID",
      cuid: "cuid",
      cuid2: "cuid2",
      ulid: "ULID",
      xid: "XID",
      ksuid: "KSUID",
      datetime: "ISO datetime",
      date: "ISO date",
      time: "ISO time",
      duration: "ISO duration",
      ipv4: "IPv4 address",
      ipv6: "IPv6 address",
      mac: "MAC address",
      cidrv4: "IPv4 range",
      cidrv6: "IPv6 range",
      base64: "base64-encoded string",
      base64url: "base64url-encoded string",
      json_string: "JSON string",
      e164: "E.164 number",
      currency_code: "currency code",
      credit_card: "credit card number",
      iban: "IBAN",
      jwt: "JWT",
      template_literal: "input"
    };
    const TypeDictionary = {
      // Compatibility: "nan" -> "NaN" for display
      nan: "NaN"
      // All other type names omitted - they fall back to raw values via ?? operator
    };
    function getTypeName(type, input) {
      if (type === "number" && typeof input === "number" && !Number.isFinite(input)) {
        return String(input);
      }
      return TypeDictionary[type] ?? type;
    }
    return (issue2) => {
      switch (issue2.code) {
        case "invalid_type": {
          const expected = getTypeName(issue2.expected);
          const receivedType = parsedType(issue2.input);
          const received = getTypeName(receivedType, issue2.input);
          return `Invalid input: expected ${expected}, received ${received}`;
        }
        case "invalid_value":
          if (issue2.values.length === 1)
            return `Invalid input: expected ${stringifyPrimitive(issue2.values[0])}`;
          return `Invalid option: expected one of ${joinValues(issue2.values, "|")}`;
        case "too_big": {
          const adj = issue2.exact ? "exactly " : issue2.inclusive ? "<=" : "<";
          const sizing = getSizing(issue2.origin);
          if (sizing)
            return `Too big: expected ${issue2.origin ?? "value"} to have ${adj}${issue2.maximum.toString()} ${sizing.unit ?? "elements"}`;
          return `Too big: expected ${issue2.origin ?? "value"} to be ${adj}${issue2.maximum.toString()}`;
        }
        case "too_small": {
          const adj = issue2.exact ? "exactly " : issue2.inclusive ? ">=" : ">";
          const sizing = getSizing(issue2.origin);
          if (sizing) {
            return `Too small: expected ${issue2.origin} to have ${adj}${issue2.minimum.toString()} ${sizing.unit}`;
          }
          return `Too small: expected ${issue2.origin} to be ${adj}${issue2.minimum.toString()}`;
        }
        case "invalid_format": {
          const _issue = issue2;
          if (_issue.format === "starts_with") {
            return `Invalid string: must start with "${_issue.prefix}"`;
          }
          if (_issue.format === "ends_with")
            return `Invalid string: must end with "${_issue.suffix}"`;
          if (_issue.format === "includes")
            return `Invalid string: must include "${_issue.includes}"`;
          if (_issue.format === "regex")
            return `Invalid string: must match pattern ${_issue.pattern}`;
          return `Invalid ${FormatDictionary[_issue.format] ?? issue2.format}`;
        }
        case "not_multiple_of":
          return `Invalid number: must be a multiple of ${issue2.divisor}`;
        case "unrecognized_keys":
          return `Unrecognized key${issue2.keys.length > 1 ? "s" : ""}: ${joinValues(issue2.keys, ", ")}`;
        case "invalid_key":
          return `Invalid key in ${issue2.origin}`;
        case "invalid_union":
          if (issue2.options && Array.isArray(issue2.options) && issue2.options.length > 0) {
            const opts = issue2.options.map((o) => `'${o}'`).join(" | ");
            return `Invalid discriminator value. Expected ${opts}`;
          }
          if (issue2.inclusive === false) {
            return "Invalid input: more than one option matched";
          }
          return "Invalid input";
        case "invalid_element":
          return `Invalid value in ${issue2.origin}`;
        default:
          return `Invalid input`;
      }
    };
  };
  function en_default() {
    return {
      localeError: error()
    };
  }

  // node_modules/zod/v4/core/registries.js
  var _a2;
  var $ZodRegistry = class {
    constructor() {
      this._map = /* @__PURE__ */ new WeakMap();
      this._idmap = /* @__PURE__ */ new Map();
    }
    add(schema, ..._meta) {
      const meta2 = _meta[0];
      this._map.set(schema, meta2);
      if (meta2 && typeof meta2 === "object" && "id" in meta2) {
        this._idmap.set(meta2.id, schema);
      }
      return this;
    }
    clear() {
      this._map = /* @__PURE__ */ new WeakMap();
      this._idmap = /* @__PURE__ */ new Map();
      return this;
    }
    remove(schema) {
      const meta2 = this._map.get(schema);
      if (meta2 && typeof meta2 === "object" && "id" in meta2) {
        this._idmap.delete(meta2.id);
      }
      this._map.delete(schema);
      return this;
    }
    get(schema) {
      const p = schema._zod.parent;
      if (p) {
        const pm = { ...this.get(p) ?? {} };
        delete pm.id;
        const f = { ...pm, ...this._map.get(schema) };
        return Object.keys(f).length ? f : void 0;
      }
      return this._map.get(schema);
    }
    has(schema) {
      return this._map.has(schema);
    }
  };
  function registry() {
    return new $ZodRegistry();
  }
  (_a2 = globalThis).__zod_globalRegistry ?? (_a2.__zod_globalRegistry = registry());
  var globalRegistry = globalThis.__zod_globalRegistry;

  // node_modules/zod/v4/core/api.js
  function snapshotChecks(def) {
    if (def.checks)
      def.checks = [...def.checks];
    return def;
  }
  // @__NO_SIDE_EFFECTS__
  function _string(Class2, params) {
    return new Class2(snapshotChecks({ type: "string", ...normalizeParams(params) }));
  }
  // @__NO_SIDE_EFFECTS__
  function _email(Class2, params) {
    return new Class2({
      type: "string",
      format: "email",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _guid(Class2, params) {
    return new Class2({
      type: "string",
      format: "guid",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _uuid(Class2, params) {
    return new Class2({
      type: "string",
      format: "uuid",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _uuidv4(Class2, params) {
    return new Class2({
      type: "string",
      format: "uuid",
      check: "string_format",
      abort: false,
      version: "v4",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _uuidv6(Class2, params) {
    return new Class2({
      type: "string",
      format: "uuid",
      check: "string_format",
      abort: false,
      version: "v6",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _uuidv7(Class2, params) {
    return new Class2({
      type: "string",
      format: "uuid",
      check: "string_format",
      abort: false,
      version: "v7",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _url(Class2, params) {
    return new Class2({
      type: "string",
      format: "url",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _emoji2(Class2, params) {
    return new Class2({
      type: "string",
      format: "emoji",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _nanoid(Class2, params) {
    return new Class2({
      type: "string",
      format: "nanoid",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _cuid(Class2, params) {
    return new Class2({
      type: "string",
      format: "cuid",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _cuid2(Class2, params) {
    return new Class2({
      type: "string",
      format: "cuid2",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _ulid(Class2, params) {
    return new Class2({
      type: "string",
      format: "ulid",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _xid(Class2, params) {
    return new Class2({
      type: "string",
      format: "xid",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _ksuid(Class2, params) {
    return new Class2({
      type: "string",
      format: "ksuid",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _ipv4(Class2, params) {
    return new Class2({
      type: "string",
      format: "ipv4",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _ipv6(Class2, params) {
    return new Class2({
      type: "string",
      format: "ipv6",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _cidrv4(Class2, params) {
    return new Class2({
      type: "string",
      format: "cidrv4",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _cidrv6(Class2, params) {
    return new Class2({
      type: "string",
      format: "cidrv6",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _base64(Class2, params) {
    return new Class2({
      type: "string",
      format: "base64",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _base64url(Class2, params) {
    return new Class2({
      type: "string",
      format: "base64url",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _e164(Class2, params) {
    return new Class2({
      type: "string",
      format: "e164",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _jwt(Class2, params) {
    return new Class2({
      type: "string",
      format: "jwt",
      check: "string_format",
      abort: false,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _isoDateTime(Class2, params) {
    return new Class2({
      type: "string",
      format: "datetime",
      check: "string_format",
      offset: false,
      local: false,
      precision: null,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _isoDate(Class2, params) {
    return new Class2({
      type: "string",
      format: "date",
      check: "string_format",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _isoTime(Class2, params) {
    return new Class2({
      type: "string",
      format: "time",
      check: "string_format",
      precision: null,
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _isoDuration(Class2, params) {
    return new Class2({
      type: "string",
      format: "duration",
      check: "string_format",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _number(Class2, params) {
    return new Class2(snapshotChecks({ type: "number", checks: [], ...normalizeParams(params) }));
  }
  // @__NO_SIDE_EFFECTS__
  function _int(Class2, params) {
    return new Class2({
      type: "number",
      check: "number_format",
      abort: false,
      format: "safeint",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _boolean(Class2, params) {
    return new Class2({
      type: "boolean",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _unknown(Class2) {
    return new Class2({
      type: "unknown"
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _never(Class2, params) {
    return new Class2({
      type: "never",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _lt(value, params) {
    return new $ZodCheckLessThan({
      check: "less_than",
      ...normalizeParams(params),
      value,
      inclusive: false
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _lte(value, params) {
    return new $ZodCheckLessThan({
      check: "less_than",
      ...normalizeParams(params),
      value,
      inclusive: true
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _gt(value, params) {
    return new $ZodCheckGreaterThan({
      check: "greater_than",
      ...normalizeParams(params),
      value,
      inclusive: false
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _gte(value, params) {
    return new $ZodCheckGreaterThan({
      check: "greater_than",
      ...normalizeParams(params),
      value,
      inclusive: true
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _multipleOf(value, params) {
    return new $ZodCheckMultipleOf({
      check: "multiple_of",
      ...normalizeParams(params),
      value
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _maxLength(maximum, params) {
    const ch = new $ZodCheckMaxLength({
      check: "max_length",
      ...normalizeParams(params),
      maximum
    });
    return ch;
  }
  // @__NO_SIDE_EFFECTS__
  function _minLength(minimum, params) {
    return new $ZodCheckMinLength({
      check: "min_length",
      ...normalizeParams(params),
      minimum
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _length(length, params) {
    return new $ZodCheckLengthEquals({
      check: "length_equals",
      ...normalizeParams(params),
      length
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _regex(pattern, params) {
    return new $ZodCheckRegex({
      check: "string_format",
      format: "regex",
      ...normalizeParams(params),
      pattern
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _lowercase(params) {
    return new $ZodCheckLowerCase({
      check: "string_format",
      format: "lowercase",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _uppercase(params) {
    return new $ZodCheckUpperCase({
      check: "string_format",
      format: "uppercase",
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _includes(includes, params) {
    return new $ZodCheckIncludes({
      check: "string_format",
      format: "includes",
      ...normalizeParams(params),
      includes
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _startsWith(prefix, params) {
    return new $ZodCheckStartsWith({
      check: "string_format",
      format: "starts_with",
      ...normalizeParams(params),
      prefix
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _endsWith(suffix, params) {
    return new $ZodCheckEndsWith({
      check: "string_format",
      format: "ends_with",
      ...normalizeParams(params),
      suffix
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _overwrite(tx) {
    return new $ZodCheckOverwrite({
      check: "overwrite",
      tx
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _normalize(form) {
    return /* @__PURE__ */ _overwrite((input) => input.normalize(form));
  }
  // @__NO_SIDE_EFFECTS__
  function _trim() {
    return /* @__PURE__ */ _overwrite((input) => input.trim());
  }
  // @__NO_SIDE_EFFECTS__
  function _toLowerCase() {
    return /* @__PURE__ */ _overwrite((input) => input.toLowerCase());
  }
  // @__NO_SIDE_EFFECTS__
  function _toUpperCase() {
    return /* @__PURE__ */ _overwrite((input) => input.toUpperCase());
  }
  // @__NO_SIDE_EFFECTS__
  function _slugify() {
    return /* @__PURE__ */ _overwrite((input) => slugify(input));
  }
  // @__NO_SIDE_EFFECTS__
  function _array(Class2, element, params) {
    return new Class2({
      type: "array",
      element,
      // get element() {
      //   return element;
      // },
      ...normalizeParams(params)
    });
  }
  // @__NO_SIDE_EFFECTS__
  function _refine(Class2, fn, _params) {
    const schema = new Class2({
      type: "custom",
      check: "custom",
      fn,
      ...normalizeParams(_params)
    });
    return schema;
  }
  // @__NO_SIDE_EFFECTS__
  function _superRefine(fn, params) {
    const ch = /* @__PURE__ */ _check((payload) => {
      payload.addIssue = (issue2) => {
        if (typeof issue2 === "string") {
          payload.issues.push(issue(issue2, payload.value, ch._zod.def));
        } else {
          const _issue = issue2;
          if (_issue.fatal)
            _issue.continue = false;
          _issue.code ?? (_issue.code = "custom");
          if (!("input" in _issue))
            _issue.input = payload.value;
          _issue.inst ?? (_issue.inst = ch);
          _issue.continue ?? (_issue.continue = !ch._zod.def.abort);
          payload.issues.push(issue(_issue));
        }
      };
      return fn(payload.value, payload);
    }, params);
    return ch;
  }
  // @__NO_SIDE_EFFECTS__
  function _check(fn, params) {
    const ch = new $ZodCheck({
      check: "custom",
      ...normalizeParams(params)
    });
    ch._zod.check = fn;
    return ch;
  }

  // node_modules/zod/v4/core/to-json-schema.js
  function assignProps(target, ...sources) {
    for (const source of sources) {
      for (const key of Reflect.ownKeys(source)) {
        if (Object.prototype.propertyIsEnumerable.call(source, key)) {
          assignProp(target, key, source[key]);
        }
      }
    }
    return target;
  }
  function initializeContext(params) {
    let target = params?.target ?? "draft-2020-12";
    if (target === "draft-4")
      target = "draft-04";
    if (target === "draft-7")
      target = "draft-07";
    return {
      processors: params.processors ?? {},
      metadataRegistry: params?.metadata ?? globalRegistry,
      target,
      unrepresentable: params?.unrepresentable ?? "throw",
      override: params?.override ?? (() => {
      }),
      io: params?.io ?? "output",
      counter: 0,
      seen: /* @__PURE__ */ new Map(),
      sharedDefsExtractedFor: void 0,
      sharedEmitDoneFor: void 0,
      cycles: params?.cycles ?? "ref",
      reused: params?.reused ?? "inline",
      intersections: [],
      deferred: [],
      external: params?.external ?? void 0
    };
  }
  function handleUnrepresentable(schema, ctx, json, params, message) {
    const result = typeof ctx.unrepresentable === "function" ? ctx.unrepresentable({ zodSchema: schema, path: params.path, message }) : ctx.unrepresentable;
    if (result === "any")
      return false;
    if (result === void 0 || result === "throw")
      throw new Error(message);
    Object.assign(json, result);
    return true;
  }
  function processSchema(schema, ctx, _params = { path: [], schemaPath: [] }) {
    var _a3;
    const def = schema._zod.def;
    const seen = ctx.seen.get(schema);
    if (seen) {
      seen.count++;
      const isCycle = _params.schemaPath.includes(schema);
      if (isCycle) {
        seen.cycle = _params.path;
      }
      return seen.schema;
    }
    const result = { schema: {}, count: 1, cycle: void 0, path: _params.path };
    ctx.seen.set(schema, result);
    ctx.sharedDefsExtractedFor = void 0;
    ctx.sharedEmitDoneFor = void 0;
    const overrideSchema = schema._zod.toJSONSchema?.();
    if (overrideSchema) {
      result.schema = overrideSchema;
    } else {
      const params = {
        ..._params,
        schemaPath: [..._params.schemaPath, schema],
        path: _params.path
      };
      if (schema._zod.processJSONSchema) {
        schema._zod.processJSONSchema(ctx, result.schema, params);
      } else {
        const _json = result.schema;
        const processor = ctx.processors[def.type];
        if (!processor) {
          throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
        }
        processor(schema, ctx, _json, params);
      }
      const parent = schema._zod.parent;
      if (parent) {
        if (!result.ref)
          result.ref = parent;
        processSchema(parent, ctx, params);
        ctx.seen.get(parent).isParent = true;
      }
    }
    const meta2 = ctx.metadataRegistry.get(schema);
    if (meta2)
      assignProps(result.schema, meta2);
    if (ctx.io === "input" && isTransforming(schema)) {
      delete result.schema.examples;
      delete result.schema.default;
    }
    if (ctx.io === "input" && "_prefault" in result.schema)
      (_a3 = result.schema).default ?? (_a3.default = result.schema._prefault);
    delete result.schema._prefault;
    const _result = ctx.seen.get(schema);
    return _result.schema;
  }
  function encodeJSONPointerSegment(segment) {
    return segment.replace(/~/g, "~0").replace(/\//g, "~1");
  }
  function extractDefs(ctx, schema) {
    const root2 = ctx.seen.get(schema);
    if (!root2)
      throw new Error("Unprocessed schema. This is a bug in Zod.");
    if (ctx.external && ctx.sharedDefsExtractedFor === ctx.external)
      return;
    const idToSchema = /* @__PURE__ */ new Map();
    for (const entry of ctx.seen.entries()) {
      const id = ctx.metadataRegistry.get(entry[0])?.id;
      if (id) {
        const existing = idToSchema.get(id);
        if (existing && existing !== entry[0]) {
          throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
        }
        idToSchema.set(id, entry[0]);
      }
    }
    const makeURI = (entry) => {
      const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
      if (ctx.external) {
        const externalId = ctx.external.registry.get(entry[0])?.id;
        const uriGenerator = ctx.external.uri ?? ((id2) => id2);
        if (externalId) {
          return { ref: uriGenerator(externalId) };
        }
        const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
        entry[1].defId = id;
        return { defId: id, ref: `${uriGenerator("__shared")}#/${defsSegment}/${encodeJSONPointerSegment(id)}` };
      }
      const uriPrefix = `#`;
      const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
      if (entry[1] === root2 && !entry[1].schema.id) {
        return { ref: uriPrefix };
      }
      const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
      return { defId, ref: defUriPrefix + encodeJSONPointerSegment(defId) };
    };
    const extractToDef = (entry) => {
      if (entry[1].schema.$ref) {
        return;
      }
      const seen = entry[1];
      const { ref, defId } = makeURI(entry);
      seen.def = { ...seen.schema };
      if (defId)
        seen.defId = defId;
      const schema2 = seen.schema;
      for (const key in schema2) {
        delete schema2[key];
      }
      schema2.$ref = ref;
    };
    if (ctx.cycles === "throw") {
      for (const entry of ctx.seen.entries()) {
        const seen = entry[1];
        if (seen.cycle) {
          throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
        }
      }
    }
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (schema === entry[0]) {
        extractToDef(entry);
        continue;
      }
      if (ctx.external) {
        const ext = ctx.external.registry.get(entry[0])?.id;
        if (schema !== entry[0] && ext) {
          extractToDef(entry);
          continue;
        }
      }
      const id = ctx.metadataRegistry.get(entry[0])?.id;
      if (id) {
        extractToDef(entry);
        continue;
      }
      if (seen.cycle) {
        extractToDef(entry);
        continue;
      }
      if (seen.count > 1) {
        if (ctx.reused === "ref") {
          extractToDef(entry);
        }
      }
    }
    if (ctx.external)
      ctx.sharedDefsExtractedFor = ctx.external;
  }
  function compactTypeUnion(schema) {
    const options = schema.anyOf;
    if (!Array.isArray(options) || options.length === 0 || schema.type !== void 0)
      return;
    const types = [];
    for (const option of options) {
      if (!option || typeof option !== "object")
        return;
      compactTypeUnion(option);
      const keys = Object.keys(option);
      if (keys.length !== 1 || keys[0] !== "type")
        return;
      const type = option.type;
      for (const member of Array.isArray(type) ? type : [type]) {
        if (typeof member !== "string")
          return;
        if (!types.includes(member))
          types.push(member);
      }
    }
    delete schema.anyOf;
    schema.type = types.length === 1 ? types[0] : types;
  }
  var FOLDABLE_KEYS = /* @__PURE__ */ new Set(["type", "properties", "required", "additionalProperties"]);
  var UNION_KEYS = ["oneOf", "anyOf"];
  function undeclaredConstraint(member) {
    const extra = member.additionalProperties;
    if (extra === void 0 || extra === false || typeof extra !== "object" || extra === null)
      return null;
    return Object.keys(extra).length ? extra : null;
  }
  function foldObjects(members2) {
    const objects = [];
    for (const member of members2) {
      if (typeof member !== "object" || member.type !== "object")
        return null;
      for (const key in member) {
        if (!FOLDABLE_KEYS.has(key))
          return null;
      }
      objects.push(member);
    }
    const properties = {};
    const required2 = /* @__PURE__ */ new Set();
    for (const object2 of objects) {
      for (const key in object2.properties) {
        if (Object.prototype.hasOwnProperty.call(properties, key))
          continue;
        const parts = [];
        for (const other of objects) {
          const part = other.properties?.[key] ?? undeclaredConstraint(other);
          if (part === null || part === void 0)
            continue;
          if (!parts.some((seen) => JSON.stringify(seen) === JSON.stringify(part)))
            parts.push(part);
        }
        const merged = parts.length === 1 ? parts[0] : foldObjects(parts) ?? { allOf: parts };
        assignProp(properties, key, merged);
      }
      for (const key of object2.required ?? [])
        required2.add(key);
    }
    const folded = { type: "object", properties };
    if (required2.size)
      folded.required = [...required2];
    if (objects.every((object2) => object2.additionalProperties === false)) {
      folded.additionalProperties = false;
    } else {
      const constraints = [];
      for (const object2 of objects) {
        const constraint = undeclaredConstraint(object2);
        if (constraint && !constraints.some((seen) => JSON.stringify(seen) === JSON.stringify(constraint)))
          constraints.push(constraint);
      }
      if (constraints.length === 1)
        folded.additionalProperties = constraints[0];
      else if (constraints.length > 1)
        folded.additionalProperties = { allOf: constraints };
    }
    return folded;
  }
  function foldIntersection(json) {
    const allOf = json.allOf;
    if (!Array.isArray(allOf) || allOf.length < 2)
      return;
    for (const key of FOLDABLE_KEYS)
      if (key in json)
        return;
    const unions = allOf.filter((m) => UNION_KEYS.some((k) => Array.isArray(m[k])));
    let folded = null;
    if (!unions.length) {
      folded = foldObjects(allOf);
    } else {
      const union2 = unions[0];
      const keyword = UNION_KEYS.find((k) => Array.isArray(union2[k]));
      if (Object.keys(union2).length !== 1)
        return;
      const rest = allOf.filter((m) => m !== union2);
      const branches = union2[keyword].map((branch) => foldObjects([...rest, branch]));
      if (branches.some((b) => !b))
        return;
      folded = { [keyword]: branches };
    }
    if (!folded)
      return;
    delete json.allOf;
    assignProps(json, folded);
  }
  function finalize(ctx, schema) {
    const root2 = ctx.seen.get(schema);
    if (!root2)
      throw new Error("Unprocessed schema. This is a bug in Zod.");
    const flattenRef = (zodSchema) => {
      const seen = ctx.seen.get(zodSchema);
      if (seen.ref === null)
        return;
      const schema2 = seen.def ?? seen.schema;
      const _cached = { ...schema2 };
      const ref = seen.ref;
      seen.ref = null;
      if (ref) {
        flattenRef(ref);
        const refSeen = ctx.seen.get(ref);
        const refSchema = refSeen.schema;
        if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
          schema2.allOf = schema2.allOf ?? [];
          schema2.allOf.push(refSchema);
        } else {
          assignProps(schema2, refSchema);
        }
        assignProps(schema2, _cached);
        const isParentRef = zodSchema._zod.parent === ref;
        if (isParentRef) {
          for (const key in schema2) {
            if (key === "$ref" || key === "allOf")
              continue;
            if (!(key in _cached)) {
              delete schema2[key];
            }
          }
        }
        if (refSchema.$ref && refSeen.def) {
          for (const key in schema2) {
            if (key === "$ref" || key === "allOf")
              continue;
            if (key in refSeen.def && JSON.stringify(schema2[key]) === JSON.stringify(refSeen.def[key])) {
              delete schema2[key];
            }
          }
        }
      }
      const parent = zodSchema._zod.parent;
      if (parent && parent !== ref) {
        flattenRef(parent);
        const parentSeen = ctx.seen.get(parent);
        if (parentSeen?.schema.$ref) {
          schema2.$ref = parentSeen.schema.$ref;
          if (parentSeen.def) {
            for (const key in schema2) {
              if (key === "$ref" || key === "allOf")
                continue;
              if (key in parentSeen.def && JSON.stringify(schema2[key]) === JSON.stringify(parentSeen.def[key])) {
                delete schema2[key];
              }
            }
          }
        }
      }
      ctx.override({
        zodSchema,
        jsonSchema: schema2,
        path: seen.path ?? []
      });
    };
    if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
      for (const entry of [...ctx.seen.entries()].reverse()) {
        flattenRef(entry[0]);
      }
      if (ctx.target !== "openapi-3.0") {
        for (const entry of ctx.seen.entries()) {
          compactTypeUnion(entry[1].def ?? entry[1].schema);
        }
      }
      for (const rewrite of ctx.deferred)
        rewrite();
      if (ctx.intersections.length) {
        const carriers = /* @__PURE__ */ new Map();
        for (const seen of ctx.seen.values()) {
          for (const json of [seen.schema, seen.def]) {
            const allOf = json?.allOf;
            if (!Array.isArray(allOf))
              continue;
            const existing = carriers.get(allOf);
            if (existing)
              existing.push(json);
            else
              carriers.set(allOf, [json]);
          }
        }
        for (const allOf of ctx.intersections) {
          for (const json of carriers.get(allOf) ?? [])
            foldIntersection(json);
        }
      }
    }
    const result = {};
    if (ctx.target === "draft-2020-12") {
      result.$schema = "https://json-schema.org/draft/2020-12/schema";
    } else if (ctx.target === "draft-07") {
      result.$schema = "http://json-schema.org/draft-07/schema#";
    } else if (ctx.target === "draft-04") {
      result.$schema = "http://json-schema.org/draft-04/schema#";
    } else if (ctx.target === "openapi-3.0") {
    } else {
    }
    if (ctx.external?.uri) {
      const id = ctx.external.registry.get(schema)?.id;
      if (!id)
        throw new Error("Schema is missing an `id` property");
      result.$id = ctx.external.uri(id);
    }
    assignProps(result, root2.defId ? root2.schema : root2.def ?? root2.schema);
    const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
    if (rootMetaId !== void 0 && result.id === rootMetaId)
      delete result.id;
    const defs = ctx.external?.defs ?? {};
    if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
      for (const entry of ctx.seen.entries()) {
        const seen = entry[1];
        if (seen.def && seen.defId) {
          if (seen.def.id === seen.defId)
            delete seen.def.id;
          assignProp(defs, seen.defId, seen.def);
        }
      }
    }
    if (ctx.external)
      ctx.sharedEmitDoneFor = ctx.external;
    if (ctx.external) {
    } else {
      if (Object.keys(defs).length > 0) {
        if (ctx.target === "draft-2020-12") {
          result.$defs = defs;
        } else {
          result.definitions = defs;
        }
      }
    }
    try {
      const finalized = JSON.parse(JSON.stringify(result));
      Object.defineProperty(finalized, "~standard", {
        value: {
          ...schema["~standard"],
          jsonSchema: {
            input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
            output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
          }
        },
        enumerable: false,
        writable: false
      });
      return finalized;
    } catch (_err) {
      throw new Error("Error converting schema to JSON.");
    }
  }
  function isTransforming(_schema, _ctx) {
    const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
    if (ctx.seen.has(_schema))
      return false;
    ctx.seen.add(_schema);
    const def = _schema._zod.def;
    if (def.type === "transform")
      return true;
    if (def.type === "array")
      return isTransforming(def.element, ctx);
    if (def.type === "set")
      return isTransforming(def.valueType, ctx);
    if (def.type === "lazy")
      return isTransforming(def.getter(), ctx);
    if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault" || def.type === "catch") {
      return isTransforming(def.innerType, ctx);
    }
    if (def.type === "intersection") {
      return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
    }
    if (def.type === "record" || def.type === "map") {
      return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
    }
    if (def.type === "pipe") {
      if (_schema._zod.traits.has("$ZodCodec"))
        return true;
      return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
    }
    if (def.type === "object") {
      for (const key in def.shape) {
        if (isTransforming(def.shape[key], ctx))
          return true;
      }
      return false;
    }
    if (def.type === "union") {
      for (const option of def.options) {
        if (isTransforming(option, ctx))
          return true;
      }
      return false;
    }
    if (def.type === "tuple") {
      for (const item of def.items) {
        if (isTransforming(item, ctx))
          return true;
      }
      if (def.rest && isTransforming(def.rest, ctx))
        return true;
      return false;
    }
    return false;
  }
  var createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
    const ctx = initializeContext({ ...params, processors });
    processSchema(schema, ctx);
    extractDefs(ctx, schema);
    return finalize(ctx, schema);
  };
  var createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
    const { libraryOptions, target } = params ?? {};
    const ctx = initializeContext({ ...libraryOptions ?? {}, target, io, processors });
    processSchema(schema, ctx);
    extractDefs(ctx, schema);
    return finalize(ctx, schema);
  };

  // node_modules/zod/v4/core/json-schema-processors.js
  var narrowMin = (agg, key, value) => {
    if (agg[key] === void 0 || value > agg[key])
      agg[key] = value;
  };
  var narrowMax = (agg, key, value) => {
    if (agg[key] === void 0 || value < agg[key])
      agg[key] = value;
  };
  var narrowBoth = (agg, value) => {
    narrowMin(agg, "minimum", value);
    narrowMax(agg, "maximum", value);
  };
  var addDivisor = (agg, value) => {
    agg.multipleOf ?? (agg.multipleOf = []);
    if (!agg.multipleOf.includes(value))
      agg.multipleOf.push(value);
  };
  var addPattern = (agg, pattern) => {
    agg.patterns ?? (agg.patterns = /* @__PURE__ */ new Set());
    agg.patterns.add(pattern);
  };
  var intersectMime = (agg, mime) => {
    agg.mime = agg.mime ? agg.mime.filter((m) => mime.includes(m)) : [...mime];
  };
  var setFormat = (agg, format) => {
    agg.format = format;
    if (format.includes("int"))
      agg.isInt = true;
  };
  var minContributor = (agg, def) => narrowMin(agg, "minimum", def.minimum);
  var maxContributor = (agg, def) => narrowMax(agg, "maximum", def.maximum);
  var formatContributor = (ranges) => (agg, def) => {
    setFormat(agg, def.format);
    const [minimum, maximum] = ranges[def.format];
    narrowMin(agg, "minimum", minimum);
    narrowMax(agg, "maximum", maximum);
  };
  var contributors = {
    greater_than: (agg, def) => narrowMin(agg, def.inclusive ? "minimum" : "exclusiveMinimum", def.value),
    less_than: (agg, def) => narrowMax(agg, def.inclusive ? "maximum" : "exclusiveMaximum", def.value),
    multiple_of: (agg, def) => addDivisor(agg, def.value),
    number_format: formatContributor(NUMBER_FORMAT_RANGES),
    bigint_format: formatContributor(BIGINT_FORMAT_RANGES),
    min_length: minContributor,
    max_length: maxContributor,
    length_equals: (agg, def) => narrowBoth(agg, def.length),
    min_size: minContributor,
    max_size: maxContributor,
    size_equals: (agg, def) => narrowBoth(agg, def.size),
    string_format: (agg, def) => {
      setFormat(agg, def.format);
      if (def.pattern)
        addPattern(agg, def.pattern);
      if (def.format === "base64" || def.format === "base64url")
        agg.contentEncoding = def.format;
      if (def.local || def.precision === -1)
        agg.laxFormat = true;
    },
    mime_type: (agg, def) => intersectMime(agg, def.mime)
  };
  function aggregateChecks(schema) {
    const agg = {};
    const def = schema._zod.def;
    const list = schema._zod.traits.has("$ZodCheck") ? [schema, ...def.checks ?? []] : def.checks ?? [];
    for (const ch of list)
      contributors[ch._zod.def.check]?.(agg, ch._zod.def);
    const bag = schema._zod.bag;
    if (bag.minimum !== void 0)
      narrowMin(agg, "minimum", bag.minimum);
    if (bag.exclusiveMinimum !== void 0)
      narrowMin(agg, "exclusiveMinimum", bag.exclusiveMinimum);
    if (bag.maximum !== void 0)
      narrowMax(agg, "maximum", bag.maximum);
    if (bag.exclusiveMaximum !== void 0)
      narrowMax(agg, "exclusiveMaximum", bag.exclusiveMaximum);
    if (bag.multipleOf !== void 0)
      addDivisor(agg, bag.multipleOf);
    if (bag.format !== void 0) {
      agg.format ?? (agg.format = bag.format);
      if (bag.format.includes("int"))
        agg.isInt = true;
    }
    if (bag.mime)
      intersectMime(agg, bag.mime);
    for (const pattern of bag.patterns ?? [])
      addPattern(agg, pattern);
    return agg;
  }
  var formatMap = {
    guid: "uuid",
    url: "uri",
    datetime: "date-time",
    json_string: "json-string",
    regex: ""
    // do not set
  };
  var exactPatterns = /* @__PURE__ */ new Map([
    [base64Charset, base64],
    [base64urlCharset, base64url]
  ]);
  var exactPattern = (p) => exactPatterns.get(p) ?? p;
  var stringProcessor = (schema, ctx, _json, _params) => {
    const json = _json;
    json.type = "string";
    const { minimum, maximum, format, patterns, contentEncoding, laxFormat } = aggregateChecks(schema);
    if (typeof minimum === "number")
      json.minLength = minimum;
    if (typeof maximum === "number")
      json.maxLength = maximum;
    if (format) {
      json.format = formatMap[format] ?? format;
      if (json.format === "")
        delete json.format;
      if (format === "time" || laxFormat) {
        delete json.format;
      }
    }
    if (contentEncoding)
      json.contentEncoding = contentEncoding;
    if (patterns && patterns.size > 0) {
      const patternList = [...patterns].map(exactPattern);
      if (patternList.length === 1)
        json.pattern = patternList[0].source;
      else if (patternList.length > 1) {
        json.allOf = [
          ...patternList.map((regex) => ({
            ...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
            pattern: regex.source
          }))
        ];
      }
    }
  };
  var numberProcessor = (schema, ctx, _json, params) => {
    const json = _json;
    const { minimum, maximum, multipleOf, exclusiveMaximum, exclusiveMinimum, isInt } = aggregateChecks(schema);
    json.type = isInt ? "integer" : "number";
    const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
    const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
    const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
    if (exMin) {
      if (legacy) {
        json.minimum = exclusiveMinimum;
        json.exclusiveMinimum = true;
      } else {
        json.exclusiveMinimum = exclusiveMinimum;
      }
    } else if (typeof minimum === "number") {
      json.minimum = minimum;
    }
    if (exMax) {
      if (legacy) {
        json.maximum = exclusiveMaximum;
        json.exclusiveMaximum = true;
      } else {
        json.exclusiveMaximum = exclusiveMaximum;
      }
    } else if (typeof maximum === "number") {
      json.maximum = maximum;
    }
    if (multipleOf) {
      const divisors = /* @__PURE__ */ new Set();
      for (const divisor of multipleOf) {
        if (Number.isFinite(divisor) && divisor !== 0)
          divisors.add(Math.abs(divisor));
        else
          handleUnrepresentable(schema, ctx, json, params, `A multipleOf divisor of ${divisor} cannot be represented in JSON Schema`);
      }
      const [first, ...rest] = divisors;
      if (first !== void 0)
        json.multipleOf = first;
      if (rest.length)
        json.allOf = [...json.allOf ?? [], ...rest.map((m) => ({ multipleOf: m }))];
    }
  };
  var booleanProcessor = (_schema, _ctx, json, _params) => {
    json.type = "boolean";
  };
  var neverProcessor = (_schema, _ctx, json, _params) => {
    json.not = {};
  };
  var unknownProcessor = (_schema, _ctx, _json, _params) => {
  };
  var enumProcessor = (schema, _ctx, json, _params) => {
    const def = schema._zod.def;
    const values = getEnumValues(def.entries);
    if (values.length === 0) {
      json.not = {};
      return;
    }
    if (values.every((v) => typeof v === "number"))
      json.type = "number";
    if (values.every((v) => typeof v === "string"))
      json.type = "string";
    json.enum = values;
  };
  var customProcessor = (schema, ctx, json, params) => {
    handleUnrepresentable(schema, ctx, json, params, "Custom types cannot be represented in JSON Schema");
  };
  var transformProcessor = (schema, ctx, json, params) => {
    handleUnrepresentable(schema, ctx, json, params, "Transforms cannot be represented in JSON Schema");
  };
  var arrayProcessor = (schema, ctx, _json, params) => {
    const json = _json;
    const def = schema._zod.def;
    const { minimum, maximum } = aggregateChecks(schema);
    if (typeof minimum === "number")
      json.minItems = minimum;
    if (typeof maximum === "number")
      json.maxItems = maximum;
    json.type = "array";
    json.items = processSchema(def.element, ctx, {
      ...params,
      path: [...params.path, "items"]
    });
  };
  function inputOptin(schema) {
    const def = schema._zod.def;
    if (def.type === "pipe" && def.in._zod.traits.has("$ZodTransform")) {
      return inputOptin(def.out);
    }
    if (def.type === "catch") {
      return inputOptin(def.innerType);
    }
    return schema._zod.optin;
  }
  var objectProcessor = (schema, ctx, _json, params) => {
    const json = _json;
    const def = schema._zod.def;
    const shape = def.shape;
    const symbolKeys = Object.getOwnPropertySymbols(shape);
    if (symbolKeys.length && handleUnrepresentable(schema, ctx, json, params, "Symbol keys cannot be represented in JSON Schema")) {
      return;
    }
    json.type = "object";
    json.properties = {};
    for (const key in shape) {
      assignProp(json.properties, key, processSchema(shape[key], ctx, {
        ...params,
        path: [...params.path, "properties", key]
      }));
    }
    const requiredKeys = [];
    for (const key of Object.keys(shape)) {
      const field = def.shape[key];
      if (ctx.io === "input" ? inputOptin(field) === void 0 : field._zod.optout === void 0) {
        requiredKeys.push(key);
      }
    }
    if (requiredKeys.length > 0) {
      json.required = requiredKeys;
    }
    if (def.catchall?._zod.def.type === "never") {
      json.additionalProperties = false;
    } else if (!def.catchall) {
      if (ctx.io === "output")
        json.additionalProperties = false;
    } else if (def.catchall) {
      json.additionalProperties = processSchema(def.catchall, ctx, {
        ...params,
        path: [...params.path, "additionalProperties"]
      });
    }
  };
  var unionProcessor = (schema, ctx, json, params) => {
    const def = schema._zod.def;
    const isExclusive = def.inclusive === false;
    const options = def.options.map((x, i) => processSchema(x, ctx, {
      ...params,
      path: [...params.path, isExclusive ? "oneOf" : "anyOf", i]
    }));
    if (isExclusive) {
      json.oneOf = options;
    } else {
      json.anyOf = options;
    }
  };
  var intersectionProcessor = (schema, ctx, json, params) => {
    const def = schema._zod.def;
    const a = processSchema(def.left, ctx, {
      ...params,
      path: [...params.path, "allOf", 0]
    });
    const b = processSchema(def.right, ctx, {
      ...params,
      path: [...params.path, "allOf", 1]
    });
    const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
    const allOf = [
      ...isSimpleIntersection(a) ? a.allOf : [a],
      ...isSimpleIntersection(b) ? b.allOf : [b]
    ];
    json.allOf = allOf;
    ctx.intersections.push(allOf);
  };
  var nullableProcessor = (schema, ctx, json, params) => {
    const def = schema._zod.def;
    const inner = processSchema(def.innerType, ctx, params);
    const seen = ctx.seen.get(schema);
    if (ctx.target === "openapi-3.0") {
      seen.ref = def.innerType;
      json.nullable = true;
    } else {
      json.anyOf = [inner, { type: "null" }];
    }
  };
  var nonoptionalProcessor = (schema, ctx, _json, params) => {
    const def = schema._zod.def;
    processSchema(def.innerType, ctx, params);
    const seen = ctx.seen.get(schema);
    seen.ref = def.innerType;
  };
  var UNREPRESENTABLE_DEFAULT = /* @__PURE__ */ Symbol();
  function serializeDefaultValue(value, schema, ctx, json, params) {
    let unrepresentable = false;
    const serialized = JSON.stringify(value, (_, val) => {
      if (typeof val !== "bigint")
        return val;
      unrepresentable = true;
      return null;
    });
    if (!unrepresentable)
      return JSON.parse(serialized);
    handleUnrepresentable(schema, ctx, json, params, "BigInt defaults cannot be represented in JSON Schema");
    return UNREPRESENTABLE_DEFAULT;
  }
  var defaultProcessor = (schema, ctx, json, params) => {
    const def = schema._zod.def;
    processSchema(def.innerType, ctx, params);
    const seen = ctx.seen.get(schema);
    seen.ref = def.innerType;
    const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
    if (value !== UNREPRESENTABLE_DEFAULT)
      json.default = value;
  };
  var prefaultProcessor = (schema, ctx, json, params) => {
    const def = schema._zod.def;
    processSchema(def.innerType, ctx, params);
    const seen = ctx.seen.get(schema);
    seen.ref = def.innerType;
    if (ctx.io !== "input")
      return;
    const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
    if (value !== UNREPRESENTABLE_DEFAULT)
      json._prefault = value;
  };
  var catchProcessor = (schema, ctx, json, params) => {
    const def = schema._zod.def;
    processSchema(def.innerType, ctx, params);
    const seen = ctx.seen.get(schema);
    seen.ref = def.innerType;
    let catchValue;
    try {
      catchValue = def.catchValue(void 0);
    } catch {
      handleUnrepresentable(schema, ctx, json, params, "Dynamic catch values are not supported in JSON Schema");
      return;
    }
    json.default = catchValue;
  };
  var pipeProcessor = (schema, ctx, _json, params) => {
    const def = schema._zod.def;
    const inIsTransform = def.in._zod.traits.has("$ZodTransform");
    const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
    processSchema(innerType, ctx, params);
    const seen = ctx.seen.get(schema);
    seen.ref = innerType;
  };
  var readonlyProcessor = (schema, ctx, json, params) => {
    const def = schema._zod.def;
    processSchema(def.innerType, ctx, params);
    const seen = ctx.seen.get(schema);
    seen.ref = def.innerType;
    json.readOnly = true;
  };
  var optionalProcessor = (schema, ctx, _json, params) => {
    const def = schema._zod.def;
    processSchema(def.innerType, ctx, params);
    const seen = ctx.seen.get(schema);
    seen.ref = def.innerType;
  };

  // node_modules/zod/v4/classic/errors.js
  var _installedErrorProtos = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
  function _lazyMethod(proto, key, make) {
    Object.defineProperty(proto, key, {
      configurable: true,
      enumerable: false,
      get() {
        const value = make(this);
        Object.defineProperty(this, key, { value, configurable: true, writable: true });
        return value;
      },
      set(value) {
        Object.defineProperty(this, key, { value, configurable: true, writable: true });
      }
    });
  }
  var initializer2 = (inst, issues) => {
    $ZodError.init(inst, issues);
    inst.name = "ZodError";
    const proto = Object.getPrototypeOf(inst);
    if (_installedErrorProtos.has(proto))
      return;
    _installedErrorProtos.add(proto);
    _lazyMethod(proto, "format", (self) => (mapper) => formatError(self, mapper));
    _lazyMethod(proto, "flatten", (self) => (mapper) => flattenError(self, mapper));
    _lazyMethod(proto, "addIssue", (self) => (issue2) => {
      self.issues.push(issue2);
      self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
    });
    _lazyMethod(proto, "addIssues", (self) => (issues2) => {
      self.issues.push(...issues2);
      self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
    });
    Object.defineProperty(proto, "isEmpty", {
      configurable: true,
      enumerable: false,
      get() {
        return this.issues.length === 0;
      }
    });
  };
  var ZodRealError = /* @__PURE__ */ $constructor("ZodError", initializer2, void 0, {
    Parent: Error
  });

  // node_modules/zod/v4/classic/parse.js
  var parse = /* @__PURE__ */ _parse(ZodRealError);
  var parseAsync = /* @__PURE__ */ _parseAsync(ZodRealError);
  var safeParse = /* @__PURE__ */ _safeParse(ZodRealError);
  var safeParseAsync = /* @__PURE__ */ _safeParseAsync(ZodRealError);
  var encode = /* @__PURE__ */ _encode(ZodRealError);
  var decode = /* @__PURE__ */ _decode(ZodRealError);
  var encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
  var decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
  var safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
  var safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
  var safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
  var safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);

  // node_modules/zod/v4/classic/schemas.js
  function _ensureDefaultLocale() {
    if (!globalConfig.localeError)
      config(en_default());
  }
  function _ensureDefaultMemoizer() {
    if (!globalConfig.memoizer)
      config({ memoizer: memoizer() });
  }
  var ZodType = /* @__PURE__ */ $constructor("ZodType", (inst, def) => {
    _ensureDefaultLocale();
    $ZodType.init(inst, def);
    inst.def = def;
    inst.type = def.type;
    return inst;
  }, {
    check(...chks) {
      const def = this.def;
      return this.clone(util_exports.mergeDefs(def, {
        checks: [
          ...def.checks ?? [],
          ...chks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
        ]
      }), { parent: true });
    },
    with(...chks) {
      return this.check(...chks);
    },
    clone(def, params) {
      return clone(this, def, params);
    },
    brand() {
      return this;
    },
    register(reg, meta2) {
      reg.add(this, meta2);
      return this;
    },
    refine(check, params) {
      return this.check(refine(check, params));
    },
    superRefine(refinement, params) {
      return this.check(superRefine(refinement, params));
    },
    overwrite(fn) {
      return this.check(_overwrite(fn));
    },
    optional() {
      return optional(this);
    },
    exactOptional() {
      return exactOptional(this);
    },
    nullable() {
      return nullable(this);
    },
    nullish() {
      return optional(nullable(this));
    },
    nonoptional(params) {
      return nonoptional(this, params);
    },
    array() {
      return array(this);
    },
    or(arg) {
      return union([this, arg]);
    },
    and(arg) {
      return intersection(this, arg);
    },
    transform(tx) {
      return pipe(this, transform(tx));
    },
    default(d) {
      return _default(this, d);
    },
    prefault(d) {
      return prefault(this, d);
    },
    catch(params) {
      return _catch(this, params);
    },
    pipe(target) {
      return pipe(this, target);
    },
    readonly() {
      return readonly(this);
    },
    describe(description) {
      const cl = this.clone();
      globalRegistry.add(cl, { description });
      return cl;
    },
    meta(...args) {
      if (args.length === 0)
        return globalRegistry.get(this);
      const cl = this.clone();
      globalRegistry.add(cl, args[0]);
      return cl;
    },
    isOptional() {
      return this.safeParse(void 0).success;
    },
    isNullable() {
      return this.safeParse(null).success;
    },
    apply(fn, ...args) {
      return args.length === 0 ? fn(this) : fn(this, ...args);
    },
    // Overrides core's `~standard` to add `jsonSchema`. Must stay a prototype entry: redefining it per instance demotes instances to dictionary mode.
    get "~standard"() {
      return util_exports.hide(this, "~standard", {
        ...standardProps(this),
        jsonSchema: {
          input: createStandardJSONSchemaMethod(this, "input"),
          output: createStandardJSONSchemaMethod(this, "output")
        }
      });
    },
    set "~standard"(value) {
      util_exports.own(this, "~standard", value);
    },
    parse: function _parse2(data, params) {
      return parse(this, data, params, { callee: _parse2 });
    },
    parseAsync: async function _parseAsync2(data, params) {
      return await parseAsync(this, data, params, { callee: _parseAsync2 });
    },
    safeParse(data, params) {
      return safeParse(this, data, params);
    },
    async safeParseAsync(data, params) {
      return safeParseAsync(this, data, params);
    },
    // `spa` is an alias: same function object as `safeParseAsync`, as before.
    get spa() {
      return this?.safeParseAsync;
    },
    set spa(value) {
      util_exports.own(this, "spa", value);
    },
    validate(data, params) {
      return validate(this, data, params);
    },
    validateAsync(data, params) {
      return validateAsync(this, data, params);
    },
    encode: function _encode2(data, params) {
      return encode(this, data, params, { callee: _encode2 });
    },
    decode: function _decode2(data, params) {
      return decode(this, data, params, { callee: _decode2 });
    },
    encodeAsync: async function _encodeAsync2(data, params) {
      return await encodeAsync(this, data, params, { callee: _encodeAsync2 });
    },
    decodeAsync: async function _decodeAsync2(data, params) {
      return await decodeAsync(this, data, params, { callee: _decodeAsync2 });
    },
    safeEncode(data, params) {
      return safeEncode(this, data, params);
    },
    safeDecode(data, params) {
      return safeDecode(this, data, params);
    },
    async safeEncodeAsync(data, params) {
      return safeEncodeAsync(this, data, params);
    },
    async safeDecodeAsync(data, params) {
      return safeDecodeAsync(this, data, params);
    },
    toJSONSchema(params) {
      return createToJSONSchemaMethod(this, {})(params);
    },
    // Reads through to the registry on every access, so it must not cache.
    get description() {
      return globalRegistry.get(this)?.description;
    },
    // No setter: `schema._def = x` throws, as it did when `_def` was a non-writable own property.
    get _def() {
      return this._zod.def;
    }
  });
  var _ZodString = /* @__PURE__ */ $constructor(
    "_ZodString",
    (inst, def) => {
      $ZodString.init(inst, def);
      ZodType.init(inst, def);
      inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
    },
    /* @__PURE__ */ util_exports.derived({
      format: (inst) => aggregateChecks(inst).format ?? null,
      minLength: (inst) => aggregateChecks(inst).minimum ?? null,
      maxLength: (inst) => aggregateChecks(inst).maximum ?? null
    }, {
      regex(...args) {
        return this.check(_regex(...args));
      },
      includes(...args) {
        return this.check(_includes(...args));
      },
      startsWith(...args) {
        return this.check(_startsWith(...args));
      },
      endsWith(...args) {
        return this.check(_endsWith(...args));
      },
      min(...args) {
        return this.check(_minLength(...args));
      },
      max(...args) {
        return this.check(_maxLength(...args));
      },
      length(...args) {
        return this.check(_length(...args));
      },
      nonempty(...args) {
        return this.check(_minLength(1, ...args));
      },
      lowercase(params) {
        return this.check(_lowercase(params));
      },
      uppercase(params) {
        return this.check(_uppercase(params));
      },
      trim() {
        return this.check(_trim());
      },
      normalize(...args) {
        return this.check(_normalize(...args));
      },
      toLowerCase() {
        return this.check(_toLowerCase());
      },
      toUpperCase() {
        return this.check(_toUpperCase());
      },
      slugify() {
        return this.check(_slugify());
      }
    })
  );
  var ZodString = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
    $ZodString.init(inst, def);
    _ZodString.init(inst, def);
  }, {
    email(params) {
      return this.check(_email(ZodEmail, params));
    },
    url(params) {
      return this.check(_url(ZodURL, params));
    },
    jwt(params) {
      return this.check(_jwt(ZodJWT, params));
    },
    emoji(params) {
      return this.check(_emoji2(ZodEmoji, params));
    },
    guid(params) {
      return this.check(_guid(ZodGUID, params));
    },
    uuid(params) {
      return this.check(_uuid(ZodUUID, params));
    },
    uuidv4(params) {
      return this.check(_uuidv4(ZodUUID, params));
    },
    uuidv6(params) {
      return this.check(_uuidv6(ZodUUID, params));
    },
    uuidv7(params) {
      return this.check(_uuidv7(ZodUUID, params));
    },
    nanoid(params) {
      return this.check(_nanoid(ZodNanoID, params));
    },
    cuid(params) {
      return this.check(_cuid(ZodCUID, params));
    },
    cuid2(params) {
      return this.check(_cuid2(ZodCUID2, params));
    },
    ulid(params) {
      return this.check(_ulid(ZodULID, params));
    },
    base64(params) {
      return this.check(_base64(ZodBase64, params));
    },
    base64url(params) {
      return this.check(_base64url(ZodBase64URL, params));
    },
    xid(params) {
      return this.check(_xid(ZodXID, params));
    },
    ksuid(params) {
      return this.check(_ksuid(ZodKSUID, params));
    },
    ipv4(params) {
      return this.check(_ipv4(ZodIPv4, params));
    },
    ipv6(params) {
      return this.check(_ipv6(ZodIPv6, params));
    },
    cidrv4(params) {
      return this.check(_cidrv4(ZodCIDRv4, params));
    },
    cidrv6(params) {
      return this.check(_cidrv6(ZodCIDRv6, params));
    },
    e164(params) {
      return this.check(_e164(ZodE164, params));
    },
    datetime(params) {
      return this.check(_isoDateTime(ZodISODateTime, params));
    },
    date(params) {
      return this.check(_isoDate(ZodISODate, params));
    },
    time(params) {
      return this.check(_isoTime(ZodISOTime, params));
    },
    duration(params) {
      return this.check(_isoDuration(ZodISODuration, params));
    }
  });
  function string2(params) {
    return _string(ZodString, params);
  }
  var ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
    $ZodStringFormat.init(inst, def);
    _ZodString.init(inst, def);
  });
  var ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
    $ZodISODateTime.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
    $ZodISODate.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
    $ZodISOTime.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
    $ZodISODuration.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
    $ZodEmail.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
    $ZodGUID.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
    $ZodUUID.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
    $ZodURL.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
    $ZodEmoji.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
    $ZodNanoID.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
    $ZodCUID.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
    $ZodCUID2.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
    $ZodULID.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
    $ZodXID.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
    $ZodKSUID.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
    $ZodIPv4.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
    $ZodIPv6.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
    $ZodCIDRv4.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
    $ZodCIDRv6.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
    $ZodBase64.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
    $ZodBase64URL.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
    $ZodE164.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
    $ZodJWT.init(inst, def);
    ZodStringFormat.init(inst, def);
  });
  var ZodNumber = /* @__PURE__ */ $constructor(
    "ZodNumber",
    (inst, def) => {
      $ZodNumber.init(inst, def);
      ZodType.init(inst, def);
      inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
      inst.isFinite = true;
    },
    /* @__PURE__ */ util_exports.derived({
      minValue: (inst) => {
        const { minimum, exclusiveMinimum } = aggregateChecks(inst);
        return Math.max(minimum ?? Number.NEGATIVE_INFINITY, exclusiveMinimum ?? Number.NEGATIVE_INFINITY);
      },
      maxValue: (inst) => {
        const { maximum, exclusiveMaximum } = aggregateChecks(inst);
        return Math.min(maximum ?? Number.POSITIVE_INFINITY, exclusiveMaximum ?? Number.POSITIVE_INFINITY);
      },
      isInt: (inst) => {
        const { isInt, multipleOf } = aggregateChecks(inst);
        return !!isInt || !!multipleOf?.some(Number.isSafeInteger);
      },
      format: (inst) => aggregateChecks(inst).format ?? null
    }, {
      gt(value, params) {
        return this.check(_gt(value, params));
      },
      gte(value, params) {
        return this.check(_gte(value, params));
      },
      min(value, params) {
        return this.check(_gte(value, params));
      },
      lt(value, params) {
        return this.check(_lt(value, params));
      },
      lte(value, params) {
        return this.check(_lte(value, params));
      },
      max(value, params) {
        return this.check(_lte(value, params));
      },
      int(params) {
        return this.check(int(params));
      },
      safe(params) {
        return this.check(int(params));
      },
      positive(params) {
        return this.check(_gt(0, params));
      },
      nonnegative(params) {
        return this.check(_gte(0, params));
      },
      negative(params) {
        return this.check(_lt(0, params));
      },
      nonpositive(params) {
        return this.check(_lte(0, params));
      },
      multipleOf(value, params) {
        return this.check(_multipleOf(value, params));
      },
      step(value, params) {
        return this.check(_multipleOf(value, params));
      },
      finite() {
        return this;
      }
    })
  );
  function number2(params) {
    return _number(ZodNumber, params);
  }
  var ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
    $ZodNumberFormat.init(inst, def);
    ZodNumber.init(inst, def);
  });
  function int(params) {
    return _int(ZodNumberFormat, params);
  }
  var ZodBoolean = /* @__PURE__ */ $constructor("ZodBoolean", (inst, def) => {
    $ZodBoolean.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
  });
  function boolean2(params) {
    return _boolean(ZodBoolean, params);
  }
  var ZodUnknown = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
    $ZodUnknown.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => unknownProcessor(inst, ctx, json, params);
  });
  function unknown() {
    return _unknown(ZodUnknown);
  }
  var ZodNever = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
    $ZodNever.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
  });
  function never(params) {
    return _never(ZodNever, params);
  }
  var ZodArray = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
    _ensureDefaultMemoizer();
    $ZodArray.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
    inst.element = def.element;
  }, {
    min(n2, params) {
      return this.check(_minLength(n2, params));
    },
    nonempty(params) {
      return this.check(_minLength(1, params));
    },
    max(n2, params) {
      return this.check(_maxLength(n2, params));
    },
    length(n2, params) {
      return this.check(_length(n2, params));
    },
    unwrap() {
      return this.element;
    }
  });
  function array(element, params) {
    return _array(ZodArray, element, params);
  }
  var ZodObject = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
    _ensureDefaultMemoizer();
    $ZodObjectJIT.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
    util_exports.installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
  }, {
    keyof() {
      return _enum(Object.keys(this._zod.def.shape));
    },
    catchall(catchall) {
      return this.clone(util_exports.mergeDefs(this._zod.def, { catchall }));
    },
    passthrough() {
      return this.clone(util_exports.mergeDefs(this._zod.def, { catchall: unknown() }));
    },
    loose() {
      return this.clone(util_exports.mergeDefs(this._zod.def, { catchall: unknown() }));
    },
    strict() {
      return this.clone(util_exports.mergeDefs(this._zod.def, { catchall: never() }));
    },
    strip() {
      return this.clone(util_exports.mergeDefs(this._zod.def, { catchall: void 0 }));
    },
    extend(incoming) {
      return util_exports.extend(this, incoming);
    },
    safeExtend(incoming) {
      return util_exports.safeExtend(this, incoming);
    },
    merge(other) {
      return util_exports.merge(this, other);
    },
    pick(mask) {
      return util_exports.pick(this, mask);
    },
    omit(mask) {
      return util_exports.omit(this, mask);
    },
    partial(...args) {
      return util_exports.partial(ZodOptional, this, args[0]);
    },
    exactPartial(...args) {
      return util_exports.partial(ZodExactOptional, this, args[0], "exactPartial");
    },
    required(...args) {
      return util_exports.required(ZodNonOptional, this, args[0]);
    }
  });
  function object(shape, params) {
    const def = {
      type: "object",
      shape: shape ?? {},
      ...util_exports.normalizeParams(params)
    };
    return new ZodObject(def);
  }
  var ZodUnion = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
    $ZodUnion.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
    inst.options = def.options;
  });
  function union(options, params) {
    return new ZodUnion({
      type: "union",
      options,
      ...util_exports.normalizeParams(params)
    });
  }
  var ZodIntersection = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
    $ZodIntersection.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
  });
  function intersection(left, right) {
    return new ZodIntersection({
      type: "intersection",
      left,
      right
    });
  }
  var ZodEnum = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
    $ZodEnum.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
    inst.enum = def.entries;
    inst.options = [...inst._zod.values];
    const keys = new Set(Object.keys(def.entries));
    inst.extract = (values, params) => {
      const newEntries = {};
      for (const value of values) {
        if (keys.has(value)) {
          newEntries[value] = def.entries[value];
        } else
          throw new Error(`Key ${value} not found in enum`);
      }
      return new ZodEnum({
        ...def,
        checks: [],
        ...util_exports.normalizeParams(params),
        entries: newEntries
      });
    };
    inst.exclude = (values, params) => {
      const newEntries = { ...def.entries };
      for (const value of values) {
        if (keys.has(value)) {
          delete newEntries[value];
        } else
          throw new Error(`Key ${value} not found in enum`);
      }
      return new ZodEnum({
        ...def,
        checks: [],
        ...util_exports.normalizeParams(params),
        entries: newEntries
      });
    };
  });
  function _enum(values, params) {
    const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
    return new ZodEnum({
      type: "enum",
      entries,
      ...util_exports.normalizeParams(params)
    });
  }
  var ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
    _ensureDefaultMemoizer();
    $ZodTransform.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
    inst._zod.parse = (payload, _ctx) => {
      if (_ctx.direction === "backward") {
        throw new $ZodEncodeError(inst.constructor.name);
      }
      payload.addIssue = (issue2) => {
        if (typeof issue2 === "string") {
          payload.issues.push(util_exports.issue(issue2, payload.value, def));
        } else {
          const _issue = issue2;
          if (_issue.fatal)
            _issue.continue = false;
          _issue.code ?? (_issue.code = "custom");
          if (!("input" in _issue))
            _issue.input = payload.value;
          _issue.inst ?? (_issue.inst = inst);
          payload.issues.push(util_exports.issue(_issue));
        }
      };
      const output = def.transform(payload.value, payload);
      if (output instanceof Promise) {
        return output.then((output2) => {
          payload.value = output2;
          return payload;
        });
      }
      payload.value = output;
      return payload;
    };
  });
  function transform(fn) {
    return new ZodTransform({
      type: "transform",
      transform: fn
    });
  }
  var ZodOptional = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
    $ZodOptional.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
    inst.unwrap = () => inst._zod.def.innerType;
  });
  function optional(innerType) {
    return new ZodOptional({
      type: "optional",
      innerType
    });
  }
  var ZodExactOptional = /* @__PURE__ */ $constructor("ZodExactOptional", (inst, def) => {
    $ZodExactOptional.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
    inst.unwrap = () => inst._zod.def.innerType;
  });
  function exactOptional(innerType) {
    return new ZodExactOptional({
      type: "optional",
      innerType
    });
  }
  var ZodNullable = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
    $ZodNullable.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
    inst.unwrap = () => inst._zod.def.innerType;
  });
  function nullable(innerType) {
    return new ZodNullable({
      type: "nullable",
      innerType
    });
  }
  var ZodDefault = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
    $ZodDefault.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
    inst.unwrap = () => inst._zod.def.innerType;
    inst.removeDefault = inst.unwrap;
  });
  function _default(innerType, defaultValue) {
    return new ZodDefault({
      type: "default",
      innerType,
      get defaultValue() {
        return typeof defaultValue === "function" ? defaultValue() : util_exports.shallowClone(defaultValue);
      }
    });
  }
  var ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
    $ZodPrefault.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
    inst.unwrap = () => inst._zod.def.innerType;
  });
  function prefault(innerType, defaultValue) {
    return new ZodPrefault({
      type: "prefault",
      innerType,
      get defaultValue() {
        return typeof defaultValue === "function" ? defaultValue() : util_exports.shallowClone(defaultValue);
      }
    });
  }
  var ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
    $ZodNonOptional.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
    inst.unwrap = () => inst._zod.def.innerType;
  });
  function nonoptional(innerType, params) {
    return new ZodNonOptional({
      type: "nonoptional",
      innerType,
      ...util_exports.normalizeParams(params)
    });
  }
  var ZodCatch = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
    $ZodCatch.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
    inst.unwrap = () => inst._zod.def.innerType;
    inst.removeCatch = inst.unwrap;
  });
  function _catch(innerType, catchValue) {
    return new ZodCatch({
      type: "catch",
      innerType,
      catchValue: typeof catchValue === "function" ? catchValue : util_exports.constantCatch(catchValue)
    });
  }
  var ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
    $ZodPipe.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
    inst.in = def.in;
    inst.out = def.out;
  });
  function pipe(in_, out) {
    return new ZodPipe({
      type: "pipe",
      in: in_,
      out
      // ...util.normalizeParams(params),
    });
  }
  var ZodReadonly = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
    $ZodReadonly.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
    inst.unwrap = () => inst._zod.def.innerType;
  });
  function readonly(innerType) {
    return new ZodReadonly({
      type: "readonly",
      innerType
    });
  }
  var ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
    $ZodCustom.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
  });
  function refine(fn, _params = {}) {
    return _refine(ZodCustom, fn, _params);
  }
  function superRefine(fn, params) {
    return _superRefine(fn, params);
  }

  // src/lib/profile.ts
  var REGIONS = {
    us: "United States",
    canada: "Canada",
    uk: "United Kingdom",
    europe: "Europe (EU/EEA, Switzerland)",
    asia: "Asia",
    australia_nz: "Australia & New Zealand",
    middle_east: "Middle East",
    africa: "Africa",
    latin_america: "Latin America"
  };
  var s = () => string2().nullable();
  var n = () => number2().nullable();
  var Education = object({
    institution: string2(),
    degree: s(),
    // "B.Sc", "HND", "MBA"
    field: s(),
    country: s(),
    start: s(),
    // "2012" or "2012-09"
    end: s(),
    grade: s(),
    // as written: "Second Class Upper", "3.6/4.0", "4.2/5.0"
    gpa: n(),
    gpa_scale: n()
  });
  var Work = object({
    company: string2(),
    role: string2(),
    start: s(),
    end: s(),
    // null = current
    location: s(),
    highlights: array(string2())
    // achievements, with numbers where the source has them
  });
  var Test = object({
    name: _enum(["GRE", "GMAT", "SAT", "ACT", "TOEFL", "IELTS", "Duolingo", "Other"]),
    status: _enum(["taken", "booked", "planned", "not_planned"]),
    score: s(),
    date: s()
  });
  var Story = object({
    title: string2(),
    // short handle: "grew vendy merchant base"
    summary: string2(),
    // what happened, what they did
    metrics: array(string2())
  });
  var Profile = object({
    identity: object({
      full_name: s(),
      citizenship: s(),
      other_citizenship: s().optional(),
      // a second passport, if they hold one (decides US student visa eligibility in 2026)
      country_of_residence: s(),
      city: s()
    }),
    education: array(Education),
    work: array(Work),
    tests: array(Test),
    english: object({
      route: _enum(["test", "waiver", "undecided"]).nullable(),
      // waiver = medium-of-instruction letter
      notes: s()
    }),
    goals: object({
      study_level: _enum(["undergraduate", "masters", "phd"]).nullable(),
      fields: array(string2()).nullable(),
      // null = not asked yet. for undergrads: intended majors
      research_interests: array(string2()).nullable(),
      // phd (and research masters)
      degree_types: array(string2()).nullable(),
      target_term: s(),
      short_term_goal: s(),
      long_term_goal: s(),
      why_masters: s(),
      // "why this degree, why now" at any level (key kept for stored data)
      gmat_gre_plan: _enum(["will_take", "avoid", "undecided"]).nullable(),
      // when they mean to apply: decides how much the agents do before they're back (exploring = a lighter touch)
      applying: _enum(["this_cycle", "next_year", "exploring"]).nullable().optional()
    }),
    funding: object({
      need: _enum(["full", "partial", "self"]).nullable(),
      annual_budget_usd: n(),
      // what they can cover per year
      application_fee_budget_usd: n(),
      notes: s()
    }),
    preferences: object({
      regions: array(string2()).nullable(),
      // REGIONS keys; null = not asked
      locations: array(string2()).nullable(),
      // specific countries/cities. [] = no preference, null = not asked
      avoid: array(string2()).nullable(),
      stem_preferred: boolean2().nullable(),
      max_applications: n()
    }),
    recommenders: object({
      count_lined_up: n(),
      notes: s()
    }),
    stories: array(Story),
    skills: array(string2()),
    notes: array(string2()),
    // facts the user picked when sources disagreed. authoritative: agents never override these.
    confirmed_facts: array(object({ topic: string2(), value: string2() })),
    // gap keys the user answered without a clean value ("the budget decides"). never asked again.
    skipped_gaps: array(string2())
  });
  var ProfilePatch = object({
    identity: Profile.shape.identity.optional(),
    education: array(Education).optional(),
    work: array(Work).optional(),
    tests: array(Test).optional(),
    english: Profile.shape.english.optional(),
    goals: Profile.shape.goals.optional(),
    funding: Profile.shape.funding.optional(),
    preferences: Profile.shape.preferences.optional(),
    recommenders: Profile.shape.recommenders.optional(),
    stories: array(Story).optional(),
    skills: array(string2()).optional(),
    notes: array(string2()).optional(),
    skipped_gaps: array(string2()).optional()
  });
  var SCALAR_FIELDS = [
    "identity.full_name",
    "identity.citizenship",
    "identity.other_citizenship",
    "identity.country_of_residence",
    "identity.city",
    "english.route",
    "english.notes",
    "goals.study_level",
    "goals.target_term",
    "goals.short_term_goal",
    "goals.long_term_goal",
    "goals.why_masters",
    "goals.gmat_gre_plan",
    "funding.need",
    "funding.annual_budget_usd",
    "funding.application_fee_budget_usd",
    "funding.notes",
    "preferences.stem_preferred",
    "preferences.max_applications",
    "recommenders.count_lined_up",
    "recommenders.notes"
  ];
  var LIST_FIELDS = [
    "goals.fields",
    "goals.research_interests",
    "goals.degree_types",
    "preferences.regions",
    "preferences.locations",
    "preferences.avoid",
    "skills",
    "notes",
    "skipped_gaps"
  ];
  var WirePatch = object({
    facts: array(object({ field: _enum(SCALAR_FIELDS), value: string2() })),
    lists: array(object({ field: _enum(LIST_FIELDS), values: array(string2()) })),
    education: array(object({
      institution: string2(),
      degree: string2(),
      field: string2(),
      country: string2(),
      start: string2(),
      end: string2(),
      grade: string2(),
      gpa: string2(),
      gpa_scale: string2()
    })),
    work: array(object({
      company: string2(),
      role: string2(),
      start: string2(),
      end: string2(),
      location: string2(),
      highlights: array(string2())
    })),
    tests: array(object({
      name: _enum(["GRE", "GMAT", "SAT", "ACT", "TOEFL", "IELTS", "Duolingo", "Other"]),
      status: _enum(["taken", "booked", "planned", "not_planned"]),
      score: string2(),
      date: string2()
    })),
    stories: array(object({ title: string2(), summary: string2(), metrics: array(string2()) }))
  });
  var WIRE_GUIDE = `patch format: every field is required. use "" for unknown, [] for nothing to add.
- facts: scalar fields you learned. value is a string. numbers as plain digits ("15000"). booleans "yes"/"no".
  enums: goals.study_level undergraduate|masters|phd, english.route test|waiver|undecided, goals.gmat_gre_plan will_take|avoid|undecided (about admissions tests at their level), funding.need full|partial|self.
- lists: list fields. preferences.locations with values [] means "no preference".
  preferences.regions values must be keys from: ${Object.keys(REGIONS).join(", ")}.
  skipped_gaps: gap keys (like "preferences.max_applications") the user answered without a clean value; record their answer in notes.
- education / work / tests / stories: items to add or update. work.end "" means current role.`;

  // src/lib/portal-fields.ts
  var PNTS = "Prefer not to say";
  var YN_PNTS = ["Yes", "No", PNTS];
  var EDUCATION = ["No formal education", "Primary school", "Secondary / high school", "Vocational or technical", "Some university", "Bachelor's degree", "Master's degree", "Doctorate or professional degree", "Don't know"];
  var DETAIL_GROUPS = [
    {
      id: "contact",
      title: "Contact and identity",
      why: "Every portal starts here.",
      fields: [
        { key: "legal_first_name", label: "Legal first name", hint: "Exactly as on your passport" },
        { key: "legal_middle_name", label: "Middle name(s)", hint: "Leave empty if you have none" },
        { key: "legal_last_name", label: "Legal last name (surname)" },
        { key: "email", label: "Email for applications", kind: "email", required: true },
        { key: "phone", label: "Phone (with country code)", kind: "tel", required: true },
        { key: "date_of_birth", label: "Date of birth", kind: "date", required: true },
        { key: "title", label: "Title", kind: "select", options: ["Mr", "Ms", "Mrs", "Mx", "Dr", "None"] },
        { key: "preferred_name", label: "Preferred first name" },
        { key: "other_names", label: "Other or previous names", hint: "A maiden name, or names on old transcripts" },
        { key: "gender", label: "Gender", kind: "select", options: ["Male", "Female", "Non-binary", "Another gender", PNTS] },
        { key: "pronouns", label: "Pronouns", kind: "select", options: ["he/him", "she/her", "they/them", "Another", PNTS] },
        { key: "marital_status", label: "Marital status", kind: "select", options: ["Single", "Married", "Divorced", "Widowed", "Separated", PNTS] },
        { key: "linkedin", label: "LinkedIn URL", kind: "url" },
        { key: "website", label: "Website or portfolio", kind: "url" }
      ]
    },
    {
      id: "address",
      title: "Address",
      why: "Your permanent address. Portals send offers and visa letters here.",
      fields: [
        { key: "address_line1", label: "Address line 1", required: true },
        { key: "address_line2", label: "Address line 2" },
        { key: "city", label: "City", required: true },
        { key: "state", label: "State / province" },
        { key: "postal_code", label: "Postal code" },
        { key: "country", label: "Country", required: true },
        { key: "mailing_address", label: "Mailing address, if different", kind: "long" },
        { key: "hometown", label: "Hometown (where you grew up)" }
      ]
    },
    {
      id: "citizenship",
      title: "Citizenship and travel",
      why: "Decides visa questions and which scholarships you qualify for.",
      fields: [
        { key: "country_of_birth", label: "Country of birth" },
        { key: "city_of_birth", label: "City of birth" },
        { key: "second_citizenship", label: "Second citizenship, if any" },
        { key: "passport_country", label: "Country that issued your passport" },
        { key: "passport_expiry", label: "Passport expiry date", kind: "date", hint: "Not the number: that stays with you" },
        { key: "current_visa", label: "Current visa or residence status", hint: "e.g. none, F-1 student, UK Skilled Worker, permanent resident" },
        { key: "studied_in_country_before", label: "Studied in the country you're applying to before?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "previous_visa_refusal", label: "Ever been refused a visa?", kind: "yes_no", options: YN_PNTS },
        { key: "visa_overstay", label: "Ever stayed in a country longer than your visa allowed?", kind: "yes_no", options: YN_PNTS },
        { key: "travelled_abroad", label: "Travelled outside your country before?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "dependants_travelling", label: "Will a spouse or children come with you?", kind: "yes_no", options: ["Yes", "No", "Not sure yet"] },
        { key: "family_in_destination", label: "Family living in the country you'd study in?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "housing_plan", label: "Where you'd like to live", kind: "select", options: ["University housing", "Off campus", "With family", "Not sure yet"] }
      ]
    },
    {
      id: "languages",
      title: "Languages",
      why: "Portals ask these to decide English test requirements.",
      fields: [
        { key: "first_language", label: "First language" },
        { key: "home_language", label: "Language spoken most at home" },
        { key: "other_languages", label: "Other languages, with level", hint: "e.g. French (fluent), Yoruba (native)" },
        { key: "english_medium_education", label: "Was your degree taught in English?", kind: "yes_no", options: ["Yes", "No"] }
      ]
    },
    {
      id: "study_plans",
      title: "How you want to study",
      why: "Portals ask this on the first page, and it filters programs.",
      fields: [
        { key: "study_mode", label: "How you want to study", kind: "select", options: ["On campus", "Online", "Hybrid", "Any of these"] },
        { key: "attendance", label: "Full-time or part-time", kind: "select", options: ["Full-time", "Part-time", "Either"] },
        { key: "entry_route", label: "Direct entry or a foundation year first?", kind: "select", options: ["Direct entry", "Foundation year", "Either"], levels: ["undergraduate"] },
        { key: "transfer_student", label: "Transferring from another university?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "second_choice_field", label: "Second-choice subject, if your first is full", hint: "Many forms ask for one" },
        { key: "contacted_department", label: "Spoken to anyone at a department or a potential supervisor?", kind: "long", hint: "Who and when. Leave empty if not yet" }
      ]
    },
    {
      id: "school_record",
      title: "Your school record",
      why: "The questions behind your grades. Honest answers here avoid surprises later.",
      fields: [
        { key: "class_rank", label: "Class rank, if your school gives one", hint: "e.g. 3 of 120, top 5%", levels: ["undergraduate"] },
        { key: "strongest_subjects", label: "Your strongest subjects" },
        { key: "weakest_subjects", label: "The subject you find hardest", levels: ["undergraduate"] },
        { key: "repeated_year", label: "Ever repeated a class or academic year?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "education_gap", label: "Any break in your education (a year or more)?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "education_gap_reason", label: "What you did during the break", kind: "long", hint: "Work, family, health, exams again: a line is enough" },
        { key: "transferred_schools", label: "Moved schools or universities part-way through?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "academic_probation", label: "Ever been on academic probation?", kind: "yes_no", options: YN_PNTS },
        { key: "awaiting_results", label: "Any results you're still waiting for?", hint: "Which exam, and when they come out" },
        { key: "retaking_tests", label: "Planning to retake any exam or test?", hint: "Which, and when" },
        { key: "instruction_language_school", label: "Language your last school taught in" },
        { key: "years_in_english", label: "Years of study taught in English", kind: "select", options: ["None", "1 to 2", "3 to 4", "5 or more", "All my education"] }
      ]
    },
    {
      id: "money",
      title: "Paying for it",
      why: "Scholarship forms and visa letters ask exactly this.",
      fields: [
        { key: "sponsor_name", label: "Who will sponsor you (name or organisation)", hint: "Leave empty if you're paying yourself" },
        { key: "sponsor_relationship", label: "Their relationship to you", kind: "select", options: ["Parent", "Other family", "Employer", "Government", "Scholarship body", "Myself", "Other"] },
        { key: "funds_available", label: "Money you can show per year (tuition + living)", kind: "select", options: ["Under $5,000", "$5,000 to $15,000", "$15,000 to $30,000", "$30,000 to $50,000", "Over $50,000", "I need full funding", PNTS] },
        { key: "receiving_aid_now", label: "Do you have a scholarship or grant right now?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "other_scholarships", label: "Other scholarships you've applied for or won", kind: "long", hint: "Name, year, result" },
        { key: "need_statement", label: "Why you need funding, in your words", kind: "long", hint: "Used for need-based aid and fee waiver requests. A few honest sentences" }
      ]
    },
    {
      id: "support",
      title: "Support at university",
      why: "Optional. Only shared with a school's disability or support office when a form asks.",
      fields: [
        { key: "accessibility_needs", label: "Would you like support or adjustments for a disability, condition or learning difference?", kind: "yes_no", options: YN_PNTS },
        { key: "accessibility_details", label: "What would help", kind: "long", hint: "Only if you'd like schools to know" }
      ]
    },
    {
      id: "story",
      title: "Your story",
      why: "The material your essays are written from. Ivyward AI asks these in conversation.",
      fields: [
        { key: "three_words", label: "Three words that describe you", ask: "if your closest friend had to describe you in three words, what would they say?" },
        { key: "proudest_achievement", label: "What you're most proud of", kind: "long" },
        { key: "challenge_overcome", label: "A challenge you overcame", kind: "long" },
        { key: "failure_lesson", label: "A time something went wrong, and what you learned", kind: "long" },
        { key: "leadership_moment", label: "A time you led others", kind: "long" },
        { key: "teamwork_disagreement", label: "A time you worked through a disagreement", kind: "long" },
        { key: "intellectual_spark", label: "The idea, book or problem that got you hooked on your field", kind: "long" },
        { key: "problem_to_solve", label: "A problem you want to help solve", kind: "long" },
        { key: "community_impact", label: "Something you did that helped other people", kind: "long" },
        { key: "not_in_grades", label: "Something about you that isn't in your grades", kind: "long" },
        { key: "circumstances", label: "Circumstances that affected your studies, if any", kind: "long", hint: "Optional: family duties, work, health, money. Used only if you want it mentioned" },
        { key: "anything_else", label: "Anything else admissions should know", kind: "long" }
      ]
    },
    {
      id: "background",
      title: "Background",
      why: "Optional. Many schools ask for statistics, and some scholarships are for particular groups. Answer only what you want to.",
      fields: [
        { key: "race_ethnicity", label: "Race or ethnicity", kind: "select", options: ["Black or African", "African American", "White", "Asian", "South Asian", "East Asian", "Southeast Asian", "Middle Eastern or North African", "Hispanic or Latino", "Indigenous", "Pacific Islander", "Mixed or multiple", "Another", PNTS] },
        { key: "hispanic_latino", label: "Hispanic or Latino?", kind: "yes_no", options: YN_PNTS },
        { key: "religion", label: "Religion or faith", kind: "select", options: ["Christian", "Muslim", "Jewish", "Hindu", "Buddhist", "Sikh", "Traditional or indigenous faith", "Another", "None", PNTS] },
        { key: "disability", label: "Do you have a disability or long-term condition?", kind: "yes_no", options: YN_PNTS, hint: "Schools use this to offer support, never to judge your application" },
        { key: "lgbtq", label: "Do you identify as LGBTQ+?", kind: "yes_no", options: YN_PNTS },
        { key: "military_service", label: "Military or national service", kind: "select", options: ["None", "Completed national service (e.g. NYSC)", "Veteran", "Currently serving", PNTS] },
        { key: "first_generation", label: "First in your family to go to university?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "refugee_or_displaced", label: "Refugee or displaced person?", kind: "yes_no", options: YN_PNTS }
      ]
    },
    {
      id: "family",
      title: "Family",
      why: "Asked on most undergraduate and many graduate forms; also opens need-based and first-generation awards.",
      fields: [
        { key: "parent1_relationship", label: "Parent or guardian 1", kind: "select", options: ["Mother", "Father", "Guardian", "Other"] },
        { key: "parent1_education", label: "Their highest education", kind: "select", options: EDUCATION },
        { key: "parent1_occupation", label: "Their occupation" },
        { key: "parent2_relationship", label: "Parent or guardian 2", kind: "select", options: ["Mother", "Father", "Guardian", "Other", "None"] },
        { key: "parent2_education", label: "Their highest education", kind: "select", options: EDUCATION },
        { key: "parent2_occupation", label: "Their occupation" },
        { key: "parent1_name", label: "Parent or guardian 1: full name", hint: "Some forms (Quebec universities, for example) ask for both parents' names" },
        { key: "parent1_email", label: "Parent or guardian 1: email", kind: "email", levels: ["undergraduate"] },
        { key: "parent2_name", label: "Parent or guardian 2: full name" },
        { key: "parent2_email", label: "Parent or guardian 2: email", kind: "email", levels: ["undergraduate"] },
        { key: "family_alumni", label: "Did a family member study at any school you're applying to?", kind: "long", hint: "Who, which school, which years. Leave empty if none" },
        { key: "siblings", label: "Number of siblings" },
        { key: "dependents", label: "Children or other dependents", kind: "select", options: ["None", "1", "2", "3 or more", PNTS] },
        { key: "household_income", label: "Household income per year (USD)", kind: "select", options: ["Under $10,000", "$10,000 to $25,000", "$25,000 to $50,000", "$50,000 to $100,000", "Over $100,000", PNTS] }
      ]
    },
    {
      id: "interests",
      title: "Interests and activities",
      why: "What essays, interviews and scholarships are made of. A line each is enough.",
      fields: [
        { key: "hobbies", label: "Hobbies", kind: "long", hint: "What you do for fun, and how seriously" },
        { key: "interests", label: "Interests and causes you care about", kind: "long" },
        { key: "sports", label: "Sports, and at what level", hint: "e.g. football, university first team" },
        { key: "arts_music", label: "Arts, music, writing or performance" },
        { key: "volunteering", label: "Volunteering and community work", kind: "long", hint: "Where, what you did, roughly how long" },
        { key: "leadership", label: "Clubs, societies and leadership roles", kind: "long" },
        { key: "awards", label: "Awards, competitions and honours", kind: "long", hint: "Name, year, and what it was for" },
        { key: "skills", label: "Skills and certifications", kind: "long", hint: "Software, tools, licences, courses" },
        { key: "publications", label: "Publications, projects or patents", kind: "long" }
      ]
    },
    {
      id: "application",
      title: "Application questions",
      why: "The yes/no and housekeeping questions near the end of most forms.",
      fields: [
        { key: "how_heard", label: "How you heard about the schools", kind: "select", options: ["Search engine", "School website", "Social media", "Friend or family", "Alumni", "Education fair", "Rankings", "Employer"] },
        { key: "applying_as", label: "Applying yourself, or through an education agent?", kind: "select", options: ["Myself", "Using an education agent"], hint: "Some forms ask. Ivyward is software that fills in forms for you, and some schools count help like that as an agent: check the form's wording" },
        { key: "funding_source", label: "How you'll pay for your studies", kind: "select", options: ["Scholarship or funding", "Family", "Personal savings", "Employer sponsorship", "Loan", "A mix of these"] },
        { key: "employer_sponsored", label: "Is an employer sponsoring you?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "previously_applied", label: "Applied to any of these schools before?", hint: "Which, and when" },
        { key: "disciplinary_history", label: "Ever had academic or disciplinary action at school or university?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "criminal_history", label: "Ever been convicted of a criminal offence?", kind: "yes_no", options: ["Yes", "No"] },
        { key: "emergency_contact_name", label: "Emergency contact name" },
        { key: "emergency_contact_relationship", label: "Their relationship to you" },
        { key: "emergency_contact_phone", label: "Their phone", kind: "tel" },
        { key: "emergency_contact_email", label: "Their email", kind: "email" }
      ]
    }
  ];
  var PORTAL_DETAIL_FIELDS = DETAIL_GROUPS.flatMap((g) => g.fields);

  // src/lib/visa-need.ts
  var EUROPE = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH".split(" "));
  var ASK = [/* @__PURE__ */ new Set(["US", "CA"]), /* @__PURE__ */ new Set(["AU", "NZ"]), /* @__PURE__ */ new Set(["IN", "NP"]), new Set("AE SA QA KW BH OM".split(" ")), new Set("BJ BF CV CI GM GH GN GW LR ML NE NG SN SL TG".split(" ")), new Set("KE UG RW TZ BI SS CD".split(" ")), /* @__PURE__ */ new Set(["CN", "HK", "MO", "TW"])];

  // src/lib/fillsheet.ts
  var DIAL = ["1", "7", "20", "27", "30", "31", "32", "33", "34", "36", "39", "40", "41", "43", "44", "45", "46", "47", "48", "49", "51", "52", "53", "54", "55", "56", "57", "58", "60", "61", "62", "63", "64", "65", "66", "81", "82", "84", "86", "90", "91", "92", "93", "94", "95", "98", "211", "212", "213", "216", "218", "220", "221", "222", "223", "224", "225", "226", "227", "228", "229", "230", "231", "232", "233", "234", "235", "236", "237", "238", "239", "240", "241", "242", "243", "244", "245", "246", "248", "249", "250", "251", "252", "253", "254", "255", "256", "257", "258", "260", "261", "262", "263", "264", "265", "266", "267", "268", "269", "290", "291", "297", "298", "299", "350", "351", "352", "353", "354", "355", "356", "357", "358", "359", "370", "371", "372", "373", "374", "375", "376", "377", "378", "380", "381", "382", "383", "385", "386", "387", "389", "420", "421", "423", "852", "853", "855", "856", "880", "886", "960", "961", "962", "963", "964", "965", "966", "967", "968", "970", "971", "972", "973", "974", "975", "976", "977", "992", "993", "994", "995", "996", "998"].sort((a, b) => b.length - a.length);
  var LABEL_RULES = [
    // yes/no: is the mailing address another one (before the address-part rules below)
    [/\b(mailing|postal|correspondence|current)\s+address\b.{0,40}\b(different|differ)\b|\bdifferent\s+(mailing|postal|correspondence)\s+address\b|\b(living|live|residing|reside|staying)\b.{0,30}\bdifferent address\b/i, "mailing_differs"],
    // before the address rules: a language question that mentions an address ("language spoken most frequently at
    // your permanent address", mcgill) is about the language
    [/\blanguage\b.{0,20}\b(spoken|used|speak)\b.{0,40}\b(home|address|household|family)\b|\b(spoken|speak)\b.{0,20}\bat home\b/i, "home_language"],
    // a bare "Term" / "Intake" / "Semester" box on an application is the term applied for
    [/^\*?\s*(term|intake|semester|session)(\s+\1)?\s*\*?\s*$/i, "entry_term"],
    [/\b(ever|previously|before|already)\b.{0,25}\bstud(y|ied|ying)\b.{0,25}\b(in|at)\b|\bprevious(ly)? stud(y|ied) in\b/i, "studied_in_country_before"],
    // from run history (stirling, every uk portal): fee status, where a course was taken, a course still running
    [/\bordinarily resident\b.{0,80}\b(three|3) years\b|\b(three|3) years\b.{0,60}\bordinarily resident\b/i, "ordinarily_resident_3y"],
    [/\b(taken|studied|completed|taught)\b.{0,30}\b(in the (uk|united kingdom|us|usa|united states|canada|ireland|australia)|in-country)\b.{0,15}\bor\b.{0,10}\b(overseas|abroad|outside)\b/i, "edu1_abroad"],
    [/\bnot (finished|completed|graduated)( yet)?\b|\bstill (studying|enrolled)\b|\bcurrently (studying|enrolled) (here|at this)\b|\b(course|degree|programme|program) (is )?(still )?in progress\b/i, "edu1_in_progress"],
    [/\b(other )?evidence of (english )?(language )?proficiency\b|\bprior study in english\b/i, "english_evidence"],
    [/\b(taught|instruction|delivered|conducted|studied)\b.{0,25}\b(in|through|entirely in)\s+english\b|\benglish[- ]medium\b|\bmedium of instruction\b/i, "english_medium_education"],
    [/\b(hold|have|taken|possess|completed)\b.{0,30}\benglish (language )?(qualification|test|proficiency test|exam)/i, "has_english_test"],
    [/\b(mailing|postal|correspondence)\s+address\b.{0,40}\bsame as\b|\bsame as (my |your )?(permanent|home|current|residential) address\b/i, "mailing_same"],
    // first, before the name rules: its label says "last name". a user id the portal wants built from the name: calgary's "eID first.last"
    [/\bfirst(\s*name)?\s*\.\s*last(\s*name)?\b|\bfirstname\.lastname\b/i, "username_first_last"],
    // words forms use for the same thing: tried before the general rules below. most specific first.
    [/\bemergency\s*contact.*\b(phone|number|tel|mobile)\b/i, "emergency_contact_phone"],
    [/\bemergency\s*contact.*\be-?mail\b/i, "emergency_contact_email"],
    [/\bemergency\s*contact.*\brelation/i, "emergency_contact_relationship"],
    [/\bemergency\s*contact/i, "emergency_contact_name"],
    [/\b(country|dial(l?ing)?|international|area)\s*(phone\s*)?code\b|\bphone\s*prefix\b|\bcalling code\b/i, "phone_country_code"],
    [/\b(fore\s*names?|given\s*names?|christian\s*name)\b/i, "first_name"],
    [/\b(family\s*name|last\s*names?|surname)\b/i, "last_name"],
    [/^(?!.*\b(job|position|course|programme|program|thesis|dissertation)\b).*\b(salutation|honorific|title)\s*\*?\s*$|^\s*(salutation|title)\b(?!.*\b(job|course)\b)/i, "title"],
    [/^(?!.*\b(number|no\.|expir|date|issued|uci|client|valid|was|were|previous|prior|past|history|held|refus\w*|when you (studied|were|lived))\b).*(\bimmigration\s*(status|documents?)\b|\bstudy\s*permit\b|\b(visa|immigration)\s*(status|type|category)\b|\bstatus\s*(in|au)\s*canada\b|\bstatut\s*(d.immigration|au canada)\b)/i, "immigration_status"],
    [/\b(nationality|citizen(ship)?|passport\s*country|country\s*of\s*citizenship)\b/i, "citizenship"],
    [/\b(sex|gender|gender identity|legal sex|sex at birth)\b/i, "gender"],
    [/\bis english your (first|native|main)\b|english.*\b(first|native|mother|main)\b.{0,10}(language|tongue)/i, "english_first_language"],
    [/\b(first|native|mother|home|main)\s*(language|tongue)\b|\blanguage\s*(spoken\s*)?(most\s*)?(at\s*home|often)\b/i, "first_language"],
    [/^(?!.*\b(no|none|don.?t have|do not have)\b).*\b(mobile|cell(ular)?|telephone|phone|contact\s*number|tel\.?|whats\s*app)\b/i, "phone"],
    [/\bmarital\s*status|civil\s*status\b/i, "marital_status"],
    [/\b(ethnic|ethnicity|race)\b/i, "race_ethnicity"],
    [/\breligio|\bfaith\b/i, "religion"],
    [/\bdisabilit|special\s*(needs|requirements)|learning\s*difficult/i, "disability"],
    [/\b(city|town|place)\s*of\s*birth\b/i, "city_of_birth"],
    [/\bhow\s*did\s*you\s*(hear|find|learn)|where\s*did\s*you\s*hear|source\s*of\s*(information|referral)/i, "how_heard"],
    [/\bpronoun/i, "pronouns"],
    [/\b(post\s*code|postcode|zip(\s*code)?|postal\s*code)\b/i, "postal_code"],
    [/^\s*(country|country\s*\/\s*region|country or region|country of (residence|domicile))\s*\*?\s*$/i, "country"],
    [/^(?!.*\bcountry\b).*\b(county|state|province|region)\s*(\/\s*(state|province|county))?\s*\*?\s*$/i, "state"],
    [/\b(re-?enter|confirm|verify)\b.*e-?mail/i, "email"],
    [/\b(first|given)\s*name/i, "first_name"],
    [/\bmiddle\s*name/i, "middle_name"],
    [/\b(last|family|sur)\s*name|surname/i, "last_name"],
    [/\bpreferred\s*(first\s*)?name|nick\s*name/i, "preferred_name"],
    [/^\s*(full\s*)?(legal\s*)?name\s*\*?\s*$/i, "full_name"],
    [/e-?mail/i, "email"],
    [/\b(birth|dob)\w*\b.*\b(month|mm|m)\s*\*?$|\bbirth\s*month\b/i, "dob_month"],
    [/\b(birth|dob)\w*\b.*\b(day|dd|d)\s*\*?$|\bbirth\s*day\b/i, "dob_day"],
    [/\b(birth|dob)\w*\b.*\b(year|yyyy|y)\s*\*?$|\bbirth\s*year\b/i, "dob_year"],
    [/\b(date\s*of\s*birth|birth\s*date|birthdate|dob)\b/i, "date_of_birth"],
    [/\b(user\s*(id|name)|login\s*(id|name)|choose a (user|login)|identifiant|nom d.utilisateur|e-?id)\b/i, "username"],
    [/\bcitizenship|nationality\b/i, "citizenship"],
    [/\b(country|region)\s*(\/\s*region\s*)?of\s*birth|birth\s*(country|place)|place of birth/i, "country_of_birth"],
    [/\bpermanent\s*residen|country\s*of\s*domicile|domicile/i, "country_of_residence"],
    [/\b(application|applicant|admission|admit)\s+(sub\s*)?type\b|type of (application|applicant|admission)/i, "application_type"],
    // in an education history: the result, and when it finished
    [/^\*?\s*(overall |final )?grade\s*\*?\s*$/i, "edu1_grade"],
    [/\b(graduation|graduated)\b.{0,30}\bmonth\b/i, "edu1_end_month"],
    [/\b(graduation|graduated)\b.{0,30}\byear\b/i, "edu1_end_year"],
    [/applying (for myself|using an (education )?agent|through an agent)|education agent|use an agent|who are you applying for/i, "applying_as"],
    [/\b(permanent code|code permanent)\b/i, "has_quebec_code"],
    [/\bdo you (have|hold) (a|an|your)?\s*[\w .'&-]{0,40}\b(student|id|identification|matriculation)\s*(number|no\.?|#)/i, "has_school_id"],
    [/\b(mode of study|study mode|attendance mode|full.?time or part.?time|part.?time or full.?time)\b|^\s*full.?time\s+part.?time\s*$|^\s*part.?time\s+full.?time\s*$/i, "study_mode"],
    [/\b(do you|will you) (require|need) a (student )?visa|\bvisa (required|needed)|require a visa/i, "visa_required"],
    [/\b(start date|intake|entry (date|point|month)|course start|commenc|when (do|would) you (like|want|intend) to start)/i, "entry_start"],
    [/\bcountry\s*of\s*(permanent\s*)?residen/i, "country_of_residence"],
    // "Mailing Address Country", "Mailing Address City" (ut dallas): the part named at the end wins over "address"
    [/\b(address|mailing|home|current|permanent|residential|contact|postal)\b.*\bcountry\s*\*?\s*$/i, "country"],
    [/\b(address|mailing|home|current|permanent|residential|contact)\b.*\b(city|town)\s*\*?\s*$/i, "city"],
    [/\b(address|mailing|home|current|permanent|residential|contact)\b.*\b(state|province|county|region)\s*\*?\s*$/i, "state"],
    [/\b(address|mailing|home|current|permanent|residential|contact)\b.*\b(zip|postal|post)\s*code\s*\*?\s*$/i, "postal_code"],
    [/\b(address|street)\b.*\b(2|two|line\s*2)\b/i, "address_line2"],
    [/\b(street|address)(\s*line\s*1)?\b/i, "address_line1"],
    [/\b(city|town)\b/i, "city"],
    [/^(?!.*\bcountry\b).*\b(state|province|region)\b/i, "state"],
    [/\b(zip|postal|post)\s*code\b/i, "postal_code"],
    [/^\s*country\s*\*?\s*$/i, "country"],
    [/linkedin/i, "linkedin"],
    [/\b(personal\s*)?(website|portfolio)\b/i, "website"],
    [/\b(entry|start|intended)\s*(term|semester|session)\b/i, "entry_term"],
    [/\bentry\s*year|start\s*year\s*of\s*study/i, "entry_year"],
    [/\b(program|programme)\s*(of\s*interest|name)?\b/i, "program"],
    [/\b(institution|university|college|school)\s*(name|attended)?\b/i, "edu1_institution"],
    [/\b(major|field\s*of\s*study|concentration|discipline)\b/i, "edu1_major"],
    [/\b(degree\s*(earned|awarded|obtained|type)?)\b/i, "edu1_degree"],
    [/\bgpa\s*scale|out\s*of\b/i, "edu1_gpa_scale"],
    [/\b(gpa|cgpa|grade\s*point)\b/i, "edu1_gpa"],
    [/\b(class\s*of\s*degree|classification|final\s*grade)\b/i, "edu1_grade"],
    [/\b(graduation|completion)\s*(date|year)\b/i, "edu1_end_year"],
    [/\b(employer|company|organi[sz]ation)\b/i, "work1_employer"],
    [/\b(job\s*title|position|role)\b/i, "work1_title"],
    [/\byears\s*of\s*(full[-\s]*time\s*)?(work\s*)?experience\b/i, "years_of_experience"],
    [/\bgre\b.*\bscore|\bgre\b/i, "gre_score"],
    [/\bgmat\b/i, "gmat_score"],
    [/\btoefl\b/i, "toefl_score"],
    [/\bielts\b/i, "ielts_score"],
    [/\bduolingo\b/i, "duolingo_score"]
  ];
  var REC = /\b(recommender|referee|reference|recommendation)\s*#?\s*(\d)\b/i;
  var OTHER_PERSON = /\b(parents?|guardians?|mother|father|step-?(mother|father)|emergency|next of kin|spouse|partner|sponsor|sibling|brother|sister|family members?|contact person|m[eè]re|p[eè]re|tuteur|tutrice|conjoint)\b/i;
  var ABOUT_SELF = /\b(your (own )?(first|last|given|family|full)? ?name|applicant'?s?)\b/i;
  function otherPersonKey(label) {
    const l = label.replace(/\s+/g, " ").trim();
    const part = /\b(first|given|pr[eé]nom)\b/i.test(l) ? "first_name" : /\b(last|family|sur)\s*name\b|\bsurname\b|\bnom de famille\b/i.test(l) ? "last_name" : /\bname\b|\bnom\b/i.test(l) ? "full_name" : /e-?mail|courriel/i.test(l) ? "email" : /phone|t[eé]l[eé]phone|mobile/i.test(l) ? "phone" : /occupation|profession|job/i.test(l) ? "occupation" : /education|schooling|studies|scolarit/i.test(l) ? "education" : /relationship|lien|relation/i.test(l) ? "relationship" : null;
    if (!part) return null;
    if (/\b(emergency|next of kin)\b/i.test(l)) return { first_name: null, last_name: null, full_name: "emergency_contact_name", email: "emergency_contact_email", phone: "emergency_contact_phone", relationship: "emergency_contact_relationship", occupation: null, education: null }[part];
    if (/\b(mother|m[eè]re)\b/i.test(l) && !/\b(father|p[eè]re)\b/i.test(l)) return /name/.test(part) ? `mother_${part}` : null;
    if (/\b(father|p[eè]re)\b/i.test(l) && !/\b(mother|m[eè]re)\b/i.test(l)) return /name/.test(part) ? `father_${part}` : null;
    if (/\b(parents?|guardians?|tuteur|tutrice)\b/i.test(l)) {
      const n2 = /\b(2|two|second|deuxi[eè]me)\b|#\s*2\b|\(2\)\s*$/i.test(l) ? 2 : 1;
      if (part === "phone") return null;
      return part === "full_name" ? `parent${n2}_full_name` : `parent${n2}_${part}`;
    }
    return null;
  }
  function keyForLabel(label) {
    const l = label.replace(/\s+/g, " ").trim();
    if (!l) return null;
    if (/\b(do not|don.?t) have a second (parent|guardian)\b|\bno second (parent|guardian)\b|\bonly one (parent|guardian)\b/i.test(l)) return "no_second_parent";
    if (OTHER_PERSON.test(l) && !ABOUT_SELF.test(l) && /\b(name|nom|pr[eé]nom|e-?mail|courriel|phone|t[eé]l[eé]phone|mobile|occupation|profession|education|relationship|lien)\b/i.test(l)) return otherPersonKey(l);
    const rec = l.match(REC);
    if (rec) {
      const n2 = rec[2];
      if (/e-?mail/i.test(l)) return `rec${n2}_email`;
      if (/first/i.test(l)) return `rec${n2}_first_name`;
      if (/last|sur/i.test(l)) return `rec${n2}_last_name`;
      if (/title|position/i.test(l)) return `rec${n2}_title`;
      if (/organi|institution|company|employer/i.test(l)) return `rec${n2}_organization`;
      if (/relationship/i.test(l)) return `rec${n2}_relationship`;
      if (/phone/i.test(l)) return `rec${n2}_phone`;
      if (/name/i.test(l)) return `rec${n2}_name`;
      return null;
    }
    const asksYesNo = YES_NO_QUESTION.test(l);
    for (const [re, key] of LABEL_RULES) if (re.test(l) && !(asksYesNo && TEXT_ONLY_KEY.test(key))) return key;
    return null;
  }
  var YES_NO_QUESTION = /^\*?\s*(are|is|do|does|did|have|has|had|will|would|was|were|can|could|should)\b.*\?\s*\*?$/i;
  var TEXT_ONLY_KEY = /^(address_line[12]|city|state|postal_code|country|phone|phone_.*|email|first_name|last_name|middle_name|full_name|preferred_name|linkedin|website|username.*|program|edu\d_(institution|major|degree)|work\d_(employer|title))$/;
  var ABOUT_HELP = /\bartificial intelligence\b|\bA\.?I\.?(?![\w-])(?=.*\b(tool|generat|us(e|ed|ing)|assist|help|writ|content|software|work)|\W*$)|\bchat ?gpt\b|\bgenerative\b|\blanguage models?\b|\bghost.?writ|\bwithout (any |the )?(outside |external )?(help|assistance|aid)\b|\b(help|assistance|aid) (from|of) (another|any other|a third|anyone)|\b(consultant|education agent|third.?party)\b/i;

  // src/lib/engine-acts.ts
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  var active = /* @__PURE__ */ new WeakMap();
  var frameOf = (page) => active.get(page) ?? page.mainFrame();
  async function snapFrame(f) {
    try {
      await f.helper();
      return await f.evaluate(() => window.__am.snapshot(), void 0);
    } catch {
      return null;
    }
  }
  async function snapMain(page) {
    for (let i = 0; i < 3; i++) {
      const s2 = await snapFrame(page.mainFrame());
      if (s2) return s2;
      await page.waitForLoadState("domcontentloaded", { timeout: 1e4 }).catch(() => {
      });
      await sleep(800);
    }
    const url = await page.url();
    return { url, title: "", body: "", captcha: false, payment: false, confirmation: false, fingerprint: `blank:${url}`, fields: [], allFields: [], buttons: [] };
  }
  var recentDialogs = /* @__PURE__ */ new WeakMap();
  async function snap(page) {
    const main = await snapMain(page);
    let best = { f: page.mainFrame(), s: main };
    const score = (x) => x.allFields.length * 3 + x.buttons.length;
    let confirmation = main.confirmation;
    let captcha = main.captcha;
    for (const f of await page.frames()) {
      if (f.isMain || !f.url().startsWith("http")) continue;
      const s2 = await snapFrame(f);
      if (!s2) continue;
      confirmation ||= s2.confirmation;
      captcha ||= s2.captcha;
      if ((s2.allFields.length || s2.buttons.length > main.buttons.length) && score(s2) > score(best.s)) best = { f, s: s2 };
    }
    active.set(page, best.f);
    const said = page.dialogs?.() ?? [];
    if (said.length) recentDialogs.set(page, said);
    const shown = recentDialogs.get(page) ?? [];
    return { ...best.s, captcha, confirmation, title: main.title || best.s.title, ...shown.length ? { errors: [...best.s.errors ?? [], ...shown], body: `${shown.join(" ")} ${best.s.body}` } : {} };
  }
  async function lookUp(page, deps2, title) {
    const what = title.replace(/^\s*look ?up\s*/i, "").trim();
    const key = keyForLabel(what) ?? keyForLabel(`${what} *`);
    if (!what || !key) return false;
    for (const f of await page.frames()) {
      const s2 = await snapFrame(f);
      if (!s2) continue;
      const box = s2.allFields.find((x) => x.type === "text" && /\b(description|descr|search|name)\b/i.test(`${x.label} ${x.name ?? ""}`));
      const go = s2.buttons.find((b) => /^(look ?up|search|find)$/i.test(clean2(b.label)));
      if (!box || !go) continue;
      const fill = await deps2.fillFromKey({ ...box, label: what }, key);
      if (!fill || fill.action !== "fill") return false;
      active.set(page, f);
      await fillText(page, box.id, fill.value);
      await click(page, go.id);
      await settle2(page);
      const after = await snapFrame(f);
      const want = fill.value.toLowerCase().replace(/\s+/g, " ").trim();
      const label = (b) => clean2(b.label).toLowerCase();
      const hit = after?.buttons.find((b) => label(b) === want) ?? after?.buttons.find((b) => label(b).startsWith(want) && label(b).length <= want.length + 20);
      if (!hit) return false;
      await click(page, hit.id);
      await settle2(page);
      return true;
    }
    return false;
  }
  async function click(page, id) {
    const sel2 = `[data-am-id="${id}"]`;
    const href = await frameOf(page).evaluate((q) => {
      const id2 = q.match(/data-am-id="([^"]+)"/)?.[1] ?? "";
      const a = window.__am?.byId?.(id2) ?? document.querySelector(q);
      return a && a.tagName === "A" && a.target && a.target !== "_self" && /^https?:/.test(a.href) ? a.href : null;
    }, sel2).catch(() => null);
    if (href) {
      await page.goto(href, { timeout: 45e3 });
      await page.waitForLoadState("networkidle", { timeout: 15e3 }).catch(() => {
      });
      await sleep(1200);
      return;
    }
    try {
      await Promise.all([page.waitForLoadState("domcontentloaded").catch(() => {
      }), frameOf(page).click(sel2, { timeout: 8e3 })]);
    } catch {
      await frameOf(page).evaluate((i) => (window.__am?.byId?.(i) ?? document.querySelector(`[data-am-id="${i}"]`))?.click(), id);
    }
    await page.waitForLoadState("networkidle", { timeout: 15e3 }).catch(() => {
    });
    await sleep(1200);
  }
  async function fillText(page, id, value) {
    try {
      await frameOf(page).fill(`[data-am-id="${id}"]`, value, { timeout: 1e4 });
    } catch (e) {
      if (/detached|Timeout \d+ms exceeded|not attached|not visible/i.test(String(e?.message ?? e))) throw new Redrawn();
      throw e;
    }
  }
  var Redrawn = class extends Error {
    constructor() {
      super("the page redrew the box while it was being filled");
    }
  };
  async function reply(page, ms) {
    await frameOf(page).evaluate((n2) => window.__am?.reply?.(n2) ?? true, ms).catch(() => {
    });
    await page.waitForLoadState("domcontentloaded").catch(() => {
    });
  }
  async function settle2(page) {
    await sleep(300);
    await frameOf(page).evaluate(
      (max) => new Promise((done) => {
        let last = Date.now();
        const start = last;
        const mo = new MutationObserver(() => last = Date.now());
        mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
        const t = setInterval(() => {
          if (Date.now() - last > 700 || Date.now() - start > max) {
            clearInterval(t);
            mo.disconnect();
            done(true);
          }
        }, 100);
      }),
      5e3
    ).catch(() => {
    });
    await page.waitForLoadState("domcontentloaded").catch(() => {
    });
  }

  // src/lib/country-codes.ts
  var ROWS = "AF AFG Afghanistan;Afghan|AX ALA \xC5land Islands;Aland|AL ALB Albania;Albanian|DZ DZA Algeria;Algerian;People's Democratic Republic of Algeria|AS ASM American Samoa;Samoa American;American Samoan|AD AND Andorra;Andorran|AO AGO Angola;Angolan|AI AIA Anguilla;Anguillan|AQ ATA Antarctica|AG ATG Antigua and Barbuda;Antigua;Antiguan|AR ARG Argentina;Argentine;Argentinian;Argentinean|AM ARM Armenia;Armenian|AW ABW Aruba;Aruban|AU AUS Australia;Australian|AT AUT Austria;Austrian|AZ AZE Azerbaijan;Azerbaijani;Azeri|BS BHS Bahamas;Bahamian|BH BHR Bahrain;Bahraini|BD BGD Bangladesh;Bangladeshi;People's Republic of Bangladesh|BB BRB Barbados;Barbadian;Bajan|BY BLR Belarus;Belarusian;Belarussian;Byelorussia|BE BEL Belgium;Belgian|BZ BLZ Belize;Belizean|BJ BEN Benin;Beninese;Beninois|BM BMU Bermuda;Bermudian;Bermudan|BT BTN Bhutan;Bhutanese|BO BOL Bolivia;Bolivian;Bolivia Plurinational State;Plurinational State of Bolivia|BQ BES Bonaire, Sint Eustatius and Saba;Bonaire;Caribbean Netherlands|BA BIH Bosnia and Herzegovina;Bosnia;Bosnian|BW BWA Botswana;Motswana;Batswana;Botswanan|BV BVT Bouvet Island|BR BRA Brazil;Brazilian;Brasil|IO IOT British Indian Ocean Territory|BN BRN Brunei;Brunei Darussalam;Bruneian|BG BGR Bulgaria;Bulgarian|BF BFA Burkina Faso;Burkinabe;Burkina|BI BDI Burundi;Burundian|CV CPV Cape Verde;Cabo Verde;Cape Verdean;Cabo Verdean|KH KHM Cambodia;Cambodian|CM CMR Cameroon;Cameroonian|CA CAN Canada;Canadian|KY CYM Cayman Islands;Caymanian|CF CAF Central African Republic;Central African|TD TCD Chad;Chadian|CL CHL Chile;Chilean|CN CHN China;Chinese;People's Republic of China;PRC;PR China;Mainland China;China Mainland;China People's Republic|CX CXR Christmas Island|CC CCK Cocos (Keeling) Islands;Cocos Islands;Keeling Islands|CO COL Colombia;Colombian|KM COM Comoros;Comoran;Comorian|CG COG Congo;Republic of the Congo;Congo Republic;Congo Brazzaville;Congo Republic Brazzaville|CD COD Democratic Republic of the Congo;Congo Democratic Republic;Congo Democratic;DR Congo;DRC;Congo DR;Congo DRC;Congo Kinshasa;Congo Democratic Republic Kinshasa;Zaire|CK COK Cook Islands;Cook Islander|CR CRI Costa Rica;Costa Rican|CI CIV C\xF4te d'Ivoire;Ivory Coast;Ivorian;Cote d'Ivoire Ivory Coast;Ivory Coast Cote d'Ivoire|HR HRV Croatia;Croatian;Croat|CU CUB Cuba;Cuban|CW CUW Cura\xE7ao;Curacaoan|CY CYP Cyprus;Cypriot|CZ CZE Czechia;Czech Republic;Czech|DK DNK Denmark;Danish;Dane|DJ DJI Djibouti;Djiboutian|DM DMA Dominica;Commonwealth of Dominica|DO DOM Dominican Republic|EC ECU Ecuador;Ecuadorian;Ecuadorean|EG EGY Egypt;Egyptian;Arab Republic of Egypt;Egypt Arab Republic|SV SLV El Salvador;Salvadoran;Salvadorean;Salvadorian|GQ GNQ Equatorial Guinea;Guinea Equatorial;Equatorial Guinean;Equatoguinean|ER ERI Eritrea;Eritrean|EE EST Estonia;Estonian|SZ SWZ Eswatini;Swaziland;Swazi;Eswatini Swaziland;Swaziland Eswatini|ET ETH Ethiopia;Ethiopian;Federal Democratic Republic of Ethiopia|FK FLK Falkland Islands;Falkland Islands Malvinas;Falklands;Malvinas|FO FRO Faroe Islands;Faeroe Islands;Faroese|FJ FJI Fiji;Fijian|FI FIN Finland;Finnish;Finn|FR FRA France;French;Metropolitan France;France Metropolitan|GF GUF French Guiana;Guiana French|PF PYF French Polynesia;Polynesia French|TF ATF French Southern Territories;French Southern and Antarctic Lands|GA GAB Gabon;Gabonese|GM GMB Gambia;Gambian|GE GEO Georgia;Georgian|DE DEU Germany;German;Deutschland|GH GHA Ghana;Ghanaian;Ghanian|GI GIB Gibraltar;Gibraltarian|GR GRC Greece;Greek;Hellas;Hellenic Republic|GL GRL Greenland;Greenlandic;Greenlander|GD GRD Grenada;Grenadian|GP GLP Guadeloupe;Guadeloupean|GU GUM Guam;Guamanian|GT GTM Guatemala;Guatemalan|GG GGY Guernsey|GN GIN Guinea;Guinean;Guinea Conakry|GW GNB Guinea-Bissau;Bissau Guinean;Guinea Bissauan|GY GUY Guyana;Guyanese|HT HTI Haiti;Haitian|HM HMD Heard Island and McDonald Islands;Heard and McDonald Islands;Heard and Mc Donald Islands|VA VAT Vatican City;Holy See;Vatican;Holy See Vatican City State;Vatican City State;Vatican City Holy See|HN HND Honduras;Honduran|HK HKG Hong Kong;Hong Kong SAR;Hong Kong China;China Hong Kong;Hong Kong SAR China;China Hong Kong SAR;Hong Kong Special Administrative Region;Hong Kong Special Administrative Region of China;Hong Konger|HU HUN Hungary;Hungarian|IS ISL Iceland;Icelandic;Icelander|IN IND India;Indian|ID IDN Indonesia;Indonesian|IR IRN Iran;Iranian;Persia|IQ IRQ Iraq;Iraqi|IE IRL Ireland;Irish;Eire;Irish Republic;Southern Ireland;Ireland Southern|IM IMN Isle of Man;Man Isle;Manx|IL ISR Israel;Israeli|IT ITA Italy;Italian|JM JAM Jamaica;Jamaican|JP JPN Japan;Japanese|JE JEY Jersey|JO JOR Jordan;Jordanian|KZ KAZ Kazakhstan;Kazakh;Kazakhstani;Kazakstan|KE KEN Kenya;Kenyan|KI KIR Kiribati;I Kiribati|KP PRK North Korea;Korea North;Democratic People's Republic of Korea;Korea Democratic People's Republic;Korea Democratic People's;DPRK;DPR Korea;Korea DPR;Korea DPRK;North Korean|KR KOR South Korea;Korea South;Korea;Republic of Korea;Korea Republic;Korea Republic South;South Korean;Korean|XK XKX Kosovo;Kosovar;Kosovan|KW KWT Kuwait;Kuwaiti|KG KGZ Kyrgyzstan;Kyrgyz;Kyrgyzstani;Kirghizia|LA LAO Laos;Lao;Laotian;Lao PDR;Lao People's Democratic Republic;Laos People's Democratic Republic|LV LVA Latvia;Latvian|LB LBN Lebanon;Lebanese|LS LSO Lesotho;Basotho;Mosotho|LR LBR Liberia;Liberian|LY LBY Libya;Libyan;Libyan Arab Jamahiriya;Libyan Arab|LI LIE Liechtenstein;Liechtensteiner|LT LTU Lithuania;Lithuanian|LU LUX Luxembourg;Luxemburg;Luxembourger|MO MAC Macau;Macao;Macau SAR;Macao SAR;Macau China;Macao China;China Macau;China Macao;Macau SAR China;Macao SAR China;China Macao SAR;Macao Special Administrative Region of China;Macanese|MG MDG Madagascar;Malagasy;Madagascan|MW MWI Malawi;Malawian|MY MYS Malaysia;Malaysian|MV MDV Maldives;Maldivian|ML MLI Mali;Malian|MT MLT Malta;Maltese|MH MHL Marshall Islands;Marshallese|MQ MTQ Martinique;Martinican;Martiniquais|MR MRT Mauritania;Mauritanian|MU MUS Mauritius;Mauritian|YT MYT Mayotte;Mahoran|MX MEX Mexico;Mexican;United Mexican States|FM FSM Micronesia;Micronesian;Federated States of Micronesia;Micronesia Federated States|MD MDA Moldova;Moldovan;Moldavia|MC MCO Monaco;Monegasque;Monacan|MN MNG Mongolia;Mongolian|ME MNE Montenegro;Montenegrin|MS MSR Montserrat;Montserratian|MA MAR Morocco;Moroccan|MZ MOZ Mozambique;Mozambican;Mocambique|MM MMR Myanmar;Burma;Burmese;Myanmar Burma;Burma Myanmar|NA NAM Namibia;Namibian|NR NRU Nauru;Nauruan|NP NPL Nepal;Nepalese;Nepali;Federal Democratic Republic of Nepal|NL NLD Netherlands;Dutch;Holland;Netherlands Holland;Holland Netherlands|NC NCL New Caledonia;New Caledonian|NZ NZL New Zealand;New Zealander|NI NIC Nicaragua;Nicaraguan|NE NER Niger;Nigerien|NG NGA Nigeria;Nigerian|NU NIU Niue;Niuean|NF NFK Norfolk Island|MK MKD North Macedonia;Macedonia;Macedonian;FYROM;Macedonia FYROM;Macedonia FYR;FYR Macedonia;Macedonia Former Yugoslav Republic;Former Yugoslav Republic of Macedonia;Macedonia North|MP MNP Northern Mariana Islands|NO NOR Norway;Norwegian|OM OMN Oman;Omani|PK PAK Pakistan;Pakistani|PW PLW Palau;Palauan|PS PSE Palestine;Palestinian;Palestinian Territory;Palestinian Territories;Palestinian Territory Occupied;Palestinian Territories Occupied;Occupied Palestinian Territory;Occupied Palestinian Territories;West Bank and Gaza|PA PAN Panama;Panamanian|PG PNG Papua New Guinea;New Guinea Papua;Papua New Guinean|PY PRY Paraguay;Paraguayan|PE PER Peru;Peruvian|PH PHL Philippines;Filipino;Filipina;Philippine|PN PCN Pitcairn;Pitcairn Islands|PL POL Poland;Polish;Pole|PT PRT Portugal;Portuguese|PR PRI Puerto Rico;Puerto Rican|QA QAT Qatar;Qatari|RE REU R\xE9union;La Reunion|RO ROU Romania;Romanian;Rumania;Roumania|RU RUS Russia;Russian Federation;Russian|RW RWA Rwanda;Rwandan;Rwandese|BL BLM Saint Barth\xE9lemy|SH SHN Saint Helena;Saint Helena, Ascension and Tristan da Cunha|KN KNA Saint Kitts and Nevis;Saint Kitts;Kittitian|LC LCA Saint Lucia;Saint Lucian|MF MAF Saint Martin;Saint Martin French Part;Saint Martin French|PM SPM Saint Pierre and Miquelon|VC VCT Saint Vincent and the Grenadines;Saint Vincent;Vincentian|WS WSM Samoa;Samoan;Western Samoa;Samoa Western|SM SMR San Marino;Sammarinese|ST STP S\xE3o Tom\xE9 and Pr\xEDncipe;Sao Tome;Sao Tomean;Democratic Republic of Sao Tome and Principe|SA SAU Saudi Arabia;Saudi;Saudi Arabian;KSA|SN SEN Senegal;Senegalese|RS SRB Serbia;Serbian;Serb|SC SYC Seychelles;Seychellois|SL SLE Sierra Leone;Sierra Leonean|SG SGP Singapore;Singaporean|SX SXM Sint Maarten;Saint Maarten;Sint Maarten Dutch Part;Saint Martin Dutch Part;Saint Martin Dutch|SK SVK Slovakia;Slovak;Slovakian|SI SVN Slovenia;Slovenian;Slovene|SB SLB Solomon Islands;Solomon Islander|SO SOM Somalia;Somali;Somalian|ZA ZAF South Africa;South African;Africa South;RSA|GS SGS South Georgia and the South Sandwich Islands;South Georgia|SS SSD South Sudan;Sudan South;South Sudanese|ES ESP Spain;Spanish;Spaniard;Espana|LK LKA Sri Lanka;Sri Lankan;Ceylon;Democratic Socialist Republic of Sri Lanka|SD SDN Sudan;Sudanese|SR SUR Suriname;Surinam;Surinamese|SJ SJM Svalbard and Jan Mayen;Svalbard and Jan Mayen Islands|SE SWE Sweden;Swedish;Swede|CH CHE Switzerland;Swiss;Swiss Confederation|SY SYR Syria;Syrian;Syrian Arab Republic|TW TWN Taiwan;Taiwanese;Taiwan Province of China;Taiwan China;China Taiwan;Taiwan ROC;Chinese Taipei;Republic of China|TJ TJK Tajikistan;Tajik;Tajikistani;Tadjikistan|TZ TZA Tanzania;Tanzanian;United Republic of Tanzania;Tanzania United Republic|TH THA Thailand;Thai|TL TLS Timor-Leste;East Timor;Timor East;Timorese;East Timorese;Democratic Republic of Timor-Leste|TG TGO Togo;Togolese|TK TKL Tokelau;Tokelauan|TO TON Tonga;Tongan|TT TTO Trinidad and Tobago;Trinidad;Trinidadian;Trinidadian and Tobagonian|TN TUN Tunisia;Tunisian|TR TUR Turkey;T\xFCrkiye;Turkish;Turk;Turkey Turkiye;Turkiye Turkey|TM TKM Turkmenistan;Turkmen|TC TCA Turks and Caicos Islands;Turks and Caicos|TV TUV Tuvalu;Tuvaluan|UG UGA Uganda;Ugandan|UA UKR Ukraine;Ukrainian|AE ARE United Arab Emirates;UAE;United Arab Emirates UAE;UAE United Arab Emirates;Emirati;Emirates|GB GBR United Kingdom;UK;Great Britain;Britain;British;Briton;GB;United Kingdom UK;UK United Kingdom;United Kingdom Great Britain;Great Britain United Kingdom;Great Britain UK;United Kingdom of Great Britain and Northern Ireland;Great Britain and Northern Ireland|US USA United States;United States of America;USA;US;America;American;United States USA;United States US;USA United States;US United States;United States of America USA;USA United States of America|UM UMI United States Minor Outlying Islands;US Minor Outlying Islands;US Outlying Islands;Minor Outlying Islands|UY URY Uruguay;Uruguayan;Eastern Republic of Uruguay|UZ UZB Uzbekistan;Uzbek;Uzbekistani|VU VUT Vanuatu;Vanuatuan;Ni Vanuatu|VE VEN Venezuela;Venezuelan;Bolivarian Republic of Venezuela;Venezuela Bolivarian Republic|VN VNM Vietnam;Viet Nam;Vietnamese|VG VGB British Virgin Islands;Virgin Islands British;Virgin Islands UK;BVI|VI VIR U.S. Virgin Islands;Virgin Islands US;United States Virgin Islands;Virgin Islands United States;Virgin Islands of the United States;Virgin Islands American;USVI|WF WLF Wallis and Futuna;Wallis and Futuna Islands|EH ESH Western Sahara;Sahara Western;Sahrawi|YE YEM Yemen;Yemeni;Yemenite|ZM ZMB Zambia;Zambian|ZW ZWE Zimbabwe;Zimbabwean";
  var SHORT = { st: "saint", rep: "republic", dem: "democratic", fed: "federated", is: "islands", isl: "islands", island: "islands", n: "north", s: "south" };
  var LITTLE = /* @__PURE__ */ new Set(["the", "and", "of"]);
  var fold = (t) => t.normalize("NFKD").replace(/[\u0300-\u036f'’‘`´]/g, "");
  function words(t) {
    const out = [];
    let letters2 = "";
    for (const w of [...fold(t).toLowerCase().replace(/&/g, " and ").split(/[^a-z0-9]+/), ""]) {
      if (w.length === 1 && /[a-z]/.test(w)) {
        letters2 += w;
        continue;
      }
      if (letters2) out.push(letters2.length > 1 ? letters2 : SHORT[letters2] ?? letters2);
      letters2 = "";
      if (w && !LITTLE.has(w)) out.push(SHORT[w] ?? w);
    }
    return out;
  }
  var NAMES = /* @__PURE__ */ new Map();
  var ROW = /* @__PURE__ */ new Map();
  for (const r of ROWS.split("|")) {
    const [, iso, iso3, all] = r.match(/^(\w\w) (\w{3}) (.+)$/);
    const names = all.split(";");
    const row = { iso, iso3, name: names[0] };
    ROW.set(iso, row);
    for (const n2 of names) if (!NAMES.has(words(n2).join(" "))) NAMES.set(words(n2).join(" "), row);
  }
  var PARTS = { england: "england", scotland: "scotland", scottish: "scotland", wales: "wales", "northern ireland": "northern ireland", "ireland northern": "northern ireland", "northern irish": "northern ireland" };
  var ELSEWHERE2 = /\b(north|south|east|west|northern|southern|eastern|western|new|minor|outlying|antilles|overseas|territor(y|ies)|other|others|outside|except|excluding|not|non|former|formerly|part|or|democratic|american|british|french|dutch|spanish|portuguese|islands)\b/;
  var TITLE = /* @__PURE__ */ new Set(["republic", "kingdom", "federal", "federative", "islamic", "state", "sultanate", "hashemite", "bolivarian", "plurinational", "socialist", "principality", "commonwealth", "grand", "duchy", "union", "independent", "cooperative", "co", "operative", "oriental"]);
  function byName(w) {
    const k = w.join(" ");
    if (!k) return null;
    if (PARTS[k]) return { iso: "GB", part: PARTS[k] };
    const hit = NAMES.get(k) ?? (w.some((x) => TITLE.has(x)) ? NAMES.get(w.filter((x) => !TITLE.has(x)).join(" ")) : void 0);
    return hit ? { iso: hit.iso } : null;
  }
  function countryOf(text) {
    const raw = text.trim().slice(0, 160);
    if (!raw) return null;
    const all = words(raw);
    const whole = byName(all);
    if (whole) return { ...whole, plain: true };
    const bare = all.filter((w) => !/^\d+$/.test(w));
    const named2 = bare.length < all.length ? byName(bare) : null;
    if (named2) return { ...named2, plain: true };
    for (const [code, rest] of [[bare[0], bare.slice(1)], [bare[bare.length - 1], bare.slice(0, -1)]]) {
      if (!code || code.length > 3 || !rest.length) continue;
      const c = byName(rest);
      if (c && (new RegExp(`(^|[^A-Za-z])${code.toUpperCase()}([^A-Za-z]|$)`).test(raw) || code === c.iso.toLowerCase() || code === ROW.get(c.iso)?.iso3.toLowerCase())) return { ...c, plain: true };
    }
    const bits2 = raw.split(/[()[\]{}|/;:,•·]|\s[-–—]\s/).map((b) => words(b).filter((w) => !/^\d+$/.test(w))).filter((b) => b.length);
    if (bits2.length < 2) return null;
    const known = bits2.map((b) => byName(b));
    const found = known.filter((x) => x !== null);
    if (!found.length || bits2.some((b, i) => !known[i] && ELSEWHERE2.test(b.join(" ")))) return null;
    const isos = new Set(found.map((x) => x.iso));
    if (isos.size === 2 && isos.has("CN")) {
      const own2 = ["HK", "MO", "TW"].find((x) => isos.has(x));
      return own2 ? { iso: own2, plain: false } : null;
    }
    return isos.size === 1 ? { ...found.find((x) => x.part) ?? found[0], plain: found.length === bits2.length } : null;
  }
  var TONGUES = ["de", "fr", "es", "it", "pt", "nl", "sv", "da", "nb", "fi", "pl", "cs", "sk", "hu", "tr", "ro", "el", "ru", "uk", "zh-Hans", "zh-Hant", "ja", "ko", "ar"];
  var letters = (t) => t.toLowerCase().replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f'’‘`´]/g, "").replace(/[^\p{L}]+/gu, " ").trim();
  var ALSO = "CI Elfenbeink\xFCste|GB Gro\xDFbritannien;Grande-Bretagne;Gran Breta\xF1a;Gran Bretagna;Gr\xE3-Bretanha;Groot-Brittanni\xEB;Vereinigtes K\xF6nigreich Gro\xDFbritannien und Nordirland|US Vereinigte Staaten von Amerika;\xC9tats-Unis d'Am\xE9rique;Estados Unidos de Am\xE9rica;Estados Unidos da Am\xE9rica;Stati Uniti d'America;Verenigde Staten van Amerika|RU Russische F\xF6deration;F\xE9d\xE9ration de Russie;Federaci\xF3n de Rusia;Federazione Russa;Federa\xE7\xE3o Russa|CZ Tschechische Republik;R\xE9publique tch\xE8que;Rep\xFAblica Checa;Repubblica Ceca|SK Slowakische Republik;R\xE9publique slovaque|BY Wei\xDFrussland|MD Moldawien;Moldavie|SZ Swasiland|MM Birma;Birmanie|CD Demokratische Republik Kongo;Kongo, Demokratische Republik;Kongo (Dem. Republik);R\xE9publique d\xE9mocratique du Congo;Congo, R\xE9publique d\xE9mocratique du;Congo (R\xE9publique d\xE9mocratique);RD Congo;Rep\xFAblica Democr\xE1tica del Congo|CG Kongo;Republik Kongo;Kongo, Republik;R\xE9publique du Congo;Rep\xFAblica del Congo|KR Republik Korea;Korea, Republik;R\xE9publique de Cor\xE9e;Cor\xE9e (R\xE9publique de);Rep\xFAblica de Corea|KP Korea, Demokratische Volksrepublik|CN Volksrepublik China;China, Volksrepublik;R\xE9publique populaire de Chine;Rep\xFAblica Popular China|TZ Vereinigte Republik Tansania;Tansania, Vereinigte Republik|CV Kap Verde;Cap-Vert|MK Mazedonien;Mac\xE9doine|IR Iran, Islamische Republik|VN Vi\xEAt Nam";
  var LANGUAGES2 = "en fr ar pt es de it nl sw am ha ig yo zu xh af so rw rn ln lg wo ff ti om mg sn ny st tn ts ss ve nr ak tw ee ki kam luo tiv ibb efi bm kr hi ur bn pa ta te ml mr gu kn ne si my km lo zh ja ko vi th id ms fil jv fa ps ku tr az uz kk ky tg tk mn ru uk be pl cs sk hu ro bg sr hr bs sl mk sq el he hy ka sv da nb nn fi et lv lt is ga cy ca eu gl mt lb la ht".split(" ");
  var told = {};
  function abroad(kind) {
    const had = told[kind];
    if (had) return had;
    const all = told[kind] = /* @__PURE__ */ new Map();
    const add = (name, code) => {
      const n2 = letters(name);
      if (n2) all.set(n2, all.has(n2) && all.get(n2) !== code ? null : code);
    };
    for (const l of kind === "language" ? ["en", ...TONGUES] : TONGUES)
      try {
        const names = new Intl.DisplayNames([l], { type: kind, fallback: "none" });
        for (const code of kind === "language" ? LANGUAGES2 : ROW.keys()) add(names.of(code) ?? "", code);
      } catch {
      }
    if (kind === "region")
      for (const r of ALSO.split("|"))
        for (const n2 of r.slice(3).split(";")) all.set(letters(n2), r.slice(0, 2));
    return all;
  }
  var named = (kind, text) => {
    if (text.length > 80) return null;
    const all = abroad(kind);
    return all.get(letters(text)) ?? all.get(letters(text.replace(/\s*[([].*$/, ""))) ?? null;
  };
  var countryAbroad = (text) => named("region", text);
  var languageOf = (text) => named("language", text);
  var CODES = new Map([...ROW.values()].flatMap((r) => [[r.iso, r.iso], [r.iso3, r.iso]]));
  var countryByCode = (code) => CODES.get(code) ?? null;
  var BY = new Map(ROWS.split("|").map((r) => [r.slice(0, 2), r.slice(7).split(";")]));
  var countryNames = (iso) => BY.get(iso) ?? [];

  // src/lib/same-answer.ts
  var flat = (s2) => s2.normalize("NFKD").replace(/[\u0300-\u036f'’‘`´]/g, "").toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
  var ALIASES = {
    male: ["man", "m", "male m", "mannlich", "homme", "masculin", "masculino", "hombre", "maschio", "maschile", "mannelijk", "mand", "mann", "mies", "mezczyzna", "muz", "ferfi", "erkek"],
    female: ["woman", "f", "female f", "weiblich", "femme", "feminin", "femenino", "mujer", "femmina", "femminile", "feminino", "vrouwelijk", "vrouw", "kvinna", "kvinde", "kvinne", "nainen", "kobieta", "zena", "kadin"],
    yes: ["true", "y", "oui", "si", "ja", "sim", "tak", "ano", "igen", "evet", "kylla", "da"],
    no: ["false", "n", "non", "nein", "nao", "nee", "nej", "nei", "nie", "ne", "nem", "hayir", "ei", "nu"],
    "prefer not to say": ["prefer not to answer", "decline to answer", "rather not say", "do not wish to disclose", "i prefer not to say", "not disclosed", "decline to state", "prefer not to disclose", "keine angabe"],
    "non binary": ["nonbinary", "non binary person"],
    "another gender": ["other gender", "gender not listed", "prefer to self describe", "self describe"],
    single: ["s", "never married", "unmarried", "ledig", "celibataire", "soltero", "soltera", "solteiro", "solteira", "celibe", "nubile", "ongehuwd"],
    married: ["m", "verheiratet", "marie", "mariee", "casado", "casada", "sposato", "sposata", "gehuwd", "gift"],
    divorced: ["d", "geschieden", "divorce", "divorcee", "divorciado", "divorciada", "divorziato", "divorziata", "gescheiden"],
    widowed: ["w", "widow", "widower", "verwitwet", "veuf", "veuve", "viudo", "viuda", "vedovo", "vedova"],
    "full time": ["fulltime", "ft"],
    "part time": ["parttime", "pt"],
    "search engine": ["internet search", "internet", "google", "web search", "online search", "search engine google", "online"],
    "school website": ["university website", "website", "university web site", "the university website", "institution website", "web site"],
    "social media": ["facebook", "instagram", "linkedin", "twitter", "x", "tiktok", "youtube"],
    "friend or family": ["friend", "family", "friends or family", "word of mouth", "recommendation"],
    "education fair": ["fair", "exhibition", "recruitment fair", "education exhibition", "event"],
    rankings: ["league tables", "league table", "ranking", "university rankings"],
    myself: ["self", "applicant", "i am the applicant", "the applicant", "student", "individual", "me", "for myself", "on my own behalf"]
  };
  var aliases = (v) => {
    const hit = Object.entries(ALIASES).find(([k, al]) => k === v || al.includes(v));
    return hit ? [hit[0], ...hit[1]] : [];
  };
  function namesFor(value) {
    const v = flat(value);
    const c = countryOf(value);
    return (c && !c.part ? countryNames(c.iso) : aliases(v)).filter((x) => flat(x) !== v && x.length > 1);
  }
  var MONTHS2 = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  function monthOf(n2) {
    const w = n2.split(" ").filter((x) => !/^\d+$/.test(x));
    return w.length === 1 ? MONTHS2.findIndex((m) => m === w[0] || m.slice(0, 3) === w[0] || m === "september" && w[0] === "sept") : -1;
  }
  var SPELT = {
    autumn: "fall",
    automne: "fall",
    otono: "fall",
    herbst: "fall",
    sept: "september",
    jan: "january",
    printemps: "spring",
    primavera: "spring",
    fruhling: "spring",
    hiver: "winter",
    invierno: "winter",
    ete: "summer",
    verano: "summer",
    sommer: "summer",
    masters: "master",
    bachelors: "bachelor",
    doctorate: "doctor",
    doctoral: "doctor",
    postgraduate: "graduate",
    postgrad: "graduate",
    pg: "graduate",
    ug: "undergraduate",
    undergrad: "undergraduate",
    programme: "program",
    hons: "honours",
    honors: "honours"
  };
  var KIND = {
    msc: "master",
    ma: "master",
    mba: "master",
    meng: "master",
    mphil: "master",
    mres: "master",
    llm: "master",
    med: "master",
    mfa: "master",
    mph: "master",
    mpa: "master",
    mpp: "master",
    ms: "master",
    bsc: "bachelor",
    ba: "bachelor",
    beng: "bachelor",
    llb: "bachelor",
    bba: "bachelor",
    bed: "bachelor",
    btech: "bachelor",
    bs: "bachelor",
    bfa: "bachelor",
    phd: "doctor",
    dphil: "doctor",
    edd: "doctor",
    september: "fall",
    january: "spring"
  };
  var LITTLE2 = /* @__PURE__ */ new Set(["the", "a", "an", "of", "and", "or", "for", "in", "to", "with", "s"]);
  var TERMS = /* @__PURE__ */ new Set(["term", "intake", "session", "semester", "entry", "start", "starting", "year", "time", "quarter", "trimester"]);
  var PLAIN = /* @__PURE__ */ new Set(["degree", "program", "study", "studie", "language", "level", "state", "province", "region", "country", "county", "city", "district", "statu", "mode", "course", "citizen", "citizenship", "national", "nationality", "equivalent", "honour", "division", "only", "option", "type", "i", "do", "am", "have"]);
  var TURNS = /^(not|no|non|never|without|none|dont|doesnt|isnt|havent|cannot|cant|neither|nor|outside|except|excluding|other|others|than|former|formerly|previous|previously|ex|pre|anti|half|step|foster|adoptive|law|grand|great|some|partial|incomplete|pending|expected|joint|dual|associate|assistant|vice|deputy|north|south|east|west|northern|southern|eastern|western|new|upper|lower|minor|outlying|greater|inner|central)$/;
  var stem = (w) => w.length > 4 && /[^sui]s$/.test(w) ? w.slice(0, -1) : w;
  function seq(t) {
    const out = [];
    for (const x of flat(t.replace(/\bfull[\s-]?time\b/gi, "fulltime").replace(/\bpart[\s-]?time\b/gi, "parttime")).split(" ")) {
      if (!x || LITTLE2.has(x) || TERMS.has(x)) continue;
      const w = stem(SPELT[x] ?? x);
      if (w !== out[out.length - 1]) out.push(w);
    }
    return out;
  }
  var kin = (a, b) => a === b || KIND[a] === b || KIND[b] === a;
  var same = (a, b) => a.length === b.length && a.every((w, i) => kin(w, b[i]));
  var within = (a, b) => {
    for (let i = 0; a.length && i + a.length <= b.length; i++) if (a.every((w, k) => kin(w, b[i + k]))) return i;
    return -1;
  };
  var bits = (t) => t.split(/[()[\]{}|/;:,•·]|\s[-–—]\s/).map((b) => b.trim()).filter((b) => flat(b));
  var SCHOOL = /\b(universit\w*|universidad\w*|college|institut\w*|polytechnic\w*|politec\w*|academy|hochschule|ecole|seminary|conservatoire)\b/;
  function sameSchool(value, option) {
    const a = seq(value);
    const b = seq(option);
    if (same(a, b)) return true;
    const theirs = bits(option);
    const i = theirs.findIndex((x) => same(a, seq(x)));
    if (i >= 0 && theirs.every((x, k) => k === i || !SCHOOL.test(flat(x)))) return true;
    const mine = bits(value);
    if (mine.length > 1 && SCHOOL.test(flat(mine[0])) && mine.slice(1).every((x) => !SCHOOL.test(flat(x))) && (same(seq(mine[0]), b) || theirs.length > 1 && same(seq(mine[0]), seq(theirs[0])) && mine.slice(1).some((x) => theirs.slice(1).some((y) => same(seq(x), seq(y)))))) return true;
    return within(a, b) === 0 && !!countryOf(flat(option).split(" ").slice(-(b.length - a.length)).join(" "));
  }
  function near(a, value, option) {
    const NO = { sure: 0, extra: 0 };
    const b = seq(option);
    if (!a.length || !b.length) return NO;
    if (same(a, b) || a.length === b.length && a.every((w) => b.some((x) => kin(w, x))) && b.every((w) => a.some((x) => kin(w, x)))) return { sure: 3, extra: 0 };
    const v = flat(value);
    const o = flat(option);
    if (o.length >= 25 && v.startsWith(o) && /[a-z0-9]{4}$/.test(o) && /^[a-z0-9]/.test(v.slice(o.length)) || v.length >= 190 && o.startsWith(v)) return { sure: 3, extra: 0 };
    const extra = Math.abs(b.length - a.length) || 1;
    const over = (long, short) => {
      const at = within(short, long);
      return at >= 0 && [...long.slice(0, at), ...long.slice(at + short.length)].every((w) => PLAIN.has(w) || /^\d+$/.test(w));
    };
    if (over(b, a) || over(a, b)) return { sure: 2, extra };
    const theirs = bits(option);
    const i = theirs.length > 1 ? theirs.findIndex((x) => over(seq(x), a)) : -1;
    if (i >= 0 && !theirs.slice(0, i).some((x) => seq(x).some((w) => TURNS.test(w)))) return { sure: 2, extra };
    const mine = value.includes("/") ? [] : bits(value);
    return mine.length > 1 && same(seq(mine[0]), b) ? { sure: 2, extra } : NO;
  }
  function country(c, options) {
    let at = options.map((o) => ({ o, c: countryOf(o) })).filter((x) => x.c !== null);
    if (at.length < Math.min(3, options.length)) {
      const there = options.map((o) => ({ o, c: countryOf(o) ?? (countryAbroad(o) ? { iso: countryAbroad(o), plain: true } : null) })).filter((x) => x.c !== null);
      if (there.length > at.length) at = there;
    }
    if (!at.length) return null;
    const here2 = at.filter((x) => x.c.iso === c.iso);
    const own2 = here2.filter((x) => x.c.part === c.part);
    const left = own2.length || !c.part ? own2 : here2.filter((x) => !x.c.part);
    const clear = left.length > 1 ? left.filter((x) => x.c.plain) : left;
    return { hit: clear.length === 1 ? clear[0].o : null };
  }
  var PROMPT = /^(select|choose|please|pick|bitte|veuillez|selecciona|seleccione|elija|scegli|selecione)\b|^$/;
  function sameOption(value, options, sure = 2) {
    const v = flat(value);
    if (!value.trim() || !options.length) return null;
    const opts = options.map((o) => ({ o, n: flat(o) })).filter((x) => !PROMPT.test(x.n));
    const exact = v && opts.find((x) => x.n === v);
    if (exact) return exact.o;
    const c = countryOf(value);
    const land = c && country(c, options.filter((o) => o.trim()));
    if (land && (land.hit || !languageOf(value))) return land.hit;
    if (!v) return null;
    const other = aliases(v);
    const also = other.length ? opts.find((x) => other.includes(x.n)) : void 0;
    if (also) return also.o;
    if (v === "yes" || v === "no") {
      const says = new RegExp(`^\\W*${v}\\b\\s*([,;:.!/|(\u2013\u2014-]|(i|we|it|my|the|this|he|she|they|not|thank)\\b)`, "i");
      const both = (o) => [["yes", "no"], ["y", "n"]].some((p) => p.every((w) => bits(o).some((b) => flat(b) === w)));
      const hits = opts.filter((x) => (says.test(x.o) || bits(x.o).some((b) => other.includes(flat(b)))) && !both(x.o));
      return hits.length === 1 ? hits[0].o : null;
    }
    const m = /^\d{1,2}$/.test(v) ? Number(v) - 1 : monthOf(v);
    if (m >= 0 && m < 12) {
      const months = opts.filter((x) => monthOf(x.n) === m);
      if (months.length === 1 && opts.filter((x) => monthOf(x.n) >= 0).length > (sure === 3 ? 0 : 1)) return months[0].o;
      const figure = opts.filter((x) => /^\d{1,2}$/.test(x.n) && Number(x.n) === m + 1);
      if (figure.length === 1) return figure[0].o;
    }
    if (SCHOOL.test(v)) {
      const schools = opts.filter((x) => sameSchool(value, x.o));
      return schools.length === 1 ? schools[0].o : null;
    }
    const l = languageOf(value);
    if (l) {
      const there = opts.length === options.filter((o) => o.trim()).length ? opts.map((x) => x.o) : options;
      const hits = there.filter((o) => languageOf(o) === l);
      if (hits.length === 1) return hits[0];
    }
    const a = seq(value);
    const all = opts.map((x) => ({ o: x.o, ...near(a, value, x.o) })).filter((x) => x.sure >= sure);
    const top = Math.max(0, ...all.map((x) => x.sure));
    const best = all.filter((x) => x.sure === top).sort((x, y) => x.extra - y.extra);
    if (best.length === 1 || best.length > 1 && best[0].extra < best[1].extra) return best[0].o;
    if (sure < 3 && opts.length > 2 && opts.every((x) => /^[a-z]{3,4}$/.test(x.n))) {
      const hits = opts.filter((x) => v.startsWith(x.n));
      if (hits.length === 1) return hits[0].o;
    }
    return null;
  }
  function shownAs(shows, text) {
    const s2 = flat(shows);
    const t = flat(text);
    if (!s2) return false;
    if (s2 === t || ` ${s2} `.includes(` ${t} `) || s2.length > 2 && t.startsWith(`${s2} `) || /(…|\.\.\.)\s*$/.test(shows) && s2.length > 2 && t.startsWith(s2)) return true;
    if (!/^[A-Z]{2,3}$/.test(shows.trim())) return false;
    const c = countryOf(text);
    const code = countryByCode(shows.trim());
    return !c || !code || code === c.iso;
  }
  function nearest(wants, options, n2) {
    if (options.length <= n2) return options;
    const parts = (t) => {
      const x = ` ${flat(t)} `;
      return new Set(Array.from({ length: Math.max(0, x.length - 2) }, (_, i) => x.slice(i, i + 3)));
    };
    const sought = [...new Set(wants.flatMap((w) => [w, ...namesFor(w)]))].map(parts).filter((w) => w.size);
    const like = (o) => {
      if (/^\W*(other|another|not listed|not on (the|this) list|none|n\/a|not applicable)\b/i.test(o)) return 1;
      const p = [...parts(o)];
      return Math.max(0, ...sought.map((w) => 2 * p.filter((x) => w.has(x)).length / (p.length + w.size)));
    };
    return options.map((o, i) => ({ o, i, s: like(o) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n2).sort((a, b) => a.i - b.i).map((x) => x.o);
  }

  // src/lib/dial-codes.ts
  var ROWS2 = "AF 93 Afghanistan|AL 355 Albania|DZ 213 Algeria|AS 1684 American Samoa|AD 376 Andorra|AO 244 Angola|AI 1264 Anguilla|AG 1268 Antigua and Barbuda|AR 54 Argentina|AM 374 Armenia|AW 297 Aruba|AU 61 Australia|AT 43 Austria|AZ 994 Azerbaijan|BS 1242 Bahamas|BH 973 Bahrain|BD 880 Bangladesh|BB 1246 Barbados|BY 375 Belarus|BE 32 Belgium|BZ 501 Belize|BJ 229 Benin|BM 1441 Bermuda|BT 975 Bhutan|BO 591 Bolivia|BA 387 Bosnia and Herzegovina|BW 267 Botswana|BR 55 Brazil|VG 1284 British Virgin Islands|BN 673 Brunei|BG 359 Bulgaria|BF 226 Burkina Faso|BI 257 Burundi|KH 855 Cambodia|CM 237 Cameroon|CA 1 Canada|CV 238 Cape Verde|KY 1345 Cayman Islands|CF 236 Central African Republic|TD 235 Chad|CL 56 Chile|CN 86 China|CO 57 Colombia|KM 269 Comoros|CG 242 Congo|CD 243 Democratic Republic of the Congo|CK 682 Cook Islands|CR 506 Costa Rica|CI 225 C\xF4te d'Ivoire|HR 385 Croatia|CU 53 Cuba|CW 599 Cura\xE7ao|CY 357 Cyprus|CZ 420 Czechia|DK 45 Denmark|DJ 253 Djibouti|DM 1767 Dominica|DO 1809 Dominican Republic|EC 593 Ecuador|EG 20 Egypt|SV 503 El Salvador|GQ 240 Equatorial Guinea|ER 291 Eritrea|EE 372 Estonia|SZ 268 Eswatini|ET 251 Ethiopia|FK 500 Falkland Islands|FO 298 Faroe Islands|FJ 679 Fiji|FI 358 Finland|FR 33 France|GF 594 French Guiana|PF 689 French Polynesia|GA 241 Gabon|GM 220 Gambia|GE 995 Georgia|DE 49 Germany|GH 233 Ghana|GI 350 Gibraltar|GR 30 Greece|GL 299 Greenland|GD 1473 Grenada|GP 590 Guadeloupe|GU 1671 Guam|GT 502 Guatemala|GN 224 Guinea|GW 245 Guinea-Bissau|GY 592 Guyana|HT 509 Haiti|HN 504 Honduras|HK 852 Hong Kong|HU 36 Hungary|IS 354 Iceland|IN 91 India|ID 62 Indonesia|IR 98 Iran|IQ 964 Iraq|IE 353 Ireland|IL 972 Israel|IT 39 Italy|JM 1876 Jamaica|JP 81 Japan|JO 962 Jordan|KZ 77 Kazakhstan|KE 254 Kenya|KI 686 Kiribati|XK 383 Kosovo|KW 965 Kuwait|KG 996 Kyrgyzstan|LA 856 Laos|LV 371 Latvia|LB 961 Lebanon|LS 266 Lesotho|LR 231 Liberia|LY 218 Libya|LI 423 Liechtenstein|LT 370 Lithuania|LU 352 Luxembourg|MO 853 Macau|MG 261 Madagascar|MW 265 Malawi|MY 60 Malaysia|MV 960 Maldives|ML 223 Mali|MT 356 Malta|MH 692 Marshall Islands|MQ 596 Martinique|MR 222 Mauritania|MU 230 Mauritius|MX 52 Mexico|FM 691 Micronesia|MD 373 Moldova|MC 377 Monaco|MN 976 Mongolia|ME 382 Montenegro|MS 1664 Montserrat|MA 212 Morocco|MZ 258 Mozambique|MM 95 Myanmar|NA 264 Namibia|NR 674 Nauru|NP 977 Nepal|NL 31 Netherlands|NC 687 New Caledonia|NZ 64 New Zealand|NI 505 Nicaragua|NE 227 Niger|NG 234 Nigeria|KP 850 North Korea|MK 389 North Macedonia|NO 47 Norway|OM 968 Oman|PK 92 Pakistan|PW 680 Palau|PS 970 Palestine|PA 507 Panama|PG 675 Papua New Guinea|PY 595 Paraguay|PE 51 Peru|PH 63 Philippines|PL 48 Poland|PT 351 Portugal|PR 1787 Puerto Rico|QA 974 Qatar|RE 262 R\xE9union|RO 40 Romania|RU 7 Russia|RW 250 Rwanda|KN 1869 Saint Kitts and Nevis|LC 1758 Saint Lucia|VC 1784 Saint Vincent and the Grenadines|WS 685 Samoa|SM 378 San Marino|ST 239 S\xE3o Tom\xE9 and Pr\xEDncipe|SA 966 Saudi Arabia|SN 221 Senegal|RS 381 Serbia|SC 248 Seychelles|SL 232 Sierra Leone|SG 65 Singapore|SK 421 Slovakia|SI 386 Slovenia|SB 677 Solomon Islands|SO 252 Somalia|ZA 27 South Africa|KR 82 South Korea|SS 211 South Sudan|ES 34 Spain|LK 94 Sri Lanka|SD 249 Sudan|SR 597 Suriname|SE 46 Sweden|CH 41 Switzerland|SY 963 Syria|TW 886 Taiwan|TJ 992 Tajikistan|TZ 255 Tanzania|TH 66 Thailand|TL 670 Timor-Leste|TG 228 Togo|TO 676 Tonga|TT 1868 Trinidad and Tobago|TN 216 Tunisia|TR 90 Turkey|TM 993 Turkmenistan|TC 1649 Turks and Caicos Islands|TV 688 Tuvalu|UG 256 Uganda|UA 380 Ukraine|AE 971 United Arab Emirates|GB 44 United Kingdom|US 1 United States|UY 598 Uruguay|UZ 998 Uzbekistan|VU 678 Vanuatu|VA 379 Vatican City|VE 58 Venezuela|VN 84 Vietnam|VI 1340 U.S. Virgin Islands|YE 967 Yemen|ZM 260 Zambia|ZW 263 Zimbabwe";
  var DIALS = ROWS2.split("|").map((r) => {
    const [, iso, code, name] = r.match(/^(\w\w) (\d+) (.+)$/);
    return { iso, code, name };
  });
  var CANADA = new Set("204 226 236 249 250 257 263 289 306 343 354 365 367 368 382 403 416 418 428 431 437 438 450 468 474 506 514 519 548 579 581 584 587 604 613 639 647 672 683 705 709 742 753 778 780 782 807 819 825 867 873 879 902 905 942".split(" "));
  var longest = [...DIALS].sort((a, b) => b.code.length - a.code.length);
  function splitPhone(value) {
    const t = value.trim().replace(/^00(?=[1-9])/, "+");
    if (!t.startsWith("+")) return null;
    const digits2 = t.replace(/\D/g, "");
    if (digits2.length < 7 || digits2.length > 16) return null;
    let d = longest.find((x) => digits2.startsWith(x.code));
    if (!d) return null;
    if (d.code === "1") d = DIALS.find((x) => x.iso === (CANADA.has(digits2.slice(1, 4)) ? "CA" : "US"));
    const calling = d.code.startsWith("1") ? "1" : d.iso === "KZ" ? "7" : d.code;
    const rest = digits2.slice(calling.length);
    const national = d.iso === "IT" ? rest : rest.replace(/^0/, "");
    return { ...d, calling, national, full: `+${calling}${national}` };
  }

  // src/lib/engine-controls.ts
  var FAILED = { ok: false };
  var sel = (id) => `[data-am-id="${id}"]`;
  var flat2 = (t) => t.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9+]+/g, " ").trim();
  var digits = (t) => t.replace(/\D/g, "");
  var am = (page, name, ...args) => amIn(frameOf(page), name, ...args);
  function amIn(frame, name, ...args) {
    return frame.evaluate(
      (a) => {
        const w = window;
        return w.__am && w.__am[a.name] ? w.__am[a.name](...a.args) : null;
      },
      { name, args }
    ).catch(() => null);
  }
  var tap = (page, id) => frameOf(page).click(sel(id), { timeout: 2500 }).then(() => true, () => am(page, "press", id));
  function fit(want, opts, sure = 2) {
    const live = opts.filter((o) => !o.off);
    const w = flat2(want);
    const exact = live.find((o) => flat2(o.text) === w);
    if (exact) return exact;
    const best = sameOption(want, live.map((o) => o.text), sure);
    if (best) return live.find((o) => o.text === best) ?? null;
    return live.find((o) => /^\W*(add|create|use|enter|other)\b/i.test(o.text) && flat2(o.text).includes(w) && o.text.length < want.length + 24) ?? null;
  }
  function searches(want) {
    const words2 = want.split(/[\s,/()-]+/).filter((w) => w.length > 3 && !/^(university|college|institute|school|state|states|republic|democratic|people'?s|federal|kingdom|united|north|south|east|west|northern|southern|eastern|western|with|from|degree)$/i.test(w));
    const telling = [...words2].sort((a, b) => b.length - a.length)[0];
    return [.../* @__PURE__ */ new Set([want, ...namesFor(want).slice(0, 2), telling ?? "", want.slice(0, 4).trim()])].filter((x) => x.length > 1);
  }
  async function openList(page, id, ms) {
    const at = await am(page, "begin", id);
    if (!at) return null;
    const ways = [
      () => tap(page, at.press),
      () => am(page, "press", at.press),
      async () => {
        const arrow = await am(page, "opener", id);
        return arrow ? tap(page, arrow) : null;
      },
      () => am(page, "leave", id, "ArrowDown")
    ];
    let list = null;
    if (at.open) {
      list = await am(page, "look", id, 350);
      if (list && !list.gone && list.opts.length) return { at, list };
    }
    for (const [i, open2] of ways.entries()) {
      await open2();
      list = await am(page, "look", id, i ? 450 : ms);
      if (!list || list.gone) return null;
      if (list.opts.length || list.none || list.box) return { at, list };
    }
    return list ? { at, list } : null;
  }
  async function readLists(page, fields, budgetMs = 25e3) {
    const until = Date.now() + budgetMs;
    for (const f of fields.filter((x) => (x.how === "list" || x.aria) && (x.options ?? []).filter(Boolean).length < 2).slice(0, 16)) {
      let texts = [];
      let some = false;
      if (Date.now() < until) {
        const o = await openList(page, f.id, f.combo ? 700 : 1400);
        texts = o?.list.opts.map((x) => x.text) ?? [];
        some = !!o?.list.partial;
        if (some && !o?.list.box) {
          texts = await am(page, "readAll", f.id, 5e3) ?? texts;
          some = texts.length >= 400;
        }
        await am(page, "shut", f.id);
      }
      if (texts.length && !some) {
        f.options = texts;
        await am(page, "keep", f.id, texts);
      } else if (f.type === "select") {
        f.type = "text";
        f.combo = true;
        delete f.options;
      }
    }
  }
  async function pressChoice(page, id, hit, was) {
    const ok = (t2) => !!t2 && (t2.ok || !!t2.changed && shownAs(t2.shows, hit.text));
    await tap(page, hit.id);
    let t = await am(page, "took", id, hit.text, was, 1e3);
    if (ok(t)) return t.shows || hit.text;
    const again = (await am(page, "look", id, 350))?.opts.find((o) => o.text === hit.text);
    if (again) {
      await am(page, "press", again.id);
      t = await am(page, "took", id, hit.text, was, 900);
      if (ok(t)) return t.shows || hit.text;
    }
    if (await am(page, "setNative", id, hit.text)) {
      t = await am(page, "took", id, hit.text, was, 600);
      if (ok(t)) return t.shows || hit.text;
    }
    return null;
  }
  async function chooseFrom(page, id, want, opts = {}) {
    const opened = await openList(page, id, 1200);
    if (!opened) return FAILED;
    const { at } = opened;
    let list = opened.list;
    if (at.shows && (flat2(at.shows) === flat2(want) || sameOption(want, [at.shows], 3))) {
      await am(page, "shut", id);
      return { ok: true, shows: at.shows };
    }
    const offered = /* @__PURE__ */ new Set();
    const see = (l) => {
      list = l;
      for (const o of l.opts) offered.add(o.text);
    };
    const down = async (from, ms) => {
      const texts = new Set(from.opts.map((o) => o.text));
      let now = from;
      let all = !from.partial;
      for (const end = Date.now() + ms; !all && Date.now() < end; ) {
        const next = await am(page, "more", id, now.opts[0]?.id);
        if (!next?.opts.length) {
          all = true;
          break;
        }
        now = next;
        see({ ...next, sig: list.sig });
        for (const o of next.opts) texts.add(o.text);
        const hit2 = fit(want, next.opts, 3);
        if (hit2) return hit2;
      }
      const near2 = all ? sameOption(want, [...texts]) : null;
      if (!near2) return null;
      now = from.partial ? await am(page, "more", id, now.opts[0]?.id, true) : now;
      for (const end = Date.now() + ms; now?.opts.length && Date.now() < end; now = await am(page, "more", id, now.opts[0].id)) {
        const hit2 = now.opts.find((o) => o.text === near2);
        if (hit2) return hit2;
      }
      return null;
    };
    see(list);
    let everListed = list.opts.length > 0 || list.none;
    let typed = null;
    let hit = fit(want, list.opts, list.partial || list.box ? 3 : 2);
    const found = /* @__PURE__ */ new Set();
    if (!hit && list.box) {
      let same2 = 0;
      for (const words2 of searches(want)) {
        typed = list.box ?? typed;
        if (!await am(page, "type", typed, words2)) break;
        let next = await am(page, "look", id, 2400, list.sig);
        if (next && !next.opts.length && !next.none && await am(page, "searchy", typed)) {
          await am(page, "leave", typed, "Enter");
          next = await am(page, "look", id, 2400, list.sig);
        }
        if (!next || next.gone) break;
        same2 = next.opts.length && next.sig === list.sig ? same2 + 1 : 0;
        if (!same2) for (const o of next.opts) found.add(o.text);
        list = next;
        everListed ||= next.opts.length > 0 || next.none;
        hit = fit(want, next.opts, next.partial ? 3 : 2) ?? (next.partial && !same2 ? await down(next, 2500) : null);
        if (hit || !everListed || same2 > 1) break;
      }
      if (!hit && typed && everListed) {
        await am(page, "type", typed, "");
        see(await am(page, "look", id, 700) ?? list);
      }
    }
    if (!hit && list.opts.length) hit = fit(want, list.opts, list.partial ? 3 : 2) ?? (list.partial ? await down(list, 9e3) : null);
    if (hit) {
      const shows = await pressChoice(page, id, hit, at.shows);
      await am(page, "shut", id);
      if (shows !== null) return { ok: true, shows };
    }
    if (!hit && !everListed && typed && opts.free !== false) {
      await am(page, "type", typed, want);
      await am(page, "leave", id);
      await sleep(250);
      const shows = await am(page, "shows", id) ?? "";
      if (flat2(shows) === flat2(want)) return { ok: true, shows };
    }
    if (typed) await am(page, "type", typed, "");
    await am(page, "shut", id);
    await am(page, "leave", id);
    return { ok: false, ...hit ? {} : { unfit: nearest([want], [.../* @__PURE__ */ new Set([...found, ...offered])], 60) } };
  }
  var SUGGESTS = /\b(school|college|university|institution|employer|company|organi[sz]ation|city|town|address|country|nationality|citizenship|language|occupation|major|field of study|course|programme?)\b/i;
  async function putSuggested(page, id, want) {
    await am(page, "begin", id);
    if (!await am(page, "type", id, want)) return null;
    const list = await am(page, "look", id, 650);
    const hit = list && !list.gone && list.opts.length ? fit(want, list.opts) : null;
    const shows = hit ? await pressChoice(page, id, hit, "") : null;
    if (list?.opts.length) await am(page, "shut", id);
    await am(page, "leave", id);
    if (shows !== null) return { ok: true, shows };
    const kept = await am(page, "shows", id) ?? "";
    return flat2(kept) === flat2(want) ? { ok: true, shows: kept } : null;
  }
  async function putLookup(page, field, want) {
    const id = field.id;
    const home = frameOf(page);
    const was = await am(page, "shows", id) ?? "";
    const glass = await am(page, "seeker", id);
    if (!glass) return FAILED;
    for (const f of await page.frames()) await f.evaluate(() => void (window.__amWas = true), void 0).catch(() => {
    });
    if (!await tap(page, glass)) return FAILED;
    const there = async () => {
      for (const f of await page.frames()) {
        if (f.isMain || !/^(https?|about|blob)/.test(f.url())) continue;
        const known = await f.evaluate(() => !!window.__amWas, void 0).catch(() => true);
        if (known) continue;
        await f.helper().catch(() => {
        });
        const w2 = await amIn(f, "seek", true);
        if (w2 && (w2.box || w2.rows.length)) return { f, w: w2 };
      }
      const w = await amIn(home, "seek", false);
      return w && (w.box || w.rows.length) ? { f: home, w } : null;
    };
    const until = async (ok, ms) => {
      let x = await there();
      for (let t = 0; !ok(x) && t < ms; t += 200) {
        await sleep(200);
        x = await there();
      }
      return x;
    };
    let at = await until((x) => !!x, 6e3);
    if (!at) return FAILED;
    const press2 = (f, what) => f.click(sel(what), { timeout: 2500 }).then(() => true, () => amIn(f, "press", what));
    const line = (w) => {
      const names = [want, ...namesFor(want)].map(flat2);
      const same2 = w.rows.find((r) => r.cells.some((c) => names.includes(flat2(c))));
      if (same2) return same2;
      const texts = w.rows.map((r) => [...r.cells].sort((a, b) => b.length - a.length)[0]);
      const best = sameOption(want, texts);
      return best ? w.rows[texts.indexOf(best)] : void 0;
    };
    let hit = line(at.w);
    for (const words2 of hit || !at.w.box ? [] : searches(want)) {
      const { f, w } = at;
      if (w.by) await amIn(f, "setNative", w.by.id, w.by.text);
      if (!w.box || !await amIn(f, "type", w.box, words2)) break;
      if (w.go) await press2(f, w.go);
      else await amIn(f, "leave", w.box, "Enter");
      const next = await until((x) => !!x && x.w.sig !== w.sig && x.w.rows.length > 0, 4e3);
      if (!next) break;
      at = next;
      hit = line(at.w);
      if (hit) break;
    }
    if (!hit) {
      if (at.w.cancel) await press2(at.f, at.w.cancel);
      await sleep(300);
      return { ok: false, ...at.w.box ? {} : { unfit: nearest([want], at.w.rows.map((r) => r.cells.join(" \xB7 ")), 60) } };
    }
    await press2(at.f, hit.id);
    await sleep(300);
    const left = await there();
    if (left?.w.done) await press2(left.f, left.w.done);
    for (let i = 0; i < 25; i++) {
      const shows = await am(page, "shows", id) || (field.name ? await am(page, "showsNamed", field.name) : "") || "";
      if (shows && (shows !== was || flat2(shows) === flat2(want))) return { ok: true, shows };
      await sleep(200);
    }
    return FAILED;
  }
  var ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
  var SHORT2 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var PIECE = "(?:d{1,2}|t{1,2}|g{1,2}|m{1,4}|y{4}|y{2}|a{4}|j{4}|j{1,2})";
  var SPELLED = new RegExp(`(?<![a-z])(${PIECE})([\\s./-]{1,2})(${PIECE})\\2(${PIECE})(?![a-z])`, "i");
  var PHP = /^\s*([djmnMFYy])([\s./-]{1,2})([djmnMFYy])\2([djmnMFYy])\s*$/;
  var TEMPLATE = /(?<!\d)(\d{1,4})([./-])(\d{1,2})\2(\d{1,4})(?!\d)/;
  function writtenAs(iso, says) {
    const [, y, m, d] = iso.match(ISO);
    const part = (p) => {
      const c = p[0].toLowerCase();
      if (c === "m") return ["m", p.length === 1 ? String(Number(m)) : p.length === 2 ? m : p.length === 3 ? SHORT2[Number(m) - 1] : LONG[Number(m) - 1]];
      if (c === "y" || c === "a" || c === "j" && p.length === 4) return ["y", p.length === 2 ? y.slice(2) : y];
      return ["d", p.length === 1 ? String(Number(d)) : d];
    };
    const php = says.match(PHP);
    if (php && new Set([php[1], php[3], php[4]].map((x) => /[dj]/.test(x) ? "d" : /[yY]/.test(x) ? "y" : "m")).size === 3) {
      const one = (c) => ({ d, j: String(Number(d)), m, n: String(Number(m)), M: SHORT2[Number(m) - 1], F: LONG[Number(m) - 1], Y: y, y: y.slice(2) })[c];
      return [one(php[1]), one(php[3]), one(php[4])].join(php[2]);
    }
    const sp = says.match(SPELLED);
    if (sp) {
      const [a, b, c] = [part(sp[1]), part(sp[3]), part(sp[4])];
      if ((/* @__PURE__ */ new Set([a[0], b[0], c[0]])).size === 3) return [a[1], b[1], c[1]].join(sp[2]);
    }
    const words2 = says.match(/\b(day|month|year|tag|monat|jahr|jour|mois|ann[eé]e)([./\s-])(day|month|year|tag|monat|jahr|jour|mois|ann[eé]e)\2(day|month|year|tag|monat|jahr|jour|mois|ann[eé]e)\b/i);
    if (words2) return [words2[1], words2[3], words2[4]].map((w) => /^(day|tag|jour)$/i.test(w) ? d : /^mo/i.test(w) ? m : y).join(words2[2]);
    if (/\b\d{1,2}[\s-](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s-,]+\d{4}\b/i.test(says)) return `${d}${/\d-[a-z]/i.test(says) ? "-" : " "}${SHORT2[Number(m) - 1]}${/\d-[a-z]/i.test(says) ? "-" : " "}${y}`;
    if (/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2},? \d{4}\b/i.test(says)) return `${SHORT2[Number(m) - 1]} ${d}, ${y}`;
    const ex = says.match(TEMPLATE);
    if (ex) {
      const [a, b, c] = [ex[1], ex[3], ex[4]];
      if (a.length === 4) return [y, m, d].join(ex[2]);
      if (c.length === 4 && Number(a) > 12) return [d, m, y].join(ex[2]);
      if (c.length === 4 && Number(b) > 12) return [m, d, y].join(ex[2]);
    }
    return null;
  }
  function sameDate(shows, iso) {
    const [, y, m, d] = iso.match(ISO);
    const [Y, M, D] = [Number(y), Number(m), Number(d)];
    const t = shows.replace(/[\sT,]*\b\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s*([ap]\.?m\.?|z)?\b/gi, "").trim();
    const whole = t.match(/(?<!\d)(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})(?!\d)/);
    if (whole) return Number(whole[1]) === Y && Number(whole[2]) === M && Number(whole[3]) === D ? "yes" : "no";
    const word = flat2(t).match(/\b[a-z]{3,}/g)?.map((w) => SHORT2.findIndex((s2) => w.startsWith(s2.toLowerCase()))).find((i) => i >= 0);
    if (word !== void 0) {
      const n2 = t.match(/\d+/g)?.map(Number) ?? [];
      return word + 1 === M && n2.includes(D) && (n2.includes(Y) || n2.includes(Y % 100)) ? "yes" : "no";
    }
    const three = t.match(/(?<!\d)(\d{1,2})\D{1,3}(\d{1,2})\D{1,3}(\d{4}|\d{2})(?!\d)/) ?? t.match(/^(\d{2})(\d{2})(\d{4})$/);
    if (!three) return "no";
    const [a, b, c] = three.slice(1).map(Number);
    if (c !== Y && c !== Y % 100) return "no";
    if (!(a === D && b === M || a === M && b === D)) return "no";
    return a === b || a > 12 || b > 12 ? "yes" : "maybe";
  }
  async function putDate(page, field, iso) {
    if (!ISO.test(iso)) return FAILED;
    const id = field.id;
    const box = await am(page, "dateLook", id);
    if (!box) return FAILED;
    const read = async () => await am(page, "shows", id) ?? "";
    const [y, m, d] = iso.split("-");
    const hint = await frameOf(page).evaluate((n2) => (document.body?.innerText ?? "").slice(0, n2), 2e4).catch(() => "");
    const guess = dateAs(iso, `${field.label} ${hint} ${await page.url()}`);
    const refused = DATE_COMPLAINT.test(hint.slice(0, 4e3)) && box.value !== guess;
    if (box.value && !refused && sameDate(box.value, iso) === "yes") return { ok: true, shows: box.value };
    if (/^(date|month|datetime-local)$/.test(box.type)) {
      const whole = box.type === "month" ? iso.slice(0, 7) : box.type === "date" ? iso : `${iso}T00:00`;
      await frameOf(page).fill(sel(id), whole, { timeout: 4e3 }).catch(() => {
      });
      await am(page, "leave", id);
      await sleep(120);
      const shows = await read();
      return { ok: shows.startsWith(whole.slice(0, 7)) && (box.type === "month" || sameDate(shows, iso) === "yes"), shows };
    }
    const type = async (text) => {
      const fr = frameOf(page);
      const typed = fr.typeKeys ? await fr.typeKeys(sel(id), text).then(() => true, () => false) : false;
      let shows = typed ? await read() : "";
      if (!shows) {
        await am(page, "type", id, text);
        await am(page, "leave", id, "Tab");
        await sleep(120);
        shows = await read();
      }
      return shows;
    };
    const clear = async () => {
      await am(page, "type", id, "");
      await am(page, "leave", id);
    };
    const says = [box.placeholder, ...box.attrs.split(/\s{2,}|(?<=\w)\s(?=[A-Za-z]{1,4}[./-])/), refused ? "" : box.value, field.label, box.near];
    let way = says.map((t) => writtenAs(iso, t)).find((t) => t && !(refused && t === box.value)) ?? (refused && guess !== iso ? guess : null);
    if (way && box.maxLength && way.length > box.maxLength && way.length === 10 && box.maxLength === 8) way = way.replace(iso.slice(0, 4), iso.slice(2, 4));
    if (!box.readOnly && way) {
      for (const text of [way, digits(way)]) {
        const shows = await type(text);
        if (sameDate(shows, iso) === "yes" || digits(shows) === digits(way)) return { ok: true, shows };
        await clear();
        if (/[a-z]/i.test(way)) break;
      }
    }
    const picked = await pickDay(page, id, iso);
    if (picked === "picked") {
      const shows = await read();
      if (sameDate(shows, iso) !== "no") return { ok: true, shows };
      await clear();
    }
    if (box.readOnly) return FAILED;
    const first = dayFirst(await page.url(), box.lang) ? [d, m, y] : [m, d, y];
    const other = first[0] === d ? [m, d, y] : [d, m, y];
    if (picked !== "none") {
      for (const text of [.../* @__PURE__ */ new Set([guess === iso ? first.join("/") : guess, other.join("/"), first.join("."), iso])]) {
        let shows = await type(text);
        if (shows && sameDate(shows, iso) !== "no" && await opensOn(page, id, iso)) {
          shows = await read();
          if (!shows) shows = await type(text);
          if (sameDate(shows, iso) !== "no") return { ok: true, shows };
        }
        await clear();
      }
    } else {
      let shows = await type(guess);
      if (sameDate(shows, iso) === "yes" || sameDate(shows, iso) === "maybe" && digits(shows) === digits(guess)) return { ok: true, shows };
      const sep = shows.match(/^\d{1,2}([./\s-])\d{1,2}\1\d{4}$/)?.[1];
      if (sep) {
        way = first.join(sep);
        await clear();
        shows = await type(way);
        if (digits(shows) === digits(way)) return { ok: true, shows };
      }
      await clear();
    }
    const last = way ?? (guess === iso && picked !== "none" ? first.join("/") : guess);
    if (frameOf(page).byHand && await frameOf(page).byHand(sel(id), last).catch(() => false)) {
      let shows = await read();
      const sure = !!way || picked === "none" || await opensOn(page, id, iso);
      if (sure && picked !== "none") shows = await read();
      if (sure && sameDate(shows, iso) !== "no") return { ok: true, shows };
    }
    await clear();
    return FAILED;
  }
  var dayFirst = (url, lang) => !(/^en-us$/i.test(lang) || /^[a-z]+:\/\/[^/]+\.(edu|us)([:/]|$)/i.test(url));
  async function openCalendar(page, id) {
    await am(page, "leave", id);
    await faded(page);
    const at = await am(page, "begin", id);
    if (!at) return null;
    for (const open2 of [
      () => tap(page, id),
      async () => {
        const b = await am(page, "calButton", id);
        return b ? tap(page, b) : null;
      },
      () => am(page, "press", at.press),
      () => am(page, "leave", id, "ArrowDown")
    ]) {
      if (await open2() === null) continue;
      const c = await seeCalendar(page, 550);
      if (c) return c;
    }
    return null;
  }
  async function seeCalendar(page, ms) {
    const face = (c) => `${c.y}|${c.m}|${c.years.map((x) => x.id).join()}|${c.months[0]?.id}|${c.days[0]?.id}|${c.days.length}`;
    let last = null;
    for (let t = 0; ; t += 100) {
      const c = await am(page, "cal");
      if (c?.fresh && last && face(c) === face(last)) return c;
      last = c?.fresh ? c : null;
      if (t >= ms && !last) return null;
      if (t >= ms + 900) return last;
      await sleep(100);
    }
  }
  async function closeCalendar(page, id) {
    await am(page, "leave", id, "Escape");
    await am(page, "leave", id);
    await faded(page);
  }
  async function faded(page) {
    for (let i = 0; i < 6; i++) {
      await sleep(80);
      if (!(await am(page, "cal"))?.fresh) return;
    }
  }
  async function opensOn(page, id, iso) {
    const [Y, M, D] = iso.split("-").map(Number);
    let c = await openCalendar(page, id);
    for (let i = 0; c && i < 3 && !c.days.length; i++) {
      const next = c.years.find((x) => x.n === Y) ?? c.months.find((x) => x.n === M);
      if (!next) break;
      await tap(page, next.id);
      c = await seeCalendar(page, 600);
    }
    if (c?.days.length) c = await am(page, "cal", true) ?? c;
    await closeCalendar(page, id);
    if (!c?.days.length) return false;
    if (c.chosen) return c.chosen.y === Y && c.chosen.m === M && c.chosen.d === D;
    const now = /* @__PURE__ */ new Date();
    return c.y === Y && c.m === M && !(Y === now.getFullYear() && M === now.getMonth() + 1);
  }
  async function pickDay(page, id, iso) {
    const [Y, M, D] = iso.split("-").map(Number);
    let c = await openCalendar(page, id);
    if (!c) return "none";
    const until = Date.now() + 14e3;
    let zooms = 0;
    let last = "";
    let stuck = 0;
    for (let i = 0; c && i < 60 && Date.now() < until; i++) {
      const where = `${c.y}|${c.m}|${c.years.map((x) => x.n).join()}|${c.months.length}|${c.days.length}`;
      stuck = where === last ? stuck + 1 : 0;
      last = where;
      if (stuck > 2) break;
      if (c.years.length) {
        const hit = c.years.find((x) => x.n === Y);
        if (hit) await tap(page, hit.id);
        else {
          const turnTo = Y < Math.min(...c.years.map((x) => x.n)) ? c.prev ?? c.prevYear : c.next ?? c.nextYear;
          if (!turnTo) break;
          await am(page, "turn", turnTo, 1);
        }
      } else if (c.months.length && !c.days.length && c.title && c.y && Math.abs(c.y - Y) > 3 && zooms < 3) {
        zooms++;
        await tap(page, c.title);
        await sleep(200);
      } else if (c.months.length && !c.days.length) {
        const arrow = !c.y || c.y === Y ? null : c.y > Y ? c.prev ?? c.prevYear : c.next ?? c.nextYear;
        if (arrow) await am(page, "turn", arrow, Math.abs(c.y - Y));
        else await tap(page, c.months.find((x) => x.n === M)?.id ?? "");
      } else if (!c.y || !c.m) break;
      else if (c.y === Y && c.m === M) {
        const day = c.days.find((x) => x.n === D);
        if (!day) break;
        await tap(page, day.id);
        await sleep(150);
        const left = await am(page, "cal");
        if (left?.done && left.fresh) {
          await tap(page, left.done);
          await sleep(150);
        }
        await closeCalendar(page, id);
        return "picked";
      } else {
        const months = (c.y - Y) * 12 + (c.m - M);
        const far = Math.abs(months);
        if (c.ySel && c.y !== Y && await am(page, "setNative", c.ySel, String(Y))) await sleep(80);
        else if (c.mSel && c.y === Y && await am(page, "setMonth", c.mSel, M)) await sleep(80);
        else if (c.yBox && c.y !== Y && !stuck) {
          await am(page, "type", c.yBox, String(Y));
          await am(page, "leave", c.yBox, "Enter");
          await am(page, "leave", c.yBox);
          await sleep(120);
        } else if (far > 14 && c.title && zooms < 3 && !(c.prevYear && far < 60)) {
          zooms++;
          await tap(page, c.title);
          await sleep(250);
        } else if (far >= 12 && c.prevYear && c.nextYear) await am(page, "turn", months > 0 ? c.prevYear : c.nextYear, Math.floor(far / 12));
        else {
          const arrow = months > 0 ? c.prev : c.next;
          if (!arrow) break;
          await am(page, "turn", arrow, Math.min(far, 150));
        }
      }
      await sleep(60);
      c = await seeCalendar(page, 600);
    }
    await closeCalendar(page, id);
    return "lost";
  }
  async function putParts(page, id, iso) {
    if (!ISO.test(iso)) return FAILED;
    const want = { year: iso.slice(0, 4), month: iso.slice(5, 7), day: iso.slice(8, 10) };
    for (let go = 0; go < 2; go++) {
      for (const p of await am(page, "partsOf", id) ?? []) if (p.part && Number(p.now) !== Number(want[p.part])) await am(page, "typePart", p.id, want[p.part]);
      const after = (await am(page, "partsOf", id) ?? []).filter((p) => p.part);
      if (after.length >= 2 && after.every((p) => Number(p.now || digits(p.text)) === Number(want[p.part]))) return { ok: true, shows: iso };
    }
    return FAILED;
  }
  async function putPhone(page, id, value) {
    const p = splitPhone(value);
    const look = () => am(page, "telLook", id);
    const t = await look();
    if (!t) return FAILED;
    const type = async (text) => {
      await am(page, "type", id, text);
      await am(page, "leave", id);
      await sleep(120);
      return await am(page, "shows", id) ?? "";
    };
    if (!p) {
      const shows = await type(value);
      return { ok: digits(shows) === digits(value), shows };
    }
    let code = t.code === p.calling;
    if (t.codeId && !code) {
      if (t.native) {
        const re = new RegExp(`\\+?\\s?\\(?\\b${p.calling}\\b`);
        const i = t.options.findIndex((o, k) => (flat2(o).startsWith(flat2(p.name)) || t.values[k]?.toUpperCase() === p.iso || flat2(o) === flat2(p.iso)) && !/^(select|choose)/i.test(o));
        const j = i >= 0 ? i : t.options.findIndex((o, k) => re.test(o) || digits(t.values[k] ?? "") === p.calling);
        if (j >= 0) code = !!await am(page, "setNative", t.codeId, t.options[j]);
      } else {
        const put = await chooseFrom(page, t.codeId, p.name, { free: false });
        code = put.ok || (await look())?.code === p.calling;
      }
      await sleep(120);
    }
    const right = (shows) => {
      const got = digits(shows);
      return got === p.calling + p.national || code && (got === p.national || got === `0${p.national}`);
    };
    for (const text of code ? [p.national, p.full, `0${p.national}`] : [p.full, p.full.slice(1)]) {
      const shows = await type(text);
      if (right(shows)) {
        const after = await look();
        if (!after?.code || after.code === p.calling || digits(shows).startsWith(p.calling)) return { ok: true, shows };
      }
    }
    await type("");
    return FAILED;
  }
  async function putRich(page, id, text) {
    const same2 = (t) => !!t && flat2(t).replace(/ /g, "") === flat2(text).replace(/ /g, "");
    const shows = await am(page, "write", id, text);
    await sleep(150);
    const after = await am(page, "shows", id);
    if (same2(after ?? shows)) return { ok: true, shows: after ?? "" };
    return FAILED;
  }
  async function press(page, id) {
    const was = await am(page, "lookOf", id);
    await tap(page, id);
    let t = await am(page, "turned", id, was, 700);
    if (t?.on || t?.gone) return true;
    await am(page, "press", id);
    t = await am(page, "turned", id, was, 700);
    return !!(t?.on || t?.gone);
  }
  async function putChoice(page, id, option) {
    const hit = await am(page, "chooseIn", id, option);
    if (!hit) return FAILED;
    return hit.on || await press(page, hit.id) ? { ok: true, shows: option } : FAILED;
  }
  async function putFile(page, field, file) {
    const fr = frameOf(page);
    let ok = false;
    if (field.how === "opener") {
      ok = !!await fr.uploadTo?.(sel(field.id), file).catch(() => false);
      if (!ok) ok = await fr.setInputFiles(sel(field.id), file).then(() => true, () => false);
    } else ok = await fr.setInputFiles(sel(field.id), file).then(() => true, () => false);
    if (ok) await am(page, "gave", field.id);
    return ok;
  }
  async function unfold(page, state, s2) {
    const key = (label) => `${s2.url.split(/[?#]/)[0].slice(-80)}|${flat2(label).slice(0, 60)}`;
    const shut = s2.folded?.find((x) => !(state.unfolded ?? []).includes(key(x.label)));
    if (!shut) return false;
    state.unfolded = [...state.unfolded ?? [], key(shut.label)].slice(-60);
    await tap(page, shut.id);
    await sleep(450);
    return true;
  }
  async function putIn(page, field, f) {
    if (f.action === "skip" || f.action === "upload") return null;
    if (f.action === "check") return field.how === "tick" ? { ok: await press(page, field.id) } : null;
    const want = f.action === "choose" ? f.option : f.value;
    switch (field.how) {
      case "choice":
        return putChoice(page, field.id, f.action === "choose" ? f.option : sameOption(f.value, field.options ?? []) ?? f.value);
      case "date":
        return ISO.test(want) ? putDate(page, field, want) : null;
      case "parts":
        return putParts(page, field.id, want);
      case "tel":
        return /\d{5}/.test(digits(want)) ? putPhone(page, field.id, want) : null;
      case "rich":
        return putRich(page, field.id, want);
      case "datalist": {
        const text = sameOption(want, field.options ?? []) ?? want;
        await am(page, "type", field.id, text);
        await am(page, "leave", field.id);
        const shows = await am(page, "shows", field.id) ?? "";
        return { ok: flat2(shows) === flat2(text), shows };
      }
      case "list":
        return chooseFrom(page, field.id, want);
      case "lookup": {
        const put = await putLookup(page, field, want);
        if (put.ok || put.unfit || field.maxLength && field.maxLength < want.length || !await am(page, "type", field.id, want)) return put;
        await am(page, "leave", field.id);
        await sleep(400);
        const shows = await am(page, "shows", field.id) ?? "";
        if (flat2(shows) === flat2(want) && !(await am(page, "dateLook", field.id))?.bad) return { ok: true, shows };
        await am(page, "type", field.id, "");
        await am(page, "leave", field.id);
        return FAILED;
      }
      default:
        if (field.aria || field.combo) return chooseFrom(page, field.id, want);
        if ((field.type === "select" || field.type === "radio") && f.action === "fill") {
          const o = sameOption(want, field.options ?? []);
          if (!o) return { ok: false, unfit: nearest([want], field.options ?? [], 60) };
          const ok = field.type === "select" ? await am(page, "setNative", field.id, o) : await am(page, "apply", { id: field.id, action: "choose", option: o });
          return { ok: !!ok, shows: o };
        }
        return field.type === "text" && !field.part && want.length > 2 && want.length < 90 && !/\d{4}/.test(want) && SUGGESTS.test(field.label) ? putSuggested(page, field.id, want) : null;
    }
  }

  // src/lib/engine-fill.ts
  var uploaded = (state, key) => {
    if (state && key && !(state.uploads ?? []).includes(key)) state.uploads = [...state.uploads ?? [], key].slice(-30);
  };
  function ask(state, f, key) {
    const label = cleanLabel(f.label, f.options).slice(0, 200);
    if (!label) return;
    const list = state.questions ?? [];
    const i = list.findIndex((q2) => q2.label.toLowerCase() === label.toLowerCase());
    const q = { label, type: f.type, ...f.options?.length ? { options: f.options.filter((o) => o && !/^(select|choose|please|--)/i.test(o.trim())).slice(0, 300) } : {}, ...key ? { key } : {} };
    if (i >= 0) list[i] = { ...list[i], ...q, key: key ?? list[i].key };
    else list.push(q);
    state.questions = list.slice(-12);
  }
  var TERMS2 = /(i (have read and )?(agree|accept)|i confirm (that )?i have read|accept to continue|terms (of use|and conditions|of service)|privacy (policy|notice)|data protection (statement|policy|notice))/i;
  function checkFills(items, actual) {
    const out = [];
    const an = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const it of items) {
      if (!actual.has(it.id)) continue;
      const got = actual.get(it.id) ?? "";
      const want = it.value;
      if (!want.trim()) continue;
      if (!got.trim()) out.push({ id: it.id, label: it.label, issue: "dropped", want, got });
      else if (an(got) === an(want)) continue;
      else if (want.startsWith(got) || an(want).startsWith(an(got))) out.push({ id: it.id, label: it.label, issue: "cut", want, got });
      else if (/\d/.test(want) && an(want).replace(/\D/g, "").includes(an(got).replace(/\D/g, "")) && an(got).replace(/\D/g, "").length >= 4) continue;
      else out.push({ id: it.id, label: it.label, issue: "changed", want, got });
    }
    return out;
  }
  async function checkBeforeNext(page, state) {
    const pf = state.pageFills;
    if (!pf || pf.page !== await page.url() || !pf.items.length) return;
    const actual = /* @__PURE__ */ new Map();
    for (const it of pf.items) {
      const exists = await frameOf(page).evaluate((i) => !!window.__am?.byId?.(i), it.id).catch(() => false);
      if (exists) actual.set(it.id, await valueOf(page, it.id));
    }
    const issues = checkFills(pf.items, actual);
    let retyped = 0;
    for (const c of issues) {
      if (c.issue === "dropped") {
        await fillText(page, c.id, c.want).catch(() => {
        });
        if ((await valueOf(page, c.id)).trim()) retyped++;
      } else state.checks = [.../* @__PURE__ */ new Set([...state.checks ?? [], `${c.label}: the portal ${c.issue === "cut" ? "shortened" : "changed"} it to "${c.got.slice(0, 60)}"`])].slice(-20);
    }
    if (retyped) state.navHistory = [...state.navHistory ?? [], `checked the page before moving on: typed ${retyped} answer${retyped === 1 ? "" : "s"} again that the page had dropped`].slice(-12);
    state.pageFills = void 0;
  }
  async function valueOf(page, id) {
    return frameOf(page).evaluate((i) => {
      const am2 = window.__am;
      const el = am2?.byId?.(i);
      return String((el && "value" in el && typeof el.value === "string" ? el.value : am2?.shows?.(i)) ?? "");
    }, id).catch(() => "");
  }
  async function securityQuestions(page, fields, login) {
    const qs = fields.filter((f) => f.type === "select" && SEC_Q.test(f.label) && (f.options?.length ?? 0) > 1);
    const as = fields.filter((f) => (f.type === "text" || f.type === "password") && isSecAnswer(f.label));
    if (!as.length && !qs.length || !login.answers?.length) return [];
    const done = [];
    const used = /* @__PURE__ */ new Set();
    for (const [i, q] of qs.entries()) {
      const real = (q.options ?? []).filter((o) => o.trim() && !/^(select|choose|please|--|-)/i.test(o.trim()));
      const n2 = Number((q.label.match(/\d+/) ?? [])[0]);
      const want = Number.isFinite(n2) && n2 > 0 ? n2 - 1 : i;
      const pick2 = [...real.slice(want % Math.max(real.length, 1)), ...real].find((o) => !used.has(o));
      if (!pick2) continue;
      used.add(pick2);
      if (await frameOf(page).evaluate((x) => window.__am.apply(x), { id: q.id, action: "choose", option: pick2, source: "security" }).catch(() => false)) done.push(q.id);
    }
    if (done.length) {
      await sleep(2500);
      const again = (await snap(page)).fields.filter((f) => (f.type === "text" || f.type === "password") && isSecAnswer(f.label));
      as.splice(0, as.length, ...again);
    }
    for (const [i, a] of as.entries()) {
      const n2 = Number((a.label.match(/\d+/) ?? [])[0]);
      const k = Number.isFinite(n2) && n2 > 0 ? n2 - 1 : i;
      if (await fillText(page, a.id, login.answers[k % login.answers.length]).then(() => true, () => false)) done.push(a.id);
    }
    return done;
  }
  var DOC_TYPES = [
    [/\b(cv|curriculum vitae|r[eé]sum[eé])\b/i, (k) => k === "cv"],
    [/\btranscript|academic record|marks? sheet/i, (k) => k === "transcript"],
    [/\bdegree (certificate|award)|\bcertificate\b|\bdiploma\b/i, (k) => k === "degree_cert"],
    [/\b(english|ielts|toefl|pte|duolingo|test (score|result))/i, (k) => k === "test_score"],
    [/\b(personal statement|statement of purpose|supporting statement|motivation|research proposal)/i, (k) => k.startsWith("essay:")]
  ];
  var UPLOAD_GO = /^(go|upload|add|attach|upload (file|document)|add (file|document)|save document)$/i;
  async function uploadByType(page, deps2, s2, state) {
    const box = s2.allFields.find((f) => f.type === "file");
    const go = s2.buttons.find((b) => UPLOAD_GO.test(clean2(b.label)));
    const list = s2.fields.find((f) => f.type === "select" && (f.options ?? []).filter((o) => DOC_TYPES.some(([re]) => re.test(o))).length >= 2);
    const keys = deps2.files?.() ?? [];
    if (!box || !go || !list || !keys.length) return 0;
    const host = (() => {
      try {
        return new URL(s2.url).hostname;
      } catch {
        return "";
      }
    })();
    const done = new Set(state.typedUploads ?? []);
    for (const [re, fits] of DOC_TYPES) {
      const key = keys.find((k) => fits(k) && !done.has(`${host}|${k}`));
      const option = (list.options ?? []).find((o) => re.test(o));
      if (!key || !option) continue;
      state.typedUploads = [...done, `${host}|${key}`].slice(-40);
      uploaded(state, key);
      await deps2.progress(`uploading your ${option.toLowerCase()}`);
      await frameOf(page).evaluate((x) => window.__am.apply(x), { id: list.id, action: "choose", option, source: key }).catch(() => false);
      await sleep(800);
      const after = await snap(page);
      const box2 = after.allFields.find((f) => f.type === "file") ?? box;
      const go2 = after.buttons.find((b) => UPLOAD_GO.test(clean2(b.label))) ?? go;
      await frameOf(page).setInputFiles(`[data-am-id="${box2.id}"]`, await deps2.file(key, fileWant(state, { text: `${box2.label} ${s2.body.slice(0, 3e3)}` })));
      await sleep(500);
      await click(page, go2.id);
      await sleep(2500);
      return 1;
    }
    return 0;
  }
  var ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  function dateRedo(s2, already) {
    if (!DATE_COMPLAINT.test(`${s2.body.slice(0, 4e3)} ${(s2.errors ?? []).join(" ")}`)) return [];
    const have = new Set(already.map((f) => f.id));
    return s2.allFields.filter((f) => f.type === "text" && /\b(date|birth|dob)\b/i.test(f.label) && !have.has(f.id));
  }
  var sameLabel = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);
  var isUnfit = (state, f) => (state.unfit ?? []).includes(sameLabel(cleanLabel(f.label, f.options)));
  var hasAnswer = (deps2, state, f) => !!deps2.hasValue?.(f.label) && !isUnfit(state, f);
  function unfit(state, f, choices) {
    if (choices.length > 1) f.options = choices;
    state.unfit = [.../* @__PURE__ */ new Set([...state.unfit ?? [], sameLabel(cleanLabel(f.label, f.options))])].slice(-30);
  }
  var DATE_BOX = /\b(date|birth|birthdate|dob|d\.o\.b)\b/i;
  var DATE_VALUE = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [A-Za-z]{3,9}\.? \d{4})$/;
  async function applyFills(page, deps2, fields, state) {
    const safe = fields.filter((f) => !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
    if (!safe.length) return 0;
    await readLists(page, safe);
    return applyList(page, deps2, safe, await deps2.map(safe), state);
  }
  var standing = (page, id) => frameOf(page).evaluate((i) => {
    const am2 = window.__am;
    return !am2 ? "gone" : am2.standing ? am2.standing(i) : "here";
  }, id).catch(() => "gone");
  async function findAgain(page, asked) {
    const asks = (f) => `${f.type}|${cleanLabel(f.label).toLowerCase()}`;
    const found = /* @__PURE__ */ new Map();
    for (const end = Date.now() + 8e3; !found.size && Date.now() < end; await sleep(found.size ? 0 : 300)) {
      const s2 = await snap(page);
      for (const f of asked) {
        const all = s2.allFields.filter((x) => asks(x) === asks(f));
        const same2 = all.length > 1 ? all.filter((x) => x.name && x.name === f.name) : all;
        if (same2.length === 1) found.set(f.id, { ...f, ...s2.fields.find((x) => x.id === same2[0].id), id: same2[0].id });
      }
    }
    return found;
  }
  async function applyList(page, deps2, safe, fills, state) {
    let n2 = 0;
    if (fills.some((f) => f.action === "fill" && f.source === "username")) {
      const hint = await frameOf(page).evaluate((n3) => (document.body?.innerText ?? "").slice(0, n3), 2e4).catch(() => "");
      if (/\bfirst(name)?\s*\.\s*last(name)?\b|first name\s*\.\s*last name|firstname\.lastname/i.test(hint)) {
        for (const f of fills) {
          const field = safe.find((x) => x.id === f.id);
          if (f.action !== "fill" || f.source !== "username" || !field) continue;
          const alt = deps2.fillFromKey ? await deps2.fillFromKey(field, "username_first_last") : null;
          if (alt && alt.action === "fill") f.value = alt.value;
        }
      }
    }
    for (const f of fills) {
      if (f.action !== "choose" || f.option.length < 200) continue;
      const whole = safe.find((x) => x.id === f.id)?.options?.filter((o) => o.startsWith(f.option)) ?? [];
      if (whole.length > 1) Object.assign(f, { action: "skip", reason: "two choices start the same" });
      else if (whole.length) f.option = whole[0];
    }
    const plainDate = (f) => {
      const x = safe.find((y) => y.id === f.id);
      return f.action === "fill" && ISO_DATE.test(f.value) && x?.type !== "date" && x?.how !== "date" && x?.how !== "parts";
    };
    if (fills.some(plainDate)) {
      const hint = await frameOf(page).evaluate((n3) => (document.body?.innerText ?? "").slice(0, n3), 2e4).catch(() => "");
      for (const f of fills) {
        const field = safe.find((x) => x.id === f.id);
        if (f.action === "fill" && plainDate(f)) f.value = dateAs(f.value, `${field?.label ?? ""} ${hint} ${await page.url()}`);
      }
    }
    for (const kind of ["edu", "work"]) {
      const done = state?.entries?.[kind] ?? 0;
      if (!done || !deps2.fillFromKey) continue;
      for (const f of fills) {
        if (f.action === "skip" || !("source" in f) || !new RegExp(`^${kind}1_`).test(f.source)) continue;
        const field = safe.find((x) => x.id === f.id);
        const next = field ? await deps2.fillFromKey(field, f.source.replace(`${kind}1_`, `${kind}${done + 1}_`)) : null;
        if (next) Object.assign(f, next);
        else Object.assign(f, { action: "skip", reason: `no ${kind} entry ${done + 1}` });
      }
    }
    for (const f of fills) {
      const field = safe.find((x) => x.id === f.id);
      if (f.action !== "fill" || !field?.maxLength || f.value.length <= field.maxLength || field.how && field.how !== "rich") continue;
      if (f.source.startsWith("essay:")) {
        if (state) state.missingDocs = [.../* @__PURE__ */ new Set([...state.missingDocs ?? [], `a shorter "${cleanLabel(field.label, field.options).slice(0, 50)}" (the box takes ${field.maxLength} characters; yours has ${f.value.length})`])];
        Object.assign(f, { action: "skip", reason: "too long" });
        continue;
      }
      const cut = f.value.slice(0, field.maxLength);
      f.value = (cut.lastIndexOf(" ") > field.maxLength * 0.6 ? cut.slice(0, cut.lastIndexOf(" ")) : cut).trim();
    }
    let redraws = !!state?.redraws;
    const lost = /* @__PURE__ */ new Set();
    for (const [k, f] of fills.entries()) {
      const n0 = n2;
      let sends = false;
      try {
        if (f.action !== "skip" && !lost.has(f.id)) {
          let at = await standing(page, f.id);
          if (at === "gone") {
            redraws = true;
            if (state) state.redraws = true;
            await reply(page, 300);
            const now = await findAgain(page, safe);
            safe = safe.map((x) => now.get(x.id) ?? x);
            for (const x of [...fills.slice(k), ...state?.pageFills?.items ?? []]) {
              const y = now.get(x.id);
              if (y) x.id = y.id;
              else lost.add(x.id);
            }
            at = await standing(page, f.id);
          }
          sends = at === "sends";
        }
        if (f.action !== "skip" && lost.has(f.id)) continue;
        const after = () => sends ? reply(page, 4e3) : settle2(page);
        if (f.action === "skip") {
          const field2 = safe.find((x) => x.id === f.id);
          if (state && field2?.type === "file" && field2.required) {
            state.missingDocs = [.../* @__PURE__ */ new Set([...state.missingDocs ?? [], cleanLabel(field2.label, field2.options).slice(0, 80) || "a required document"])];
            continue;
          }
          if (state && f.reason.startsWith("missing:") && field2?.required) {
            state.missing = [.../* @__PURE__ */ new Set([...state.missing ?? [], f.reason.slice(8)])];
            ask(state, field2, f.reason.slice(8));
          }
          continue;
        }
        if (f.action === "upload") {
          const box = await frameOf(page).evaluate((id) => {
            const el = window.__am?.byId?.(id);
            const near2 = el?.closest("fieldset, .form-group, .field, li, tr, div")?.textContent ?? "";
            return { accept: String(el?.accept ?? ""), near: near2.replace(/\s+/g, " ").slice(0, 600) };
          }, f.id).catch(() => ({ accept: "", near: "" }));
          const field2 = safe.find((x) => x.id === f.id);
          const file = await deps2.file(f.file, fileWant(state, { accept: box.accept, text: `${field2?.label ?? ""} ${box.near}` }));
          if (!await putFile(page, field2 ?? { id: f.id, label: "", type: "file" }, { ...file, name: safeFileName(file.name) })) continue;
          uploaded(state, f.file);
          n2++;
          await sleep(1500);
          await settle2(page);
          continue;
        }
        const field = safe.find((x) => x.id === f.id);
        const put = field ? await putIn(page, field, f) : null;
        if (put) {
          if (put.ok) {
            n2++;
            await after();
          } else if (put.unfit && state) unfit(state, field, put.unfit);
          continue;
        }
        const fr = frameOf(page);
        if (f.action === "fill" && fr.typeKeys && field && (field.type === "text" || field.type === "tel") && DATE_BOX.test(`${field.label} ${field.name ?? ""}`) && DATE_VALUE.test(f.value.trim())) {
          try {
            await fr.typeKeys(`[data-am-id="${f.id}"]`, f.value);
            n2++;
            await after();
            continue;
          } catch {
          }
        }
        const ok = await fr.evaluate((x) => window.__am.apply(x), f);
        if (ok) n2++;
        if (ok && f.action === "fill" && fr.typeKeys && field && ["text", "email", "tel"].includes(field.type) && !field.combo) {
          const want = f.value.toLowerCase().replace(/[^a-z0-9]/g, "");
          const got = (await valueOf(page, f.id)).toLowerCase().replace(/[^a-z0-9]/g, "");
          if (want && got && got !== want && !want.startsWith(got) && /[0-9]/.test(got) !== /[0-9]/.test(want)) {
            await fr.typeKeys(`[data-am-id="${f.id}"]`, f.value).catch(() => {
            });
          }
          if (want && !got && await standing(page, f.id) !== "gone") {
            await fr.typeKeys(`[data-am-id="${f.id}"]`, f.value).catch(() => {
            });
            if (!(await valueOf(page, f.id)).trim() && !(fr.byHand && await fr.byHand(`[data-am-id="${f.id}"]`, f.value).catch(() => false))) n2--;
          }
        }
        if (ok && (sends || f.action === "choose" || f.action === "check")) await after();
        else if (ok && redraws) await reply(page, 500);
      } catch {
      } finally {
        if (n2 > n0 && state && f.action === "fill") {
          const fd = safe.find((x) => x.id === f.id);
          if (fd && ["text", "email", "tel", "textarea", "number", "url"].includes(fd.type) && !fd.combo && !fd.how) {
            const key = `${await page.url()}`;
            const cur = state.pageFills?.page === key ? state.pageFills.items : [];
            state.pageFills = { page: key, items: [...cur.filter((x) => x.id !== f.id), { id: f.id, label: cleanLabel(fd.label, fd.options).slice(0, 80), type: fd.type, value: f.value }].slice(-60) };
          }
        }
        if (n2 > n0 && deps2.onFilled && f.action !== "skip") {
          const label = safe.find((x) => x.id === f.id)?.label ?? "";
          const value = f.action === "fill" ? f.value : f.action === "choose" ? f.option : f.action === "upload" ? f.file : "ticked";
          try {
            deps2.onFilled({ id: f.id, label, action: f.action, value, source: f.source });
          } catch {
          }
        }
      }
    }
    return n2;
  }
  async function acceptTerms(page, s2) {
    for (const f of s2.fields.filter((x) => x.type === "checkbox" && TERMS2.test(x.label) && !ABOUT_HELP.test(x.label))) {
      await frameOf(page).evaluate((id) => window.__am.apply({ id, action: "check" }), f.id).catch(() => {
      });
    }
  }

  // src/lib/engine-look.ts
  var orOutage = (fallback) => (e) => {
    const msg = String(e?.message ?? e);
    if (e?.name === "AiUnavailable" || /AI is paused until|credit balance is too low|insufficient.?credit|invalid x-api-key|authentication_error/i.test(msg)) throw e;
    return fallback;
  };
  async function reviewBeforeSubmit(page, deps2, state, extra = []) {
    extra = [...extra, ...pressedBefore(state, deps2.goal)];
    if ((!deps2.reviewSubmit || state.reviewed) && !extra.length) return null;
    const s2 = await snap(page).catch(() => null);
    if (!s2) return null;
    const problems = [...extra];
    if (deps2.reviewSubmit && !state.reviewed) {
      const page0 = { url: s2.url, title: s2.title, body: s2.body.slice(0, 12e3) };
      const r = await deps2.reviewSubmit(page0).catch(orOutage(null)) ?? await deps2.reviewSubmit(page0).catch(orOutage(null));
      if (!r) {
        state.reviewFails = (state.reviewFails ?? 0) + 1;
        if (state.reviewFails <= 3) return { kind: "wait", seconds: 300, note: "checking the last page against your signed packet: trying again in 5 minutes" };
        problems.push("the agents couldn't check this page against your signed packet, so read your answers on it first");
      }
      if (r?.wrongPage) {
        state.reachedSubmit = false;
        return { kind: "needs_you", reason: "stuck", note: `went the wrong way: ${r.wrongPage}. Not the application's own page, so nothing was submitted` };
      }
      if (r) {
        state.reviewed = true;
        state.reviewFails = 0;
        if (!r.ok) problems.push(...r.problems);
      }
    }
    if (!problems.length) {
      if (state.reviewed) state.navHistory = [...state.navHistory ?? [], "read the review page against your signed packet: it matches"].slice(-12);
      return null;
    }
    const sig = problems.map((p) => p.slice(0, 60)).sort().join("|");
    if (state.reviewHeld === sig) {
      state.navHistory = [...state.navHistory ?? [], "you chose to submit after the review flagged something: submitting"].slice(-12);
      return null;
    }
    state.reviewed = false;
    state.reviewHeld = sig;
    return { kind: "needs_you", reason: "review", note: `held before submitting: ${problems.slice(0, 2).join("; ")}. Fix it on the portal, or choose Try again to submit it as it is`.slice(0, 390) };
  }
  var find = (s2, re, linksOnly = false) => s2.buttons.find((b) => re.test(clean2(b.label)) && (!linksOnly || b.link) && goesSomewhere(s2, b));
  var VISION_BUDGET = 60;
  var VISION_KEYS = /* @__PURE__ */ new Set(["Enter", "Tab", "Shift+Tab", "Escape", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Space", "Backspace", "Delete", "PageDown", "PageUp", "Home", "End"]);
  async function visionLoop(page, deps2, state, goal, empty, max = 10) {
    if (!deps2.see || !page.screenshot || !page.mouseClick) return { acted: false };
    let acted = false;
    let idle = 0;
    const log = (t) => state.visionHistory = [...state.visionHistory ?? [], t].slice(-14);
    const main = page.mainFrame();
    const sig = () => main.evaluate(() => window.__am.sig(), void 0).catch(() => "");
    const budget = deps2.visionBudget ?? VISION_BUDGET;
    for (let i = 0; i < max && (state.visionCalls ?? 0) < budget && idle < 3; i++) {
      if (deps2.shouldStop?.() || deps2.allowedSite && !deps2.allowedSite(await page.url())) break;
      state.visionCalls = (state.visionCalls ?? 0) + 1;
      await main.helper().catch(() => {
      });
      const marks = await main.evaluate(() => window.__am.marks(true), void 0).catch(() => []);
      const image = await page.screenshot().catch(() => null);
      await main.evaluate(() => window.__am.clearMarks(), void 0).catch(() => {
      });
      if (!image) break;
      const a = await deps2.see({ image, goal, url: await page.url(), history: (state.visionHistory ?? []).slice(-10), empty, marks, files: deps2.files?.() ?? [] }).catch(orOutage(null));
      if (!a || a.action === "done") break;
      if (a.action === "handoff") {
        log(`handoff: ${a.note}`);
        const reason = /cloudflare|just a moment|security (check|verification)/i.test(a.note) ? "blocked" : /captcha|robot|human|bot check/i.test(a.note) ? "captcha" : /\b(pay|payment|fee|(credit|debit|bank) card)\b/i.test(a.note) ? "payment" : handoffReason(a.note);
        return { acted, outcome: { kind: "needs_you", reason, note: a.note.slice(0, 280) } };
      }
      const m = a.mark ? marks.find((x2) => x2.n === a.mark) : void 0;
      const x = m ? m.x : a.x;
      const y = m ? m.y : a.y;
      const what = m ? `${m.type} "${m.label.slice(0, 40)}"` : `${Math.round(x)},${Math.round(y)}`;
      const before = await sig();
      if (["click", "double_click", "type", "clear", "upload", "hover"].includes(a.action)) {
        if (!m && !(x > 0 && y > 0)) {
          log(`no target for ${a.action}`);
          idle++;
          continue;
        }
        const under = await main.evaluate((p) => window.__am.at(p.x, p.y), { x, y }).catch(() => null);
        const label = clean2(under?.label || m?.label || "");
        if ((a.action === "click" || a.action === "double_click") && DANGEROUS.test(label)) {
          log(`refused "${label}"`);
          return { acted, outcome: { kind: "needs_you", reason: /pay|checkout/i.test(label) ? "payment" : "stuck", note: /pay|checkout/i.test(label) ? "payment step: pay the application fee yourself; the agents confirm the submission after" : `the next step is "${label}", which the agents never press for you` } };
        }
        if ((a.action === "click" || a.action === "double_click") && (FINAL.test(label) || /^submit\b/i.test(label)) && !deps2.goal && !insideApplication(state)) {
          state.visionHistory = [...state.visionHistory ?? [], `passed over "${label}": not inside the application yet`].slice(-12);
          continue;
        }
        if ((a.action === "click" || a.action === "double_click") && (FINAL.test(label) || /^submit\b/i.test(label) || (deps2.finalButton?.test(label) ?? false))) {
          state.reachedSubmit = true;
          const d = await deps2.canSubmit();
          if (!d.allowed) return { acted, outcome: { kind: "needs_you", reason: "stuck", note: `ready to submit: ${d.reason}` } };
          if (!deps2.goal) {
            const now = await snap(page).catch(() => null);
            const term = now ? await termCheck(page, deps2, state, `${now.title} ${now.body}`) : {};
            if (term.restarted) return { acted: true };
            const held = await reviewBeforeSubmit(page, deps2, state, term.problem ? [term.problem] : []);
            if (held) return { acted, outcome: held };
          }
          state.submitClicked = true;
        }
        if ((a.action === "click" || a.action === "double_click") && (/\b(start|create|begin|register|sign ?up|new application)\b/i.test(label) || !label && /submit/i.test(m?.type ?? ""))) {
          const pageKey2 = (state.lastFingerprint ?? "").slice(0, 60);
          const k = `${pageKey2}|${label || m?.type}`;
          if ((state.createClicks ?? []).some((c) => c.startsWith(`${pageKey2}|`))) {
            log(`didn't press "${label || "submit"}" again: it was pressed already`);
            idle++;
            continue;
          }
          state.createClicks = [...state.createClicks ?? [], k].slice(-30);
        }
        if (a.action === "click") await page.mouseClick(x, y);
        else if (a.action === "double_click") await (page.doubleClick ?? page.mouseClick)(x, y);
        else if (a.action === "hover") await page.hover?.(x, y);
        else if (a.action === "clear") {
          await page.mouseClick(x, y);
          await page.pressKey?.("Control+A");
          await page.pressKey?.("Backspace");
        } else if (a.action === "upload") {
          if (!a.file || !(deps2.files?.() ?? []).includes(a.file) || !page.uploadAt) {
            log(`can't upload ${a.file || "?"}`);
            idle++;
            continue;
          }
          const ok = await page.uploadAt(x, y, await deps2.file(a.file, fileWant(state))).catch(() => false);
          log(ok ? `uploaded ${a.file} at ${what}` : `upload of ${a.file} didn't take`);
        } else {
          const v = deps2.sheetValue?.(a.sheet_key) ?? null;
          const piece = a.text.trim();
          const typed = v && piece && v.toLowerCase().includes(piece.toLowerCase()) ? piece : v;
          if (!typed || NEVER_FILL.test(label) || m?.type === "password") {
            log(`nothing to type for ${a.sheet_key || "?"}`);
            idle++;
            continue;
          }
          if (/select/i.test(m?.type ?? "") || under?.tag === "select") {
            const take = (words2) => main.evaluate((p) => window.__am.selectAt(p.x, p.y, p.v), { x, y, v: words2 }).catch(() => null);
            let r = await take(v);
            const same2 = r?.options ? sameOption(v, r.options) : null;
            if (same2) r = await take(same2);
            if (r?.chose) {
              log(`chose "${r.chose.slice(0, 40)}" for ${a.sheet_key} in ${what}`);
              continue;
            }
          }
          await page.mouseClick(x, y);
          await page.pressKey?.("Control+A");
          await page.typeText?.(typed);
          log(`typed ${a.sheet_key}${typed !== v ? ` ("${typed}")` : ""} into ${what}`);
        }
        if (a.action === "click" || a.action === "double_click" || a.action === "hover") log(`${a.action.replace("_", " ")} ${what}${a.note ? ` (${a.note.slice(0, 50)})` : ""}`);
      } else if (a.action === "key") {
        if (!VISION_KEYS.has(a.key)) {
          log(`key ${a.key} not allowed`);
          idle++;
          continue;
        }
        await page.pressKey?.(a.key === "Space" ? " " : a.key);
        log(`pressed ${a.key}`);
      } else if (a.action === "scroll") {
        const dy = /up/i.test(a.direction) ? -650 : 650;
        await page.scrollBy?.(dy, m?.x, m?.y);
        log(`scrolled ${dy < 0 ? "up" : "down"}${m ? ` in ${what}` : ""}`);
      } else if (a.action === "back") {
        await page.goBack?.();
        log("went back");
      } else if (a.action === "wait") {
        await sleep(2500);
        log("waited");
      }
      acted = true;
      await page.waitForLoadState("domcontentloaded", { timeout: 8e3 }).catch(() => {
      });
      await sleep(900);
      const after = await sig();
      if (after && after === before && a.action !== "wait") {
        idle++;
        state.visionHistory = [...(state.visionHistory ?? []).slice(0, -1), `${(state.visionHistory ?? []).at(-1) ?? a.action} \u2192 nothing changed`].slice(-14);
      } else idle = 0;
    }
    return { acted };
  }
  async function decidePass(page, deps2, s2, fields, state) {
    if (!deps2.decide) return 0;
    const key = (f) => cleanLabel(f.label, f.options).toLowerCase().slice(0, 80);
    const seen = new Set((s2.errors ?? []).length ? [] : state.decided ?? []);
    const todo = fields.filter((f) => !seen.has(key(f)) && !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`) && f.type !== "password");
    if (!todo.length) return 0;
    state.decided = [...seen, ...todo.map(key)].slice(-120);
    const fills = await deps2.decide(todo, { url: s2.url, title: s2.title, body: s2.body.slice(0, 2e3), errors: s2.errors ?? [] }).catch(orOutage([]));
    return applyList(page, deps2, todo, fills, state);
  }
  async function fillHard(page, deps2, state) {
    let filled = 0;
    let now = await snap(page);
    const blank = (x) => x.fields.filter((f) => (f.required || (x.errors ?? []).length > 0 && f.type !== "checkbox" && f.type !== "file") && !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
    let empty = blank(now);
    if (empty.length) {
      filled += await decidePass(page, deps2, now, empty, state);
      now = await snap(page);
      empty = blank(now);
    }
    if (empty.length && deps2.see && page.screenshot) {
      const labels = empty.map((f) => cleanLabel(f.label, f.options).slice(0, 80));
      const v = await visionLoop(page, deps2, state, `fill in these required questions with the applicant's information, opening dropdowns and choosing the matching option: ${labels.join("; ")}`, labels);
      if (v.outcome) return { filled, empty, outcome: v.outcome };
      if (v.acted) filled += 1;
      if (v.acted) {
        now = await snap(page);
        empty = now.fields.filter((f) => f.required && !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
      }
    }
    if (filled > 0 && (now.errors ?? []).length) {
      const save = now.buttons.find((b) => SECTION_SAVE.test(clean2(b.label))) ?? find(now, NEXT);
      if (save) {
        await click(page, save.id);
        await sleep(1200);
        now = await snap(page);
        empty = now.fields.filter((f) => f.required && !NEVER_FILL.test(`${f.label} ${f.name ?? ""}`));
      }
    }
    return { filled, empty };
  }
  var SECTION_SAVE = /^save( (my|this|the))?( [a-z]+){0,3}$|^(update|save changes|save section)$/i;
  async function termCheck(page, deps2, state, body) {
    const f = await deps2.fillFromKey?.({ id: "term", label: "Entry term", type: "text" }, "entry_term");
    const want = f && f.action === "fill" ? parseTerm(f.value) : null;
    const wrong = otherTerm(body, want);
    if (!wrong || !want || await deps2.keepThisApp?.()) return {};
    if (!state.newAppAllowedUsed && deps2.portalUrl && await deps2.allowNewApp?.()) {
      state.navHistory = [...state.navHistory ?? [], `the application here is for ${termLabel(wrong)}: back to the portal to start the ${termLabel(want)} one you asked for`].slice(-12);
      await page.goto(deps2.portalUrl, { timeout: 45e3 }).catch(() => {
      });
      return { restarted: true };
    }
    return { problem: `this application on the portal is for ${termLabel(wrong)}, another term than the programme's ${termLabel(want)} intake (start a new one on the portal for ${termLabel(want)})` };
  }

  // src/lib/engine-nav.ts
  function clicked(state, s2, label) {
    const page = pageKey(s2.url, s2.title);
    if (page && label) state.lastClick = { page, button: label.slice(0, 80) };
  }
  function markNewApp(state, label) {
    if ((state.createClicks ?? []).some((c) => NEW_APP.test(c.split("|").pop() ?? ""))) return false;
    state.createClicks = [...state.createClicks ?? [], `${(state.lastFingerprint ?? "").slice(0, 60)}|${label}`].slice(-30);
    return true;
  }
  var NAV_BUDGET = 30;
  async function askForEnglish(page, s2, state, deps2) {
    if (state.englishFrom) {
      const from = state.englishFrom;
      state.englishFrom = void 0;
      if (!s2.allFields.length && !isBlockPage(s2)) {
        await page.goto(from, { timeout: 45e3 }).catch(() => {
        });
        return true;
      }
    }
    if (!s2.allFields.length || (state.formPages?.length ?? 0) > 0 || !foreignPage(`${s2.title} ${s2.body}`, s2.lang)) return false;
    let site = "";
    try {
      site = new URL(s2.url).hostname;
    } catch {
      return false;
    }
    if (!site || (state.englishTried ?? []).includes(site)) return false;
    state.englishTried = [...state.englishTried ?? [], site].slice(-12);
    let way = s2.buttons.find((b) => isEnglishWay(b.label, b.link));
    const menu = way ? void 0 : s2.buttons.find((b) => isLanguageMenu(b.label));
    if (menu) {
      await click(page, menu.id);
      await sleep(700);
      way = (await snap(page)).buttons.find((b) => isEnglishWay(b.label, b.link));
    }
    if (!way) {
      const picked = await frameOf(page).evaluate(() => window.__am?.tongue?.() ?? false, void 0).catch(() => false);
      if (!picked && !menu) return false;
    }
    state.englishFrom = s2.url;
    state.navHistory = [...state.navHistory ?? [], "asked for the site in English"].slice(-12);
    await deps2.progress("opening the form in English");
    if (way) await click(page, way.id);
    await sleep(1200);
    return true;
  }
  var NEW_APP = /\b(start|create|begin) (a )?new application\b|\bnew application\b/i;
  async function navStep(page, deps2, s2, state, why, fallback) {
    if (!deps2.navigate || (state.navCalls ?? 0) >= NAV_BUDGET) return fallback;
    state.navCalls = (state.navCalls ?? 0) + 1;
    const history = state.navHistory ?? [];
    const a = await deps2.navigate({ why, snapshot: { ...s2, buttons: forThisLevel(s2.buttons, deps2.level) }, history: history.slice(-8), signedIn: !!state.signedIn, haveLogin: !!await deps2.existingLogin() }).catch(orOutage(null));
    if (!a) return fallback;
    const log = (t) => state.navHistory = [...history, t].slice(-12);
    const root2 = (u) => {
      try {
        return siteOf(new URL(u).hostname);
      } catch {
        return "";
      }
    };
    if (a.action === "handoff") {
      log(`handoff: ${a.note}`);
      return { kind: "needs_you", reason: handoffReason(a.note), note: a.note.slice(0, 280) || fallback.note };
    }
    if (a.action === "wait_email") {
      log("wait for email");
      return { kind: "wait", note: a.note || "waiting for an email from the portal", seconds: 90 };
    }
    if (a.action === "done") {
      log("done?");
      if (s2.confirmation && couldBeSubmitted(state)) return { kind: "submitted", note: "portal showed a confirmation" };
      return { kind: "needs_you", reason: "stuck", note: `the agents think this application may be finished; please check the portal. ${a.note}`.slice(0, 280) };
    }
    if (a.action === "goto") {
      const onPage = s2.buttons.some((b2) => b2.href === a.url);
      const seg = (u) => {
        try {
          return new URL(u).pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? "";
        } catch {
          return "";
        }
      };
      const seen = [s2.url, ...s2.buttons.map((b2) => b2.href ?? ""), ...state.visited ?? [], deps2.portalUrl ?? ""].filter(Boolean);
      const plausible = onPage || seen.some((u) => root2(u) === root2(a.url) && seg(u) === seg(a.url));
      if (!/^https:\/\//.test(a.url) || !onPage && root2(a.url) !== root2(s2.url) || !plausible) {
        log(`refused goto ${a.url}`);
        return null;
      }
      log(`goto ${a.url}`);
      await page.goto(a.url, { timeout: 45e3 });
      await sleep(1200);
      return null;
    }
    if (a.action === "fill") {
      const f = s2.fields.find((x) => x.id === a.target_id);
      const fill = f && deps2.fillFromKey ? await deps2.fillFromKey(f, a.sheet_key) : null;
      if (!f || !fill || NEVER_FILL.test(`${f.label} ${f.name ?? ""}`)) {
        log(`couldn't fill ${f?.label ?? a.target_id} from ${a.sheet_key}`);
        return null;
      }
      log(`fill "${f.label.slice(0, 40)}" from ${a.sheet_key}`);
      if (fill.action === "upload") {
        const file = await deps2.file(fill.file, fileWant(state, { text: `${f.label} ${s2.body.slice(0, 3e3)}` }));
        await frameOf(page).setInputFiles(`[data-am-id="${f.id}"]`, file);
        uploaded(state, fill.file);
      } else await frameOf(page).evaluate((x) => window.__am.apply(x), fill);
      return null;
    }
    const b = s2.buttons.find((x) => x.id === a.target_id);
    if (!b) {
      log(`no such button ${a.target_id}`);
      return null;
    }
    const label = clean2(b.label);
    if (!DANGEROUS.test(label)) clicked(state, s2, label);
    if (DANGEROUS.test(label)) {
      log(`refused "${label}"`);
      return { kind: "needs_you", reason: /pay|checkout/i.test(label) ? "payment" : "stuck", note: /pay|checkout/i.test(label) ? "payment step: pay the application fee yourself; the agents confirm the submission after" : `the next step is "${label}", which the agents never press for you` };
    }
    if ((FINAL.test(label) || /^submit\b/i.test(label)) && !deps2.goal && !insideApplication(state)) {
      log(`passed over "${label}": not inside the application yet`);
      return null;
    }
    if (FINAL.test(label) || /^submit\b/i.test(label)) {
      state.reachedSubmit = true;
      const term = await termCheck(page, deps2, state, `${s2.title} ${s2.body}`);
      if (term.restarted) return null;
      const d = await deps2.canSubmit();
      if (!d.allowed) return { kind: "needs_you", reason: "stuck", note: `ready to submit: ${d.reason}` };
      const held = await reviewBeforeSubmit(page, deps2, state, term.problem ? [term.problem] : []);
      if (held) return held;
      state.submitClicked = true;
    }
    if (NEW_APP.test(label) && !markNewApp(state, label)) {
      if (!state.newAppAllowedUsed && await deps2.allowNewApp?.()) state.newAppAllowedUsed = true;
      else {
        state.newAppBlocked = label;
        log(`didn't press "${label}": an application was started already`);
        return null;
      }
    }
    log(`click "${label}"`);
    state.navClicks = (state.navClicks ?? 0) + 1;
    await deps2.progress(a.note ? a.note.slice(0, 80) : `pressing "${label}"`);
    await click(page, b.id);
    return null;
  }
  async function stuckStep(page, deps2, s2, state, why, fallback) {
    const look = (x) => `${x.fingerprint}|${x.url}|${x.fields.length}|${x.buttons.map((b) => b.label).join("/")}`;
    const before = look(s2);
    const walled = async () => isBlockPage(await snap(page)) ? { kind: "needs_you", reason: "blocked", note: "this portal blocks the browser the agents are using" } : null;
    const o = await navStep(page, deps2, s2, state, why, fallback);
    if (!o) return await walled();
    if (o.kind === "needs_you" && o.reason === "stuck") {
      const w = await walled();
      if (w) return w;
    }
    if (o.kind !== "needs_you" || o.reason !== "stuck" && o.reason !== "login") return o;
    const v = await visionLoop(page, deps2, state, why, []);
    if (v.outcome) return await walled() ?? v.outcome;
    if (!v.acted) return o;
    return look(await snap(page)) !== before ? null : o;
  }
  async function mailedCode(deps2, since, end) {
    const until = Math.min(Date.now() + (deps2.mailWaitMs ?? 0), end - 3e4);
    for (; ; ) {
      const v = await deps2.verification(since);
      if (v && (v.code || v.link) || Date.now() + 1e4 > until || deps2.shouldStop?.()) return v;
      await sleep(1e4);
    }
  }
  var SEND_CODE = /^(send|get|request|email me)( me)?( a| an| the| my)?( new)?( e-?mail)?( verification| security| one[- ]time| access| confirmation)? code$/i;
  var CHECK_CODE = /^(verify|confirm|check|submit)( (my|the|this))?( e-?mail)?( verification)?( code)?$/i;
  async function emailCodeStep(page, deps2, s2, state, end) {
    const box = s2.fields.find((f) => isCodeBox(f));
    const send = s2.buttons.find((b) => SEND_CODE.test(clean2(b.label)));
    const email2 = s2.allFields.find((f) => f.type === "email" || f.type === "text" && /e-?mail/i.test(f.label) && !/confirm|re-?enter/i.test(f.label));
    const verify = s2.buttons.find((b) => CHECK_CODE.test(clean2(b.label)));
    const asked = state.codeAskedAt ?? 0;
    if (box && verify && asked) {
      await deps2.progress("looking for the code the school emailed you");
      const v = await mailedCode(deps2, asked - 3e4, end);
      if (!v?.code) {
        if (Date.now() - asked > 20 * 6e4 || (state.codeTries ?? 0) >= 4) return { kind: "needs_you", reason: "verification", note: "the code the school emailed hasn't reached the agents. Connect Gmail, or paste the email under Messages \u2192 Paste an email, and they carry on" };
        return { kind: "wait", seconds: 60, note: "waiting for the code the school emailed" };
      }
      await fillText(page, box.id, v.code);
      state.navHistory = [...state.navHistory ?? [], "typed the code the school emailed"].slice(-12);
      await click(page, verify.id);
      return "continue";
    }
    if (!send || !email2 || asked && Date.now() - asked < 3 * 6e4) return null;
    if ((state.codeTries ?? 0) >= 4) return null;
    const login = await deps2.existingLogin();
    await fillText(page, email2.id, login?.login_email.includes("@") ? login.login_email : deps2.accountEmail);
    state.codeTries = (state.codeTries ?? 0) + 1;
    state.codeAskedAt = Date.now();
    await deps2.progress("asking the school's site to email you a code");
    state.navHistory = [...state.navHistory ?? [], `pressed "${clean2(send.label)}"`].slice(-12);
    await click(page, send.id);
    return "continue";
  }
  async function resetStep(page, deps2, s2, state) {
    const r = state.reset;
    const login = await deps2.existingLogin();
    const pw = s2.allFields.filter((f) => f.type === "password");
    if (r.stage === "requested") {
      const box = s2.allFields.find((f) => f.type !== "password" && f.type !== "checkbox" && f.type !== "hidden" && /(e-?mail|user|login|account|id)/i.test(`${f.label} ${f.name ?? ""} ${f.autocomplete ?? ""}`)) ?? s2.allFields.find((f) => f.type === "email" || f.type === "text");
      if (!box || pw.length || !login) {
        state.reset = void 0;
        return null;
      }
      const isId = /user\s*(id|name)|login\s*(id|name)|identifiant/i.test(`${box.label} ${box.name ?? ""}`) && !/e-?mail/i.test(box.label);
      await fillText(page, box.id, isId && login.login_email.includes("@") ? login.login_email.split("@")[0] : login.login_email);
      const go2 = s2.buttons.find((b) => RESET_BTN.test(clean2(b.label)) && !FORGOT.test(clean2(b.label)));
      if (go2) await click(page, go2.id);
      else await frameOf(page).press(`[data-am-id="${box.id}"]`, "Enter").catch(() => {
      });
      state.reset = { ...r, stage: "sent", at: Date.now() - 3e4 };
      await deps2.progress("asked the portal for a password reset email");
      return "continue";
    }
    if (r.stage === "sent") {
      if (NO_ACCOUNT.test(s2.body.slice(0, 3e3))) {
        state.reset = void 0;
        return { kind: "needs_you", reason: "account", note: "the portal says there's no account for your email yet. Create it on the portal (or let the agents try again from Ivyward), then save the login under Portal logins" };
      }
      const link = await deps2.resetLink(r.at).catch(() => null);
      if (!link) {
        if (Date.now() - r.at > 20 * 6e4) {
          state.reset = void 0;
          return { kind: "needs_you", reason: "login", note: "the portal's password reset email hasn't arrived after 20 minutes. Reset it on the portal and save the new password under Portal logins" };
        }
        return { kind: "wait", note: "waiting for the portal's password reset email", seconds: 60 };
      }
      state.reset = { ...r, stage: "link" };
      await deps2.progress("opening the password reset link from your email");
      await page.goto(link, { timeout: 45e3 });
      return "continue";
    }
    if (!pw.length) return null;
    const fresh = await deps2.rotatePassword();
    for (const p of pw) await fillText(page, p.id, fresh.password);
    const email2 = s2.allFields.find((f) => f.type === "email" || f.type === "text" && /e-?mail/i.test(f.label));
    if (email2) await fillText(page, email2.id, fresh.login_email).catch(() => {
    });
    const go = find(s2, CREATE_SUBMIT) ?? s2.buttons.find((b) => RESET_BTN.test(clean2(b.label)));
    if (go) await click(page, go.id);
    else await page.pressEnter();
    state.reset = void 0;
    state.signedIn = false;
    await deps2.progress("set a new portal password and saved it under Portal logins");
    return "continue";
  }

  // src/lib/cloud-engine.ts
  function noteProgress(state, s2, kind) {
    const now = Date.now();
    if ((kind === "login" || kind === "signup") && !state.portal?.ok) state.portal = { ...state.portal ?? {}, url: s2.url, ok: true, at: now };
    if (kind === "payment" && !state.paymentAt) state.paymentAt = now;
    const real = s2.allFields.filter((f) => f.type !== "search" && f.type !== "hidden" && f.type !== "password" && !/\bsearch\b/i.test(f.label)).length;
    if (kind === "form" && real >= 3 && (state.signedIn || state.accountAt || !REGISTER_PAGE.test(`${s2.url} ${s2.title}`))) {
      const k = pageKey(s2.url, s2.title);
      if (k && !(state.formPages ?? []).includes(k)) state.formPages = [...state.formPages ?? [], k].slice(-60);
      if (!state.portal?.ok) state.portal = { ...state.portal ?? {}, url: s2.url, ok: true, at: now };
    }
    const step = stepOf(s2.body);
    if (step) state.stepOf = step;
  }
  function notAQuestion(state, f) {
    if (SECURITY_QA.test(f.label)) return true;
    if (f.type === "file") {
      state.missingDocs = [.../* @__PURE__ */ new Set([...state.missingDocs ?? [], cleanLabel(f.label, f.options).slice(0, 80) || "a required document"])];
      return true;
    }
    const l = cleanLabel(f.label, f.options).slice(0, 50);
    return !!l && (state.missingDocs ?? []).some((m) => m.includes(l));
  }
  function questionNote(state) {
    const qs = state.questions ?? [];
    if (!qs.length) return missingNote(state.missing ?? []);
    return `the portal asks ${qs.length === 1 ? "something" : `${qs.length} things`} your profile doesn't answer yet: ${qs.slice(0, 3).map((q) => q.label.slice(0, 60)).join("; ")}. Ivyward AI will ask you, and the agents carry on once you answer`;
  }
  function arrived(state, s2) {
    const lc = state.lastClick;
    if (!lc) return;
    const now = pageKey(s2.url, s2.title);
    if (now && now !== lc.page) state.route = [...(state.route ?? []).filter((x) => x.page !== lc.page), lc].slice(-80);
    state.lastClick = void 0;
  }
  var findBy = (s2, ok) => s2.buttons.find((b) => ok(clean2(b.label)) && goesSomewhere(s2, b));
  var hostOf = (u) => {
    try {
      return new URL(u).hostname.toLowerCase();
    } catch {
      return "";
    }
  };
  var entryKind = (label) => /(education|qualification|school|institution|degree|academic)/i.test(label) ? "edu" : /(employment|work|job|experience|position|employer)/i.test(label) ? "work" : null;
  function usernameBox(s2) {
    return s2.allFields.find((f) => f.type !== "password" && f.type !== "email" && !/e-?mail/i.test(f.label) && /\b(user ?name|e-?id|user ?id|login ?(id|name))\b/i.test(`${f.label} ${f.name ?? ""}`));
  }
  var findCreate = (s2) => s2.buttons.find((b) => CREATE.test(clean2(b.label)));
  var findForgot = (s2) => s2.buttons.find((b) => clean2(b.label).length <= 60 && FORGOT.test(clean2(b.label)));
  var NEW_APP_QUESTION = "The application already started on this portal looks like it's for a different program or term. Should the agents start a new application for the program and term you're applying to?";
  function askAboutNewApp(r) {
    const st = r.state;
    if (r.outcome.kind !== "needs_you" || r.outcome.reason === "question" || !st.newAppBlocked || st.newAppAllowedUsed) return r;
    if (!WRONG_PROGRAM.test(`${r.outcome.note} ${(st.navHistory ?? []).slice(-4).join(" ")}`)) return r;
    ask(st, { id: "new-application", label: NEW_APP_QUESTION, type: "radio", options: ["Yes", "No"] }, "start_new_application");
    return { ...r, outcome: { kind: "needs_you", reason: "question", note: "the application already on this portal seems to be for another program: answer whether the agents should start a new one" } };
  }
  var OFF_ASKED = "the form moved to ";
  async function runEngine(page, deps2, state, budgetMs) {
    const end = Date.now() + budgetMs;
    state.submitEarlier = !!state.submitClicked;
    for (let i = 0; i < 8; i++) {
      try {
        const r = await runPass(page, deps2, state, Math.max(0, end - Date.now()));
        if (r.outcome.kind === "wait") {
          state.samePageCount = 0;
          state.lastFingerprint = void 0;
        }
        return askAboutNewApp(r);
      } catch (e) {
        if (!(e instanceof Redrawn) || Date.now() >= end) throw e;
        state.navHistory = [...state.navHistory ?? [], "the page redrew while filling; looking again"].slice(-12);
        await sleep(1500);
      }
    }
    return { outcome: { kind: "continue", note: "continuing" }, state, filled: 0 };
  }
  async function runPass(page, deps2, state, budgetMs) {
    const end = Date.now() + budgetMs;
    let filled = 0;
    while (Date.now() < end) {
      if (deps2.shouldStop?.()) return { outcome: { kind: "continue", note: "paused" }, state, filled };
      state.steps += 1;
      state.totalSteps = (state.totalSteps ?? 0) + 1;
      if (state.steps > 150) return { outcome: { kind: "continue", note: "continuing on the next pages" }, state, filled };
      if (state.totalSteps > 1500) return { outcome: { kind: "needs_you", reason: "stuck", note: "the agents have been through this portal hundreds of pages without finishing; please check where it stands" }, state, filled };
      await page.waitForLoadState("domcontentloaded").catch(() => {
      });
      await sleep(800);
      let s2 = await snap(page);
      if (deps2.allowedSite && !deps2.allowedSite(s2.url)) return { outcome: { kind: "needs_you", reason: "stuck", note: `${OFF_ASKED}${hostOf(s2.url) || "another page"}` }, state, filled };
      arrived(state, s2);
      noteProgress(state, s2, classify(s2));
      if (isBlockPage(s2)) {
        await sleep(8e3);
        s2 = await snap(page);
        if (isBlockPage(s2)) return { outcome: { kind: "needs_you", reason: "blocked", note: "this portal blocks the browser the agents are using" }, state, filled };
      }
      if (isBlank(s2)) {
        for (let w = 0; w < 5 && isBlank(s2); w++) {
          await sleep(3e3);
          s2 = await snap(page);
        }
        if (!isBlank(s2)) state.navHistory = [...state.navHistory ?? [], "waited for the page to draw itself"].slice(-12);
      }
      if (await askForEnglish(page, s2, state, deps2)) continue;
      const lookTitle = [s2.title, (s2.fingerprint ?? "").split("|")[0]].find((t) => /^\s*look ?up\s+\S/i.test(t ?? "")) ?? "";
      if (lookTitle && (state.lookups ?? 0) < 6 && deps2.fillFromKey) {
        state.lookups = (state.lookups ?? 0) + 1;
        if (await lookUp(page, deps2, lookTitle)) {
          state.samePageCount = 0;
          continue;
        }
      }
      const said = `${(s2.errors ?? []).join(" ")} ${s2.body}`;
      const kind0 = classify(s2);
      if ((kind0 === "login" || kind0 === "signup") && LOCKED.test(said)) {
        state.lockWaits = (state.lockWaits ?? 0) + 1;
        if (state.lockWaits > 3) return { outcome: { kind: "needs_you", reason: "login", note: "the portal keeps the account locked after several waits. Reset the password on the portal, or wait a day and choose Try again" }, state, filled };
        const min = lockMinutes(said);
        return { outcome: { kind: "wait", seconds: min * 60, note: `the portal locked sign-ins for a while: trying again in ${min} minutes` }, state, filled };
      }
      if (said.length < 3e3 && DOWN.test(said) && !insideForm(s2)) {
        state.downWaits = (state.downWaits ?? 0) + 1;
        if (state.downWaits > 4) return { outcome: { kind: "needs_you", reason: "stuck", note: "the portal has been down for maintenance for hours; the agents will try again when you choose Try again" }, state, filled };
        return { outcome: { kind: "wait", seconds: 30 * 60, note: "the portal is down for maintenance: trying again in 30 minutes" }, state, filled };
      }
      if (CLOSED.test(said) && !insideForm(s2) && !find(s2, START) && !find(s2, NEXT)) {
        const line = (said.match(new RegExp(`[^.!?]{0,120}${CLOSED.source}[^.!?]{0,120}`, "i"))?.[0] ?? "").trim();
        return { outcome: { kind: "needs_you", reason: "closed", note: `the portal says applications aren't open${line ? `: "${line.slice(0, 200)}"` : ""}. Check the intake, or choose another program` }, state, filled };
      }
      if (saysAlreadySubmitted(said)) {
        return { outcome: { kind: "needs_you", reason: "stuck", note: "the portal says this application was already submitted. Check the portal, then mark it submitted in Ivyward" }, state, filled };
      }
      if (PDF_ONLY.test(said)) state.pdfOnly = true;
      if (TOO_LARGE.test(said)) state.maxBytes = nextLimit(state.maxBytes, said);
      if (state.samePageCount === 1) {
        await frameOf(page).evaluate(() => {
          for (const el of Array.from(document.querySelectorAll("*"))) if (el.scrollHeight > el.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight;
          window.scrollTo(0, document.body.scrollHeight);
          return true;
        }, void 0).catch(() => false);
      }
      if (s2.fingerprint !== state.lastFingerprint) recentDialogs.delete(page);
      const alertText = (recentDialogs.get(page) ?? []).join(" | ");
      if (alertText && !(state.navHistory ?? []).at(-1)?.startsWith("the page said:")) state.navHistory = [...state.navHistory ?? [], `the page said: ${alertText.slice(0, 200)}`].slice(-12);
      state.samePageCount = s2.fingerprint === state.lastFingerprint ? (state.samePageCount ?? 0) + 1 : 0;
      state.lastFingerprint = s2.fingerprint;
      if (s2.fingerprint && state.samePageCount === 0) {
        const at = `${s2.fingerprint.slice(0, 80)}#${s2.fields.length}`;
        state.ring = [...state.ring ?? [], at].slice(-12);
        const keep = new Set(state.ring);
        state.ringFields = Object.fromEntries(Object.entries({ ...state.ringFields ?? {}, [at]: s2.fields.slice(0, 8).map((f) => ({ label: f.label, type: f.type, options: f.options?.slice(0, 40), required: f.required })) }).filter(([k]) => keep.has(k)));
        const round = goingRound(state.ring);
        const mark = round?.join("|");
        if (round && mark && !(state.roundsAsked ?? []).includes(mark)) {
          state.roundsAsked = [...state.roundsAsked ?? [], mark].slice(-6);
          state.ring = [];
          const left = round.flatMap((k) => state.ringFields?.[k] ?? []).filter((f) => !/\boptional\b|facultati/i.test(f.label));
          const unknown2 = left.filter((f) => !hasAnswer(deps2, state, f) && !notAQuestion(state, f));
          if (unknown2.length) {
            for (const f of unknown2) ask(state, f);
            state.navHistory = [...state.navHistory ?? [], `went round ${round.length} pages: asking about ${unknown2.length} box${unknown2.length === 1 ? "" : "es"}`].slice(-12);
            return { outcome: { kind: "needs_you", reason: "question", note: questionNote(state).slice(0, 290) }, state, filled };
          }
          const names = left.map((f) => cleanLabel(f.label, f.options).slice(0, 50)).filter(Boolean);
          return { outcome: { kind: "needs_you", reason: "stuck", note: `the portal keeps going round ${round.length} sections without finishing${names.length ? `; still empty there: ${[...new Set(names)].slice(0, 4).join("; ")}` : ""}. Open the portal, complete those, then choose Try again` }, state, filled };
        }
      }
      if (REGISTER_PAGE.test(s2.url) && /^(forbidden|access denied|403|request blocked)/i.test(s2.title.trim() || s2.body.trim().slice(0, 40))) {
        return { outcome: { kind: "needs_you", reason: "account", note: "this portal won't let an automated browser create the account" }, state, filled };
      }
      const formComplains = /(invalid|do(es)? not exist|already (exists|registered|in use)|not (be )?found|error|please (enter|select|provide|choose|complete)|is required|are mandatory|is mandatory|required field|must (be|contain|match|include)|do(es)? not match|too (short|long))/i.test(`${s2.body} ${alertText} ${(s2.errors ?? []).join(" ")}`);
      const blankRequired = s2.fields.some((f) => f.required && f.type !== "checkbox");
      const changingPassword = s2.allFields.some((f) => f.type === "password" && /\b(current|old|existing|temporary)\b/i.test(`${f.label} ${f.name ?? ""}`)) || CHANGE_PW.test(s2.body.slice(0, 1500));
      if ((state.signupTries ?? 0) >= 3 && state.samePageCount >= 2 && REGISTER_PAGE.test(`${s2.url} ${s2.title}`) && !(state.missing ?? []).length && !formComplains && !blankRequired && !changingPassword) {
        return { outcome: { kind: "needs_you", reason: "account", note: "this portal won't let an automated browser create the account" }, state, filled };
      }
      if (!state.accountExists && ["signup", "form", "login"].includes(classify(s2)) && EMAIL_EXISTS.test(`${(s2.errors ?? []).join(" ")} ${alertText} ${s2.body}`)) {
        state.accountExists = true;
        state.triedCreate = true;
        state.wentBackToCreate = true;
        state.createNext = false;
        state.navHistory = [...state.navHistory ?? [], "the portal says this email has an account already: signing in instead"].slice(-12);
        await deps2.progress("you have an account here already: signing in instead");
        const way = find(s2, LOGIN_LINK) ?? findBy(s2, isSignIn);
        if (way) {
          await click(page, way.id);
          continue;
        }
        if (deps2.portalUrl) {
          await page.goto(deps2.portalUrl, { timeout: 45e3 }).catch(() => {
          });
          continue;
        }
      }
      const okBox = find(s2, /^(ok|okay)$/i);
      if (okBox && /\b(message|error|warning|alert)\b/i.test(s2.body.slice(0, 300)) && !(state.pressedAsked ?? []).includes(`${(s2.fingerprint ?? "").slice(0, 60)}|ok`)) {
        state.pressedAsked = [...state.pressedAsked ?? [], `${(s2.fingerprint ?? "").slice(0, 60)}|ok`].slice(-30);
        await click(page, okBox.id);
        continue;
      }
      if (state.samePageCount >= 2) {
        const named2 = namedButton(s2, state);
        if (named2) {
          state.navHistory = [...state.navHistory ?? [], `pressed "${clean2(named2.label)}", which the page asked for`].slice(-12);
          await deps2.progress(`pressing "${clean2(named2.label)}", which the portal asks for`);
          await click(page, named2.id);
          state.samePageCount = 0;
          state.lastFingerprint = void 0;
          continue;
        }
      }
      if (state.samePageCount >= 3 && s2.fields.some((f) => f.required)) {
        const h = await fillHard(page, deps2, state);
        filled += h.filled;
        if (h.outcome) return { outcome: h.outcome, state, filled };
        s2 = await snap(page);
      }
      if (state.samePageCount >= 3) {
        const req = s2.fields.filter((f) => f.required && f.type !== "checkbox").map((f) => cleanLabel(f.label, f.options).slice(0, 80));
        let stillEmpty = s2.fields.filter((x) => x.required && x.type !== "checkbox" && !NEVER_FILL.test(`${x.label} ${x.name ?? ""}`));
        if (stillEmpty.length) {
          const fills = await deps2.map(stillEmpty).catch(orOutage([]));
          const n2 = await applyList(page, deps2, stillEmpty, fills, state);
          if (n2) {
            filled += n2;
            state.samePageCount = 0;
            await sleep(500);
            s2 = await snap(page);
            stillEmpty = s2.fields.filter((x) => x.required && x.type !== "checkbox" && !NEVER_FILL.test(`${x.label} ${x.name ?? ""}`));
            if (!stillEmpty.length) continue;
          }
        }
        const pwBoxes2 = s2.allFields.filter((f) => f.type === "password");
        const pwKey = `${(s2.fingerprint ?? "").slice(0, 60)}|pw`;
        if (s2.fields.some((f) => f.type === "password") && pwBoxes2.length && !(state.pressedAsked ?? []).includes(pwKey)) {
          const login = await deps2.existingLogin();
          if (login) {
            state.pressedAsked = [...state.pressedAsked ?? [], pwKey].slice(-30);
            for (const p of pwBoxes2) await fillText(page, p.id, login.password);
            filled += pwBoxes2.length;
            state.samePageCount = 0;
            continue;
          }
        }
        if (stillEmpty.some((f) => SEC_A.test(f.label) || SEC_Q.test(f.label))) {
          const login = await deps2.existingLogin();
          const sec = login ? await securityQuestions(page, stillEmpty, login) : [];
          if (sec.length) {
            filled += sec.length;
            state.samePageCount = 0;
            continue;
          }
        }
        const notTaken = stillEmpty.filter((f) => hasAnswer(deps2, state, f));
        stillEmpty = stillEmpty.filter((f) => !notTaken.includes(f));
        if (notTaken.length && !stillEmpty.length && state.samePageCount < 6) {
          const o3 = await stuckStep(page, deps2, s2, state, `these fields have the applicant's details but the page didn't keep them (they may be locked until an earlier section is finished, or need a different control): ${notTaken.map((f) => cleanLabel(f.label, f.options).slice(0, 40)).join("; ")}`, { kind: "needs_you", reason: "stuck", note: `the portal won't take ${notTaken.map((f) => cleanLabel(f.label, f.options).slice(0, 30)).slice(0, 3).join(", ")} yet; it may need an earlier section finished first` });
          if (o3) return { outcome: o3, state, filled };
          continue;
        }
        for (const f of stillEmpty) if (!notAQuestion(state, f)) ask(state, f);
        if (state.missingDocs?.length) return { outcome: { kind: "needs_you", reason: "documents", note: `the portal needs what your packet doesn't have yet: ${state.missingDocs.slice(0, 6).join("; ")}. Add documents under Documents in Ivyward (or shorten the essay), then choose Try again` }, state, filled };
        const fix = (state.missing ?? []).length || stillEmpty.length ? questionNote(state) : "";
        const net = (s2.errors ?? []).length ? [] : await deps2.netErrors?.().catch(() => []) ?? [];
        const err = [...s2.errors ?? [], ...net.map((x) => `(server) ${x}`)].join("; ").slice(0, 200);
        const stop = { kind: "needs_you", reason: fix ? "question" : "stuck", note: fix || (err ? `the portal says: ${err}` : req.length ? `the portal wants: ${req.slice(0, 3).join("; ")}` : "the portal didn't accept this page") };
        if (fix || state.samePageCount >= 6) return { outcome: stop, state, filled };
        const o2 = await stuckStep(page, deps2, s2, state, `the same page came back ${state.samePageCount} times after the usual steps${err ? `; the portal shows: ${err}` : ""}`, stop);
        if (o2) return { outcome: o2, state, filled };
        continue;
      }
      if (IDP_HOST.test(hostOf(s2.url)) && !(deps2.portalUrl && hostOf(deps2.portalUrl) === hostOf(s2.url))) {
        state.idpBacks = (state.idpBacks ?? 0) + 1;
        state.navHistory = [...state.navHistory ?? [], `left ${hostOf(s2.url)} (another company's sign-in): back to the school's portal`].slice(-20);
        if (state.idpBacks > 2 || !deps2.portalUrl) return { outcome: { kind: "needs_you", reason: "stuck", note: "the portal kept sending the agents to another company's sign-in page (Microsoft, Google or similar). Open the portal and sign in with the school's own account option" }, state, filled };
        await page.goto(deps2.portalUrl, { timeout: 45e3 }).catch(() => null);
        continue;
      }
      if (deps2.portalUrl && DEAD_END.test(s2.body.slice(0, 2e3)) && s2.fields.length === 0 && (state.restarts ?? 0) < 2) {
        state.restarts = (state.restarts ?? 0) + 1;
        state.navHistory = [...state.navHistory ?? [], `the portal ended the session ("${(s2.body.match(DEAD_END)?.[0] ?? "").slice(0, 60)}"): started again from the portal`].slice(-20);
        await page.goto(deps2.portalUrl, { timeout: 45e3 }).catch(() => null);
        state.samePageCount = 0;
        continue;
      }
      if (!deps2.goal && deps2.portalUrl && offSite(s2.url, deps2.portalUrl) && (state.offSite ?? 0) < 3) {
        state.offSite = (state.offSite ?? 0) + 1;
        state.navHistory = [...state.navHistory ?? [], `left ${new URL(s2.url).hostname} (not part of the application) for the portal`].slice(-20);
        await page.goto(state.portal?.ok && state.portal.url ? state.portal.url : deps2.portalUrl, { timeout: 45e3 }).catch(() => null);
        state.samePageCount = 0;
        continue;
      }
      if (!deps2.goal && deps2.portalUrl && (deps2.siteGuard ?? "enforce") !== "off" && !onApplicationSite(s2.url, deps2.portalUrl, state) && !await deps2.schoolSite?.(s2.url).catch(() => false)) {
        const host = hostOf(s2.url);
        if (!(state.strayHosts ?? []).includes(host)) {
          state.strayHosts = [...state.strayHosts ?? [], host].slice(-10);
          await deps2.strayed?.(s2.url).catch(() => {
          });
        }
        if ((deps2.siteGuard ?? "enforce") === "enforce") {
          state.strayBacks = (state.strayBacks ?? 0) + 1;
          state.navHistory = [...state.navHistory ?? [], `left ${host} (not part of this application): nothing filled there`].slice(-20);
          if (state.strayBacks > 2) return { outcome: { kind: "needs_you", reason: "stuck", note: `the portal kept sending the agents to ${host}, which isn't part of this application, so they filled nothing there. If it is part of applying, open the portal and finish that step yourself` }, state, filled };
          await page.goto(state.portal?.ok && state.portal.url ? state.portal.url : deps2.portalUrl, { timeout: 45e3 }).catch(() => null);
          state.samePageCount = 0;
          continue;
        }
      }
      if (!deps2.goal && deps2.portalUrl && LEAD_PAGE.test(`${s2.url} ${s2.title}`) && !LEAD_PAGE.test(deps2.portalUrl) && (state.leadBacks ?? 0) < 3) {
        state.leadBacks = (state.leadBacks ?? 0) + 1;
        state.navHistory = [...state.navHistory ?? [], `left an enquiry form (${s2.title.slice(0, 40)}) for the application portal`].slice(-20);
        await page.goto(deps2.portalUrl, { timeout: 45e3 }).catch(() => null);
        state.samePageCount = 0;
        continue;
      }
      if (EMAILED_LINK.test(s2.body.slice(0, 6e3)) && !insideForm(s2) && deps2.resumeLink && (state.resumeLinkTries ?? 0) < 3 && Date.now() - (state.resumeLinkAt ?? 0) > 10 * 6e4) {
        state.resumeLinkAt = Date.now();
        state.resumeLinkTries = (state.resumeLinkTries ?? 0) + 1;
        const link = await deps2.resumeLink().catch(() => null);
        if (link) {
          await deps2.progress("opening the link the school emailed to continue the application");
          state.navHistory = [...state.navHistory ?? [], "followed the school's emailed link"].slice(-20);
          await page.goto(link, { timeout: 45e3 }).catch(() => null);
          state.samePageCount = 0;
          state.createClicks = [];
          continue;
        }
      }
      if (s2.confirmation && couldBeSubmitted(state)) state.confirmed = confirmationNumber(s2.body) ?? state.confirmed;
      if (deps2.isDone?.(s2) && (state.submitClicked || deps2.goal && state.reachedSubmit)) return { outcome: { kind: "submitted", note: "done: the page confirmed it" }, state, filled };
      const kind = classify(s2);
      if (kind === "confirmation") {
        if (couldBeSubmitted(state)) return { outcome: { kind: "submitted", note: "portal showed a confirmation" }, state, filled };
      }
      if (kind === "captcha") return { outcome: { kind: "needs_you", reason: "captcha", note: "the portal is showing a bot check. open the live view and complete it; the runner continues on its own" }, state, filled };
      if (kind === "payment") {
        state.reachedSubmit = true;
        return { outcome: { kind: "needs_you", reason: "payment", note: "payment page: pay the fee yourself on the school's site; the agents confirm the submission after" }, state, filled };
      }
      if (state.reset) {
        const r = await resetStep(page, deps2, s2, state);
        if (r === "continue") continue;
        if (r) return { outcome: r, state, filled };
      }
      if (kind === "login") {
        if (state.createNext && !state.triedCreate) {
          const create = find(s2, CREATE) ?? findCreate(s2);
          state.createNext = false;
          if (create) {
            state.triedCreate = true;
            state.accountAt = Date.now();
            await deps2.progress("creating your account");
            await click(page, create.id);
            continue;
          }
        }
        let login = await deps2.existingLogin();
        if (login && deps2.signInYourself?.()) return { outcome: { kind: "needs_you", reason: "login", note: "sign in on their site yourself (your password manager can fill it in); the agents carry on once you're in" }, state, filled };
        if (!login && deps2.loginFromMail) login = await deps2.loginFromMail(Date.now() - 60 * 864e5);
        if (!login) {
          const create = find(s2, CREATE) ?? findCreate(s2);
          if (create && !state.triedCreate) {
            await deps2.progress("creating your account");
            state.accountAt = Date.now();
            state.triedCreate = true;
            await click(page, create.id);
            continue;
          }
          const fallback = { kind: "needs_you", reason: "login", note: "couldn't find where to create an account on this portal. Create it where the school says and add it under Portal logins; the agents sign in with it and carry on" };
          const o2 = await stuckStep(page, deps2, s2, state, "this is a sign-in page and there's no login on file yet: find how to create a new account (register, sign up, new applicant, create account, first-time user)", fallback);
          if (o2) return { outcome: o2, state, filled };
          continue;
        }
        const rules = passwordPolicy(`${(s2.errors ?? []).join(" ")} ${s2.body}`);
        if (rules && !fitsPolicy(login.password, rules) && (login.status ?? "created") === "created" && !state.signedIn && deps2.rotatePassword && (state.policyRotations ?? 0) < 2) {
          state.policyRotations = (state.policyRotations ?? 0) + 1;
          login = await deps2.rotatePassword(rules);
          state.navHistory = [...state.navHistory ?? [], "the saved password breaks the site's password rules, so the account was never made with it: made one that fits"].slice(-12);
          const create = find(s2, CREATE) ?? findCreate(s2);
          if (create && !state.triedCreate) {
            state.triedCreate = true;
            state.accountAt = Date.now();
            await deps2.progress("creating your account on the application site");
            await click(page, create.id);
            continue;
          }
        }
        const pw = s2.allFields.find((f) => f.type === "password");
        const user = s2.allFields.find((f) => f.type !== "password" && f.type !== "checkbox" && /(e-?mail|user|login|account)/i.test(`${f.label} ${f.autocomplete ?? ""}`)) ?? s2.allFields.find((f) => f.type === "email" || f.type === "text");
        const isIdBox = /user\s*(id|name)|login\s*(id|name)|identifiant|oprid/i.test(`${user?.label ?? ""} ${user?.name ?? ""}`) && !/e-?mail/i.test(user?.label ?? "");
        if (user) await fillText(page, user.id, !login.login_email.includes("@") || !isIdBox ? login.login_email : login.login_email.split("@")[0].replace(/[^a-z0-9._-]/gi, "").slice(0, 30));
        await fillText(page, pw.id, login.password);
        const go = find(s2, SIGNIN) ?? findBy(s2, isSignIn);
        await deps2.progress("signing in to the portal");
        if (go) await click(page, go.id);
        else await frameOf(page).press(`[data-am-id="${pw.id}"]`, "Enter").catch(() => {
        });
        const after = await snap(page);
        if (classify(after) === "login" && LOGIN_REFUSED.test(`${after.body} ${(after.errors ?? []).join(" ")}`)) {
          if (!state.triedMailLogin && deps2.loginFromMail) {
            state.triedMailLogin = true;
            const issued = await deps2.loginFromMail(Date.now() - 60 * 864e5);
            if (issued && (issued.password !== login.password || issued.login_email !== login.login_email)) {
              await deps2.progress("found the login the portal emailed you; signing in");
              continue;
            }
          }
          if (!state.signedIn && !state.triedCreate) {
            const create = find(after, CREATE) ?? findCreate(after);
            if (create) {
              state.triedCreate = true;
              state.accountAt = Date.now();
              await deps2.progress("creating your account");
              await click(page, create.id);
              continue;
            }
            const here2 = await page.url();
            if (/\/account\/login\b/i.test(here2) && login.status === "created" && !state.wentBackToCreate) {
              state.wentBackToCreate = true;
              state.createNext = false;
              const u = new URL(here2);
              const back = u.searchParams.get("r");
              state.navHistory = [...state.navHistory ?? [], "the saved login has never worked here: opened the portal's account registration"].slice(-12);
              await page.goto(`${u.origin}/account/register${back ? `?r=${encodeURIComponent(back)}` : ""}`, { timeout: 45e3 }).catch(() => null);
              continue;
            }
            if (deps2.portalUrl && !state.wentBackToCreate && login.status === "created" && !state.accountAt && await page.url() !== deps2.portalUrl) {
              state.createNext = true;
              state.wentBackToCreate = true;
              state.navHistory = [...state.navHistory ?? [], "the saved login has never worked here: back to the portal's front page to create the account"].slice(-12);
              await page.goto(deps2.portalUrl, { timeout: 45e3 }).catch(() => null);
              continue;
            }
          }
          const forgot = findForgot(after);
          const canReset = deps2.canReadMail && deps2.resetLink && deps2.rotatePassword && (state.reset?.tries ?? 0) < 2;
          if (forgot && canReset) {
            state.reset = { stage: "requested", at: Date.now(), tries: (state.reset?.tries ?? 0) + 1 };
            await deps2.progress("the portal rejected the saved password, so the agents are resetting it");
            await click(page, forgot.id);
            continue;
          }
          if (!forgot && canReset && !state.lookedForReset) {
            state.lookedForReset = true;
            const reset = { stage: "requested", at: Date.now(), tries: (state.reset?.tries ?? 0) + 1 };
            const o2 = await stuckStep(page, deps2, after, state, "the portal rejected the saved password. find and press the link to reset or recover the password (it may be called forgot password, reset password, need help signing in, or trouble logging in). do not type anything", { kind: "needs_you", reason: "login", note: "" });
            if (!o2) {
              state.reset = reset;
              await deps2.progress("the portal rejected the saved password, so the agents are resetting it");
              continue;
            }
          }
          if (!state.signedIn) return { outcome: { kind: "needs_you", reason: "account", note: "waiting for you to create the portal account" }, state, filled };
          return { outcome: { kind: "needs_you", reason: "login", note: deps2.canReadMail ? "the portal rejected the saved password and has no reset link the agents could use. Reset it on the portal, save the new one under Portal logins, and the agents sign in again by themselves" : "the portal rejected the saved password. Connect Gmail so the agents can reset it themselves, or reset it on the portal and save the new one under Portal logins" }, state, filled };
        }
        if (classify(after) !== "login") state.signedIn = true;
        continue;
      }
      if ((kind === "signup" || kind === "form" || kind === "verify_code" && state.codeAskedAt) && !state.signedIn) {
        const c = await emailCodeStep(page, deps2, s2, state, end);
        if (c === "continue") continue;
        if (c) return { outcome: c, state, filled };
      }
      const pwBoxes = s2.allFields.filter((f) => f.type === "password");
      const currentBox = pwBoxes.find((f) => /\b(current|old|existing|temporary|present|actuel|ancien)\b/i.test(`${f.label} ${f.name ?? ""}`)) ?? (pwBoxes.length === 3 && CHANGE_PW.test(s2.body.slice(0, 3e3)) ? pwBoxes[0] : void 0);
      if ((kind === "signup" || kind === "form") && pwBoxes.length >= 2 && currentBox && deps2.rotatePassword && (state.passwordChanges ?? 0) < 2) {
        const now2 = await deps2.existingLogin();
        if (now2) {
          state.passwordChanges = (state.passwordChanges ?? 0) + 1;
          await deps2.progress("the portal asked for a new password: setting one and saving it under Portal logins");
          const fresh = await deps2.rotatePassword();
          const userBox = s2.fields.find((f) => f.type !== "password" && /\b(user\s*(id|name)|login\s*(id|name)?|identifiant|matricule|e-?mail)\b/i.test(`${f.label} ${f.name ?? ""}`));
          if (userBox) await fillText(page, userBox.id, now2.login_email);
          await fillText(page, currentBox.id, now2.password);
          for (const p of pwBoxes) if (p.id !== currentBox.id) await fillText(page, p.id, fresh.password);
          state.navHistory = [...state.navHistory ?? [], "changed the portal password as it asked, and saved the new one"].slice(-12);
          const go = s2.buttons.find((x) => /^(change|save|submit|update|continue|confirm|ok|modifier|enregistrer|valider)( (my |the )?password)?$/i.test(clean2(x.label))) ?? find(s2, CREATE_SUBMIT);
          if (go) await click(page, go.id);
          else await page.pressEnter();
          continue;
        }
      }
      if (kind === "signup") {
        const addAddr = s2.buttons.find((b) => /^(add|enter|update)( an?| your)?( home| mailing| permanent| contact)? address$/i.test(clean2(b.label)));
        const addrKey = `${(s2.url.match(/^https?:\/\/[^/]+/) ?? [""])[0]}|address`;
        if (addAddr && !(state.pressedAsked ?? []).includes(addrKey)) {
          state.pressedAsked = [...state.pressedAsked ?? [], addrKey].slice(-30);
          state.navHistory = [...state.navHistory ?? [], `opened "${clean2(addAddr.label)}" before creating the account`].slice(-12);
          await click(page, addAddr.id);
          continue;
        }
        const said2 = (s2.errors ?? []).join(" ").trim();
        const policy = passwordPolicy(`${said2} ${s2.body}`);
        let login = await deps2.existingLogin() ?? await deps2.createLogin(deps2.accountEmail, policy ?? void 0);
        const symbolRisk = !!policy && policy.symbols !== "required" && /[^A-Za-z0-9]/.test(login.password);
        if (policy && (!fitsPolicy(login.password, policy) || symbolRisk) && (login.status ?? "created") === "created" && !state.signedIn && deps2.rotatePassword && (state.policyRotations ?? 0) < 2) {
          state.policyRotations = (state.policyRotations ?? 0) + 1;
          login = await deps2.rotatePassword(policy);
          state.navHistory = [...state.navHistory ?? [], `made a new password that meets the site's rules (${policy.min}-${policy.max} characters${policy.symbols === "none" ? ", letters and numbers only" : ""})`].slice(-12);
        }
        if (state.signupTries && USERNAME_TAKEN.test(said2) && (state.usernameTries ?? 0) < 3) {
          state.usernameTries = (state.usernameTries ?? 0) + 1;
          const box = usernameBox(s2);
          const now2 = box ? await valueOf(page, box.id) : "";
          if (box && now2) {
            const next2 = withNumber(now2, state.usernameTries + 1);
            await fillText(page, box.id, next2);
            state.navHistory = [...state.navHistory ?? [], `the portal said the username was taken: trying "${next2}"`].slice(-12);
          }
        } else if ((state.signupTries ?? 0) >= 3) {
          return { outcome: { kind: "needs_you", reason: "account", note: said2 ? `the portal didn't create the account. It said: "${said2.slice(0, 200)}"` : "the portal didn't create the account and showed no reason. Open the live view to see the sign-up page" }, state, filled };
        }
        state.signupTries = (state.signupTries ?? 0) + 1;
        await deps2.progress("creating your account");
        const others = s2.fields.filter((f) => f.type !== "password");
        for (const f of others.filter((f2) => f2.type === "email" || /e-?mail/i.test(f2.label))) await fillText(page, f.id, login.login_email);
        let rest = [...others.filter((f) => !(f.type === "email" || /e-?mail/i.test(f.label))), ...dateRedo(s2, others)];
        const sec = await securityQuestions(page, rest, login);
        filled += sec.length;
        rest = rest.filter((f) => !sec.includes(f.id));
        filled += await applyFills(page, deps2, rest, state);
        await sleep(1e3);
        await acceptTerms(page, await snap(page));
        await sleep(1500);
        const ready = await snap(page);
        for (const p of ready.allFields.filter((f) => f.type === "password")) await fillText(page, p.id, login.password);
        state.navHistory = [...state.navHistory ?? [], "filled the sign-up form"].slice(-12);
        const go = find(ready, CREATE_SUBMIT) ?? find(s2, CREATE_SUBMIT) ?? s2.buttons.find((b) => CREATE_LOOSE.test(clean2(b.label)) && !/(sign ?in|log ?in|cancel|back|clear|reset|forgot)/i.test(b.label));
        if (!go) {
          const o2 = await stuckStep(page, deps2, s2, state, "the sign-up form is filled in; find and press the button that creates the account (it may be at the bottom, below the terms, or be an image or link)", { kind: "needs_you", reason: "stuck", note: "filled the sign-up form but couldn't find the button that creates the account" });
          if (o2) return { outcome: o2, state, filled };
          state.accountAt ??= Date.now();
          continue;
        }
        state.accountAt = Date.now();
        state.navHistory = [...state.navHistory ?? [], `pressed "${clean2(go.label)}" to create the account`].slice(-12);
        await click(page, go.id);
        continue;
      }
      if (kind === "verify_code" || kind === "check_email") {
        const since = state.accountAt ?? Date.now() - 14 * 864e5;
        state.verifyWaitSince ??= Date.now();
        if (!deps2.canReadMail) {
          return { outcome: { kind: "needs_you", reason: "verification", note: `the portal sent a verification ${kind === "verify_code" ? "code" : "link"} to your email. open the live view and enter it (connect gmail so the agents can do this for you)` }, state, filled };
        }
        const v = await mailedCode(deps2, since, end);
        if (!v || !v.code && !v.link) {
          if (Date.now() - state.verifyWaitSince > 20 * 6e4) return { outcome: { kind: "needs_you", reason: "verification", note: "the portal's verification email hasn't reached the agents after 20 minutes. Connect Gmail, or paste the email under Messages \u2192 Paste an email, and they carry on" }, state, filled };
          return { outcome: { kind: "wait", note: "waiting for the portal's verification email", seconds: 60 }, state, filled };
        }
        state.verifyWaitSince = void 0;
        if (kind === "verify_code" && v.code) {
          const box = s2.allFields.find((f) => isCodeBox(f));
          if (!box) return { outcome: { kind: "needs_you", reason: "verification", note: "the portal asked for an emailed code but the agents couldn't find where to type it; open the live view" }, state, filled };
          await fillText(page, box.id, v.code);
          const go = find(s2, VERIFY_BTN) ?? s2.buttons.find((b) => CHECK_CODE.test(clean2(b.label)));
          if (go) await click(page, go.id);
          else await page.pressEnter();
          continue;
        }
        if (v.link) {
          await deps2.progress("confirming your email with the portal");
          await page.goto(v.link);
          continue;
        }
        return { outcome: { kind: "needs_you", reason: "verification", note: "found the verification email but couldn't use it; open the live view" }, state, filled };
      }
      if (s2.fields.length) {
        const up = await uploadByType(page, deps2, s2, state);
        if (up) {
          filled += up;
          continue;
        }
      }
      const redo = dateRedo(s2, s2.fields);
      if (s2.fields.length || redo.length) {
        await deps2.progress(`filling ${s2.fields.length + redo.length} field${s2.fields.length + redo.length > 1 ? "s" : ""}`);
        filled += await applyFills(page, deps2, [...s2.fields, ...redo], state);
        await acceptTerms(page, s2);
        await sleep(1500);
        const tried = new Set(s2.fields.map((f) => f.id));
        const fresh = (await snap(page)).fields.filter((f) => !tried.has(f.id) || (f.options?.length ?? 0) > (s2.fields.find((x) => x.id === f.id)?.options?.length ?? 0));
        if (fresh.length) filled += await applyFills(page, deps2, fresh, state);
      }
      let now = await snap(page);
      for (let i = 0; i < 12 && (s2.fields.length || insideApplication(state)) && await unfold(page, state, now); i++) {
        const before = new Set(now.fields.map((f) => f.id));
        now = await snap(page);
        const shown = now.fields.filter((f) => !before.has(f.id));
        if (!shown.length) continue;
        filled += await applyFills(page, deps2, shown, state);
        now = await snap(page);
      }
      if (now.fields.some((f) => f.required)) {
        const h = await fillHard(page, deps2, state);
        filled += h.filled;
        if (h.outcome) return { outcome: h.outcome, state, filled };
        const unknown2 = h.empty.filter((f) => !hasAnswer(deps2, state, f) && !notAQuestion(state, f));
        if (unknown2.length) {
          for (const f of unknown2) ask(state, f);
          return { outcome: { kind: "needs_you", reason: "question", note: questionNote(state).slice(0, 290) }, state, filled };
        }
        now = await snap(page);
      }
      if (state.missingDocs?.length) {
        return { outcome: { kind: "needs_you", reason: "documents", note: `the portal needs what your packet doesn't have yet: ${state.missingDocs.slice(0, 6).join("; ")}. Add documents under Documents in Ivyward (or shorten the essay), then choose Try again` }, state, filled };
      }
      const submit = deps2.goal || insideApplication(state) ? find(now, FINAL) ?? (deps2.finalButton ? find(now, deps2.finalButton) : void 0) : void 0;
      if (submit) {
        state.reachedSubmit = true;
        const term = await termCheck(page, deps2, state, `${now.title} ${now.body}`);
        if (term.restarted) continue;
        const d = await deps2.canSubmit();
        if (!d.allowed) return { outcome: { kind: "needs_you", reason: "stuck", note: `ready to submit: ${d.reason}` }, state, filled };
        const held = await reviewBeforeSubmit(page, deps2, state, term.problem ? [term.problem] : []);
        if (held) return { outcome: held, state, filled };
        await deps2.progress("submitting your signed packet");
        state.submitClicked = true;
        await click(page, submit.id);
        continue;
      }
      const add = now.buttons.find((b) => ADD_ANOTHER.test(clean2(b.label)));
      const addKind = add ? entryKind(clean2(add.label)) : null;
      if (add && addKind && deps2.fillFromKey) {
        const done = state.entries?.[addKind] ?? 0;
        const probe = await deps2.fillFromKey({ id: "probe", label: addKind === "edu" ? "Institution" : "Employer", type: "text" }, `${addKind}${done + 2}_${addKind === "edu" ? "institution" : "employer"}`);
        const mark = `add|${addKind}|${done + 1}`;
        if (probe && probe.action === "fill" && done < 5 && !(state.pressedAsked ?? []).includes(mark)) {
          state.pressedAsked = [...state.pressedAsked ?? [], mark].slice(-30);
          state.entries = { ...state.entries ?? {}, [addKind]: done + 1 };
          await deps2.progress(`adding your ${addKind === "edu" ? "education" : "work"} entry ${done + 2}`);
          await click(page, add.id);
          continue;
        }
      }
      const haveLogin = !s2.fields.length && !!await deps2.existingLogin();
      const apply = !s2.fields.length ? bestApply(now, state.visited) : void 0;
      let next = find(now, NEXT) ?? (!s2.fields.length && haveLogin ? find(now, LOGIN_LINK) ?? findBy(now, isSignIn) : void 0) ?? (apply && (APPLY_STRONG.test(clean2(apply.label)) || START.test(clean2(apply.label))) ? apply : void 0) ?? find(now, START) ?? find(now, CREATE) ?? // "Submit" under a newsletter or search box on an information page isn't a step of the application
      (s2.fields.length && (insideApplication(state) || realFields(now) >= 2) ? find(now, CREATE_SUBMIT) : void 0) ?? // a small sub-page (an address, a qualification) closes with OK / Done
      (s2.fields.length ? find(now, /^(ok|okay|done|update)$/i) : void 0) ?? apply;
      if (next && NEW_APP.test(clean2(next.label)) && !markNewApp(state, clean2(next.label))) {
        if (!state.newAppAllowedUsed && await deps2.allowNewApp?.()) state.newAppAllowedUsed = true;
        else {
          state.newAppBlocked = clean2(next.label);
          next = void 0;
        }
      }
      if (next) {
        const formPage = now.allFields.filter((f) => f.type !== "search" && f.type !== "hidden" && !/\bsearch\b/i.test(f.label)).length >= 2;
        if (formPage) await checkBeforeNext(page, state);
        if (formPage && deps2.beforeNext && !await deps2.beforeNext({ label: clean2(next.label), title: now.title, url: now.url })) {
          return { outcome: { kind: "needs_you", reason: "review", note: "this page is filled in: check it, then approve it in the Ivyward side panel" }, state, filled };
        }
        if (next.href && next === apply) state.visited = [...state.visited ?? [], here(next.href)].slice(-30);
        clicked(state, now, clean2(next.label));
        await click(page, next.id);
        continue;
      }
      const section = !s2.fields.length ? nextSection(now, state.sectionsOpened) : null;
      if (section) {
        state.sectionsOpened = [...state.sectionsOpened ?? [], section.label].slice(-40);
        state.navHistory = [...state.navHistory ?? [], `opened "${section.label}", a section the portal shows as not done`].slice(-12);
        clicked(state, now, section.label);
        await click(page, section.id);
        continue;
      }
      const known = deps2.knownStep?.(pageKey(now.url, now.title));
      const knownBtn = known ? now.buttons.find((b) => clean2(b.label).toLowerCase() === known.toLowerCase() && !risky(b.label) && !FINAL.test(clean2(b.label))) : void 0;
      const knownMark = `route|${pageKey(now.url, now.title)}`;
      if (knownBtn && !(state.pressedAsked ?? []).includes(knownMark)) {
        state.pressedAsked = [...state.pressedAsked ?? [], knownMark].slice(-30);
        state.navHistory = [...state.navHistory ?? [], `pressed "${clean2(knownBtn.label)}", the way through this page before`].slice(-12);
        clicked(state, now, clean2(knownBtn.label));
        await click(page, knownBtn.id);
        continue;
      }
      if (kind === "confirmation") return { outcome: { kind: "needs_you", reason: "stuck", note: "the portal says the application is complete, but the runner didn't submit it. check it" }, state, filled };
      if (!state.signedIn && !state.formPages?.length && !insideForm(now) && now.allFields.filter((f) => f.type !== "search" && f.type !== "hidden").length < 3) {
        const ways = accountUrls(now.url, now.body);
        const login = !!await deps2.existingLogin();
        const to = login || state.accountExists ? ways?.signIn : ways?.create;
        const mark = `acct|${to ?? ""}`;
        if (to && to !== now.url && !(state.pressedAsked ?? []).includes(mark)) {
          state.pressedAsked = [...state.pressedAsked ?? [], mark].slice(-30);
          state.navHistory = [...state.navHistory ?? [], login ? "went to the portal's sign-in page" : "went to the portal's create-account page"].slice(-12);
          await page.goto(to, { timeout: 45e3 }).catch(() => null);
          state.samePageCount = 0;
          continue;
        }
      }
      const o = await stuckStep(page, deps2, now, state, "none of the usual buttons (next, continue, apply, start, sign in, create account) are on this page. if this is a school or program page, find the link that leads to the online application (it may be called apply online, how to apply, start application, or sit in a menu)", { kind: "needs_you", reason: "stuck", note: "can't find the next step on this page; open the portal and move to the next section" });
      if (o) return { outcome: o, state, filled };
    }
    return { outcome: { kind: "continue", note: "continuing" }, state, filled };
  }
  var EMAILED_LINK = /(received|sent you|we('ve| have) sent|check your) (an )?e-?mail (containing|with) a link|link to (allow you to )?(complete|continue|return to|resume|finish) (the|your) (form|application)|resume (your|the) application (from|using) the link/i;

  // extension/src/chrome-page.ts
  var sleep2 = (ms) => new Promise((r) => setTimeout(r, ms));
  function b64(buf) {
    let s2 = "";
    for (let i = 0; i < buf.length; i += 32768) s2 += String.fromCharCode.apply(null, Array.from(buf.subarray(i, i + 32768)));
    return btoa(s2);
  }
  async function run(tabId, frameId, func, arg) {
    const res = await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, func, args: arg === void 0 ? [] : [arg] });
    const r = res?.[0];
    if (r?.error) throw new Error(String(r.error?.message ?? r.error));
    return r?.result;
  }
  function pageClick(sel2) {
    const deep = (q) => {
      const rs = [document];
      for (let i = 0; i < rs.length && rs.length < 400; i++) {
        const hit = rs[i].querySelector(q);
        if (hit) return hit;
        for (const e of rs[i].querySelectorAll("*")) if (e.shadowRoot) rs.push(e.shadowRoot);
      }
      return null;
    };
    const el = deep(sel2);
    if (!el) throw new Error("element gone: " + sel2);
    el.scrollIntoView({ block: "center", inline: "center" });
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
    el.dispatchEvent(new PointerEvent("pointerdown", o));
    el.dispatchEvent(new MouseEvent("mousedown", o));
    el.dispatchEvent(new PointerEvent("pointerup", o));
    el.dispatchEvent(new MouseEvent("mouseup", o));
    el.click();
    return true;
  }
  function pageFill(a) {
    const deep = (q) => {
      const rs = [document];
      for (let i = 0; i < rs.length && rs.length < 400; i++) {
        const hit = rs[i].querySelector(q);
        if (hit) return hit;
        for (const e of rs[i].querySelectorAll("*")) if (e.shadowRoot) rs.push(e.shadowRoot);
      }
      return null;
    };
    const el = deep(a.sel);
    if (!el) throw new Error("field gone: " + a.sel);
    const am2 = window.__am;
    if (am2?.enter) am2.enter(el);
    else el.focus();
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, a.value);
    else el.value = a.value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
    return true;
  }
  function pageEnter(sel2) {
    const deep = (q) => {
      const rs = [document];
      for (let i = 0; i < rs.length && rs.length < 400; i++) {
        const hit = rs[i].querySelector(q);
        if (hit) return hit;
        for (const e of rs[i].querySelectorAll("*")) if (e.shadowRoot) rs.push(e.shadowRoot);
      }
      return null;
    };
    const el = sel2 ? deep(sel2) : document.activeElement;
    if (!el) return false;
    const am2 = window.__am;
    if (am2?.enter) am2.enter(el);
    else el.focus();
    const o = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true };
    const down = el.dispatchEvent(new KeyboardEvent("keydown", o));
    el.dispatchEvent(new KeyboardEvent("keypress", o));
    el.dispatchEvent(new KeyboardEvent("keyup", o));
    const form = el.form;
    if (down && form) {
      if (typeof form.requestSubmit === "function") form.requestSubmit();
      else form.submit();
    }
    return true;
  }
  function pageFiles(a) {
    const deep = (q) => {
      const rs = [document];
      for (let i = 0; i < rs.length && rs.length < 400; i++) {
        const hit = rs[i].querySelector(q);
        if (hit) return hit;
        for (const e of rs[i].querySelectorAll("*")) if (e.shadowRoot) rs.push(e.shadowRoot);
      }
      return null;
    };
    const el = deep(a.sel);
    if (!el) throw new Error("upload box gone");
    const bin = atob(a.b64);
    const bytes2 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes2[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([bytes2], a.name, { type: a.mime }));
    if (!(el instanceof HTMLInputElement) || el.type !== "file") {
      for (const t of ["dragenter", "dragover", "drop"]) el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt }));
      return true;
    }
    el.files = dt.files;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function catchPicker(a) {
    const w = window;
    const proto = HTMLInputElement.prototype;
    if (!a.on) {
      if (w.__ivPicker) {
        proto.click = w.__ivPicker.click;
        if (w.__ivPicker.show) proto.showPicker = w.__ivPicker.show;
        delete w.__ivPicker;
      }
      return true;
    }
    document.querySelectorAll("[" + a.mark + "]").forEach((e) => e.removeAttribute(a.mark));
    if (w.__ivPicker) return true;
    const real = { click: proto.click, show: proto.showPicker };
    w.__ivPicker = real;
    const take = (el) => {
      if (!el.isConnected) {
        el.style.display = "none";
        document.body.appendChild(el);
      }
      el.setAttribute(a.mark, "1");
    };
    proto.click = function() {
      if (this.type === "file") take(this);
      else real.click.call(this);
    };
    if (real.show)
      proto.showPicker = function() {
        if (this.type === "file") take(this);
        else real.show.call(this);
      };
    return true;
  }
  function pickerCaught(mark) {
    const rs = [document];
    for (let i = 0; i < rs.length && rs.length < 400; i++) {
      if (rs[i].querySelector("[" + mark + "]")) return true;
      for (const e of rs[i].querySelectorAll("*")) if (e.shadowRoot) rs.push(e.shadowRoot);
    }
    return false;
  }
  function ptClick(a) {
    const el = document.elementFromPoint(a.x, a.y);
    if (!el) return false;
    const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: a.x, clientY: a.y, button: 0, pointerType: "mouse" };
    el.dispatchEvent(new PointerEvent("pointerover", o));
    el.dispatchEvent(new MouseEvent("mouseover", o));
    el.dispatchEvent(new PointerEvent("pointermove", o));
    el.dispatchEvent(new MouseEvent("mousemove", o));
    if (a.hover) return true;
    const times = a.double ? 2 : 1;
    for (let i = 0; i < times; i++) {
      el.dispatchEvent(new PointerEvent("pointerdown", { ...o, buttons: 1 }));
      el.dispatchEvent(new MouseEvent("mousedown", { ...o, buttons: 1, detail: i + 1 }));
      const f = el.closest("input,textarea,select,[contenteditable=''],[contenteditable=true],[tabindex],button,a");
      const am2 = window.__am;
      if (f && typeof f.focus === "function") (am2?.enter ?? ((e) => e.focus()))(f);
      el.dispatchEvent(new PointerEvent("pointerup", o));
      el.dispatchEvent(new MouseEvent("mouseup", { ...o, detail: i + 1 }));
      el.click();
    }
    if (a.double) el.dispatchEvent(new MouseEvent("dblclick", { ...o, detail: 2 }));
    return true;
  }
  function ptType(text) {
    const el = document.activeElement;
    if (!el) return false;
    const key = (k, type) => el.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      for (const ch of text) {
        key(ch, "keydown");
        key(ch, "keypress");
        const v = el.value + ch;
        if (setter) setter.call(el, v);
        else el.value = v;
        el.dispatchEvent(new InputEvent("input", { bubbles: true, data: ch, inputType: "insertText" }));
        key(ch, "keyup");
      }
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    if (el.isContentEditable) {
      document.execCommand("insertText", false, text);
      return true;
    }
    return false;
  }
  function ptKey(k) {
    const el = document.activeElement ?? document.body;
    const codes = { Enter: 13, Tab: 9, Escape: 27, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Space: 32, Backspace: 8, PageDown: 34, PageUp: 33, Home: 36, End: 35 };
    const name = k === "Space" ? " " : k;
    const o = { key: name, code: k, keyCode: codes[k] ?? 0, which: codes[k] ?? 0, bubbles: true, cancelable: true };
    const go = el.dispatchEvent(new KeyboardEvent("keydown", o));
    el.dispatchEvent(new KeyboardEvent("keyup", o));
    if (!go) return true;
    if (k === "Tab") {
      const all = Array.from(document.querySelectorAll("a[href],button,input,select,textarea,[tabindex]")).filter((e) => e.tabIndex >= 0 && !e.disabled && e.offsetParent !== null);
      const i = all.indexOf(el);
      const next = all[(i + 1) % all.length];
      const am2 = window.__am;
      if (next && am2?.enter) am2.enter(next);
      else next?.focus();
    } else if (k === "Backspace" && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, el.value.slice(0, -1));
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
    } else if (k === "Space" && (el instanceof HTMLButtonElement || el instanceof HTMLInputElement && /checkbox|radio/.test(el.type) || el.getAttribute("role") === "checkbox")) {
      el.click();
    } else if (k === "Enter") {
      if (el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement) el.click();
      else if (el instanceof HTMLInputElement && el.form) el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit();
    } else if (/^Page(Down|Up)$|^Home$|^End$/.test(k)) {
      const h = window.innerHeight * 0.85;
      if (k === "PageDown") window.scrollBy(0, h);
      else if (k === "PageUp") window.scrollBy(0, -h);
      else window.scrollTo(0, k === "Home" ? 0 : document.body.scrollHeight);
    }
    return true;
  }
  function ptScroll(a) {
    let el = a.x !== void 0 && a.y !== void 0 ? document.elementFromPoint(a.x, a.y) : null;
    while (el && el !== document.body) {
      const st = getComputedStyle(el);
      if (/(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 2) {
        el.scrollBy(0, a.dy);
        return true;
      }
      el = el.parentElement;
    }
    window.scrollBy(0, a.dy);
    return true;
  }
  function ptUpload(a) {
    const el = document.elementFromPoint(a.x, a.y);
    const box = (el instanceof HTMLInputElement && el.type === "file" ? el : null) ?? el?.closest("label")?.querySelector('input[type="file"]') ?? el?.closest("label")?.control ?? el?.closest("div,section,form,li")?.querySelector('input[type="file"]') ?? null;
    if (!(box instanceof HTMLInputElement) || box.type !== "file") return false;
    const bin = atob(a.b64);
    const bytes2 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes2[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([bytes2], a.name, { type: a.mime }));
    box.files = dt.files;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function barVisible(show) {
    const el = document.getElementById("ivyward-runner-bar");
    if (el) el.style.visibility = show ? "" : "hidden";
    return true;
  }
  async function shoot(windowId, tabId, quality) {
    await run(tabId, 0, barVisible, false).catch(() => {
    });
    try {
      const onScreen = async () => (await chrome.tabs.query({ active: true, windowId }))[0]?.id === tabId;
      if (!await onScreen()) throw new Error("another tab is on screen");
      const url = await chrome.tabs.captureVisibleTab(windowId, { format: "jpeg", quality });
      if (!await onScreen()) throw new Error("another tab is on screen");
      return url;
    } finally {
      await run(tabId, 0, barVisible, true).catch(() => {
      });
    }
  }
  async function captureSmall(tabId) {
    const t = await chrome.tabs.get(tabId);
    if (!t.active) return void 0;
    const url = await shoot(t.windowId, tabId, 55);
    if (typeof OffscreenCanvas === "undefined") return url;
    const bmp = await createImageBitmap(await (await fetch(url)).blob());
    const w = Math.min(720, bmp.width);
    const h = Math.round(bmp.height * w / bmp.width);
    const c = new OffscreenCanvas(w, h);
    c.getContext("2d").drawImage(bmp, 0, 0, w, h);
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.55 });
    const buf = new Uint8Array(await blob.arrayBuffer());
    return "data:image/jpeg;base64," + b64(buf);
  }
  async function capture(tabId) {
    const t = await chrome.tabs.get(tabId);
    if (!t.active) await chrome.tabs.update(tabId, { active: true });
    const url = await shoot(t.windowId, tabId, 60);
    const dpr = await run(tabId, 0, (() => window.devicePixelRatio || 1)) || 1;
    const blob = await (await fetch(url)).blob();
    if (dpr === 1 || typeof OffscreenCanvas === "undefined") return new Uint8Array(await blob.arrayBuffer());
    const bmp = await createImageBitmap(blob);
    const w = Math.round(bmp.width / dpr);
    const h = Math.round(bmp.height / dpr);
    const c = new OffscreenCanvas(w, h);
    c.getContext("2d").drawImage(bmp, 0, 0, w, h);
    return new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: 0.6 })).arrayBuffer());
  }
  function chromePage(tabId) {
    let mainUrl = "";
    const frame = (frameId, url) => ({
      isMain: frameId === 0,
      url: () => frameId === 0 ? mainUrl || url : url,
      helper: async () => {
        await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ["dom-helper.js"] });
      },
      evaluate: (fn, arg) => run(tabId, frameId, fn, arg),
      click: async (sel2) => {
        await run(tabId, frameId, pageClick, sel2);
      },
      fill: async (sel2, value) => {
        await run(tabId, frameId, pageFill, { sel: sel2, value });
      },
      press: async (sel2) => {
        await run(tabId, frameId, pageEnter, sel2);
      },
      typeKeys: async (sel2, text) => {
        await run(tabId, frameId, pageClick, sel2);
        await run(tabId, frameId, pageFill, { sel: sel2, value: "" });
        await run(tabId, frameId, ptType, text);
        await run(tabId, frameId, ptKey, "Tab");
      },
      setInputFiles: async (sel2, file) => {
        await run(tabId, frameId, pageFiles, { sel: sel2, b64: b64(file.buffer), name: file.name, mime: file.mime });
      },
      uploadTo: async (sel2, file) => {
        const mark = "data-am-file";
        const picker = (on) => chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, world: "MAIN", func: catchPicker, args: [{ mark, on }] });
        await picker(true);
        try {
          await run(tabId, frameId, pageClick, sel2);
          for (let i = 0; i < 12; i++) {
            if (await run(tabId, frameId, pickerCaught, mark)) {
              await run(tabId, frameId, pageFiles, { sel: `[${mark}]`, b64: b64(file.buffer), name: file.name, mime: file.mime });
              return true;
            }
            await sleep2(150);
          }
          return false;
        } finally {
          await picker(false).catch(() => {
          });
        }
      }
    });
    const waitLoad = async (timeout, settle3) => {
      const end = Date.now() + timeout;
      await sleep2(250);
      while (Date.now() < end) {
        const t = await chrome.tabs.get(tabId);
        mainUrl = t.url || mainUrl;
        if (t.status === "complete") break;
        await sleep2(300);
      }
      if (settle3) await sleep2(settle3);
    };
    return {
      url: async () => {
        const t = await chrome.tabs.get(tabId);
        mainUrl = t.url || mainUrl;
        return mainUrl;
      },
      mainFrame: () => frame(0, mainUrl),
      frames: async () => {
        const all = await chrome.webNavigation.getAllFrames({ tabId }) ?? [];
        const main = all.find((f) => f.frameId === 0);
        if (main) mainUrl = main.url;
        return all.filter((f) => !f.errorOccurred).map((f) => frame(f.frameId, f.url));
      },
      goto: async (url, o) => {
        await chrome.tabs.update(tabId, { url });
        await waitLoad(o?.timeout ?? 45e3, 600);
      },
      waitForLoadState: (state, o) => waitLoad(o?.timeout ?? 15e3, state === "networkidle" ? 700 : 0),
      pressEnter: async () => {
        await run(tabId, 0, pageEnter, null);
      },
      // eyes and hands for the screenshot steps. chrome only captures the tab on screen, so it's brought to the front
      screenshot: () => capture(tabId),
      mouseClick: async (x, y) => {
        await run(tabId, 0, ptClick, { x, y });
      },
      doubleClick: async (x, y) => {
        await run(tabId, 0, ptClick, { x, y, double: true });
      },
      hover: async (x, y) => {
        await run(tabId, 0, ptClick, { x, y, hover: true });
      },
      typeText: async (text) => {
        await run(tabId, 0, ptType, text);
      },
      pressKey: async (key) => {
        await run(tabId, 0, ptKey, key);
      },
      scrollBy: async (dy, x, y) => {
        await run(tabId, 0, ptScroll, { dy, x, y });
      },
      goBack: async () => {
        await chrome.tabs.goBack(tabId).catch(() => null);
        await waitLoad(2e4, 500);
      },
      uploadAt: async (x, y, file) => run(tabId, 0, ptUpload, { x, y, b64: b64(file.buffer), name: file.name, mime: file.mime })
    };
  }

  // extension/src/pure.ts
  var DEFAULT_API = "https://tryivyward.com";
  function safeApi(u) {
    try {
      const x = new URL(u);
      const local = x.hostname === "localhost" || x.hostname === "127.0.0.1";
      if (x.protocol === "https:" && /(^|\.)tryivyward\.com$/.test(x.hostname) || local && /^https?:$/.test(x.protocol)) return x.origin;
    } catch {
    }
    return DEFAULT_API;
  }
  var root = (h) => {
    const parts = h.toLowerCase().replace(/^www\./, "").split(".");
    const two = parts.length >= 3 && parts[parts.length - 1].length === 2 && /^(ac|edu|co|com|org|gov|net|sch|or|ne|go)$/.test(parts[parts.length - 2]);
    return parts.slice(two ? -3 : -2).join(".");
  };
  var backoff = (n2) => Math.min(30, [1, 2, 5, 15][Math.min(n2, 4) - 1] ?? 30) * 6e4;

  // src/lib/net-errors.ts
  var MSG_KEYS = ["message", "error_description", "errorMessage", "detail", "title", "error", "msg", "reason", "description"];
  function fromJson(j, out, depth = 0) {
    if (depth > 4 || out.length >= 4 || j == null) return;
    if (typeof j === "string") {
      if (j.length > 2 && j.length < 300 && /[a-z]/i.test(j)) out.push(j);
      return;
    }
    if (Array.isArray(j)) {
      for (const x of j.slice(0, 6)) fromJson(x, out, depth + 1);
      return;
    }
    if (typeof j === "object") {
      const o = j;
      const field = ["field", "fieldName", "property", "path", "name", "param"].map((k) => o[k]).find((v) => typeof v === "string");
      for (const k of MSG_KEYS) {
        const v = o[k];
        if (typeof v === "string" && v.trim() && v.length < 300) {
          out.push(field && !v.toLowerCase().includes(field.toLowerCase()) ? `${field}: ${v.trim()}` : v.trim());
          return;
        }
      }
      for (const k of ["errors", "fieldErrors", "validationErrors", "details", "data", "error"]) if (o[k] && typeof o[k] === "object") fromJson(o[k], out, depth + 1);
      if (!out.length) {
        for (const [k, v] of Object.entries(o).slice(0, 8)) if (Array.isArray(v) && typeof v[0] === "string") out.push(`${k}: ${v[0]}`);
      }
    }
  }
  function netError(status, body, contentType = "") {
    if (status < 400 || status === 401 || status === 403 || status === 404 || status === 429) return null;
    const t = body.trim();
    const out = [];
    if (/json/i.test(contentType) || /^[[{]/.test(t)) {
      try {
        fromJson(JSON.parse(t), out);
      } catch {
      }
    }
    if (!out.length && /html|text/i.test(contentType)) {
      const text = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (text && text.length < 240 && !/<html/i.test(t.slice(0, 200))) out.push(text);
    }
    const line = [...new Set(out.map((x) => x.replace(/\s+/g, " ").trim()))].filter((x) => !/^(error|bad request|unprocessable entity|internal server error)$/i.test(x)).slice(0, 3).join("; ");
    return line ? line.slice(0, 240) : null;
  }

  // src/lib/runner-map.ts
  function toSend(f) {
    const long = (f.options?.length ?? 0) > 300;
    return { id: f.id, label: f.label.slice(0, 400), type: long ? "text" : f.type, name: f.name?.slice(0, 200), options: long ? void 0 : f.options?.map((o) => o.slice(0, 200)), required: f.required };
  }

  // src/lib/plain-note.ts
  var SWAPS = [
    [/\bPortal logins\b/g, "School logins"],
    [/\bportal logins\b/g, "school logins"],
    [/\b(Your|your) portal login\b/g, "$1 login"],
    [/\bportal accounts?\b/gi, "account on the school's site"],
    [/\b([Tt])he (online )?application portal\b/g, "$1he application form"],
    [/\bapplication portal\b/g, "application form"],
    [/\b([Tt])he portal tab\b/g, "$1he school's tab"],
    [/\bportal tab\b/g, "school's tab"],
    [/\b([Tt])he portal's\b/g, "$1he school's site's"],
    [/\b([Tt])he portal\b/g, "$1he school's site"],
    [/\b([Tt])his portal('s)?\b/g, "$1his school's site"],
    [/\bthat portal\b/g, "that site"],
    [/\bportals\b/g, "schools' sites"],
    [/\bportal\b/g, "school's site"],
    [/\bcloud browsers?\b/g, "our browser"],
    [/\bautomated browser\b/g, "browser run by a program"],
    [/\b([Tt])he runner\b/g, "$1he agents"],
    [/\bfill sheet\b/g, "profile"],
    [/\bprogram\b(?! page is)/g, "programme"]
  ];
  function plainNote(note) {
    if (!note) return null;
    let t = note.replace(/["}\\]+(extra)?["':}\\]*$/g, "").trim();
    for (const [re, to] of SWAPS) t = t.replace(re, to);
    return t.replace(/\bthe school's school's\b/g, "the school's").replace(/site's site\b/g, "site");
  }

  // extension/src/background.ts
  var RUN_MS = 15 * 6e4;
  var VERSION = chrome.runtime.getManifest().version;
  var GROUP_TITLE = "Ivyward";
  var PAY_HOST = /(^|\.)(flywire\.com|paypal\.com|stripe\.com|checkout\.stripe\.com|braintreegateway\.com|cybersource\.com|authorize\.net|paymentus\.com|touchnet\.(com|net)|transact\.com|nelnet\.(com|net)|worldpay\.com|adyen\.com|paystack\.co|paystack\.com|flutterwave\.com)$/i;
  var MAX_PAGES = 15;
  var sleep3 = (ms) => new Promise((r) => setTimeout(r, ms));
  async function nap(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      await sleep3(Math.min(15e3, end - Date.now()));
      await chrome.runtime.getPlatformInfo();
    }
  }
  async function cfg() {
    const c = await chrome.storage.local.get({ api: DEFAULT_API, token: "", auto: true, approval: "submit", parallel: 2, pmSignIn: false, checkins: true });
    return { ...c, api: safeApi(c.api) };
  }
  async function api(path, opts = {}) {
    const c = await cfg();
    if (!c.token) throw new Error("not connected: open Ivyward and choose Connect Chrome");
    const res = await fetch(c.api.replace(/\/$/, "") + path, {
      ...opts,
      headers: { authorization: `Bearer ${c.token}`, ...opts.body ? { "content-type": "application/json" } : {}, ...opts.headers || {} }
    });
    if (res.status === 401) throw new Error("this browser was disconnected: connect it again from Ivyward");
    return res;
  }
  async function apiJson(path, opts) {
    const res = await api(path, opts);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `error ${res.status}`);
    return json;
  }
  var eng = (application, op, body = {}) => apiJson("/api/runner/engine", { method: "POST", body: JSON.stringify({ application, op, ...body }) });
  var panelApi = (body) => apiJson("/api/runner/panel", { method: "POST", body: JSON.stringify(body) });
  var runs = /* @__PURE__ */ new Map();
  var control = /* @__PURE__ */ new Map();
  var lastTasks = null;
  var publishTimer;
  async function publish() {
    const pending = (await chrome.storage.session.get({ pending: [] })).pending;
    await chrome.storage.session.set({ runs: [...runs.values()] });
    const waiting = (lastTasks?.tasks ?? []).filter((t) => t.runner_status === "needs_you" && t.mode === "extension").length;
    const n2 = pending.length + waiting;
    await chrome.action.setBadgeText({ text: n2 ? String(n2) : runs.size ? "\u2022" : "" }).catch(() => {
    });
    await chrome.action.setBadgeBackgroundColor({ color: n2 ? "#ea580c" : "#4f46e5" }).catch(() => {
    });
  }
  chrome.storage.session.set({ pending: [], runs: [] }).catch(() => {
  });
  async function setPhase(taskId, said, st) {
    const phase = plainNote(said);
    const r = runs.get(taskId);
    if (!r) return;
    if (phase && phase !== r.phase) r.log = [...r.log, { at: Date.now(), text: phase.slice(0, 140) }].slice(-40);
    r.phase = phase;
    if (st) r.state = st;
    await publish();
    await banner(r.tabId, r.school, phase, r.state);
  }
  async function tasks() {
    lastTasks = await apiJson("/api/runner/tasks");
    await publish();
    return lastTasks;
  }
  function notify(id, title, message) {
    chrome.notifications.create(id + ":" + Date.now(), { type: "basic", iconUrl: "icons/icon-128.png", title, message, priority: 2 });
  }
  chrome.notifications.onClicked.addListener(async (nid) => {
    const r = runs.get(nid.split(":")[0]);
    if (r) await focusTab(r.tabId);
    else await openPanel();
  });
  async function focusTab(tabId) {
    const t = await chrome.tabs.update(tabId, { active: true }).catch(() => null);
    if (t) await chrome.windows.update(t.windowId, { focused: true }).catch(() => {
    });
  }
  async function openPanel(windowId) {
    try {
      const w = windowId ?? (await chrome.windows.getLastFocused()).id;
      await chrome.sidePanel.open({ windowId: w });
    } catch {
    }
  }
  async function tabAlive(tabId) {
    return !!await chrome.tabs.get(tabId).catch(() => null);
  }
  async function intoGroup(tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      const { groupId } = await chrome.storage.session.get({ groupId: -1 });
      let gid = -1;
      if (groupId >= 0) {
        const g = await chrome.tabGroups.get(groupId).catch(() => null);
        if (g && g.windowId === tab.windowId) gid = groupId;
      }
      gid = await chrome.tabs.group(gid >= 0 ? { tabIds: [tabId], groupId: gid } : { tabIds: [tabId] });
      await chrome.tabGroups.update(gid, { title: GROUP_TITLE, color: "purple" });
      await chrome.storage.session.set({ groupId: gid });
    } catch {
    }
  }
  function pageBanner(a) {
    const ID = "ivyward-runner-bar";
    let host = document.getElementById(ID);
    if (a.hide) {
      host?.remove();
      return true;
    }
    if (!host) {
      host = document.createElement("div");
      host.id = ID;
      host.setAttribute("aria-hidden", "true");
      host.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;pointer-events:none";
      const root3 = host.attachShadow({ mode: "closed" });
      host.__root = root3;
      root3.innerHTML = `<style>
      .bar{pointer-events:auto;display:flex;gap:8px;align-items:center;font:12px/1.3 system-ui,sans-serif;background:#1c1530;color:#fff;border-radius:999px;padding:6px 6px 6px 12px;box-shadow:0 2px 10px rgba(0,0,0,.25);max-width:340px}
      .dot{width:8px;height:8px;border-radius:50%;background:#a78bfa;flex:none}
      .t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      button{font:inherit;border:0;border-radius:999px;padding:4px 10px;cursor:pointer;background:#fff;color:#1c1530}
      button.ghost{background:transparent;color:#d8ccff}
    </style><div class="bar"><span class="dot"></span><span class="t"></span><button class="ghost" data-a="panel">Details</button><button data-a="pause">Pause</button></div>`;
      root3.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (b) chrome.runtime.sendMessage({ type: "banner:" + b.dataset.a });
      });
      document.documentElement.appendChild(host);
    }
    const root2 = host.__root;
    root2.querySelector(".t").textContent = a.state === "paused" || a.state === "taken_over" ? `Ivyward paused \xB7 ${a.school}` : `Ivyward is working \xB7 ${a.phase}`;
    const btn = root2.querySelector('[data-a="pause"]');
    btn.textContent = a.state === "paused" || a.state === "taken_over" ? "Resume" : "Pause";
    btn.dataset.a = a.state === "paused" || a.state === "taken_over" ? "resume" : "pause";
    return true;
  }
  async function banner(tabId, school, phase, state, hide2 = false) {
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: pageBanner, args: [{ school, phase: phase.slice(0, 80), state, hide: hide2 }] }).catch(() => {
    });
  }
  chrome.webNavigation.onCompleted.addListener((d) => {
    if (d.frameId !== 0) return;
    for (const r of runs.values()) if (r.tabId === d.tabId) banner(r.tabId, r.school, r.phase, r.state);
  });
  async function ask2(p, minutes) {
    const id = `${p.taskId}:${p.kind}:${Date.now()}`;
    const { pending } = await chrome.storage.session.get({ pending: [] });
    await chrome.storage.session.set({ pending: [...pending.filter((x) => !(x.taskId === p.taskId && x.kind === p.kind)), { ...p, id, at: Date.now() }] });
    await publish();
    notify(p.taskId, p.school, p.title);
    const end = Date.now() + minutes * 6e4;
    let answer = null;
    while (Date.now() < end) {
      const { answers } = await chrome.storage.session.get({ answers: {} });
      if (id in answers) {
        answer = !!answers[id];
        delete answers[id];
        await chrome.storage.session.set({ answers });
        break;
      }
      const c = control.get(p.taskId);
      if (c?.stop && c.why !== "offsite") break;
      await sleep3(1e3);
      await chrome.runtime.getPlatformInfo();
    }
    const { pending: now } = await chrome.storage.session.get({ pending: [] });
    await chrome.storage.session.set({ pending: now.filter((x) => x.id !== id) });
    await publish();
    return answer;
  }
  function closePage(r, tabUrl) {
    const last = r.pages[r.pages.length - 1];
    if (r.current && !r.current.fills.length && last && last.url === r.current.url) {
      if (r.current.shot) last.shot = r.current.shot;
    } else if (r.current && (r.current.fills.length || r.current.shot)) {
      r.pages = [...r.pages, r.current].slice(-MAX_PAGES);
    }
    r.current = tabUrl ? { title: "", url: tabUrl, fills: [] } : null;
  }
  async function finishPage(taskId) {
    const r = runs.get(taskId);
    if (!r?.current) return;
    const tab = await chrome.tabs.get(r.tabId).catch(() => null);
    if (!tab) return;
    r.current.title = tab.title || r.current.title;
    if (tab.active) r.current.shot = await captureSmall(r.tabId).catch(() => void 0);
    const page = r.current;
    if (page.fills.length) {
      panelApi({ op: "page", application: taskId, title: page.title.slice(0, 300), url: page.url.slice(0, 2e3), filled: page.fills.map((f) => f.label.slice(0, 200)).slice(0, 150), shot: page.shot?.replace(/^data:image\/jpeg;base64,/, "") }).catch(() => {
      });
    }
    closePage(r, tab.url);
    await publish();
  }
  function hostOf2(u) {
    try {
      return u ? new URL(u).hostname : "";
    } catch {
      return "";
    }
  }
  async function allowed(taskId) {
    const { allow } = await chrome.storage.local.get({ allow: {} });
    return /* @__PURE__ */ new Set([...control.get(taskId)?.allow ?? [], ...allow[taskId] ?? []]);
  }
  async function remember(taskId, host) {
    const { allow } = await chrome.storage.local.get({ allow: {} });
    const a = allow;
    a[taskId] = [.../* @__PURE__ */ new Set([...a[taskId] ?? [], root(host)])].slice(-20);
    await chrome.storage.local.set({ allow: a });
    control.get(taskId)?.allow.add(root(host));
  }
  chrome.webNavigation.onCommitted.addListener(async (d) => {
    if (d.frameId !== 0 || !/^https?:/.test(d.url)) return;
    for (const r of runs.values()) {
      if (r.tabId !== d.tabId) continue;
      const c = control.get(r.taskId);
      const h = hostOf2(d.url);
      if (!c || !h || IDP_HOST.test(h) || PAY_HOST.test(h)) return;
      if ((await allowed(r.taskId)).has(root(h))) return;
      c.stop = true;
      c.why = "offsite";
      c.offsite = h;
    }
  });
  function deps(taskId, start, tabId, s2) {
    const host = async () => new URL((await chrome.tabs.get(tabId)).url).hostname;
    let lastNote = "";
    const typed = /* @__PURE__ */ new Map();
    if (!sheets.has(taskId)) apiJson(`/api/runner/sheet?application=${taskId}`).then((d) => sheets.set(taskId, d)).catch(() => {
    });
    let checkedAt = 0;
    return {
      shouldStop: () => {
        const c = control.get(taskId);
        if (Date.now() - checkedAt > 6e3) {
          checkedAt = Date.now();
          apiJson("/api/runner/tasks").then((d) => {
            const t = d.tasks.find((x) => x.id === taskId);
            if ((!t || t.mode !== "extension") && c) {
              c.stop = true;
              c.why = "ivyward";
            }
          }).catch(() => {
          });
        }
        return !!c?.stop;
      },
      map: async (fields) => (await apiJson("/api/runner/map", { method: "POST", body: JSON.stringify({ application: taskId, host: await host().catch(() => void 0), fields: fields.slice(0, 150).map(toSend) }) })).fills,
      file: async (key, want) => {
        if (!sheets.has(taskId)) sheets.set(taskId, await apiJson(`/api/runner/sheet?application=${taskId}`));
        const f = sheets.get(taskId).files.find((x) => x.key === key);
        if (!f) throw new Error("file not in the packet");
        const q = [want?.pdf ? "pdf=1" : "", want?.image ? "image=1" : "", want?.maxBytes ? `max=${Math.round(want.maxBytes)}` : ""].filter(Boolean).join("&");
        const res = await api(q && f.url.includes("document=") ? `${f.url}${f.url.includes("?") ? "&" : "?"}${q}` : f.url);
        if (!res.ok) throw new Error("couldn't fetch " + f.label);
        const named2 = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1];
        return { name: named2 || f.filename, mime: res.headers.get("content-type") || "application/octet-stream", buffer: new Uint8Array(await res.arrayBuffer()) };
      },
      // the server checks the packet is signed and paid for; then the applicant sees every answer and says submit.
      // nothing is submitted from this browser without that yes
      canSubmit: async () => {
        const d = await apiJson("/api/runner/check", { method: "POST", body: JSON.stringify({ application: taskId }) });
        if (!d.allowed) return d;
        const r = runs.get(taskId);
        await finishPage(taskId);
        if (r) await setPhase(taskId, "waiting for you to review and submit", "waiting");
        const yes = await ask2({ taskId, school: r?.school ?? "", kind: "submit", title: "Everything is filled in. Check your answers in the side panel, then choose Submit." }, 60);
        if (r) await setPhase(taskId, yes ? "submitting" : "waiting for your review", "working");
        return yes ? d : { allowed: false, reason: "waiting for you to review the answers and choose Submit in the Ivyward side panel" };
      },
      existingLogin: async () => (await eng(taskId, "login_get", { host: await host() })).login,
      // policy: the site's own password rules. without them the password made here was refused by sites like hkust's
      createLogin: async (email2, policy) => (await eng(taskId, "login_create", { host: await host(), email: email2, policy })).login,
      accountEmail: start.accountEmail,
      canReadMail: start.canReadMail,
      verification: async (since) => (await eng(taskId, "verification", { host: await host(), since })).found,
      navigate: async (input) => (await eng(taskId, "navigate", { host: await host(), input: { ...input, snapshot: { ...input.snapshot, body: input.snapshot.body.slice(0, 4e3) } } })).action,
      fillFromKey: async (field, key) => (await eng(taskId, "fill_key", { field: toSend(field), key })).fill,
      loginFromMail: start.canReadMail ? async (since) => (await eng(taskId, "login_mail", { host: await host(), since })).login : void 0,
      decide: async (fields, page) => (await eng(taskId, "decide", { fields: fields.slice(0, 60).map(toSend), page: { url: page.url.slice(0, 2e3), title: page.title.slice(0, 300), body: page.body.slice(0, 4e3), errors: (page.errors ?? []).slice(0, 20).map((e) => e.slice(0, 300)) } })).fills ?? [],
      knownStep: (k) => (start.routes ?? {})[k] ?? null,
      netErrors: () => readNet(tabId),
      // opus reads the page before Submit against the signed packet (on Ivyward's side)
      reviewSubmit: async (page) => (await eng(taskId, "review_submit", { page: { url: page.url.slice(0, 2e3), title: page.title.slice(0, 300), body: page.body.slice(0, 12e3) } })).review ?? null,
      resetLink: start.canReadMail ? async (since) => (await eng(taskId, "reset_link", { host: await host(), since })).link : void 0,
      rotatePassword: async (policy) => (await eng(taskId, "rotate", { host: await host(), policy })).login,
      // the same facts our own browser works from: where to come back to after a wrong turn, the level applied for, which
      // answers the profile has (only their names: the values stay with Ivyward), and the link a school emails to carry on
      portalUrl: start.portalUrl ?? null,
      level: start.level,
      hasValue: start.known ? (label) => {
        const k = keyForLabel(cleanLabel(label));
        return !!k && start.known.includes(k);
      } : void 0,
      resumeLink: async () => (await eng(taskId, "resume_link", { host: await host() })).link ?? null,
      keepThisApp: async () => !!(await eng(taskId, "keep_this_app").catch(() => ({}))).keep,
      // the off-portal check here asks the applicant (the "offsite" question), so the engine's own report isn't needed
      siteGuard: "off",
      // screenshot steps: the picture goes to Ivyward, which picks the move (and the value to type, from the fill sheet)
      see: async (v) => {
        let bin = "";
        for (let i = 0; i < v.image.length; i += 32768) bin += String.fromCharCode.apply(null, Array.from(v.image.subarray(i, i + 32768)));
        const r = await eng(taskId, "see", { host: await host(), image: btoa(bin), goal: v.goal.slice(0, 400), url: v.url.slice(0, 2e3), history: v.history.slice(-12).map((h) => h.slice(0, 200)), empty: v.empty.slice(0, 30).map((e) => e.slice(0, 200)), marks: v.marks.slice(0, 120).map((m) => ({ ...m, type: m.type.slice(0, 30), label: m.label.slice(0, 200), value: m.value.slice(0, 200) })) });
        if (r.action?.sheet_key && typeof r.value === "string") typed.set(r.action.sheet_key, r.value);
        return r.action ?? null;
      },
      sheetValue: (key) => typed.get(key) ?? null,
      // fewer screenshot steps after several runs today (review A7): Ivyward says how many when the run starts
      visionBudget: start.visionBudget,
      files: () => sheets.get(taskId)?.files.map((f) => f.key) ?? [],
      progress: async (note) => {
        if (note === lastNote) return;
        lastNote = note;
        await setPhase(taskId, note);
        await eng(taskId, "progress", { note: note.slice(0, 300) }).catch(() => {
        });
      },
      onFilled: (f) => {
        const r = runs.get(taskId);
        if (!r) return;
        if (!r.current) r.current = { title: "", url: "", fills: [] };
        if (!r.current.fills.some((x) => x.id === f.id)) r.answered++;
        r.current.fills = [...r.current.fills.filter((x) => x.id !== f.id), { id: f.id, label: f.label.replace(/\s+/g, " ").trim().slice(0, 160), action: f.action, value: f.value.slice(0, 300) }].slice(-120);
        clearTimeout(publishTimer);
        publishTimer = setTimeout(publish, 250);
      },
      beforeNext: async (p) => {
        await finishPage(taskId);
        if (s2.approval !== "page") return true;
        const c = control.get(taskId);
        if (c?.approvedPage) {
          c.approvedPage = false;
          return true;
        }
        const r = runs.get(taskId);
        await setPhase(taskId, "waiting for you to approve this page", "waiting");
        const yes = await ask2({ taskId, school: r?.school ?? "", kind: "page", title: `Page filled in: ${p.title.slice(0, 80)}. Approve it to go on to "${p.label.slice(0, 40)}".` }, 30);
        await setPhase(taskId, yes ? `pressing "${p.label.slice(0, 40)}"` : "waiting for you", yes ? "working" : "waiting");
        return !!yes;
      },
      signInYourself: () => s2.pmSignIn,
      allowNewApp: async () => !!(await eng(taskId, "allow_new_app").catch(() => ({}))).allow
    };
  }
  var failures = /* @__PURE__ */ new Map();
  var sheets = /* @__PURE__ */ new Map();
  async function peek(tabId) {
    try {
      await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: ["dom-helper.js"] });
      const [r] = await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: () => window.__am.snapshot() });
      return r?.result ?? null;
    } catch {
      return null;
    }
  }
  async function watch(tabId, minutes, done, taskId) {
    const end = Date.now() + minutes * 6e4;
    while (Date.now() < end) {
      await nap(4e3);
      if (!await tabAlive(tabId)) return false;
      if (taskId && control.get(taskId)?.stop && control.get(taskId)?.why !== "offsite") return false;
      const s2 = await peek(tabId);
      if (s2 && done(s2)) return true;
    }
    return false;
  }
  function readBack(ids) {
    const deep = (q) => {
      const rs = [document];
      for (let i = 0; i < rs.length && rs.length < 400; i++) {
        const hit = rs[i].querySelector(q);
        if (hit) return hit;
        for (const e of rs[i].querySelectorAll("*")) if (e.shadowRoot) rs.push(e.shadowRoot);
      }
      return null;
    };
    const out = {};
    for (const id of ids) {
      const el = deep(`[data-am-id="${id}"]`);
      if (!el) {
        out[id] = null;
        continue;
      }
      if (el instanceof HTMLSelectElement) out[id] = el.selectedIndex >= 0 ? el.options[el.selectedIndex].text.trim() : "";
      else if (el.type === "checkbox") out[id] = el.checked ? "ticked" : "";
      else if (el.type === "radio") {
        const group = el.name ? Array.from(document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)) : [el];
        const on = group.find((g) => g.checked);
        out[id] = on ? (on.labels?.[0]?.textContent ?? on.value).trim() : "";
      } else if (el.type === "file" || el.type === "password") out[id] = null;
      else out[id] = String(el.value ?? "");
    }
    return out;
  }
  async function learnCorrections(taskId) {
    const r = runs.get(taskId);
    if (!r) return 0;
    const answers = [...r.pages.slice(-3).flatMap((p) => p.fills), ...r.current?.fills ?? []].filter((a) => a.action !== "upload");
    if (!answers.length) return 0;
    const [res] = await chrome.scripting.executeScript({ target: { tabId: r.tabId, frameIds: [0] }, func: readBack, args: [answers.map((a) => a.id)] }).catch(() => [null]);
    const now = res?.result ?? {};
    const items = answers.filter((a) => now[a.id] != null && now[a.id].trim() !== a.value.trim() && now[a.id].trim()).map((a) => ({ label: a.label, value: now[a.id].trim().slice(0, 2e3) }));
    if (!items.length) return 0;
    const tab = await chrome.tabs.get(r.tabId).catch(() => null);
    await panelApi({ op: "corrections", application: taskId, host: hostOf2(tab?.url), items: items.slice(0, 60) }).catch(() => {
    });
    return items.length;
  }
  async function runTask(task, opts = {}) {
    if (runs.has(task.id)) return;
    const s2 = await cfg();
    const c = { stop: false, why: "", allow: /* @__PURE__ */ new Set() };
    control.set(task.id, c);
    let tabId;
    try {
      const start = await eng(task.id, "start", { claim: !!opts.claim });
      if (start.stop) {
        if (opts.claim) notify(task.id, task.school, start.stop);
        return;
      }
      for (const u of [start.url, task.portal_url]) if (hostOf2(u)) c.allow.add(root(hostOf2(u)));
      const { tabs: kept } = await chrome.storage.session.get({ tabs: {} });
      const prev = kept[task.id];
      tabId = opts.tabId ?? (prev && await tabAlive(prev) ? prev : void 0);
      if (!tabId) tabId = (await chrome.tabs.create({ url: start.url, active: !!opts.focus })).id;
      else if (opts.focus) await focusTab(tabId);
      if (opts.tabId) c.allow.add(root(hostOf2((await chrome.tabs.get(tabId)).url)));
      await chrome.storage.session.set({ tabs: { ...kept, [task.id]: tabId } });
      await intoGroup(tabId);
      runs.set(task.id, { taskId: task.id, school: task.school, tabId, startedAt: Date.now(), phase: "starting", state: "working", pages: [], current: null, log: [], answered: 0 });
      await setPhase(task.id, "starting");
      const page = chromePage(tabId);
      await page.waitForLoadState("domcontentloaded", { timeout: 45e3 }).catch(() => {
      });
      let state = start.state;
      await watchNet(tabId);
      for (let round = 0; round < 20; round++) {
        let outcome;
        let filled = 0;
        try {
          const r = await runEngine(page, deps(task.id, start, tabId, s2), state, RUN_MS);
          state = r.state;
          outcome = r.outcome;
          filled = r.filled;
        } catch (e) {
          if (!await tabAlive(tabId)) outcome = { kind: "needs_you", reason: "stuck", note: "the school's tab was closed. Choose Run in my Chrome to carry on" };
          else if (/AI is paused/i.test(String(e?.message ?? e))) outcome = { kind: "failed", note: "AI is paused until it is back" };
          else outcome = { kind: "failed", note: `the agents hit a problem in Chrome: ${String(e?.message ?? e).slice(0, 160)}` };
        }
        if (c.stop) {
          if (c.why === "offsite") {
            const h = c.offsite ?? "";
            c.stop = false;
            c.why = "";
            await setPhase(task.id, `waiting: is ${h} part of ${task.school}'s application?`, "waiting");
            const yes = await ask2({ taskId: task.id, school: task.school, kind: "offsite", host: h, title: `The agents went to ${h}, which isn't ${task.school}'s application site. Let them work there?` }, 30);
            if (yes) {
              await remember(task.id, h);
              await setPhase(task.id, "carrying on", "working");
              continue;
            }
            await chrome.tabs.goBack(tabId).catch(() => {
            });
            outcome = { kind: "needs_you", reason: "stuck", note: `the agents were stopped from working on ${h}. Open the school's tab and take the next step yourself, then choose Run in my Chrome` };
          } else if (c.why === "pause" || c.why === "takeover") {
            await eng(task.id, "save", { state, url: (await chrome.tabs.get(tabId).catch(() => null))?.url }).catch(() => {
            });
            await setPhase(task.id, c.why === "takeover" ? "you have the wheel: hand back in the side panel when you're done" : "paused: resume from the side panel", c.why === "takeover" ? "taken_over" : "paused");
            const end = Date.now() + 2 * 36e5;
            const steps = [];
            let seenUrl = "";
            while (c.stop && Date.now() < end && await tabAlive(tabId)) {
              if (c.why === "takeover") {
                const t = await chrome.tabs.get(tabId).catch(() => null);
                const k = t?.url ? pageKey(t.url, t.title ?? "") : "";
                const hc = humanClick.get(task.id);
                if (hc && k && hc.page !== k) {
                  steps.push(hc);
                  humanClick.delete(task.id);
                }
                if (t?.url && t.url !== seenUrl && t.status === "complete") {
                  seenUrl = t.url;
                  await watchClicks(tabId);
                }
              }
              await nap(2e3);
            }
            if (steps.length) state = { ...state, route: [...(state.route ?? []).filter((x) => !steps.some((y) => y.page === x.page)), ...steps].slice(-80) };
            if (c.stop) {
              const gone = !await tabAlive(tabId);
              await eng(task.id, "finish", { state, outcome: { kind: "needs_you", reason: "stopped", note: gone ? "the school's tab was closed while it was paused. Choose Run in my Chrome to carry on" : "paused in Chrome for two hours. Choose Run in my Chrome to carry on" } }).catch(() => {
              });
              break;
            }
            await setPhase(task.id, "carrying on", "working");
            continue;
          } else {
            if (c.why === "ivyward") notify(task.id, task.school, "Paused in Ivyward. The tab stays open; nothing else happens until you resume.");
            else await eng(task.id, "finish", { state, outcome: { kind: "needs_you", reason: "stopped", note: "you stopped it in Chrome. Choose Run in my Chrome to carry on" } }).catch(() => {
            });
            break;
          }
        }
        const tab = await chrome.tabs.get(tabId).catch(() => null);
        const url = tab?.url;
        const host = hostOf2(url) || void 0;
        const fin = await eng(task.id, "finish", { state, url, filled, host, outcome }).catch(() => ({}));
        if (fin.paused) {
          notify(task.id, task.school, fin.stop);
          break;
        }
        if (fin.stop) {
          notify(task.id, task.school, "Paused in Ivyward. The tab stays open; nothing else happens until you resume.");
          break;
        }
        if (outcome.kind === "continue") continue;
        if (outcome.kind === "wait") {
          await setPhase(task.id, "waiting for an email", "waiting");
          await nap(Math.min(outcome.seconds, 30 * 60) * 1e3);
          await setPhase(task.id, "carrying on", "working");
          continue;
        }
        if (outcome.kind === "submitted") {
          await finishPage(task.id);
          notify(task.id, `${task.school}: submitted`, "The application went in. Ivyward has recorded it.");
          break;
        }
        if (outcome.kind === "needs_you" && ["captcha", "blocked", "payment", "login", "review"].includes(outcome.reason)) {
          const k = outcome.reason;
          if (k === "review") {
            const problem = /^held before submitting/i.test(outcome.note);
            const yes = await ask2(
              problem ? { taskId: task.id, school: task.school, kind: "submit", title: `Check this before it's submitted: ${plainNote(outcome.note).replace(/^held before submitting:\s*/i, "").replace(/\. Fix it on [\s\S]*$/, "")}. Correct it in the school's tab first. Submit sends the page as it is.` } : { taskId: task.id, school: task.school, kind: "page", title: "This page is waiting for your approval in the side panel." },
              60
            );
            if (yes) {
              await setPhase(task.id, "carrying on", "working");
              state = { ...state, samePageCount: 0 };
              if (!problem) c.approvedPage = true;
              continue;
            }
            break;
          }
          if (k === "login" && !s2.pmSignIn) {
            notify(task.id, `${task.school}: needs you`, fin.note || plainNote(outcome.note));
            break;
          }
          const what = k === "payment" ? "Pay the application fee in the school's tab. The agents confirm the submission after." : k === "login" ? "Sign in to the school's site in its tab (your password manager can fill it in). The agents carry on once you're in." : "Complete the check in the portal tab. The agents carry on by themselves.";
          await setPhase(task.id, k === "payment" ? "waiting for you to pay" : k === "login" ? "waiting for you to sign in" : "waiting for you to complete a check", "waiting");
          const pend = ask2({ taskId: task.id, school: task.school, kind: k === "payment" ? "payment" : k === "login" ? "signin" : "check", title: what }, k === "payment" ? 60 : 30);
          const startUrl = url;
          const done = await watch(
            tabId,
            k === "payment" ? 60 : 30,
            (x) => k === "payment" ? x.confirmation || !x.payment && x.url !== startUrl : k === "login" ? classify(x) !== "login" : !x.captcha && !isBlockPage(x),
            task.id
          );
          const { answers } = await chrome.storage.session.get({ answers: {} });
          const { pending } = await chrome.storage.session.get({ pending: [] });
          for (const p of pending) if (p.taskId === task.id) answers[p.id] = true;
          await chrome.storage.session.set({ answers });
          await pend;
          if (done) {
            await eng(task.id, "progress", { note: "carrying on after your step" }).catch(() => {
            });
            await setPhase(task.id, "carrying on", "working");
            await nap(1500);
            continue;
          }
          break;
        }
        if (outcome.kind === "needs_you") {
          await setPhase(task.id, outcome.reason === "question" ? "waiting for your answers (side panel)" : "needs you", "waiting");
          notify(task.id, `${task.school}: needs you`, fin.note || plainNote(outcome.note));
          if (outcome.reason === "question") await openPanel();
        }
        break;
      }
      failures.delete(task.id);
    } catch (e) {
      const f = failures.get(task.id) ?? { n: 0, until: 0 };
      f.n++;
      f.until = Date.now() + backoff(f.n);
      failures.set(task.id, f);
      if (f.n === 1 || opts.claim) notify(task.id, task.school, String(e?.message ?? e).slice(0, 200));
      if (f.n === 4) await eng(task.id, "finish", { state: {}, outcome: { kind: "needs_you", reason: "stuck", note: `couldn't start in Chrome after 4 tries: ${String(e?.message ?? e).slice(0, 120)}. Choose Run in my Chrome to try again` } }).catch(() => {
      });
    } finally {
      if (tabId) await banner(tabId, task.school, "", "", true);
      runs.delete(task.id);
      control.delete(task.id);
      sheets.delete(task.id);
      const { pending } = await chrome.storage.session.get({ pending: [] });
      await chrome.storage.session.set({ pending: pending.filter((p) => p.taskId !== task.id) });
      await tasks().catch(() => publish());
      setTimeout(poll, 1e3);
    }
  }
  chrome.tabs.onRemoved.addListener((tabId) => {
    for (const r of runs.values()) {
      if (r.tabId !== tabId) continue;
      const c = control.get(r.taskId);
      if (c) {
        c.stop = true;
        c.why = "closed";
      }
    }
  });
  async function poll() {
    const c = await cfg();
    if (!c.token) return;
    let data;
    try {
      data = await tasks();
    } catch {
      return;
    }
    await checkVersion().catch(() => {
    });
    if (data.paused || !c.auto) return;
    const now = Date.now();
    const room = Math.max(1, Math.min(3, c.parallel)) - runs.size;
    if (room <= 0) return;
    const next = data.tasks.filter((t) => t.mode === "extension" && ["ready", "running"].includes(t.runner_status) && !runs.has(t.id) && (!t.resume_at || t.resume_at <= now) && (failures.get(t.id)?.until ?? 0) <= now).slice(0, room);
    for (const t of next) runTask(t);
  }
  async function checkVersion() {
    const { versionAt } = await chrome.storage.local.get({ versionAt: 0 });
    if (Date.now() - versionAt < 6 * 36e5) return;
    const d = await apiJson("/api/runner/panel");
    await chrome.storage.local.set({ versionAt: Date.now(), latest: d.latest ?? VERSION });
  }
  function pageText() {
    return { title: document.title, text: (document.body?.innerText ?? "").slice(0, 3e4) };
  }
  async function checkins() {
    const c = await cfg();
    if (!c.token || !c.checkins || runs.size) return;
    const d = await apiJson("/api/runner/panel?what=checkins");
    const due = d.checkins.filter((x) => !x.last || Date.now() - x.last > 7 * 864e5).slice(0, 5);
    for (const x of due) {
      if (runs.size) return;
      const tab = await chrome.tabs.create({ url: x.url, active: false });
      try {
        await intoGroup(tab.id);
        await chromePage(tab.id).waitForLoadState("networkidle", { timeout: 45e3 }).catch(() => {
        });
        await nap(2500);
        const snap2 = await peek(tab.id);
        const t = await chrome.tabs.get(tab.id);
        if (!snap2 || classify(snap2) === "login") {
          await panelApi({ op: "checkin", application: x.id, url: t.url, title: t.title ?? "", text: "", signedOut: true }).catch(() => {
          });
          continue;
        }
        const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, func: pageText });
        const res = await panelApi({ op: "checkin", application: x.id, url: t.url, title: r.result.title, text: r.result.text }).catch(() => null);
        if (res?.changed) notify(x.id, `${x.school}: your application page changed`, res.summary ?? "Open Ivyward to see what changed.");
      } finally {
        await chrome.tabs.remove(tab.id).catch(() => {
        });
      }
    }
  }
  chrome.commands?.onCommand.addListener(async (name, tab) => {
    if (name === "open-panel") await openPanel(tab?.windowId);
    if (name === "pause-all") {
      const working = [...runs.values()].some((r) => r.state === "working");
      await handle({ type: working ? "panel:pause_all" : "panel:resume_all" }, null, true).catch(() => {
      });
      if (runs.size) notify("all", "Ivyward", working ? "Paused in this browser. Press Alt+Shift+P again to carry on." : "Carrying on.");
    }
  });
  function ensureAlarms() {
    chrome.alarms.create("poll", { periodInMinutes: 1 });
    chrome.alarms.create("checkins", { periodInMinutes: 24 * 60, delayInMinutes: 30 });
    chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: false }).catch?.(() => {
    });
  }
  chrome.runtime.onInstalled.addListener(ensureAlarms);
  chrome.runtime.onStartup.addListener(ensureAlarms);
  chrome.alarms.onAlarm.addListener((a) => {
    if (a.name === "poll") poll();
    if (a.name === "checkins") checkins().catch(() => {
    });
  });
  async function watchNet(tabId) {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: () => {
        const w = window;
        if (w.__ivwNet) return;
        w.__ivwNet = true;
        const push = (status, ct, text) => {
          try {
            const el = document.documentElement;
            const a = JSON.parse(el.dataset.ivwNet || "[]");
            a.push([status, ct, String(text).slice(0, 4e3)]);
            el.dataset.ivwNet = JSON.stringify(a.slice(-6));
          } catch {
          }
        };
        const f = w.fetch;
        w.fetch = async function(...args) {
          const r = await f.apply(this, args);
          if (r.status >= 400) r.clone().text().then((t) => push(r.status, r.headers.get("content-type") || "", t), () => {
          });
          return r;
        };
        const send = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.send = function(...a) {
          this.addEventListener("loadend", () => {
            try {
              if (this.status >= 400) push(this.status, this.getResponseHeader("content-type") || "", typeof this.response === "string" ? this.response : this.responseText || "");
            } catch {
            }
          });
          return send.apply(this, a);
        };
      }
    }).catch(() => {
    });
  }
  async function readNet(tabId) {
    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const el = document.documentElement;
        const v = el.dataset.ivwNet || "[]";
        delete el.dataset.ivwNet;
        return v;
      }
    }).catch(() => null);
    try {
      return JSON.parse(res?.[0]?.result ?? "[]").map(([st, ct, t]) => netError(st, t, ct)).filter((x) => !!x);
    } catch {
      return [];
    }
  }
  chrome.webNavigation?.onCompleted.addListener((d) => {
    if (d.frameId === 0 && [...runs.values()].some((r) => r.tabId === d.tabId)) void watchNet(d.tabId);
  });
  var humanClick = /* @__PURE__ */ new Map();
  async function watchClicks(tabId) {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const w = window;
        if (w.__ivwClicks) return;
        w.__ivwClicks = true;
        document.addEventListener(
          "click",
          (e) => {
            const el = e.target?.closest?.("a, button, input[type=submit], input[type=button], [role=button]");
            if (!el) return;
            const label = (el.value && el.tagName === "INPUT" ? el.value : el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/\s+/g, " ").trim().slice(0, 80);
            if (label) chrome.runtime.sendMessage({ type: "human:click", label }).catch(() => {
            });
          },
          true
        );
      }
    }).catch(() => {
    });
  }
  async function handle(msg, sender, internal = false) {
    if (msg?.type === "human:click") {
      const r = [...runs.values()].find((x) => x.tabId === sender?.tab?.id && x.state === "taken_over");
      const label = typeof msg.label === "string" ? msg.label.slice(0, 80) : "";
      if (r && label && sender.tab.url) humanClick.set(r.taskId, { page: pageKey(sender.tab.url, sender.tab.title ?? ""), button: label });
      return { ok: true };
    }
    if (!internal && /^(panel|popup):/.test(String(msg?.type)) && !String(sender?.url ?? "").startsWith(chrome.runtime.getURL(""))) throw new Error("not allowed from a web page");
    if (msg.type === "bridge:hello") {
      const c = await cfg();
      const a = [...runs.values()][0];
      return { version: VERSION, paired: !!c.token, running: a ? { id: a.taskId, school: a.school, phase: a.phase } : null, runs: [...runs.values()].map((r) => ({ id: r.taskId, school: r.school, phase: r.phase })) };
    }
    if (msg.type === "bridge:pair") {
      const origin = new URL(sender.url).origin;
      if (!/^amr_[\w-]{20,}$/.test(msg.token)) throw new Error("bad key");
      await chrome.storage.local.set({ token: msg.token, api: origin, auto: true });
      ensureAlarms();
      setTimeout(poll, 500);
      return { paired: true, version: VERSION };
    }
    if (msg.type === "bridge:run" || msg.type === "popup:start") {
      const d = await tasks();
      const t = d.tasks.find((x) => x.id === msg.id);
      if (!t) throw new Error("that application isn't queued for submitting");
      if (runs.has(t.id)) return { started: true };
      const c = await cfg();
      if (runs.size >= Math.max(1, Math.min(3, c.parallel))) throw new Error(`busy with ${[...runs.values()].map((r) => r.school).join(" and ")}; this one is next`);
      failures.delete(t.id);
      runTask(t, { claim: true, focus: msg.type === "popup:start" || !!msg.focus });
      return { started: true };
    }
    if (msg.type === "bridge:kick" || msg.type === "popup:poll") {
      poll();
      return { ok: true };
    }
    if (msg.type === "popup:tasks" || msg.type === "panel:state") {
      const d = lastTasks ?? await tasks();
      const { pending } = await chrome.storage.session.get({ pending: [] });
      const { latest } = await chrome.storage.local.get({ latest: VERSION });
      return { ...d, runs: [...runs.values()], active: [...runs.values()][0] ?? null, pending, version: VERSION, latest, settings: await cfg().then(({ token: _t, ...rest }) => (void _t, rest)) };
    }
    if (msg.type === "popup:attach") {
      const d = await tasks();
      const t = d.tasks.find((x) => x.id === msg.id);
      if (!t) throw new Error("not in your queue");
      if (runs.has(t.id)) throw new Error("already running");
      runTask(t, { claim: true, tabId: msg.tabId });
      return { started: true };
    }
    if (msg.type === "popup:panel") {
      await openPanel(msg.windowId);
      return { ok: true };
    }
    if (msg.type === "panel:resolve") {
      const { answers } = await chrome.storage.session.get({ answers: {} });
      await chrome.storage.session.set({ answers: { ...answers, [msg.id]: !!msg.ok } });
      return { ok: true };
    }
    if (msg.type === "panel:pause" || msg.type === "panel:takeover") {
      const c = control.get(msg.id);
      if (!c) throw new Error("not running");
      c.stop = true;
      c.why = msg.type === "panel:takeover" ? "takeover" : "pause";
      if (msg.type === "panel:takeover") {
        const r = runs.get(msg.id);
        if (r) await focusTab(r.tabId);
      }
      await setPhase(msg.id, msg.type === "panel:takeover" ? "handing you the wheel\u2026" : "pausing after this step\u2026");
      return { ok: true };
    }
    if (msg.type === "panel:resume") {
      const c = control.get(msg.id);
      const r = runs.get(msg.id);
      if (!c || !r) throw new Error("not running");
      const learned = r.state === "taken_over" ? await learnCorrections(msg.id).catch(() => 0) : 0;
      c.stop = false;
      c.why = "";
      return { ok: true, learned };
    }
    if (msg.type === "panel:instruct") {
      const text = typeof msg.text === "string" ? msg.text.trim().slice(0, 300) : "";
      if (text.length < 3) throw new Error("say a little more");
      const r = await eng(msg.id, "instruct", { text });
      if (r.error) throw new Error(r.error);
      return { ok: true };
    }
    if (msg.type === "panel:pause_all" || msg.type === "panel:resume_all") {
      let n2 = 0;
      for (const r of [...runs.values()]) {
        const held = r.state === "paused" || r.state === "taken_over";
        if (msg.type === "panel:pause_all" ? held || r.state === "waiting" : !held) continue;
        await handle({ type: msg.type === "panel:pause_all" ? "panel:pause" : "panel:resume", id: r.taskId }, sender, true).catch(() => {
        });
        n2++;
      }
      return { ok: true, n: n2 };
    }
    if (msg.type === "panel:stop") {
      const c = control.get(msg.id);
      if (c) {
        c.stop = true;
        c.why = "closed";
      }
      return { ok: true };
    }
    if (msg.type === "panel:focus") {
      const r = runs.get(msg.id);
      if (r) await focusTab(r.tabId);
      return { ok: true };
    }
    if (msg.type === "panel:questions") return apiJson(`/api/runner/panel${msg.id ? `?application=${msg.id}` : ""}`);
    if (msg.type === "panel:answer") return panelApi({ op: "answer", id: msg.id, answer: msg.answer });
    if (msg.type === "panel:settings") {
      const allowedKeys = ["approval", "parallel", "pmSignIn", "checkins", "auto"];
      const patch = Object.fromEntries(Object.entries(msg.settings ?? {}).filter(([k]) => allowedKeys.includes(k)));
      await chrome.storage.local.set(patch);
      if ("parallel" in patch) setTimeout(poll, 300);
      return { ok: true };
    }
    if (msg.type === "panel:facts") {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id || !/^https?:/.test(tab.url || "")) throw new Error("open a university page in this window first");
      const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] }, func: pageText });
      return panelApi({ op: "facts", url: tab.url, title: r.result.title, text: r.result.text });
    }
    if (msg.type === "panel:save_deadline") return panelApi({ op: "facts_save", application: msg.id, deadline: msg.deadline });
    if (msg.type === "panel:checkins") {
      await chrome.storage.local.set({ versionAt: 0 });
      checkins().catch(() => {
      });
      return { ok: true };
    }
    if (msg.type.startsWith("banner:")) {
      const r = [...runs.values()].find((x) => x.tabId === sender.tab?.id);
      if (msg.type === "banner:panel") await openPanel(sender.tab?.windowId);
      if (r && msg.type === "banner:pause") return handle({ type: "panel:pause", id: r.taskId }, sender, true);
      if (r && msg.type === "banner:resume") return handle({ type: "panel:resume", id: r.taskId }, sender, true);
      return { ok: true };
    }
    return null;
  }
  chrome.runtime.onMessage.addListener((msg, sender, reply2) => {
    handle(msg, sender).then(
      (v) => reply2({ ok: true, value: v }),
      (e) => reply2({ ok: false, error: String(e?.message ?? e) })
    );
    return true;
  });
})();
