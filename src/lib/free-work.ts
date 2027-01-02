// what the worker may still do while the AI is stopped: work with no model in it. everything else in the general queue
// waits (lib/jobs drain). 256 pieces of advice on where to apply stood still for two weeks behind work that needed the AI
// (31 dec 2026). a task is added here only when nothing it calls asks a model; tests/free-work.test.ts checks that each has
// a handler. the mail queue has its own rule (lib/mail-batch)
export const FREE_WORK = ["advisor.destinations", "advisor.us_visa", "closer.reference_requests", "funding.awards", "funding.sweep", "library.read_page", "runner.find_form", "system.remind"] as const;
