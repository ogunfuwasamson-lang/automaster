# Specs for the single-image designs that replace the plain guide cards (60 LinkedIn + 30 X posts) and add
# one designed X post a day. Every fact is copied from that post's text (or, where noted, from another calendar
# post on the same guide, written from official pages). Output: specs/rollout.json and specs/reuse.json.
import json
P = lambda k: f"../photos/{k}.jpg"
S = []
def add(pid, style, **kw): kw.update(id=pid, style=style); S.append(kw)
REUSE = {}   # post id -> id of the image it reuses

# ---------- LinkedIn ----------
add("li-2026-12-20-1", "postcard", photo=P("sweden"), stamp_photo=P("walk"), stamp_pos="center 25%", kicker="Applying for autumn 2027", small="Studying in", title="Sweden", stamp="2027",
    msg=["Hej! One application, up to four programmes.", "P.S. Swedish Institute scholarship: apply to an eligible master's by 15 Jan, then to SI 9–25 Feb. It pays tuition, SEK 12,000 a month and a SEK 15,000 travel grant."],
    lines=["Apply at universityadmissions.se", "Non-EU/EEA fee: SEK 900", "The fee has its own deadline", "Main round closes 15 Jan 2027"],
    pm_ring="MAIN ROUND · AUTUMN 2027 · SWEDEN · ", pm_big="15 JAN", pm_small="2027")
add("li-2026-12-20-2", "versus", kicker="Scholarships", h="Admission first or scholarship first?", sub="It depends on the award.", nsize=58, ctop=400, phh=330,
    left=dict(name="University first", photo=P("library_group"), pos="center 40%", sub="DAAD EPOS, Erasmus Mundus, Gates Cambridge, Mastercard Foundation",
              rows=[["How it works", "You apply through the university or programme"], ["Decisions", "Admission and funding are decided together, or one straight after the other"]]),
    right=dict(name="Scholarship first", photo=P("hijab_grad"), pos="center 30%", sub="Chevening",
               rows=[["How it works", "You apply for the scholarship first"], ["The catch", "You must hold an unconditional UK offer by Chevening's deadline"]]),
    both_h="Swedish Institute:", both="apply to the university by 15 January, then to SI in February, before admission results are out.")
add("li-2026-12-20-3", "cities", kicker="Choosing a country", h="There's no single best country to study in", hsize=70, tsize=40, ssize=22,
    ask="Start from what you need (funding, low cost, work rights), then compare programmes in your field.", plain=True,
    cities=[["US", P("capitol"), "center", "The most funding for research degrees, strong STEM work options"], ["UK", P("london"), "center 30%", "One-year master's and the Graduate route"],
            ["Canada", P("toronto"), "center", "A work permit of up to 3 years after a long enough master's"], ["Germany", P("berlin"), "center 30%", "Little or no tuition at public universities"],
            ["Australia", P("sydney"), "center", "Strong scholarships and work rights"]])
add("li-2026-12-21-2", "passport", photo=P("standout"), pos="center 30%", kicker="STUDYING IN CANADA", h="Canada without IELTS?",
    myth="You need IELTS to study in Canada.",
    fact="Many Canadian universities waive the English test for master's applicants whose previous degree was taught in English. Many also accept TOEFL, Duolingo, PTE or CAEL instead of IELTS.",
    s3_h="ALSO", s3="The study permit itself doesn't require IELTS for most university students",
    note="Rules differ between universities and even between departments, so check each programme's English page.")
add("li-2026-12-21-3", "pass", photo=P("luggage"), pos="center 40%", kicker="Applying for 2027", h="The US F-1 student visa, after admission", band="STUDENT VISA · F-1", **{"from": "Admission"}, to="F-1 visa",
    steps=[["Form I-20", "The school issues it once you show proof of funds"], ["SEVIS I-901 fee", "$350"], ["DS-160 + visa fee", "Fill in the DS-160 and pay the $185 visa fee"], ["Interview", "At a US embassy or consulate. Some posts also collect a $250 visa integrity fee"]],
    stub_h="Check your nationality first", stub="Since 1 January 2026, new F, M and J student visas have been suspended for nationals of a list of countries: partially for some (including Nigeria), fully for others. Ghana, Kenya, India, Pakistan and Ethiopia are not on the lists.")
add("li-2026-12-22-1", "pass", photo=P("walk"), pos="center 25%", kicker="Master's in the UK", h="How a UK master's application works", band="UK MASTER'S", **{"from": "Application"}, to="Student visa", vsize=46,
    steps=[["Apply directly", "To each university, not through UCAS"], ["Your documents", "Usually a degree transcript, a personal statement, two references and proof of English"],
           ["Apply early", "Many admit on a rolling basis. October to January gives you the best chance of a place and of scholarships"], ["After an unconditional offer", "You get a CAS and apply for the Student visa"]],
    stub_h="One year, usually", stub="Most UK master's degrees last one year, and popular courses fill, which is why timing matters.")
add("li-2026-12-22-2", "listcard", h="Manchester and Warwick for a 2027 master's", icon="doc", note="From official pages", nsize=40, ph=190, wsize=24, hsize=56, wtop=290,
    items=[["Manchester", "Opened 10 October 2026. No fee on most courses; eight Alliance MBS MSc courses charge £60 each and fill in stages, the next closing 1 March 2027", P("manchester")],
           ["Warwick", "A £75 assessment fee per course, as many courses as you like. Taught courses close 2 August 2027, though popular ones fill earlier", P("handwriting")],
           ["Both ask for a 2:1", "Or its overseas equivalent. Warwick lists a Nigerian 2:1 as a CGPA of 3.5 to 4.49 out of 5", P("grad2"), {"icon": "check", "pos": "center 25%"}]])
add("li-2026-12-22-3", "quote", photo=P("window"), pos="center 30%", label="Scholarship offers", qsize=54,
    q1="You can ask a university to reconsider a scholarship offer.", q2="Never invent a competing offer.",
    bullets=["Ask politely, with a reason: a better offer from a comparable school, new achievements, or a change in your finances",
             "Email the admissions or financial aid office soon after the offer, attach evidence, and say what amount would let you enrol"], cw=900)
add("li-2026-12-23-2", "versus", kicker="Engineering in Canada", h="MASc or MEng in Canada?", sub="Same university, very different budgets.",
    left=dict(name="MASc", photo=P("phd"), pos="center 30%", sub="A research master's (or thesis MSc)", rows=[["How it works", "You work with a supervisor on a thesis"], ["Who pays", "Universities fund you. At U of T Engineering, at least CA$20,000 a year after tuition, for two years"]]),
    right=dict(name="MEng", photo=P("lecture"), pos="center 40%", sub="A course-based professional master's", rows=[["How it works", "Courses, with no supervisor"], ["Who pays", "You pay for it yourself"]]),
    both_h="Both:", both="neither usually needs the GRE, and a master's of at least 8 months can lead to a post-graduation work permit of up to 3 years.")
