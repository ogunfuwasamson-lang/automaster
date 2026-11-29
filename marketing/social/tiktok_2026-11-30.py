# Two weeks of TikTok videos for @use_ivyward, 30 Nov - 13 Dec 2026 (Lagos time), 5 a day.
# Each: (hook, sub, [(title, body, say), ...], hook_say, cta, caption). Rendered 1080x1920 with render.mjs ("tall").
TIMES = ["07:05", "11:40", "15:20", "18:55", "21:10"]
TAGS = "#studyabroad #scholarships #internationalstudents"
CTAS = [
 ("Your university applications,|done for you.", "Ivyward's agents prepare your applications, and you sign everything. Start free at try ivyward dot com."),
 ("Apply abroad|without the chaos.", "Ivyward shortlists, drafts from your own facts, and asks for fee waivers first. Start free at try ivyward dot com."),
 ("From application|to your first day.", "Ivyward helps from the application to your first day in school. Start free at try ivyward dot com."),
]
V = [
# Mon 30 Nov
("Before you pay that application fee", "Do this first.", [
  ("Search the page for \"waiver\"", "Many programmes waive the fee for info session attendees, or if you ask early.", "Search the programme's admissions page for the word waiver. Many programmes waive the fee if you attend their info session, or if you ask early."),
  ("Ask two weeks before the deadline", "Then wait for the answer before you pay.", "Ask at least two weeks before the deadline, and wait for the answer before you pay. Fees are rarely refunded.")],
 "Before you pay that application fee, do this first.", 0, "Ask first, pay later. Fee waivers are more common than you think."),
("UK student visa money just went up", "From 30 November 2026.", [
  ("£1,570 a month in London", "£1,203 a month elsewhere, for up to nine months.", "For new applications, you now show one thousand five hundred and seventy pounds a month in London, or one thousand two hundred and three pounds elsewhere, for up to nine months."),
  ("Held for 28 days in a row", "Plus any unpaid first-year tuition. Source: GOV.UK.", "Plus any unpaid tuition, and the money has to sit in your account for twenty eight days in a row.")],
 "Applying for a U K student visa? The money you have to show just went up.", 1, "UK Student visa living costs rose on 30 November 2026. Plan your bank statement with the new figures."),
("8 days left for this scholarship", "Commonwealth Shared Scholarships, UK.", [
  ("Closes 8 December, 16:00 GMT", "That's 5pm in Lagos.", "The Commonwealth Shared Scholarships close on Tuesday the eighth of December, at four p m G M T. That's five p m in Lagos."),
  ("Tuition, flights and £1,712 a month", "For a one-year master's. £2,000 a month in London.", "They pay full tuition, a return flight, and one thousand seven hundred and twelve pounds a month for a one year master's in the U K.")],
 "Eight days left for this U K scholarship.", 2, "Commonwealth Shared Scholarships close 16:00 GMT, Tue 8 Dec 2026. Source: cscuk.fcdo.gov.uk"),
("Your SOP doesn't need big English", "It needs proof.", [
  ("Three things, with evidence", "What you'll study. What you've done. Why this programme.", "It answers three things with evidence. What you want to study, what you've already done, and why this programme."),
  ("Real experiences beat adjectives", "Two or three specific stories.", "Two or three specific experiences will beat ten big adjectives every time.")],
 "Your statement of purpose doesn't need big English. It needs proof.", 0, "Statement of purpose tip: evidence beats adjectives."),
("Skip IELTS? Maybe.", "If your degree was taught in English.", [
  ("Ask for an MOI letter", "Medium of instruction, from your registry.", "Many universities accept a medium of instruction letter instead of eye-elts. Ask your registry for it, on letterhead, signed and stamped."),
  ("Request it now", "Some registries take weeks.", "Request it now, not when the application asks for it. Some registries take weeks.")],
 "Want to skip eye-elts? If your degree was taught in English, you might.", 1, "MOI letter: many schools accept it instead of IELTS. Check each programme's English page."),
# Tue 1 Dec
("How many schools should you apply to?", "Here's the shape that works.", [
  ("8 to 12 programmes", "2-3 reaches, 4-6 targets, 2-3 safer options.", "Eight to twelve programmes. Two or three reaches, four to six targets, and two or three safer options you would actually attend."),
  ("Not by ranking alone", "Fit, cost after funding, visa rules, real chances.", "And don't choose by ranking alone. Look at fit, cost after funding, visa rules, and your real chances.")],
 "How many schools should you apply to? Here's the shape that works.", 2, "A good shortlist is boring on purpose."),
("Waiting for admission results?", "Use the time.", [
  ("Ask about funding", "Assistantships, scholarships, waivers.", "Ask the programmes about funding, assistantships and scholarships while you wait."),
  ("Get visa documents ready", "Passport, transcripts, proof of funds.", "And start gathering your visa documents. Passport, transcripts, proof of funds. Waiting time is working time.")],
 "Waiting for admission results? Don't just wait.", 0, "Waiting time is working time."),
("Nigerian graduates, read this", "About your transcript.", [
  ("Request it early", "Official transcripts can take several weeks.", "Request your official transcript early. It can take several weeks from some universities."),
  ("Unofficial copy to apply", "Most schools want the sealed one after admission.", "Most schools abroad accept an unofficial copy to apply, and ask for the sealed official one only after admission.")],
 "Nigerian graduates, read this before you apply abroad.", 1, "Transcripts: start early, apply with an unofficial copy where allowed. #nigerianstudents"),
("\"Fully funded\" doesn't mean what you think", "Read the fine print.", [
  ("Fully funded", "Tuition plus a living allowance, often travel.", "Fully funded usually means tuition plus a living allowance, and often travel."),
  ("Tuition scholarship", "Tuition only. You still pay to live.", "A tuition scholarship means tuition only. You still pay for rent, food and everything else.")],
 "Fully funded doesn't always mean what you think.", 2, "Know the difference before you accept or decline."),
("Master's in Germany with no tuition?", "Mostly, yes.", [
  ("Public universities", "No tuition for most master's. Just a semester contribution.", "Most public universities in Germany charge no tuition for master's degrees, just a semester contribution of a few hundred euros."),
  ("Two exceptions", "Baden-Württemberg and some programmes charge non-EU students.", "But Baden-Württemberg and some programmes do charge non-E U students. So check the exact programme.")],
 "A master's in Germany with no tuition? Mostly, yes.", 0, "Germany: low or no tuition, but check the state and programme."),
# Wed 2 Dec
("A scholarship open to every nationality", "Erasmus Mundus.", [
  ("€1,400 a month", "Plus tuition, insurance and travel help.", "Erasmus Mundus covers tuition and insurance, helps with travel, and pays one thousand four hundred euros a month."),
  ("No central application", "Apply to each programme, up to three a year.", "There's no central form. You apply to each programme directly, up to three a year, mostly between October and February.")],
 "Here's a scholarship open to every nationality.", 1, "Erasmus Mundus: two or three programmes, each with its own deadline."),
("Is this scholarship a scam?", "Four quick checks.", [
  ("Did they ask for a fee?", "Real scholarships don't charge to apply or to pay you.", "Did they ask for a processing fee? Real scholarships don't charge you to apply or to receive the money."),
  ("Unasked, rushed, free email?", "Check the official site and contact them from it.", "Did it arrive unasked, from a free email address, rushing you? Check the official site, and contact the institution from there.")],
 "Is this scholarship a scam? Four quick checks.", 2, "Share this with someone applying this season."),
("Canada without IELTS?", "Often, yes.", [
  ("Degree taught in English", "Many universities waive the English test.", "Many Canadian universities waive the English test if your previous degree was taught in English."),
  ("Other tests accepted", "TOEFL, Duolingo, PTE or CAEL at many schools.", "Many also accept TOEFL, Duolingo, P T E or CAEL. Check each programme's English page.")],
 "Canada without eye-elts? Often, yes.", 0, "Rules differ by university and department. Read the English page."),
("One-year or two-year master's?", "It's not just about time.", [
  ("One year", "Costs less. Back to work sooner.", "A one year master's costs less and gets you back to work sooner."),
  ("Two years", "Internship summer, more depth, often more funding.", "Two years gives you an internship summer, more depth, and often more funding. It can change your work visa after, too.")],
 "One year or two year master's? It's not just about time.", 1, "Length can affect your post-study work visa."),
("Done beats perfect", "Especially in December.", [
  ("Submit", "The people who get in are often the ones who submitted.", "The people who get in are not always the most brilliant. Often, they're the ones who submitted."),
  ("Then follow up", "And ask for funding.", "Then they followed up, and asked for funding, while everyone else was still perfecting the essay.")],
 "Done beats perfect, especially in December.", 2, "Pick the earliest deadline and finish it this week."),
# Thu 3 Dec
("Get paid to do your master's?", "It's called an assistantship.", [
  ("10 to 20 hours a week", "Teaching, research or admin work.", "A graduate assistantship is a part time university job, usually ten to twenty hours a week."),
  ("Tuition waiver plus stipend", "International students on an F-1 can hold them.", "It comes with a tuition waiver and a monthly stipend, and international students can hold them. Ask the department.")],
 "Want to get paid while you do your master's? It's called an assistantship.", 0, "Many assistantships are never widely advertised. Ask."),
("MBA applicants: timing matters", "Earlier rounds, more money.", [
  ("Two or three rounds", "September to October, January, spring.", "Most M B A programmes admit in two or three rounds. September to October, January, and spring."),
  ("Early rounds", "More places and more scholarship money.", "The earlier rounds usually have more places and more scholarship money. So apply early.")],
 "M B A applicants, timing matters more than you think.", 1, "Strong early application = one of the best funding strategies."),
("Conditional offer? Read this", "Before you relax.", [
  ("You're in, once…", "You meet the listed conditions.", "A conditional offer means you're in once you meet the conditions. Like your final result, or an English score."),
  ("UK CAS needs unconditional", "Meet conditions early.", "For the U K, your C A S only comes once the offer is unconditional. So meet those conditions early.")],
 "Got a conditional offer? Read this before you relax.", 2, "Conditional vs unconditional, explained."),
("Your CV is listing duties", "List results instead.", [
  ("Not this", "\"Responsible for social media.\"", "Not this. Responsible for social media."),
  ("This", "\"Grew our page from 2,000 to 9,000 followers in a year.\"", "This. Grew our page from two thousand to nine thousand followers in a year. Use numbers wherever you have them.")],
 "Your C V is listing duties. List results instead.", 0, "Admissions CVs: education first, then results."),
("Too old to study abroad?", "Most big scholarships say no age limit.", [
  ("No age limit", "Chevening, Commonwealth Master's, Erasmus Mundus, Gates Cambridge.", "Chevening, Commonwealth Master's, Erasmus Mundus and Gates Cambridge have no age limit."),
  ("Some do", "MEXT, Global Korea, Türkiye Bursları. Check first.", "A few do, like MEXT, Global Korea and Turkiye Burslari. Check before you spend weeks on one.")],
 "Think you're too old to study abroad? Most big scholarships have no age limit.", 1, "Applying at 30, 35, 40 is normal."),
# Fri 4 Dec
("China's full scholarship is open", "Chinese Government Scholarship 2027-28.", [
  ("Apply on Campus China", "Through the embassy or a university.", "Applications are open on Campus China, through the embassy in your country, or directly through a designated university."),
  ("Full scholarship, no flights", "Tuition, housing, stipend, insurance.", "It covers tuition, housing, a monthly stipend and insurance, but not international travel. Each embassy sets its own deadline.")],
 "China's full government scholarship for twenty twenty seven is open.", 2, "Check your embassy's own deadline. Source: campuschina.org"),
("Make this folder this weekend", "Thank yourself later.", [
  ("Five documents", "Passport, transcripts, certificate, CV, English proof.", "Passport, transcripts, degree certificate, C V, and your English test or M O I letter."),
  ("Name files clearly", "No more 1am scanning.", "Scan them now and name the files clearly. No more scanning at one a m before a deadline.")],
 "Make this one folder this weekend.", 0, "Future you says thank you."),
("Funded PhD: US vs UK", "Different systems.", [
  ("US and Canada", "Most PhD admits come fully funded.", "In the U S and Canada, most P H D admissions come with full funding, through assistantships and fellowships."),
  ("UK and Europe", "Funding is tied to a project. Apply for the position.", "In the U K and Europe, funding is usually tied to a specific project, so you apply for the funded position itself.")],
 "Funded P H D in the U S versus the U K. Different systems.", 1, "Either way: contact faculty before you apply."),
("Stop writing \"world-class university\"", "Everyone writes it.", [
  ("Be specific", "A course, a lab, a professor's project.", "Name a course, a lab, a professor's project, or a placement."),
  ("Show you read their page", "That's the whole point of the paragraph.", "Show them you actually read their page. That's the whole point of the why this programme paragraph.")],
 "Stop writing world class university in your statement.", 2, "The why-this-programme paragraph, fixed."),
("Your visa interview, in 2 minutes", "Practise this.", [
  ("Four answers", "What, where, how it's paid for, what's next.", "Be ready to explain four things. What you'll study, where, how it's paid for, and what you'll do after."),
  ("Say it out loud", "Clear beats long.", "Practise saying it out loud in two minutes. Clear beats long.")],
 "Your visa interview, in two minutes.", 0, "Clear, honest, short."),
# Sat 5 Dec
("Cheap places to study abroad", "Beyond Germany.", [
  ("Low public tuition", "France, Italy, Hungary, Poland, Taiwan.", "France, Italy, Hungary, Poland and Taiwan have relatively low public tuition."),
  ("Close to free", "Scholarships in Hungary, Türkiye, China, Korea, Japan.", "And government scholarships in Hungary, Turkiye, China, Korea and Japan can make study close to free.")],
 "Cheap places to study abroad, beyond Germany.", 1, "Check language, living costs and work rights too."),
("Myth: only first-class students win scholarships", "Not true.", [
  ("Panels score fit", "Leadership, development impact, academic fit.", "Panels score how well you fit the award. Leadership for Chevening, development impact for Commonwealth, academic fit for Erasmus Mundus."),
  ("Write to the purpose", "Specific situations and results.", "So write to the award's purpose, with specific situations and real results.")],
 "Myth: only first class students win scholarships.", 2, "Grades matter. Fit decides a lot."),
("Ireland in 20 seconds", "One-year master's.", [
  ("Apply directly", "Often rolling admission.", "You apply directly to each Irish university, often on a rolling basis, mostly for one year master's."),
  ("Work after", "Stamp 1G: 12 months, renewable for 12.", "For the visa, show ten thousand euros for first year living costs. After a master's, you can stay to work for twelve months, renewable for twelve more.")],
 "Ireland, in twenty seconds.", 0, "Source: Irish Immigration Service."),
("\"Rolling admission\" explained", "Why March deadlines mean apply now.", [
  ("First come, first reviewed", "They fill places as they go.", "Rolling admission means they review applications as they arrive, and fill places as they go."),
  ("Earlier is better", "Don't wait for the deadline.", "So a March deadline doesn't mean apply in March. Earlier is better.")],
 "Rolling admission, explained.", 1, "Especially for UK master's."),
("Check the time zone", "11:59pm where?", [
  ("Deadlines use local time", "The school's, not yours.", "Most deadlines are in the school's local time, not yours."),
  ("California 11:59pm", "Is the next morning in Lagos.", "Eleven fifty nine p m in California is the next morning in Lagos. Submit a day early anyway.")],
 "Your deadline is eleven fifty nine p m. But where?", 2, "Submit a day early. Always."),
# Sun 6 Dec
("One page that saves your December", "Do it tonight.", [
  ("Top 5 deadlines", "Programme, date, time zone.", "Write your top five deadlines on one page. Programme, date, and time zone."),
  ("What's missing", "Then stick it where you'll see it.", "Add what's still missing for each, and stick it where you'll see it every day.")],
 "One page that will save your December.", 0, "Sunday reset."),
("Where can you work after studying?", "Quick comparison.", [
  ("UK", "2 years if you apply by 31 Dec 2026. 18 months after.", "U K. Two years if you apply by the thirty first of December twenty twenty six, then eighteen months."),
  ("Canada, US, Germany", "Up to 3 years. 12 months OPT. 18 months.", "Canada, up to three years after a master's. U S, twelve months of O P T, plus more after STEM. Germany, up to eighteen months to find a job.")],
 "Where can you work after you study abroad?", 1, "Compare work rights before rankings. Sources: government sites."),
("Australia: what the visa asks for", "Subclass 500.", [
  ("Two intakes", "February and July.", "Australia has two main intakes, February and July."),
  ("AUD 29,710 a year", "For living costs, plus tuition and travel.", "For the student visa, you show twenty nine thousand, seven hundred and ten Australian dollars a year for living costs, plus tuition and travel.")],
 "Thinking about Australia? Here's what the visa asks for.", 2, "Source: Department of Home Affairs."),
("Application form won't submit?", "It's usually one of these.", [
  ("Hidden required field", "On another page or section.", "Usually, it's a required field on another page, or a date in the wrong format."),
  ("Files and accounts", "PDF too big, or a locked account.", "Or a file that's too big or not a P D F, or a locked account. Check the checklist page first.")],
 "Application form won't submit? It's usually one of these.", 0, "Don't leave submission to the final hour."),
("Mastercard Foundation Scholars", "No single application.", [
  ("Through partner universities", "In Africa, Europe and North America.", "You apply through a partner university's own Scholars Program, usually alongside admission."),
  ("Check each partner", "Many close between November and March.", "Many partners close between November and March. Check each one's page.")],
 "Mastercard Foundation Scholars. There's no single application.", 1, "For young Africans with financial need. Source: mastercardfdn.org"),
# Mon 7 Dec
("Deadline tomorrow", "Commonwealth Shared Scholarships.", [
  ("Tuesday 8 December", "16:00 GMT. 5pm Lagos, 7pm Nairobi.", "The Commonwealth Shared Scholarships close tomorrow at four p m G M T. Five p m in Lagos, seven p m in Nairobi."),
  ("Don't wait for the last hour", "Forms slow down on deadline day.", "Don't leave it to the last hour. Forms slow down on deadline day.")],
 "Deadline tomorrow. Commonwealth Shared Scholarships.", 2, "16:00 GMT, Tue 8 Dec 2026."),
("How to remind a referee", "Without being awkward.", [
  ("One week before", "Short and kind.", "Send a short reminder a week before each deadline."),
  ("Copy this", "\"Just a gentle reminder that the deadline is next Monday. Thank you again.\"", "Just a gentle reminder that the deadline is next Monday. Thank you again. That's it. That's project management, not disrespect.")],
 "How to remind a referee without being awkward.", 0, "Referees are busy. Help them."),
("After a US admission", "The F-1 steps.", [
  ("I-20, then fees", "SEVIS $350, visa fee $185.", "The school issues your I twenty. Then you pay the SEVIS fee, three hundred and fifty dollars, and the visa fee, one hundred and eighty five."),
  ("Then the interview", "Some posts add a $250 integrity fee.", "Then you attend the interview. Some posts also charge a two hundred and fifty dollar visa integrity fee.")],
 "Admitted to a U S school? Here are the F one steps.", 1, "Check the current visa rules for your nationality first."),
("Small scholarship on your offer?", "You can ask for more.", [
  ("Give a reason", "A better offer, new achievements, changed finances.", "Many universities will reconsider if you ask politely with a reason. A better offer, new achievements, or a change in your finances."),
  ("Never invent an offer", "Schools check.", "Attach evidence, say what amount would let you enrol, and never invent a competing offer.")],
 "Small scholarship on your offer? You can ask for more.", 2, "Polite, specific, with evidence."),
("Before you pay a deposit", "Be sure.", [
  ("Deposits hold your place", "In the UK, often before your CAS.", "Some universities ask for a deposit to hold your place. In the U K, it often comes before your C A S."),
  ("Decide first", "Is this the school?", "So before you pay, make sure that's the school you're choosing.")],
 "Before you pay that deposit, read this.", 0, "Deposits are often non-refundable. Check the terms."),
# Tue 8 Dec
("Deadline day", "Submit this morning.", [
  ("Commonwealth Shared", "Closes 16:00 GMT today.", "The Commonwealth Shared Scholarships close at four p m G M T today."),
  ("Gates Cambridge too", "For courses with an 8 December deadline.", "And Gates Cambridge, for courses with an eighth of December deadline. Submit this morning, not at three fifty five.")],
 "It's deadline day.", 1, "Good luck to everyone submitting today."),
("Missed a deadline?", "It's not the end.", [
  ("Most run every year", "Chevening opens again in early August.", "Most big scholarships run every year. Chevening's next round usually opens in early August."),
  ("Use the months", "Build a stronger application.", "Use the months in between to build a stronger application.")],
 "Missed a scholarship deadline? It's not the end.", 2, "Next round, stronger."),
("Chevening applicants: what's next", "2027-28 timeline.", [
  ("Feb to June", "Shortlist mid-Feb, interviews Mar-Apr, results mid-June.", "Shortlisted applicants hear in mid February. Interviews run in March and April. Results come from mid June."),
  ("Keep applying to UK courses", "Unconditional offer needed by 8 July 2027.", "You need an unconditional U K offer by the eighth of July, so keep applying to your courses while you wait.")],
 "Chevening applicants, here's what happens next.", 0, "Source: chevening.org"),
("From admit to arrival", "The steps, in order.", [
  ("Admit, deposit, CAS or I-20", "Then the visa.", "Admission. Deposit. Your C A S or I twenty. Then the visa."),
  ("Housing, flight, arrival", "Write it down.", "Then housing, the flight, and arrival. Write the steps down. Fear shrinks when it has a checklist.")],
 "From admission to arrival, the steps in order.", 1, "Fear shrinks when it has a checklist."),
("UK student visa costs", "Plan for these.", [
  ("Visa fee £558", "From outside the UK.", "From outside the U K, the student visa fee is five hundred and fifty eight pounds."),
  ("Health surcharge £776 a year", "For each year of your visa.", "Plus the immigration health surcharge, seven hundred and seventy six pounds for each year of your visa.")],
 "Planning a U K student visa? Budget for these.", 2, "Source: GOV.UK."),
# Wed 9 Dec
("January deadlines are closer than you think", "Start now.", [
  ("Stipendium Hungaricum", "Usually closes mid-January.", "Stipendium Hungaricum usually closes in mid January."),
  ("Sweden's main round", "Also mid-January.", "Sweden's main round for autumn closes in mid January too. December is your working month.")],
 "January scholarship deadlines are closer than you think.", 0, "Hungary and Sweden, mid-January."),
("Türkiye Bursları", "One of the most underrated scholarships.", [
  ("Open to all nationalities", "Within age limits.", "Turkiye Burslari is open to all nationalities, within age limits."),
  ("Bachelor's to PhD", "Usually closes January to February.", "It funds bachelor's, master's and P H D study, and usually closes between January and February.")],
 "One of the most underrated scholarships out there.", 1, "Under 30 for master's, under 35 for PhD."),
("Global Korea Scholarship", "Graduate round opens in February.", [
  ("What it covers", "Tuition, flights, allowance, a year of Korean.", "It covers tuition, airfare, a monthly allowance, and a year of Korean language training."),
  ("Who can apply", "Graduate applicants under 40.", "Graduate applicants must be under forty, with strong grades. Get your documents ready in December.")],
 "The Global Korea Scholarship graduate round opens in February.", 2, "Embassy track or university track."),
("Japan on scholarship?", "The professor matters.", [
  ("MEXT", "Through the embassy or a Japanese university.", "The main fully funded route is MEXT, through the Japanese embassy or a Japanese university."),
  ("Find a supervisor", "Their agreement is often decisive.", "For research applicants, a professor's agreement to supervise you is often the decisive step. Write to them early.")],
 "Studying in Japan on a scholarship? The professor matters.", 0, "Embassy round usually April to May."),
("Check your passport tonight", "Seriously.", [
  ("Validity matters", "Many visas need it valid well beyond arrival.", "Many visas need your passport valid well beyond your arrival date."),
  ("Renewal takes time", "Start now if it's close.", "Renewing can take a while, so check the expiry date tonight.")],
 "Check your passport tonight. Seriously.", 1, "Small check, big headache avoided."),
# Thu 10 Dec
("Read your statement out loud", "Here's why.", [
  ("Out of breath?", "The sentence is too long.", "If a sentence leaves you out of breath, it's too long."),
  ("Sounds like a brochure?", "Rewrite it in your voice.", "If it sounds like a brochure, rewrite it in your own voice.")],
 "Read your statement out loud. Here's why.", 2, "Clear beats impressive."),
("Can you use AI on your application?", "It depends on the school.", [
  ("Usually fine", "Organising, research, checking your work.", "Using AI to organise, research and check your work is usually fine."),
  ("Not fine", "Submitting AI writing as your own.", "Submitting AI written text as your own is treated as misrepresentation by many schools. Check each policy.")],
 "Can you use A I on your university application?", 0, "Keep every fact true and the words yours."),
("Don't start with \"I am passionate\"", "Try this instead.", [
  ("Start with something you did", "A project, a problem you solved.", "Start with something you did. A project, or a problem you solved."),
  ("Or the moment", "When you chose this field.", "Or the moment you chose this field. Show it, don't announce it.")],
 "Don't start your statement with I am passionate.", 1, "Show it, don't announce it."),
("Ask your agent this question", "Before you trust their list.", [
  ("\"Do you get paid by this school?\"", "Many agents earn commission.", "Ask: do you get paid by this school? Many study abroad agents earn commission from partner universities."),
  ("A good adviser won't mind", "It's a fair question.", "That can steer your list. A good adviser won't mind the question.")],
 "Ask your study abroad agent this one question.", 2, "Ivyward takes no university commissions."),
("\"Guaranteed admission\"?", "Red flag.", [
  ("Nobody can guarantee it", "Except the university.", "Nobody can guarantee an admission except the university itself."),
  ("Universities don't broadcast", "On WhatsApp.", "And universities don't send admission offers through WhatsApp broadcasts.")],
 "Guaranteed admission? That's a red flag.", 0, "Check everything on official sites."),
# Fri 11 Dec
("You got an offer. Is it funded?", "Ask now.", [
  ("Offers are a starting point", "Ask about scholarships and assistantships.", "If your offer isn't funded, now's the time to ask about scholarships and assistantships."),
  ("Reconsideration", "Polite, specific, with evidence.", "Many schools reconsider funding when you ask politely, with a reason and evidence.")],
 "You got an offer. Congratulations. Is it funded?", 1, "Getting in is step one. Funding is step two."),
("Your first month abroad", "Make a list now.", [
  ("Not just the visa", "Housing, phone line, bank account.", "Moving abroad isn't just a visa. It's housing, a phone line, and a bank account."),
  ("And the small things", "Winter clothes, groceries, transport.", "And winter clothes, a new grocery store, and getting around. Make the list early.")],
 "Make your first month abroad list now.", 2, "Arrival feels less like a shock."),
("Don't book that flight yet", "Here's why.", [
  ("Visa first", "Then the ticket.", "Book your flight after your visa is issued, not before."),
  ("Unless it's refundable", "Visa timelines move.", "Unless the ticket is refundable. Visa timelines can move.")],
 "Don't book that flight yet.", 0, "Visa first, then flights."),
("Homesick abroad?", "It's normal.", [
  ("Find your people", "Societies, your country's association.", "Find your people early. Student societies, your country's association, classmates."),
  ("Ask the international office", "That's their job.", "And ask the international office anything. Housing, arrival, orientation. That's their job.")],
 "Homesick abroad? It's normal.", 1, "You don't have to do the new city alone."),
("Two offers? Compare this", "Before your heart decides.", [
  ("Full cost of attendance", "From both schools.", "Ask both schools for their full cost of attendance."),
  ("Funding in writing", "Then compare side by side.", "Get your funding in writing, then compare the numbers side by side before your heart decides.")],
 "Two offers? Compare this before your heart decides.", 2, "Numbers first."),
# Sat 12 Dec
("Full aid for international undergrads", "It exists.", [
  ("Need-blind and full need", "Harvard, Yale, Princeton, MIT, Dartmouth, Amherst, Notre Dame.", "As of twenty twenty six, Harvard, Yale, Princeton, M I T, Dartmouth, Amherst and Notre Dame are need blind for international undergrads and meet full need."),
  ("Do the research", "Before you rule it out.", "It's rare, but it exists. Do the research before you rule it out.")],
 "Full financial aid for international undergrads? It exists.", 0, "US Regular Decision deadlines: Dec to mid-Jan."),
("Myth: you need an agent", "You don't.", [
  ("Apply directly", "On each university's own website.", "Universities accept direct applications on their own websites."),
  ("Agents can help", "But plenty of people do it themselves.", "Agents can help, but plenty of people do it themselves.")],
 "Myth: you need an agent to apply abroad.", 1, "Direct applications are normal."),
("Got a rejection?", "Read this.", [
  ("It's information", "Not a verdict on you.", "A rejection is information, not a verdict on you."),
  ("Limited places", "Keep the others moving.", "Programmes have limited places. Keep your other applications moving.")],
 "Got a rejection? Read this.", 2, "Keep going."),
("Universities with no application fee", "Yes, they exist.", [
  ("A few we checked", "Tasmania, Buckingham (most PG), Imperial (MRes, PhD).", "A few we checked on official pages: the University of Tasmania, Buckingham for most postgraduate courses, and Imperial for research degrees."),
  ("Search for \"waiver\"", "Free application windows exist too.", "Some schools also run free application windows. Search the admissions page for waiver or fee.")],
 "Universities with no application fee? Yes, they exist.", 0, "Checked on official pages, 21 Nov 2026."),
("The one-more-test trap", "Stop retaking.", [
  ("Meet the requirement", "Then move on.", "If your programme asks for six point five, you don't need to keep retaking to get seven point five."),
  ("Spend it on applications", "Time and money.", "Spend that time and money on applications instead.")],
 "The one more test trap. Stop retaking.", 1, "Meet the requirement, then move on."),
# Sun 13 Dec
("January is busy", "Write these down.", [
  ("Hungary and Sweden", "Mid-January.", "Stipendium Hungaricum and Sweden's main round, mid January."),
  ("Gates Cambridge and US master's", "6 January for some courses.", "Gates Cambridge for some courses on the sixth of January, and many U S master's deadlines. Which ones are yours?")],
 "January is busy. Write these deadlines down today.", 2, "Sunday planning."),
("Germany's blocked account", "Don't forget it.", [
  ("€11,904 a year", "That's €992 a month.", "For the German student visa, you usually need a blocked account with eleven thousand nine hundred and four euros for the year."),
  ("Plan it with tuition", "Not at the visa appointment.", "That's nine hundred and ninety two euros a month. Plan for it as early as you plan for tuition.")],
 "Applying to Germany? Don't forget the blocked account.", 0, "Source: German Federal Foreign Office."),
("uni-assist takes time", "Start early.", [
  ("Foreign degree checks", "For many German universities.", "Many German universities have foreign degrees checked through uni assist."),
  ("Before the uni deadline", "That step can take weeks.", "That step can take weeks, so start well before the university's own deadline.")],
 "Applying to Germany? Uni assist takes time.", 1, "Start before the university deadline."),
("Do you need an APS certificate?", "Check now.", [
  ("Some countries", "Such as India, China or Vietnam.", "If you studied in certain countries, like India, China or Vietnam, German universities may ask for an A P S certificate."),
  ("Check early", "Before your timeline gets tight.", "Check if yours is on the list before your timeline gets tight.")],
 "Do you need an A P S certificate for Germany? Check now.", 2, "Check the official APS list for your country."),
("Keep it simple", "Keep going.", [
  ("Simple and honest", "That's what works.", "Whatever you're applying for, keep it simple and keep it honest."),
  ("One step at a time", "One email, one form, one day.", "One email, one form, one day at a time. Keep going.")],
 "If December has been a lot, this is for you.", 0, "We're rooting for you."),
]
