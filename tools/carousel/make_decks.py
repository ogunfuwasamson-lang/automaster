# Writes the deck JSONs for the 18 remaining carousels. Facts are copied from each post's text.
import json, os
os.makedirs("decks", exist_ok=True)
P_APPS = "Ivyward's agents prepare and submit university applications for international students. You check and sign everything before it's sent."
P_SCHOL = "Ivyward's agents find the scholarships that fit you and prepare the applications. You check and sign everything before it's sent."
def cover(photo, kicker, h, swipe="Swipe to see how", pos="center", size=104): return dict(kind="cover", photo=f"../photos/{photo}.jpg", kicker=kicker, h=h, swipe=swipe, pos=pos, size=size)
def close(photo, h="Want help applying?", p=P_APPS, save="Save this post for later", pos="center 30%"): return dict(kind="closing", photo=f"../photos/{photo}.jpg", h=h, p=p, save=save, pos=pos)
def note(photo, h, p, pos="center", ph=520, size=76): return dict(kind="note", photo=f"../photos/{photo}.jpg", h=h, p=p, pos=pos, ph=ph, size=size)
def lst(items, icon="cal", note="Dates from official pages", title=None, **kw):
    out = []
    for it in items:
        d = dict(n=it[0], name=it[1], when=it[2], photo=f"../photos/{it[3]}.jpg")
        if len(it) > 4: d.update(it[4])
        out.append(d)
    s = dict(kind="list", icon=icon, note=note, items=out, **kw)
    if title: s["title"] = title
    return s
FIG = "From official pages"
D = {}

D["li-2026-12-21-1"] = [
    cover("library_student", "Before you book IELTS", "Taught in English? You may *not need* IELTS", "Swipe to see how", pos="center 35%", size=96),
    lst([(1, "An MOI letter", "An official letter from your university confirming your degree was taught and assessed in English", "stamp"),
         (2, "Used instead of IELTS or TOEFL", "Many universities in the US, Canada, the UK, Europe and Asia accept it, some outright and some case by case", "lecture")],
        icon="doc", note=FIG, ph=210, title="What it is"),
    lst([(3, "Ask your registry", "On letterhead, signed and stamped", "handwriting"),
         (4, "Check what it names", "Your degree, your years of study, and that instruction and assessment were in English", "students_group"),
         (5, "Request it this week", "Registries close for the holidays and it can take weeks", "pen", {"icon": "clock"})],
        icon="check", note=FIG, title="How to get it"),
    close("grad", p=P_APPS)]

D["li-2026-12-23-1"] = [
    cover("luggage", "After your admission", "Canada study permit: *the checklist*", "Swipe for the details", pos="center 45%"),
    lst([(1, "Apply online", "With your letter of acceptance, proof of funds, passport and photos", "study_night", {"icon": "doc"}),
         (2, "CA$23,448 a year", "Living costs for a single applicant outside Quebec, plus first-year tuition and travel (applications from 1 September 2026)", "banking", {"icon": "money"}),
         (3, "Attestation letter", "Most students need one. Master's and doctoral students at public institutions are exempt from 1 January 2026. Quebec uses a CAQ", "montreal", {"icon": "check"}),
         (4, "CA$150 + CA$85", "The permit fee and biometrics", "toronto", {"icon": "money"})],
        note=FIG, nsize=42),
    close("grad2", h="Applying for 2027?", pos="center 25%")]

D["li-2026-12-28-2"] = [
    cover("lecture", "Fully funded, Germany", "DAAD EPOS: the *underrated* route", "Swipe for the details", pos="center 40%"),
    lst([(1, "Who it's for", "Professionals from developing countries, on development-related master's and some PhD courses", "students_group", {"icon": "check"}),
         (2, "€992 or €1,400 a month", "Master's or doctoral, plus insurance and a travel allowance, for 12 to 42 months", "heidelberg", {"icon": "money"}),
         (3, "Apply to the courses", "Directly to up to three courses, not to DAAD, by each course's deadline for 2027-28", "handwriting", {"icon": "cal"}),
         (4, "Two years' experience", "After your first degree, and a degree normally no more than six years old", "stamp", {"icon": "doc"})],
        note=FIG),
    close("study_night", p=P_SCHOL, pos="center 30%")]