add("li-2026-12-23-3", "postcard", photo=P("sydney"), stamp_photo=P("sa_woman"), stamp_pos="center 30%", kicker="Master's in Australia, 2027", small="Studying in", title="Australia", stamp="500",
    msg=["Starts are mainly in February and July, and you apply directly to universities.", "Since 2 October 2026 most applicants must apply from outside Australia, and can't bring a partner or children unless an exemption applies (such as PhD study or a foreign government scholarship)."],
    lines=["Student visa: subclass 500", "Apply with your CoE", "Show AUD 29,710 a year for living", "Work up to 48 hours a fortnight"],
    pm_ring="STUDENT VISA · SUBCLASS 500 · ", pm_big="AUD", pm_small="29,710")
add("li-2026-12-24-1", "passport", photo=P("man_laptop"), pos="center 30%", kicker="STUDYING FOR FREE", h="Can you study abroad for free?",
    myth="Studying abroad for free is impossible.",
    fact="It's possible when someone else pays: a fully funded scholarship, a tuition-free public university (mainly in Germany) plus a scholarship or savings, full need-based aid at a few US colleges, or a funded PhD or assistantship.",
    s3_h="BUT", s3="Expect some costs up front, such as application and test fees, unless you get waivers", s3w=320, s3top=480,
    note="Fully funded scholarships include Chevening, Commonwealth, Erasmus Mundus, DAAD, MEXT, Global Korea and Türkiye Bursları.")
add("li-2026-12-24-2", "stamps", photo=P("cover_b"), pos="center 30%", kicker="US UNDERGRADUATES", h="Full financial aid for international undergraduates", hsize=58, ssize=34,
    stamps=["Harvard", "Yale", "Princeton", "MIT", "Dartmouth", "Amherst", "Notre Dame", ["Brown", "need-blind if you apply for aid"], ["Bowdoin", "need-blind if you apply for aid"]],
    note="As of 2026, the first seven admit international undergraduates <b>without looking at whether they can pay</b>, and meet their full demonstrated need. Outside the US: MEXT, GKS, Türkiye Bursları, Stipendium Hungaricum, the Chinese Government Scholarship and Mastercard Foundation fund full bachelor's degrees.", notesize=23)
add("li-2026-12-24-3", "listcard", h="US Regular Decision for Fall 2027 is now", hsize=58, wsize=25,
    items=[["Harvard", "1 January 2027", P("library_student")], ["MIT", "4 January 2027", P("mit")],
           ["Reply to offers", "Most colleges ask for your reply by 1 May 2027", P("handwriting"), {"icon": "clock"}],
           ["Graduate school", "About 1 December (many PhDs) to February (many master's); funded offers usually give you until 15 April to reply", P("library_group"), {"icon": "clock"}]])
add("li-2026-12-25-2", "pass", photo=P("hijab_grad"), pos="center 30%", kicker="For after the holidays", h="A 12-month plan for a fully funded scholarship", band="FULLY FUNDED", **{"from": "Shortlist"}, to="Scholarship", vsize=48,
    steps=[["Shortlist", "The awards your citizenship, level and field qualify you for"], ["Apply to universities too", "Most awards need an admission, and several decide funding with the course application"],
           ["One strong statement", "Around a specific plan with evidence, adapted to each award's purpose"], ["Ask referees early", "And confirm a week before each deadline"]],
    stub_h="What fully funded means", stub="Tuition plus a living allowance, usually with travel. Read what each award covers before you count it.")
add("li-2026-12-25-3", "passport", photo=P("reader"), pos="center 25%", kicker="A HOLIDAY REMINDER", h="Guaranteed admission for a fee?",
    myth="Pay this fee and your place or scholarship is guaranteed.",
    fact="Nobody can guarantee your admission, and no real scholarship charges a fee to apply or to receive the money. A \"special holiday offer\" that promises either for a payment isn't from a university.",
    s3_h="CHECK", s3="Every offer against the official university or government website",
    note="Contact the institution using the details on its official website, not the ones in the offer.")
add("li-2026-12-26-1", "listcard", h="European MBA deadlines cluster in January", hsize=56, nsize=36, ph=96, pw=190, wsize=24, wtop=270,
    items=[["Cambridge Judge", "4 January 2027", P("cambridge")], ["Oxford Saïd", "6 January", P("oxford"), {"pos": "center 35%"}], ["IESE", "7 January", P("man_laptop2")],
           ["HEC Paris", "11 January", P("paris")], ["ESADE", "13 January", P("typing")], ["INSEAD", "19 January, for its August 2027 class", P("airport_student")]])
add("li-2026-12-26-2", "quote", photo=P("man_laptop2"), pos="center 35%", label="MBA applicants", qsize=56,
    q1="MBA funding is mostly decided at admission.", q2="A strong early application is the best funding strategy.",
    bullets=["Most MBAs admit in two or three rounds (roughly September to October, January, and spring); earlier rounds have more places and more scholarship money",
             "You'll usually need a GMAT or GRE (or a waiver), essays, a CV, manager recommendations and an interview"], cw=920)
add("li-2026-12-26-3", "passport", photo=P("india_student"), pos="center 35%", kicker="GRADUATE ADMISSIONS", h="Skip the GRE, GMAT or IELTS?",
    myth="You always need the GRE, GMAT or IELTS.",
    fact="Many master's programmes have made the GRE optional or dropped it, and many MBAs grant GMAT or GRE waivers for strong work experience or a quantitative record.",
    s3_h="ENGLISH", s3="Often waived with a medium of instruction letter, or at many UK universities a WAEC or NECO English credit", s3w=330, s3size=20, s3top=470,
    note="Each programme sets its own rules, so check its admissions page and ask in writing if your case is borderline.")
add("li-2026-12-27-2", "versus", kicker="Government scholarships", h="Hungary or Türkiye?", sub="Two scholarships that fund thousands of international students a year.", nsize=54,
    left=dict(name="Stipendium Hungaricum", photo=P("budapest"), pos="center", sub="Bachelor's, master's and PhD",
              rows=[["Covers", "Tuition, a monthly stipend, housing and insurance"], ["Who", "Citizens of partner countries, nominated by their home sending authority"], ["When", "The 2027/28 call is due to open soon; the last round closed on 15 January 2026"]]),
    right=dict(name="Türkiye Bursları", photo=P("turkey"), pos="center", sub="Bachelor's, master's and PhD",
               rows=[["Covers", "Tuition, a monthly stipend, housing and insurance"], ["Who", "All nationalities, within age limits"], ["When", "General application period: 10 January to 20 February"]]),
    both_h="Tip:", both="your country's sending authority may set an earlier date for Stipendium Hungaricum than Hungary does.")
