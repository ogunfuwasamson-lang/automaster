// the shapes the move's rows hold (0041_after_admission), shared by the server, the agents and the pages. no logic.

// what the agents found on the school's own pages about an offer (applications.offer_facts)
export type OfferFacts = {
  start_date?: string; // YYYY-MM-DD
  orientation_date?: string;
  tuition_usd_year?: number;
  living_usd_year?: number; // the school's own estimate for international students
  deposit_usd?: number;
  deposit_due?: string;
  accept_by?: string;
  housing_deadline?: string;
  housing_url?: string;
  pickup?: "offered" | "none" | "unknown";
  pickup_note?: string;
  pickup_url?: string;
  visa_doc?: string;
  jobs_url?: string;
  intl_office_url?: string;
  sources?: string[];
  checked_at?: string;
};

export type VisaFacts = {
  where: string; // where this applicant applies or is interviewed
  book_url: string;
  wait: string; // published wait for an appointment, as the page words it
  processing: string;
  fees: { what: string; amount: string; url: string }[];
  documents: string[];
  notes: string[];
  sources: string[];
  checked_at: string;
};

export type SponsorIdea = { organization: string; who: string; why: string; programme_url: string };

export type Doc = { md: string; at: string };

// move_plans.facts
export type MoveFacts = {
  visa?: VisaFacts;
  pack?: Doc;
  guide?: Doc;
  career?: Doc;
  sponsor_ideas?: SponsorIdea[];
  refusal?: { reasons: string[]; fix: string[]; reapply: string; deferral: boolean; at: string };
  visa_answers?: Doc; // the visa form's questions, answered from the profile (the applicant types them in)
  visa_statement?: Doc; // a study plan or statement of purpose where the visa asks for one
  sponsor_letter?: Doc; // a letter template for a sponsor to sign, for proof of funds
  airports_guess?: { home: string | null; dest: string | null };
};

export type MoveSettings = {
  application_id: string;
  city: string | null;
  country: string | null;
  start_date: string | null;
  orientation_date: string | null;
  arrive_by: string | null;
  home_airport: string | null;
  dest_airport: string | null;
  booking_mode: "links" | "pay_link" | null;
  facts: MoveFacts;
};

export type TripOption = {
  id: string;
  kind: "flight" | "stay" | "rental" | "car";
  source: string;
  title: string;
  detail: string | null;
  price: number | null;
  currency: string | null;
  starts_at: string | null;
  ends_at: string | null;
  url: string | null;
  offer_ref: string | null;
  // what the fare says about itself: the stops between, how long, bags, and what changing or cancelling costs
  raw?: FareBits | null;
  chosen_at: string | null;
  created_at: string;
};
export type FareBits = { via?: { city: string; code: string; arrive_at: string; depart_at: string }[]; takes?: string | null; bags?: string | null; change?: number | null; cancel?: number | null };

export type TripBooking = { id: string; provider: string; status: string; pay_url: string | null; price: number | null; currency: string | null; note: string | null; created_at: string };

export type SponsorRow = {
  id: string;
  name: string;
  email: string;
  relationship: "manager" | "employer" | "former_boss" | "mentor" | "other";
  organization: string | null;
  role: string | null;
  ask: string | null;
  status: string;
  message_id: string | null;
  reply_summary: string | null;
  pledge_usd: number | null;
  pledge_note: string | null;
  last_contacted_at: string | null;
};

export type CityPick = { id: string; kind: "event" | "place" | "community" | "career"; title: string; starts_at: string | null; venue: string | null; url: string | null; price_note: string | null; tags: string[] };
