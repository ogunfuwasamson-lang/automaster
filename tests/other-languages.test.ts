import { describe, expect, it } from "vitest";
import { clean, CREATE, CREATE_SUBMIT, FINAL, FORGOT, NEXT, risky, SIGNIN, stepOf } from "@/lib/engine-words";
import { NEVER_FILL } from "@/lib/never-fill";
import { foreignPage, inEnglish, isEnglishWay, isLanguageMenu } from "@/lib/other-languages";
import { platformOf } from "@/lib/portal-platforms";
import { sameOption } from "@/lib/same-answer";
import { PRIVATE } from "../phone/src/run";

describe("application forms in other languages", () => {
  it("reads a button as what it means in English", () => {
    for (const [label, re] of [
      ["Weiter »", NEXT], ["Étape suivante", NEXT], ["Siguiente", NEXT], ["Avanti", NEXT], ["Volgende", NEXT], ["Nästa", NEXT], ["Dalej", NEXT], ["İleri", NEXT], ["下一步", NEXT], ["次へ", NEXT], ["다음", NEXT],
      ["Speichern und weiter", NEXT], ["Enregistrer et continuer", NEXT], ["Guardar y continuar", NEXT], ["Continuer", NEXT],
      ["Anmelden", SIGNIN], ["Se connecter", SIGNIN], ["Iniciar sesión", SIGNIN], ["Accedi", SIGNIN], ["Logga in", SIGNIN], ["ログイン", SIGNIN],
      ["Jetzt registrieren", CREATE], ["Créer un compte", CREATE], ["Crear cuenta", CREATE], ["Account aanmaken", CREATE], ["Zarejestruj się", CREATE],
      ["Registrieren", CREATE_SUBMIT], ["Valider", CREATE_SUBMIT], ["Absenden", CREATE_SUBMIT],
      ["Passwort vergessen?", FORGOT], ["Mot de passe oublié ?", FORGOT], ["¿Olvidó su contraseña?", FORGOT],
    ] as const) expect(re.test(clean(label)), label).toBe(true);
    expect(clean("Ouvrir une session / Log in")).toBe("sign in");
    // an English button, or one nobody has listed, stays as it is
    expect(clean("Save & Continue")).toBe("Save & Continue");
    expect(clean("Kontaktdaten")).toBe("Kontaktdaten");
    expect(inEnglish("Next")).toBeNull();
  });

  it("knows the button that sends the application, however it's put", () => {
    for (const label of ["Antrag abgeben", "Antrag jetzt verbindlich abgeben", "Bewerbung absenden", "Online-Bewerbung einreichen", "Transmettre ma candidature", "Transmettre ma demande d'admission", "Soumettre mon dossier", "Valider définitivement ma candidature", "Je soumets mon dossier", "Enviar solicitud", "Presentar la solicitud", "Invia la domanda", "Conferma e invia", "Submeter candidatura", "Aanmelding indienen", "Skicka in ansökan", "Send søknad", "Wyślij wniosek", "Odeslat přihlášku", "Başvuruyu gönder", "提交申请", "出願する", "지원서 제출"])
      expect(FINAL.test(clean(label)), label).toBe(true);
    for (const label of ["Antrag anlegen", "Bewerbung starten", "Neue Bewerbung", "Nouvelle candidature", "Datei hochladen", "Speichern", "Enregistrer", "Ma candidature", "Dossier incomplet", "Weiter"]) expect(FINAL.test(clean(label)), label).toBe(false);
  });

  it("never presses pay, delete, withdraw or log out for being in another language", () => {
    for (const label of ["Jetzt bezahlen", "Zahlungspflichtig bestellen", "Procéder au paiement", "Pagar ahora", "Löschen", "Supprimer", "Bewerbung zurückziehen", "Annuler ma candidature", "Abmelden", "Se déconnecter", "Cerrar sesión", "Wyloguj się", "支付", "ログアウト"]) expect(risky(label), label).toBe(true);
    for (const label of ["Weiter", "Speichern", "Suivant", "Hinzufügen", "Bearbeiten"]) expect(risky(label), label).toBe(false);
  });

  it("leaves passports, id numbers and passwords to the applicant in any language", () => {
    for (const label of ["Reisepassnummer", "Pass-Nr.", "Numéro de passeport", "Número de pasaporte", "Numero di passaporto", "Paspoortnummer", "Passnummer", "Nr paszportu", "Číslo cestovního pasu", "Pasaport numarası", "护照号码", "パスポート番号", "Personalausweisnummer", "Carte d'identité", "Documento de identidad", "Codice fiscale", "Personnummer", "Número de DNI"]) {
      expect(NEVER_FILL.test(label), label).toBe(true);
      expect(PRIVATE.test(label), label).toBe(true);
    }
    for (const label of ["Passwort", "Mot de passe", "Contraseña", "Wachtwoord", "Kartennummer", "Kontonummer", "Unterschrift"]) expect(NEVER_FILL.test(label), label).toBe(true);
    // words that only look like them
    for (const label of ["Name der Firma", "Liczba dni", "Nie posiadam", "CPR certification", "Parole chiave", "Prüfungsnummer der Hochschule", "Passed exams", "Compass points", "Encompass", "Staatsangehörigkeit", "Numéro de téléphone", "Company name", "Krankenversicherung"]) expect(NEVER_FILL.test(label), label).toBe(false);
  });

  it("tells a page in another language from one in English", () => {
    expect(foreignPage("Bitte geben Sie Ihre persönlichen Daten ein. Die mit * markierten Felder sind für die Bewerbung nicht optional und müssen mit Ihren Angaben ausgefüllt werden.", "")).toBe(true);
    expect(foreignPage("Veuillez saisir vos informations personnelles pour créer votre compte et déposer une candidature dans une des formations.", "en")).toBe(true);
    expect(foreignPage("请填写您的个人信息,带星号的项目为必填项。请确保您的姓名与护照一致,并上传最近的照片和成绩单,然后点击下一步。", "")).toBe(true);
    expect(foreignPage("Please enter your personal details. Fields marked with a star are required and must be filled in with the information on your passport.", "de")).toBe(false);
    // too few words to tell: what the page says of itself
    expect(foreignPage("Vorname Nachname Geburtsdatum", "de-DE")).toBe(true);
    expect(foreignPage("First name Last name Email", "en-GB")).toBe(false);
    expect(foreignPage("First name Last name Email", "")).toBe(false);
  });

  it("finds the way to the English version, and doesn't take an answer for a language", () => {
    for (const label of ["English", "Englisch", "EN", "In English", "English version", "Version anglaise", "Sprache: English", "In het Engels", "英语"]) expect(isEnglishWay(label), label).toBe(true);
    expect(isEnglishWay("en", true)).toBe(true);
    for (const label of ["en", "English language test", "Englischkenntnisse", "Choose English as first language of study", "Deutsch"]) expect(isEnglishWay(label), label).toBe(false);
    for (const label of ["DE", "Sprache wählen", "Langue", "Idioma: Español", "Deutsch", "Language"]) expect(isLanguageMenu(label), label).toBe(true);
    for (const label of ["No", "NO", "Da", "DA", "Es", "de", "Ja", "Language skills", "Sprachkenntnisse"]) expect(isLanguageMenu(label), label).toBe(false);
  });

  it("answers yes and no, and reads which step it's on", () => {
    expect(sameOption("Yes", ["Ja", "Nein"])).toBe("Ja");
    expect(sameOption("No", ["Oui", "Non"])).toBe("Non");
    expect(sameOption("No", ["Sí", "No"])).toBe("No");
    expect(sameOption("Female", ["männlich", "weiblich", "divers"])).toBe("weiblich");
    expect(stepOf("Schritt 2 von 7 Kontaktdaten")).toEqual({ at: 2, of: 7 });
    expect(stepOf("Étape 3 sur 5")).toEqual({ at: 3, of: 5 });
  });

  it("recognises the systems schools outside the US take applications through", () => {
    for (const [url, p] of [
      ["https://hisinone.example-uni.de/qisserver/pages/cs/sys/portal/hisinoneStartPage.faces", "hisinone"],
      ["https://campus.example.de/exonline/ee/ui/ca2/app/desktop/", "campusonline"],
      ["https://pastel.diplomatie.gouv.fr/etudesenfrance/dyn/public/authentification/login.html", "etudes_en_france"],
      ["https://ecandidat.univ-example.fr/ecandidat/#!accueilView", "ecandidat"],
      ["https://opintopolku.fi/hakemus/haku/1.2.246.562.29.1?lang=en", "studyinfo"],
      ["https://apply.commonapp.org/dashboard", "common_app"],
      ["https://www.universityadmissions.se/intl/start", "universityadmissions"],
      ["https://example.myworkdaysite.com/en-US/recruiting", "workday"],
      ["https://example-foundation.smapply.io/prog/award/", "sm_apply"],
    ] as const) expect(platformOf(url), url).toBe(p);
    // pages about them aren't them, and a form anyone can make is never taken for the school's own site
    for (const url of ["https://www.ouac.on.ca/guide/undergrad-how-to-apply/", "https://www.commonapp.org/apply/first-year-students", "https://docs.google.com/forms/d/e/1FAIp/viewform", "https://www.example.edu/news/ecandidate"]) expect(platformOf(url), url).toBeNull();
  });
});