add("li-2026-12-27-3", "versus", kicker="Scholarships", h="Do scholarships have age limits?", sub="Most big master's awards don't.", nsize=70, ctop=400, phh=320,
    left=dict(name="No limit", photo=P("mentor"), pos="center 30%", sub="No age limit", rows=[["Awards", "Chevening, Commonwealth Master's, Erasmus Mundus, Gates Cambridge and Clarendon"]]),
    right=dict(name="Limits", photo=P("standout"), pos="center 30%", sub="Age limits apply",
               rows=[["MEXT", "Research students under 35"], ["Global Korea", "Graduate applicants under 40"], ["Türkiye Bursları", "Under 30 for master's, under 35 for PhD"], ["Rhodes", "Usually 18 to 24, by constituency"]]),
    both_h="Also:", both="some awards have indirect limits instead, such as a degree completed within the last few years.")
add("li-2026-12-28-1", "stamps", photo=P("lagos"), pos="center", kicker="NIGERIA · 2027 INTAKE", h="Fully funded master's for Nigerians", ssize=40,
    stamps=[["Erasmus Mundus", "still open"], ["DAAD EPOS", "still open"], ["Chevening", "closed for 2027-28"], ["Commonwealth", "closed for 2027-28"], ["Fulbright", "harder right now"]],
    note="Erasmus Mundus: most programmes close between October and January. DAAD EPOS: deadlines set by each course. New US student and exchange visas for Nigerian nationals have been <b>partly suspended since 1 January 2026</b>, so UK, European, Canadian and Asian options deserve more weight.")
add("li-2026-12-28-3", "pass", photo=P("cover_b"), pos="center 30%", kicker="For young Africans", h="Mastercard Foundation: no single application form", band="SCHOLARS PROGRAM", **{"from": "Partner university"}, to="Scholar", vsize=44,
    steps=[["Pick a partner university", "In Africa, Europe or North America"], ["Apply through its own process", "The Scholars Program application, usually alongside its normal admission"],
           ["Watch the dates", "Many partners close between November and March for a start the following autumn"], ["Check each partner's page", "Now, while rounds are open"]],
    stub_h="What it pays", stub="Tuition, housing, a living stipend, travel and leadership support, for young Africans with financial need.")
add("li-2026-12-29-2", "passport", photo=P("india_student"), pos="center 35%", kicker="STUDYING IN THE UK", h="The UK without IELTS?",
    myth="You need IELTS for a UK Student visa.",
    fact="For degree-level study, a licensed sponsor university can assess your English itself. Many accept a previous degree taught in English, a medium of instruction letter from some countries, or other tests.",
    s3_h="EXEMPT", s3="Nationals of majority English-speaking countries",
    note="What each university accepts differs, so read its country-specific English page before you apply.")
add("li-2026-12-29-3", "pass", photo=P("sa_woman"), pos="center 35%", kicker="UCL, 2027 entry", h="Applying to UCL for a master's", band="UCL MASTER'S", **{"from": "Application"}, to="Offer",
    steps=[["Apply online", "A £90 fee on most courses; at most two taught courses in a cycle"], ["Mind the deadline", "The cycle opened 19 October 2026. Each course sets its own, usually earlier for visa applicants"],
           ["Apply early", "UCL reviews on a rolling basis, so courses can close early"], ["Accepting an offer", "Overseas students pay a deposit of 10% of the first year's fee"]],
    stub_h="UCL Global Master's Scholarship", stub="£15,000 for lower-income overseas students. Deadline: 6 May 2027.")
add("li-2026-12-30-2", "postcard", photo=P("paris"), stamp_photo=P("library_student"), stamp_pos="center 30%", kicker="Studying in France", small="Studying in", title="France", stamp="2027",
    msg=["Many students apply through Campus France's Études en France platform, which also starts the visa.", "Eiffel scholarship: a monthly allowance for strong master's and PhD students, nominated by French institutions by 6 January 2027."],
    lines=["Non-EU fees, public universities:", "recently ~€2,900 a year (bachelor's)", "and ~€3,950 a year (master's)", "A rise announced for 2026/27"],
    pm_ring="EIFFEL NOMINATIONS · FRANCE · ", pm_big="6 JAN", pm_small="2027")
add("li-2026-12-30-3", "countdown", photo=P("library_group"), pos="center 40%", num="6–10", nsize=250, ntop=170, unit="programmes", usize=64, utop=430, ltop=520,
    lead="is about right for most international applicants", ftop=760,
    facts=["A few reaches, most targets, and two or three safer options", "Apply to more if you need full funding; fewer if fees are a constraint and you can't get waivers", "Quality beats quantity: each needs a statement tailored to that programme"],
    ask="How many are on yours?")
add("li-2026-12-31-2", "pass", photo=P("study_night"), pos="center 30%", kicker="The 2027-28 cycle", h="The 12-month timeline for grad school", band="2027-28 CYCLE", **{"from": "Summer"}, to="Spring",
    steps=[["Summer", "Choose programmes and scholarships"], ["Late summer", "Tests, if needed, and line up referees"], ["September to January", "Write your statement and apply"], ["Alongside", "Chase funding and fee waivers"], ["Spring", "Compare offers and apply for your visa"]],
    stub_h="Deadlines", stub="Most US deadlines fall between December and February, UK and European ones run from autumn to spring, and scholarship deadlines often come earliest.")
add("li-2026-12-31-3", "countdown", photo=P("london"), pos="center 40%", num="18", unit="months", lead="for new UK Graduate visa applications from 1 January 2027", ftop=780,
    facts=["Today, 31 December 2026, is the last day to apply at the 2-year length", "After a PhD it stays at 3 years", "Finishing a UK degree in 2027? Plan your job search with 18 months in mind"],
    ask="Last day of 2026")
add("li-2027-01-01-2", "listcard", h="Where fully funded master's places come from", icon="check", note="From official pages", hsize=56, ph=170, nsize=40, wsize=25,
    items=[["Government scholarships", "Chevening and Commonwealth (UK), DAAD, Erasmus Mundus, MEXT, GKS, Türkiye Bursları, the Chinese Government Scholarship", P("london")],
           ["University-wide awards", "A few, such as Gates Cambridge, Clarendon and Knight-Hennessy", P("cambridge")],
           ["Foundations", "Such as Mastercard Foundation", P("cover_b"), {"pos": "center 30%"}],
           ["When to apply", "Most close 9 to 12 months before the course; for September 2027, roughly until February. US master's are rarely fully funded; PhDs are", P("handwriting"), {"icon": "clock"}]])