D["li-2026-12-29-1"] = [
    cover("walk", "2026-27, applying from Nigeria", "UK Student visa: *what you need*", "Swipe for the checklist", pos="center 30%"),
    lst([(1, "A CAS", "From a licensed university", "london", {"icon": "doc"}),
         (2, "A TB test certificate", "From a UK-approved clinic", "clinic", {"icon": "check"}),
         (3, "Funds held 28 days in a row", "First year's unpaid tuition plus living costs: £1,570 a month in London, £1,203 elsewhere, for up to nine months", "banking", {"icon": "money"}),
         (4, "£558 + £776 a year", "The visa fee, and the health surcharge for each year", "passport", {"icon": "money"})],
        note=FIG),
    note("airport_student", "When to apply", "Up to six months before your course starts. A decision usually takes about three weeks.", pos="center 35%"),
    close("cta", h="Applying for 2027?", pos="center 25%")]

D["li-2026-12-30-1"] = [
    cover("cover", "A master's abroad on a budget", "The most *affordable* countries to study", "Swipe to see them", pos="center 30%"),
    lst([(1, "Germany", "No tuition at most public universities (except in Baden-Württemberg and at some, like TUM, for non-EU students). The visa needs a €11,904 blocked account", "berlin", {"icon": "pin"}),
         (2, "France, Italy, Hungary, Poland, Taiwan", "Relatively low public tuition", "paris", {"icon": "pin"}),
         (3, "Hungary, Türkiye, China, Korea, Japan", "Government scholarships that can make study close to free", "seoul", {"icon": "pin"})],
        note=FIG, nsize=42, ph=170),
    note("banking", "Cheap tuition isn't cheap living", "Budget for both."),
    close("library_student", pos="center 35%")]

D["li-2026-12-31-1"] = [
    cover("students_group", "From official sources", "What *changed* in 2026 for international students", "Swipe for the recap", pos="center 45%", size=92),
    lst([(1, "UK", "Higher Student visa living costs from 30 November 2026 (£1,570 a month in London, £1,203 elsewhere). The Graduate visa drops to 18 months from 1 January 2027", "london", {"icon": "pin"}),
         (2, "Canada", "CA$23,448 for a single applicant outside Quebec from 1 September 2026. Master's and PhD students at public institutions exempt from the attestation letter from 1 January 2026", "toronto", {"icon": "pin"})],
        note=FIG, ph=230),
    lst([(3, "US", "New student visas suspended for nationals of a list of countries since 1 January 2026", "capitol", {"icon": "pin"}),
         (4, "Australia", "Most applicants must apply from outside Australia since 2 October 2026", "sydney", {"icon": "pin"})],
        note=FIG, ph=230),
    close("grad", h="Happy New Year from Ivyward", p="Staying on top of these rules is half the work. Ivyward's agents prepare and submit university applications, and you sign everything before it's sent.")]

D["li-2027-01-01-1"] = [
    cover("grad2", "Happy New Year from Ivyward", "January's *application* dates", "Swipe to see them", pos="center 25%"),
    lst([(1, "KAUST", "3 January", "kaust"),
         (2, "Gates Cambridge, Eiffel, Oxford Saïd", "6 January (Gates: courses with that deadline; Eiffel: the nomination)", "cambridge"),
         (3, "Türkiye Bursları opens", "10 January, to 20 February", "turkey")]),
    lst([(4, "UCAS", "13 January, for most UK undergraduate courses", "london"),
         (5, "Sweden", "15 January: university applications and step one of the Swedish Institute scholarship", "sweden"),
         (6, "Joint Japan/World Bank opens", "18 January", "japan", {"pos": "center 40%"})]),
    close("cta", p=P_SCHOL, save="Save this post so you don’t miss a deadline", pos="center 25%")]

D["li-2027-01-03-1"] = [
    cover("study_night", "3 to 7 January 2027", "This week's *deadlines*", "Swipe to see them", pos="center 30%"),
    lst([(1, "KAUST", "3 January (today), Fall 2027", "kaust"),
         (2, "Cambridge Judge MBA", "4 January", "cambridge"),
         (3, "MIT Sloan MBAn and MFin, Aalto", "5 January (MIT Sloan: 3pm ET)", "mit")]),
    lst([(4, "Gates Cambridge, Eiffel, Oxford Saïd MBA", "6 January", "oxford", {"pos": "center 35%"}),
         (5, "Toronto ECE, IESE MBA, CUHK", "7 January (U of T ECE MASc and PhD; CUHK's undergraduate round)", "hongkong")]),
    note("planner", "Submit a day early", "The last hours before a deadline are when forms slow down and payments fail."),
    close("walk", save="Save this post so you don’t miss a deadline", pos="center 30%")]

