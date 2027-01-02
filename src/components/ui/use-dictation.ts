"use client";
import { useEffect, useRef, useState } from "react";

// answering by voice, where the browser can listen: Chrome, and most Android phones. the browser turns it into text, so
// nothing is recorded and nothing is paid for. `said` gets the words as they come
type Rec = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean; continuous: boolean };
type WithSpeech = { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
const maker = () => {
  const w = window as unknown as WithSpeech;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export function useDictation(said: (text: string) => void, long = false) {
  const [can, setCan] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<Rec | null>(null);
  const to = useRef(said);
  useEffect(() => {
    to.current = said;
  });
  useEffect(() => {
    setCan(!!maker());
    return () => rec.current?.stop();
  }, []);

  function toggle() {
    const R = maker();
    if (!R) return;
    if (listening) return rec.current?.stop();
    const r = new R();
    r.lang = "en-US";
    r.interimResults = false;
    r.continuous = long; // a story has pauses in it
    let heard = 0;
    r.onresult = (e) => {
      const all = Array.from(e.results);
      const fresh = all.slice(heard).map((x) => x[0].transcript.trim()).join(" ");
      heard = all.length;
      if (fresh) to.current(fresh);
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }
  return { can, listening, toggle };
}