add("li-2027-01-01-3", "cities", kicker="From 1 January 2027", h="Post-study work, compared", hsize=74, gtop=260, gh=880, tsize=40, ssize=22, fade=40,
    ask="Australia: 2 years after a coursework master's, 3 after a research master's or PhD (for applicants aged 35 or under, with exceptions).", plain=True,
    cities=[["UK", P("london"), "center 30%", "18 months for new applications (3 years after a PhD)"], ["Canada", P("toronto"), "center", "Up to 3 years for master's graduates"],
            ["US", P("capitol"), "center", "12 months of OPT, plus 24 more after a STEM degree"], ["Germany", P("berlin"), "center 30%", "Up to 18 months to find a job"],
            ["Ireland", P("dublin"), "center", "Up to 2 years after a master's"], ["Netherlands, France", P("amsterdam"), "center", "1 year"]])
add("li-2027-01-02-1", "stamps", photo=P("accra"), pos="center", kicker="GHANA", h="Ghanaian students are eligible for most big awards", hsize=56, ssize=27,
    stamps=["Chevening", "Commonwealth", "Erasmus Mundus", "DAAD", "Gates Cambridge", "MEXT", "GKS", "Türkiye Bursları", "Chinese Government", "Mastercard Foundation", "Stipendium Hungaricum", "Fulbright"],
    note="Ghana is <b>not on the US visa restriction lists</b> that took effect on 1 January 2026, so Ghanaian students can apply for F-1 visas as usual.")
add("li-2027-01-02-2", "postcard", photo=P("china"), stamp_photo=P("indo_student"), stamp_pos="center 30%", kicker="Open now", small="Chinese Government Scholarship", title="China", stamp="2027",
    msg=["The 2027-28 round is open now. It's a full scholarship, but it doesn't pay international travel.", "Age limits: under 25 for bachelor's, 35 for master's, 40 for PhD. Bachelor's applicants now need a CSCA test score."],
    lines=["Apply on campuschina.org", "Via an embassy or designated university", "Each sets its own deadline", "Results: July and August 2027"],
    pm_ring="CAMPUS CHINA · 2027-28 · ", pm_big="OPEN", pm_small="NOW")
add("li-2027-01-02-3", "countdown", photo=P("typing"), pos="center", num="2", unit="weeks", lead="before your deadline: the latest to ask for a fee waiver", ftop=780,
    facts=["Send a polite, specific request to the programme", "Mention your reason: financial hardship, attending its information session, or a partner organisation", "Wait for the decision before you pay. Fees are rarely refunded"],
    ask="February deadline? Ask now.")
add("li-2027-01-03-2", "listcard", h="AI and machine learning master's in Europe, 2027", hsize=54, nsize=38, ph=120, pw=210, wsize=24, wtop=270,
    items=[["Aalto, machine learning", "Applications 7 December 2026 to 5 January 2027; €17,000 a year", P("helsinki")], ["KTH, MSc Machine Learning", "15 January 2027; SEK 385,000 for the programme", P("sweden")],
           ["Amsterdam, MSc AI", "Non-EU deadline 31 January", P("amsterdam")], ["Edinburgh, MSc AI", "31 March 2027", P("edinburgh")],
           ["Scholarships", "KTH and Aalto: full tuition. Amsterdam: a €26,125 merit scholarship", P("grad"), {"icon": "money", "pos": "center 30%"}]])
add("li-2027-01-03-3", "pass", photo=P("typing"), pos="center", kicker="US applications", h="How Slate applications work", band="SLATE", **{"from": "Account"}, to="Submitted",
    steps=[["Create an account", "With your email, per school; each school's Slate is separate"], ["Fill in and upload", "The sections and your documents"], ["Register recommenders", "They get an email link to upload their letters"],
           ["Pay and submit", "Or apply a fee waiver"], ["Track it", "The same login shows your status page and checklist"]],
    stub_h="Tip", stub="Register your recommenders early in the week of your deadline, not on the day.")
add("li-2027-01-04-2", "countdown", photo=P("mit"), pos="center", num="1", unit="day", lead="until MIT Sloan's MBAn and MFin close: 5 January 2027, 3pm ET (9pm in Lagos)", ftop=780,
    facts=["A $150 application fee for each", "Neither requires the GRE or GMAT", "Both STEM-designated: eligible F-1 graduates can add a 24-month STEM OPT extension to their 12 months"],
    ask="Closing tomorrow")
add("li-2027-01-04-3", "listcard", h="Engineering master's in Europe: next deadlines", hsize=54, nsize=38, ph=130, pw=210, wsize=24, wtop=270,
    items=[["Aalto", "5 January 2027 (€17,000 a year)", P("helsinki")], ["TU Delft", "15 January 2027, for its most popular programmes", P("delft")], ["EPFL", "Second round: 31 March 2027", P("lausanne")],
           ["On cost", "ETH Zurich: CHF 2,190 a semester. TUM: €4,600 or €6,800 a semester for non-EU. Chalmers: SEK 380,000 for a two-year master's", P("munich"), {"icon": "money"}]])
add("li-2027-01-05-1", "countdown", photo=P("cambridge"), pos="center", num="1", unit="day", lead="until the Gates Cambridge deadline: 6 January 2027, for courses that use it", ftop=780,
    facts=["Pays the full cost of a Cambridge postgraduate degree for non-UK citizens", "No separate form: apply to the course and complete its funding sections. Results by 8 March 2027", "Also tomorrow: the Eiffel nomination deadline and Oxford Saïd's MBA round"],
    ask="Deadline tomorrow")
add("li-2027-01-05-3", "passport", photo=P("reader"), pos="center 25%", kicker="SCHOLARSHIP SCAMS", h="\u201cYou've been shortlisted\u201d?",
    myth="Pay a processing fee to release your award.",
    fact="Nobody legitimate asks for a fee to shortlist you, process an award or release the money. Real results come from the funder's own system and website.",
    s3_h="CHEVENING", s3="Tells shortlisted applicants in mid-February 2027",
    note="If in doubt, check the official website and contact the institution using the details on that site, not the ones in the message.")
add("li-2027-01-06-2", "countdown", photo=P("sweden"), pos="center", num="9", unit="days", lead="to Sweden's main application round: 15 January 2027", ftop=780,
    facts=["One application on universityadmissions.se, up to four programmes", "A SEK 900 fee for non-EU/EEA applicants, with its own deadline", "Swedish Institute scholarship: this is step one; the SI application runs 9 to 25 February 2027"],
    ask="Nine days to go")
add("li-2027-01-06-3", "versus", kicker="PhD funding", h="How PhD funding works", sub="It depends on where you apply.", nsize=60,
    left=dict(name="US & Canada", photo=P("mit"), pos="center", sub="Most admissions come with full funding", rows=[["How", "A tuition waiver plus a stipend, through teaching or research assistantships and fellowships"], ["How long", "Typically five years in the US"]]),
    right=dict(name="UK & Europe", photo=P("heidelberg"), pos="center 60%", sub="Funding is tied to a project or supervisor", rows=[["How", "A studentship or a salaried doctoral position"], ["So", "You apply for the funded position itself"]]),
    both_h="Either way:", both="find faculty whose research fits yours and who have funding, and contact them before you apply.")