D["li-2027-01-04-1"] = [
    cover("bogota", "Colombian students", "Colfuturo *opens today*", "Swipe for the details", pos="center 60%"),
    lst([(1, "4 January to 4 March 2027", "The application window", "handwriting", {"icon": "cal"}),
         (2, "Up to USD 50,000", "Lent for study abroad", "banking", {"icon": "money"}),
         (3, "Up to 65% becomes a grant", "If you graduate and return to Colombia", "grad", {"icon": "check", "pos": "center 30%"})],
        note=FIG),
    lst([(4, "Mexico: SECIHTI", "Says its next call for study abroad will be published soon", "mexico", {"icon": "pin"}),
         (5, "Erasmus Mundus, Eiffel, Stipendium Hungaricum", "Open to Latin American students in their own rounds", "erasmus", {"icon": "pin"})],
        note=FIG, title="Elsewhere in Latin America", ph=200),
    close("cta", p=P_SCHOL, pos="center 25%")]

D["li-2027-01-05-2"] = [
    cover("writer", "University applications", "Can you use AI on your application?", "Swipe for the rules", pos="center 40%", size=96),
    lst([(1, "Allowed", "Using AI to organise, research and check your work", "typing", {"mark": "yes", "icon": "check"}),
         (2, "Not allowed", "Submitting AI-generated content as your own original writing: it's treated as misrepresentation", "handwriting", {"mark": "no", "icon": "cross"})],
        note="From official policies", ph=230),
    lst([(1, "Common App", "Its fraud policy covers substantive AI output presented as your own work", "study_night", {"icon": "doc"}),
         (2, "Brown University", "Prohibits AI on application content except spelling and grammar checks", "brown", {"icon": "doc"})],
        note="From official policies", title="Two examples", ph=210),
    note("library_student", "Check each school's policy", "Keep every fact true, and make the final words your own.", pos="center 35%"),
    close("standout", pos="center 30%")]

D["li-2027-01-06-1"] = [
    cover("cover_b", "After the Gates Cambridge deadline", "Scholarships *still open* for 2027", "Swipe to see them", pos="center 30%"),
    lst([(1, "Clarendon (Oxford)", "Considered automatically with Oxford's January course deadlines", "oxford", {"pos": "center 35%"}),
         (2, "Erasmus Mundus", "Programmes closing in January", "erasmus"),
         (3, "DAAD EPOS (Germany)", "Each course's own deadline", "heidelberg")]),
    lst([(4, "Mastercard Foundation Scholars", "Partner universities, many closing by March", "capetown"),
         (5, "Chinese Government Scholarship", "Embassy deadlines, usually early in the year", "china")], ph=200),
    lst([(6, "Türkiye Bursları", "10 January", "turkey"),
         (7, "Joint Japan/World Bank", "18 January", "japan", {"pos": "center 40%"}),
         (8, "Swedish Institute", "9 February", "sweden"),
         (9, "Global Korea", "Usually February", "seoul")], title="Opening soon"),
    close("grad2", p=P_SCHOL, save="Save this post so you don’t miss a deadline", pos="center 25%")]

D["li-2027-01-07-1"] = [
    cover("phd", "Funding a US PhD", "Graduate assistantships, *explained*", "Swipe to see how they work", pos="center 30%"),
    lst([(1, "A part-time university job", "Usually 10 to 20 hours a week of teaching, research or administrative work", "lab", {"icon": "clock"}),
         (2, "Tuition waiver + stipend", "Your tuition is waived and you're paid monthly", "banking", {"icon": "money"}),
         (3, "How most US PhDs are funded", "Some master's students win them too", "lecture", {"icon": "check"}),
         (4, "Open to international students", "On-campus work is allowed on an F-1 visa within the hour limits", "mit", {"icon": "check"})],
        note=FIG),
    note("mentor", "Ask directly", "Write to departments and individual professors. Many positions are never advertised widely.", pos="center 30%"),
    close("grad")]

