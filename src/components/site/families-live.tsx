"use client";
import { useRef, useState } from "react";
import { Chips } from "@/components/site/home-live";

type Who = "child" | "friend" | "student";
type Degree = "a master’s" | "a PhD" | "a bachelor’s";

const NOTE: Record<Who, (d: Degree) => string> = {
  child: (d) => `I found something that could help with ${d} abroad. It’s called Ivyward. It finds the schools and scholarships, prepares the applications from your CV, and you sign before anything is sent. If you get in, it plans the visa and the travel too.\n\nThe first application is free: tryivyward.com\n\nHave a look, then let’s talk about it this weekend.`,
  friend: (d) => `You keep saying you’ll apply for ${d} abroad. Try Ivyward: it finds the schools and the funding, drafts the essays from your CV and fills in the forms. Nothing goes until you sign it.\n\nThe first application is free: tryivyward.com`,
  student: (d) => `If you’re thinking about ${d} abroad, look at Ivyward. It checks each programme on the school’s own page, asks for fee waivers and prepares the application for you to sign.\n\nThe first application is free: tryivyward.com\n\nCheck each school’s policy on AI help before you use a draft.`,
};

// a message to copy and send from their own phone. nothing leaves this page
export function FamilyNote() {
  const [who, setWho] = useState<Who>("child");
  const [degree, setDegree] = useState<Degree>("a master’s");
  const [text, setText] = useState(NOTE.child("a master’s"));
  const [say, setSay] = useState("Nothing is sent from here.");
  const box = useRef<HTMLTextAreaElement>(null);
  const write = (w: Who, d: Degree) => {
    setWho(w);
    setDegree(d);
    setText(NOTE[w](d));
  };
  return (
    <div className="wrap two" style={{ alignItems: "start" }}>
      <div>
        <h2>Start the conversation</h2>
        <p className="lead" style={{ marginTop: 16, marginBottom: 26 }}>
          Pick who it’s for. Change the words, then send it from your own phone.
        </p>
        <Chips<Who> label="Who is it for?" items={[["child", "My child"], ["friend", "A friend"], ["student", "My student"]]} on={who} pick={(w) => write(w, degree)} />
        <div style={{ height: 12 }} />
        <Chips<Degree> label="What do they want to study for?" items={[["a master’s", "A master’s"], ["a PhD", "A PhD"], ["a bachelor’s", "A bachelor’s"]]} on={degree} pick={(d) => write(who, d)} />
      </div>
      <div className="form" style={{ border: "1px solid var(--line)" }}>
        <label className="field" htmlFor="fn-text">
          Your message
          <textarea id="fn-text" rows={8} ref={box} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button
          className="btn"
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setSay("Copied. Paste it into WhatsApp, or anywhere.");
            } catch {
              box.current?.select();
              setSay("Your browser blocked copying. The message is selected, so press Copy.");
            }
          }}
        >
          Copy message
        </button>
        <p className="small" role="status">
          {say}
        </p>
      </div>
    </div>
  );
}