add("li-2027-01-07-2", "listcard", h="A fully funded bachelor's in Asia, 2027 entry", hsize=56, nsize=38, ph=140, pw=220, wsize=24, wtop=270,
    items=[["Türkiye Bursları", "Under 21; applications usually 10 January to 20 February", P("turkey")], ["CUHK, Hong Kong", "Regular round closes 7 January 2027, with automatic admission scholarships", P("hongkong")],
           ["MEXT and Global Korea", "Closed for 2027 entry. MEXT: born on or after 2 April 2002; ¥117,000 a month", P("japan"), {"pos": "center 40%"}],
           ["NUS ASEAN Undergraduate", "Only for citizens of ASEAN countries", P("singapore")]])
add("li-2027-01-07-3", "postcard", photo=P("japan"), pos="center 40%", stamp_photo=P("library_student"), stamp_pos="center 30%", kicker="Planning for MEXT", small="Studying in", title="Japan", stamp="2028",
    msg=["The 2027 embassy round has closed. Results come around mid-February 2027.", "The 2028 round is usually advertised by Japanese embassies around April 2027. Set a reminder for March."],
    lines=["Tuition and entrance fees waived", "An economy flight", "¥143,000 a month (research)", "¥144,000 master's, ¥145,000 PhD"],
    pm_ring="MEXT · 2028 ROUND · JAPAN · ", pm_big="APR", pm_small="2027")
add("li-2027-01-08-1", "countdown", photo=P("turkey"), pos="center", num="2", unit="days", lead="until Türkiye Bursları opens: Sunday 10 January, to 20 February", ftop=780,
    facts=["Funds bachelor's, master's and PhD: tuition, a monthly stipend, housing and insurance", "All nationalities, within age limits: under 30 for master's, under 35 for PhD", "Master's applicants need 75%. Prepare your transcript, CV, statement and references"],
    ask="Prepare this weekend")
add("li-2027-01-08-2", "quote", photo=P("man_laptop"), pos="center 35%", label="Internships", qsize=54,
    q1="World Bank internships for 2027:", q2="the spring and summer cycle opens in January to February.",
    bullets=["WBG Pioneers: final-year undergraduates, and master's or PhD students", "Citizens of a World Bank Group member country, fluent in English, with up to six years of work experience",
             "Paid hourly. Selection is in April, and you can apply to at most three positions"], cw=940)
add("li-2027-01-08-3", "passport", photo=P("library_student"), pos="center 30%", kicker="FULLY FUNDED", h="Low GPA, a gap, or a new field?",
    myth="A low GPA, a gap or a change of field rules out a fully funded scholarship.",
    fact="Often it doesn't. Chevening sets no minimum degree class (a degree that qualifies you for a UK master's, plus two years' work experience). The Swedish Institute sets no grade minimum and asks for work and leadership experience.",
    s3_h="STRICTER", s3="DAAD EPOS: a 4-year degree, top third, no more than six years old",
    note="Türkiye Bursları asks for 75% for master's applicants and an age under 30.")
add("li-2027-01-09-1", "countdown", photo=P("london"), pos="center 40%", num="4", unit="days", lead="until UCAS closes: Wednesday 13 January 2027, 18:00 UK time, for most courses", ftop=780,
    facts=["Your reference has to be in before you can send, so check its status this weekend", "Oxford, Cambridge and most medicine courses closed on 15 October 2026", "Most US colleges use the Common App, with deadlines from November to January"],
    ask="UK undergraduates")
add("li-2027-01-09-2", "postcard", photo=P("berlin"), pos="center 30%", stamp_photo=P("man_laptop2"), stamp_pos="center 30%", kicker="Master's in Germany", small="Studying in", title="Germany", stamp="2027",
    msg=["Most public universities charge no tuition, only a semester contribution of a few hundred euros.", "Baden-Württemberg and some programmes charge non-EU students. DAAD scholarships can cover living costs."],
    lines=["Apply directly or via uni-assist", "uni-assist can take weeks", "Many master's taught in English", "Blocked account: €11,904 a year"],
    pm_ring="BLOCKED ACCOUNT · GERMANY · ", pm_big="€992", pm_small="A MONTH")
add("li-2027-01-09-3", "quote", photo=P("window"), pos="center 30%", label="Gap years", qsize=58,
    q1="A gap rarely stops an application.", q2="Explain it honestly and briefly.",
    bullets=["Say what you did, show what you learned or achieved, and connect it to why you're applying now", "Put dates on your CV so there are no blanks; mention the gap once in your statement",
             "Keep evidence, such as employment letters, ready for the visa interview"], cw=920)
add("li-2027-01-10-1", "postcard", photo=P("turkey"), stamp_photo=P("hijab_grad"), stamp_pos="center 30%", kicker="Opens today", small="Türkiye Bursları", title="Türkiye", stamp="2027",
    msg=["Applications open today, 10 January, and run to 20 February 2027.", "Also watch Stipendium Hungaricum: its 2027/28 call is due to open soon, and your sending authority may set an earlier date."],
    lines=["All nationalities, within age limits", "Under 21, 30 or 35 (BA, MA, PhD)", "Tuition and a monthly stipend", "Housing and insurance"],
    pm_ring="TÜRKİYE BURSLARI · 2027 · ", pm_big="10 JAN", pm_small="TO 20 FEB")
add("li-2027-01-10-2", "stamps", photo=P("addis"), pos="center", kicker="ETHIOPIA", h="Ethiopian citizens can apply for most big awards", hsize=56, ssize=30,
    stamps=["Chevening", "Gates Cambridge", "Erasmus Mundus", "DAAD EPOS", "Swedish Institute", "Stipendium Hungaricum", "Türkiye Bursları", "MEXT", "Global Korea", "Chinese Government", "Mastercard Foundation"],
    note="Ethiopia isn't a Commonwealth member, so <b>Commonwealth scholarships don't apply</b>. It isn't on the US visa restriction lists in force since 1 January 2026, and Cambridge waives its postgraduate application fee for Ethiopian nationals who have lived in Ethiopia since birth.", notesize=23)
add("li-2027-01-10-3", "pass", photo=P("man_home"), pos="center 35%", kicker="From Ethiopia", h="A fully funded master's from Ethiopia, step by step", band="STEP BY STEP", **{"from": "Ethiopia"}, to="Funded master's", vsize=44,
    steps=[["Choose 2 or 3 scholarships", "Whose deadlines you can meet"], ["Authenticate documents", "Your degree and transcripts, online, with the Education and Training Authority"],
           ["Prepare", "A CV, a statement and two or three references"], ["Apply in the right order", "University first for DAAD EPOS, Mastercard Foundation, Gates Cambridge; scholarship first for Chevening"]],
    stub_h="No agent needed", stub="Apply on each scholarship's own website. No agent or payment is needed for any of them.")