D["li-2027-01-12-3"] = [
    cover("nl_bikes", "A master's in the Netherlands", "Studying in the Netherlands: *the basics*", "Swipe for the details", pos="center 40%", size=96),
    lst([(1, "Apply through Studielink", "And the university's own system, usually 1 February to 1 May for non-EU applicants (earlier for scholarships)", "utrecht", {"icon": "cal"}),
         (2, "Taught in English", "Most master's degrees are", "lecture", {"icon": "check"}),
         (3, "Residence permit", "The university applies for it", "passport", {"icon": "doc"}),
         (4, "€1,167.64 a month", "Living costs to show in 2027 at university level, on top of tuition (much higher for non-EU students)", "amsterdam", {"icon": "money"})],
        note=FIG),
    close("airport_student", h="Applying for 2027?")]

# X decks: at most 4 images each.
D["x-2026-12-26-05"] = [
    cover("study_night", "1 to 7 January 2027", "First week of January *deadlines*", "Swipe to see them", pos="center 30%"),
    lst([(1, "KAUST", "3 January", "kaust"),
         (2, "Cambridge Judge MBA", "4 January", "cambridge"),
         (3, "MIT Sloan MBAn and MFin, Aalto", "5 January", "mit"),
         (4, "Gates Cambridge, Eiffel, Oxford Saïd", "6 January (Gates: courses with that deadline)", "oxford", {"pos": "center 35%"})]),
    close("cta", save="Save this post so you don’t miss a deadline", pos="center 25%")]

D["x-2026-12-29-09"] = [
    cover("luggage", "After the unconditional offer", "Your CAS *starts* the visa clock", "Swipe for what to have ready", pos="center 45%"),
    lst([(1, "The money", "Sitting in your account for 28 days", "banking", {"icon": "money"}),
         (2, "A TB test", "Done, if you need one", "clinic", {"icon": "check"}),
         (3, "Your passport", "Check it's valid", "passport", {"icon": "doc"})], note=FIG, ph=200),
    close("grad2", h="Applying for 2027?", pos="center 25%")]

D["x-2026-12-30-09"] = [
    cover("cover", "A money question for the new year", "What will your first year *actually* cost?", "Swipe and write the numbers down", pos="center 30%", size=96),
    lst([(1, "Tuition", "How much, and who pays it", "lecture", {"icon": "money"}),
         (2, "Living costs the visa asks for", "How much, and who pays it", "banking", {"icon": "money"}),
         (3, "The flight", "How much, and who pays it", "plane", {"icon": "money"}),
         (4, "The deposit", "How much, and who pays it", "stamp", {"icon": "money"})], note="Write the numbers down"),
    close("students_group", pos="center 45%")]

D["x-2027-01-01-02"] = [
    cover("grad", "New year, new plan", "Your January *application* plan", "Swipe to see the dates", pos="center 30%"),
    lst([(1, "KAUST", "3 January", "kaust"),
         (2, "Gates Cambridge courses, Eiffel", "6 January", "cambridge"),
         (3, "Türkiye Bursları opens", "10 January", "turkey")]),
    lst([(4, "UCAS", "13 January", "london"),
         (5, "Swedish applications", "15 January", "sweden")], ph=200),
    close("cta", h="Which ones are yours?", p=P_SCHOL, save="Save this post so you don’t miss a deadline", pos="center 25%")]

D["x-2027-01-07-09"] = [
    cover("phd", "PhD funding", "Funded PhDs are *real*", "Swipe to see how", pos="center 30%"),
    lst([(1, "US and Canada", "Most PhD admissions come with a tuition waiver and a stipend", "mit", {"icon": "money"}),
         (2, "Europe", "You often apply for a salaried position", "heidelberg", {"icon": "money"}),
         (3, "Either way", "The supervisor is the key", "mentor", {"icon": "check"})], note=FIG, ph=200),
    close("walk", pos="center 30%")]

for k, slides in D.items():
    assert not k.startswith("x-") or len(slides) <= 4, k
    json.dump({"id": k, "pdf": k.startswith("li-"), "slides": slides}, open(f"decks/{k}.json", "w"), ensure_ascii=False, indent=1)
print(len(D), "decks")
