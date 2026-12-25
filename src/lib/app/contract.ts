import type { agentsView, homeView, journeyView } from "./home";
import type { applicationView, applicationsView, essayView, packetView, planView, recordView } from "./applications";
import type { programmeView, scholarshipView, shortlistView } from "./explore";
import type { draftView, messagesView, threadView, updatesView } from "./inbox";
import type { moveView } from "./move";
import type { configView, firstMatchesView, onboardingView, startSession, widgetView } from "./start";
import type { chapterView, creditsView, cvsView, documentView, documentsView, loginsView, practiceView, profileView, reportView, reportsView, settingsView } from "./you";

export type { Ask } from "@/lib/app/home";
export type { Decision, Outcome } from "@/lib/app/decide";
export type { AgentLine } from "@/lib/app/agent-lines";
export type { AnswerGroup } from "@/lib/app/answers";
export type { Match } from "@/lib/app/explore";
export type { PlanStep } from "@/lib/app-plan";
export type { DetailKind } from "@/lib/portal-fields";
export type { Detail } from "@/lib/app/you";
export type { DocState } from "@/lib/doc-data";
export type { HistoryItem } from "@/lib/wallet";
export type { GrantMode } from "@/lib/policy";
export type { Owner } from "@/lib/move-plan";
export type { TaskState } from "@/lib/move-plan";
export type { Track } from "@/lib/move-plan";

// what each answer under /api/app/v1 looks like, by the name the apps know it by. scripts/app-models.mjs turns these
// into the iPhone app's own types, so the two can't drift apart: change a view, run the script, and the app won't
// build until it handles the change
type Of<F extends (...a: never[]) => unknown> = NonNullable<Awaited<ReturnType<F>>>;

// the pieces that turn up in more than one answer
type Moving = Extract<Move, { travel: unknown }>;
export type MoveStep = Moving["plan"]["next"][number];
export type TripPick = Moving["travel"]["flights"][number];
export type CityEvent = Moving["city"]["events"][number];
export type Due = Home["deadlines"][number];
export type Award = Shortlist["awards"][number];
export type DocRow = Packet["documents"][number];
export type DocKind = Documents["kinds"][number];
export type Region = Profile["regions"][number];
export type Letter = Talk["messages"][number];
export type ChapterCard = Profile["chapters"][number];

export type Home = Of<typeof homeView>;
export type Agents = Of<typeof agentsView>;
export type Journey = Of<typeof journeyView>;
export type Updates = Of<typeof updatesView>;
export type Applications = Of<typeof applicationsView>;
export type Application = Of<typeof applicationView>;
export type Packet = Of<typeof packetView>;
export type Plan = Of<typeof planView>;
export type Receipt = Of<typeof recordView>;
export type Essay = Of<typeof essayView>;
export type Shortlist = Of<typeof shortlistView>;
export type Programme = Of<typeof programmeView>;
export type Scholarship = Of<typeof scholarshipView>;
export type Messages = Of<typeof messagesView>;
export type Talk = Of<typeof threadView>;
export type Draft = Of<typeof draftView>;
export type Documents = Of<typeof documentsView>;
export type Document = Of<typeof documentView>;
export type Profile = Of<typeof profileView>;
export type Chapter = Of<typeof chapterView>;
export type Credits = Of<typeof creditsView>;
export type Cvs = Of<typeof cvsView>;
export type Settings = Of<typeof settingsView>;
export type Logins = Of<typeof loginsView>;
export type Reports = Of<typeof reportsView>;
export type Report = Of<typeof reportView>;
export type Practice = Of<typeof practiceView>;
export type Move = Of<typeof moveView>;
export type Onboarding = Of<typeof onboardingView>;
export type FirstMatches = Of<typeof firstMatchesView>;
export type Widget = Of<typeof widgetView>;
export type Config = Of<typeof configView>;
export type Session = Of<typeof startSession>;