add("li-2027-01-11-1", "listcard", h="Indonesian students: the next rounds open in February", hsize=54, nsize=38, ph=140, pw=220, wsize=24, wtop=280, note="Commonwealth isn't open to Indonesians",
    items=[["LPDP", "Master's and doctoral study abroad; you return to contribute in Indonesia for twice your study period", P("indo_student")],
           ["Australia Awards Indonesia", "1 February to 28 April 2027, for the 2028 intake", P("sydney")], ["Fulbright, through AMINEF", "15 February", P("capitol")],
           ["Chinese Government Scholarship", "Through the embassy, before 14 February 2027", P("china")]])
add("li-2027-01-11-2", "stamps", wbot=320, photo=P("kathmandu"), pos="center", kicker="NEPAL", h="Scholarships Nepali students can apply for", hsize=58, ssize=30,
    stamps=["Chevening", ["Fulbright", "via USEF Nepal"], "Australia Awards Nepal", "MEXT", "Manaaki New Zealand", "Erasmus Mundus", ["Joint Japan/World Bank", "18 Jan – 26 Feb 2027"]],
    note="Next to open: the Joint Japan/World Bank scholarship, from 18 January to 26 February 2027. India offers around 1,500 scholarships and seats a year to Nepalese nationals. Nepal isn't a Commonwealth country, so <b>Commonwealth Master's Scholarships aren't open</b> to Nepalis.", notesize=23)
add("li-2027-01-11-3", "listcard", h="Bangladeshi students: three windows open soon", hsize=56, nsize=38, ph=140, pw=220, wsize=24, wtop=280,
    items=[["Joint Japan/World Bank", "18 January to 26 February 2027", P("japan"), {"pos": "center 40%"}], ["Türkiye Bursları", "Open now, to 20 February", P("turkey")],
           ["Australia Awards Bangladesh", "Says it reopens in early 2027", P("dhaka")],
           ["In their own rounds", "Commonwealth, Chevening, MEXT, Stipendium Hungaricum. Commonwealth and Chevening closed in October 2026 for 2027 entry", P("london"), {"icon": "check"}]])
add("li-2027-01-12-1", "countdown", photo=P("library_group"), pos="center 40%", num="1", unit="day", lead="until UCAS closes: 13 January 2027, 18:00 UK time (19:00 in Lagos), for most courses", ftop=780,
    facts=["Postgraduates, September 2027: UK master's are often rolling into spring", "Erasmus Mundus runs to about February; US and Canadian master's December to February", "Chinese Government Scholarship embassy deadlines: January to March"],
    ask="Closing tomorrow")
add("li-2027-01-12-2", "stamps", photo=P("india_student"), pos="center 35%", kicker="INDIA", h="Students from India are eligible for most big awards", hsize=54, ssize=28, gap="16px 14px",
    stamps=["Chevening", "Commonwealth", "Erasmus Mundus", "DAAD", "Gates Cambridge", "MEXT", "GKS", "Türkiye Bursları", "Chinese Government", "Fulbright-Nehru", "Inlaks Shivdasani", "Rhodes", "Knight-Hennessy"],
    note="India is <b>not on the US visa restriction lists</b> that took effect on 1 January 2026, so Indian students can apply for F-1 visas as usual, though interview wait times vary by consulate.", notesize=23)
add("li-2027-01-13-1", "listcard", h="UCAS closes today. What comes next", hsize=56, nsize=34, ph=82, pw=170, wsize=23, wtop=250,
    items=[["15 January", "Swedish university applications (SI step one), KTH, TU Delft", P("sweden")], ["18 January", "Joint Japan/World Bank scholarship opens (to 26 February)", P("japan"), {"pos": "center 40%"}],
           ["19 January", "INSEAD's MBA round", P("man_laptop2")], ["1 February", "HBKU in Qatar", P("doha")], ["9 to 25 February", "Swedish Institute scholarship applications", P("library_student")],
           ["20 February", "Türkiye Bursları closes", P("turkey")], ["Mid-February", "Chevening shortlists", P("london")]])
add("li-2027-01-13-2", "stamps", photo=P("kingston"), pos="center", kicker="THE CARIBBEAN", h="Scholarships for Caribbean students", hsize=60, ssize=38,
    stamps=["Chevening", ["Fulbright", "through the US embassy"], ["OAS Academic", "up to US$10,000 a year"], "Gates Cambridge", "Clarendon", "Erasmus Mundus"],
    note="<b>Commonwealth Master's Scholarships</b> are open to Belize, Dominica, Grenada, Guyana, Jamaica, Saint Lucia and Saint Vincent and the Grenadines, but not to Barbados, Antigua or Trinidad and Tobago.")
add("li-2027-01-13-3", "versus", kicker="AI and admissions", h="Can AI apply to universities for you?", sub="In part, yes.", nsize=76, ctop=400, phh=330,
    left=dict(name="The agent", photo=P("typing"), pos="center", sub="AI agents such as Ivyward can",
              rows=[["Prepare", "Build a shortlist from official programme pages, draft essays from your own facts for you to edit, request fee waivers"], ["Apply", "Create application accounts, fill in and upload your application on the school's own website"]]),
    right=dict(name="You", photo=P("standout"), pos="center 30%", sub="You still",
               rows=[["Decide", "Read and sign what goes in"], ["Finish", "Pay the fee, and tick any bot check"]]),
    both_h="Chatbots", both="can help you write, but they don't log in to application forms or submit for you.")

# ---------- X: reused images (same guide, same facts) ----------
REUSE.update({"x-2026-12-20-04": "li-2026-12-20-1", "x-2026-12-21-14": "li-2026-12-21-3", "x-2026-12-22-04": "li-2026-12-22-1", "x-2026-12-22-14": "li-2026-12-22-3",
              "x-2026-12-24-07": "li-2026-12-25-2", "x-2026-12-26-07": "li-2026-12-26-1", "x-2026-12-27-04": "li-2026-12-27-2", "x-2026-12-31-05": "li-2026-12-24-3",
              "x-2027-01-02-05": "li-2027-01-02-1", "x-2027-01-03-04": "li-2027-01-03-2", "x-2027-01-04-04": "li-2027-01-04-2", "x-2027-01-07-04": "li-2027-01-07-2",
              "x-2027-01-08-04": "li-2027-01-08-3", "x-2027-01-11-04": "li-2027-01-11-3", "x-2027-01-13-04": "li-2027-01-01-3"})

# ---------- X: new images ----------
add("x-2026-12-21-04", "quote", photo=P("man_laptop2"), pos="center 35%", label="Nigerian graduates",
    q1="Request your official transcript early.", q2="It can take several weeks.", q3="Usually from the registry, often online, with a processing and courier fee.")
add("x-2026-12-23-04", "pass", photo=P("airport_student"), pos="center 35%", kicker="Study in Canada", h="Canada study permit, after admission", band="STUDY PERMIT", **{"from": "Admission"}, to="Study permit", vsize=48,
    steps=[["Apply online", "With your letter of acceptance, proof of funds, passport and photos"], ["Attestation letter", "Not needed for master's and PhD students at public institutions from 1 January 2026; Quebec uses a CAQ"],
           ["Permit fee", "CA$150"], ["Biometrics", "CA$85"]],
    stub_h="Proof of funds", stub="From 1 September 2026, a single applicant outside Quebec shows CA$23,448 a year for living costs, plus first-year tuition and travel.")
add("x-2026-12-23-14", "postcard", photo=P("dublin"), stamp_photo=P("walk"), stamp_pos="center 25%", kicker="Master's in Ireland", small="Studying in", title="Ireland", stamp="1G",
    msg=["Irish master's are mostly one-year taught degrees.", "Universities usually admit on a rolling basis, so apply early for the courses you want most."],
    lines=["After: Stamp 1G, 12 months to work", "Renewable for another 12", "Visa: show €10,000 for living", "And at least €6,000 tuition paid"],
    pm_ring="STAMP 1G · IRELAND · ", pm_big="12+12", pm_small="MONTHS")
add("x-2026-12-28-04", "stamps", photo=P("cover_b"), pos="center 30%", kicker="NIGERIA AND AFRICA", h="Fully funded options for Nigerians and many Africans", hsize=54, ssize=32,
    stamps=["Chevening", "Commonwealth", "Mastercard Foundation", "Erasmus Mundus", "DAAD", "Stipendium Hungaricum", "Türkiye Bursları", "MEXT", "GKS", "Chinese Government"],
    note="Chevening and both Commonwealth master's schemes have <b>closed for 2027-28</b>. Check each award's next round on its official page.")
add("x-2026-12-28-09", "quote", photo=P("man_laptop"), pos="center 35%", label="DAAD EPOS", qsize=56,
    q1="About two years of work experience after your first degree.", q2="A degree normally no more than six years old.", q3="If that's you, look at the course list this week.")
add("x-2026-12-29-04", "pass", photo=P("walk"), pos="center 25%", kicker="UK Student visa", h="UK Student visa, after your offer", band="STUDENT VISA · UK", **{"from": "Offer"}, to="Visa",
    steps=[["CAS", "The university issues it once your offer is unconditional"], ["When to apply", "Up to 6 months before your course starts"], ["Visa fee", "£558"], ["Health surcharge", "£776 for each year"]],
    stub_h="Funds held for 28 days", stub="First year's unpaid tuition plus living costs: £1,570 a month in London or £1,203 elsewhere, for up to nine months.")
add("x-2026-12-30-04", "quote", photo=P("sa_woman"), pos="center 35%", label="Building a shortlist", qsize=58,
    q1="Choose universities by fit, cost and rules,", q2="not by overall ranking alone.",
    bullets=["Programme fit", "Total cost after funding", "Visa and post-study work rules for your nationality", "Your realistic chances"])
add("x-2027-01-01-09", "quote", photo=P("hijab_grad"), pos="center 30%", label="Fully funded", qsize=56,
    q1="Tuition plus a living allowance, usually with travel.", q2="That's what fully funded means.",
    bullets=["Government scholarships", "University awards that come with admission", "Funded PhDs and assistantships", "Foundations"])
add("x-2027-01-04-09", "quote", photo=P("writer"), pos="center 40%", label="Deadline week tip",
    q1="Finish the statement before the form.", q2="The form takes an hour.", q3="A statement written at midnight takes a year off your chances.")
add("x-2027-01-05-04", "quote", photo=P("man_home"), pos="center 35%", label="Deadline day", qsize=58,
    q1="Haven't heard back about your fee waiver?", q2="Call or email the programme before you pay.", q3="Some reply the same day. Fees are rarely refunded once paid.")
add("x-2027-01-05-14", "quote", photo=P("mentor"), pos="center 30%", label="6 January deadlines", qsize=58,
    q1="A polite reminder to your referees today is fine.", q2="Include the link and the deadline,", q3="in your time zone and theirs.")
add("x-2027-01-06-04", "listcard", h="Coming up after today", hsize=60, ph=150, wtop=270,
    items=[["Türkiye Bursları opens", "10 January", P("turkey")], ["UCAS closes", "13 January", P("london")], ["Swedish applications close", "15 January", P("sweden")],
           ["Joint Japan/World Bank opens", "18 January", P("japan"), {"pos": "center 40%"}]])
add("x-2027-01-09-04", "passport", photo=P("indo_student"), pos="center 30%", kicker="US GRADUATE SCHOOL", h="The US without IELTS?",
    myth="Every US graduate school needs TOEFL or IELTS.",
    fact="Many US graduate schools waive TOEFL and IELTS for applicants whose degree was taught in English, and many accept the Duolingo English Test.",
    s3_h="VISA", s3="Be ready to speak comfortably about your plans in the interview",
    note="Check each programme's English requirements page before you book a test.")
add("x-2027-01-10-04", "countdown", photo=P("library_student"), pos="center 30%", num="5", unit="days", lead="until Sweden's main round for autumn 2027 closes: 15 January", ftop=800,
    facts=["One application on universityadmissions.se, for up to four programmes", "Remember the separate application fee deadline"], ask="Applying to Sweden?")
add("x-2027-01-12-04", "stamps", photo=P("pakistan"), pos="center 30%", kicker="PAKISTAN", h="Pakistani students are eligible for", hsize=60, ssize=32,
    stamps=["Chevening", "Commonwealth", "Erasmus Mundus", "DAAD", "Gates Cambridge", "MEXT", "GKS", "Türkiye Bursları", "Chinese Government", ["Fulbright", "through USEFP"], "HEC overseas"],
    note="Check each award's eligibility and next round on its official page.")

# ---------- X: one designed text post a day ----------
add("x-2026-12-20-01", "countdown", photo=P("walk"), pos="center 25%", num="14", unit="days", lead="until the first big January deadlines",
    dates=[["3", "JANUARY", "KAUST"], ["6", "JANUARY", "Gates Cambridge courses and the Eiffel nomination"]], ask="What's on your list?")
add("x-2026-12-20-14", "quote", photo=P("reader"), pos="center 20%", label="Sunday thought", q1="You don't need to feel ready to apply.", q2="You need your documents ready.", q3="Feelings catch up later.")
add("x-2026-12-21-07", "quote", photo=P("india_student"), pos="center 35%", label="Honestly", qsize=58,
    q1="Many students skip IELTS legitimately.", q2="Read each programme's English page.",
    q3="Universities in the UK, Canada and the US often accept a degree taught in English or a medium of instruction letter. Each programme sets its own rule.")
add("x-2026-12-22-12", "quote", photo=P("grad2"), pos="center 25%", label="Can we normalise", qsize=56,
    q1="Not accepting the first offer that arrives?", q2="Ask the first school when it needs your reply.", q3="Most graduate offers give you until mid-April.")
add("x-2026-12-23-09", "cities", kicker="This time next year", h="Where will you be studying this time next year?", ask="Drop your top choice below. We'll cheer you on.",
    cities=[["Toronto", P("toronto"), "center"], ["Berlin", P("berlin"), "center 30%"], ["Seoul", P("seoul"), "center"], ["Leeds", P("leeds"), "center"], ["Doha", P("doha"), "center"]])
add("x-2026-12-24-06", "quote", photo=P("window"), pos="center 30%", label="Honestly", q1="It's okay to take Christmas Day off.",
    q2="A 6 January deadline doesn't need you on 25 December,", q3="if you've planned the week around it.")
add("x-2026-12-25-10", "quote", photo=P("students_group"), pos="center 45%", label="Christmas roll call", q1="Drop your country", q2="and the country you hope to study in.",
    q3="Let's see how far this community reaches.")
add("x-2026-12-26-13", "cities", kicker="Saturday question", h="What's the hardest part of your application so far?", hsize=70, gtop=330, gh=820, tsize=52,
    ask="Tell us below.", cities=[["The essay", P("handwriting"), "center"], ["The money", P("banking"), "center"], ["The documents", P("stamp"), "center"], ["The waiting", P("window"), "center 30%"]])
add("x-2026-12-27-11", "countdown", fsize=36, phh=900, ftop=960, photo=P("library_group"), pos="center 40%", num="2–3", nsize=330, ntop=150, unit="scholarships", usize=70, utop=450, ltop=545,
    lead="that fit you, done well, beat ten rushed applications", facts=["Can we normalise not applying to everything?"], ask="Fewer, better.")
add("x-2026-12-28-13", "countdown", fsize=36, phh=900, ftop=960, photo=P("study_night"), pos="center 30%", num="2", unit="hours", lead="this week, with no phone",
    facts=["Use them for the one application that matters most"], ask="Monday tip")
add("x-2026-12-29-06", "quote", photo=P("luggage"), pos="center 40%", label="Honestly", qsize=58,
    q1="Start your visa folder now,", q2="even before an offer.", bullets=["Passport", "Bank statements", "Transcripts and degree certificate", "English evidence"])
add("x-2026-12-30-06", "quote", photo=P("pen"), pos="center", label="Year-end task", q1="Write down your 2027 deadlines in one place,", q2="earliest first.", q3="That's your January plan done.")
add("x-2026-12-31-09", "quote", photo=P("cover"), pos="center 30%", label="2026 roll call", q1="Reply with one win from this year.", q2="Big or small.",
    q3="Offers, interviews, a finished essay, a passport renewed. Let's celebrate each other.")
add("x-2027-01-01-11", "countdown", fsize=36, phh=900, ftop=960, photo=P("grad"), pos="center 30%", num="2027", nsize=250, ntop=170, unit="goals", usize=80, utop=420, ltop=525,
    lead="Your goal in one line: country, level, field", facts=["Let's see what this community is aiming for"], ask="Happy New Year")
add("x-2027-01-02-12", "quote", photo=P("writer"), pos="center 40%", label="Weekend task", q1="Reread every essay you've drafted.", q2="Delete one sentence that doesn't say anything.", q3="Then another.")
add("x-2027-01-03-11", "countdown", fsize=36, phh=900, ftop=960, photo=P("planner"), pos="center", num="5", unit="January", usize=84, lead="is the real deadline if yours is 6 January",
    facts=["Submit a day early this week. Give yourself room for surprises"], ask="Can we normalise this?")
add("x-2027-01-04-06", "quote", photo=P("man_home"), pos="center 35%", label="Universities reopen today", q1="Heard nothing over the holidays?",
    q2="A short, polite follow-up this week is completely fine.")
add("x-2027-01-05-06", "quote", photo=P("typing"), pos="center", label="After you submit", q1="Take five minutes to save it all in one folder.", q2="You will need them again.",
    bullets=["The PDF of your application", "The confirmation email", "The application ID"])
add("x-2027-01-06-06", "quote", photo=P("sa_woman"), pos="center 35%", label="Honestly", q1="The week after a big deadline is the best time to start the next one.",
    q2="The documents are fresh, and so is the story.", qsize=56)
add("x-2027-01-07-13", "versus", kicker="Thursday question", h="Research master's or taught master's?", sub="Which are you going for, and why?", nsize=72, ctop=330, phh=520,
    left=dict(name="Research", photo=P("phd"), pos="center 30%", sub="A thesis with a supervisor", rows=[["In Canada", "An MASc is usually funded"]]),
    right=dict(name="Taught", photo=P("lecture"), pos="center 40%", sub="Course-based", rows=[["In Canada", "An MEng is usually self-funded"]]),
    both_h="Tell us below:", both="which one, and why?")
add("x-2027-01-08-06", "countdown", photo=P("man_laptop"), pos="center 35%", num="10", unit="minutes", lead="each, on a Friday afternoon", ftop=780,
    facts=["Ask a referee", "Request a transcript", "Book an English test"], ask="Small admin, done")
add("x-2027-01-09-06", "quote", photo=P("writer"), pos="center 40%", label="A test for your statement", q1="Could another applicant send it with their name on it?",
    q2="If yes, it isn't specific enough yet.", qsize=58)
add("x-2027-01-10-13", "quote", photo=P("hijab_grad"), pos="center 30%", label="Sunday question", q1="Who's applying for Türkiye Bursları this year?", q2="Raise your hand below.",
    q3="Applications run from 10 January to 20 February 2027.")
add("x-2027-01-11-13", "quote", photo=P("students_group"), pos="center 45%", label="Monday question", q1="Which country are you applying from?", q2="Let's see who's here.")
add("x-2027-01-12-09", "countdown", fsize=36, phh=900, ftop=960, photo=P("sweden"), pos="center", num="3", unit="days", lead="to Sweden's 15 January deadline. One application, up to four programmes",
    facts=["Where would you go: Stockholm, Lund, Uppsala or Gothenburg?"], ask="Tell us below")
add("x-2027-01-13-14", "quote", photo=P("walk"), pos="center 25%", label="Whatever you're applying for", q1="Keep it simple.", q2="Keep it honest. Keep going.", q3="We're rooting for you.")

json.dump(S, open("specs/rollout.json", "w"), ensure_ascii=False, indent=1)
json.dump(REUSE, open("specs/reuse.json", "w"), indent=1)
print(len(S), "designs,", len(REUSE), "reused")
