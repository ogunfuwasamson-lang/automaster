import { WHO, type Turn } from "@/lib/who-next";

// whose turn it is, in words: "You: sign it", "Agents: writing your essays", "The school: deciding"
export function TurnLine({ turn, className = "" }: { turn: Turn; className?: string }) {
  const tone = turn.who === "you" ? "font-semibold text-signal" : "text-foreground";
  return (
    <span className={`block leading-snug ${className}`}>
      {WHO[turn.who] ? <span className={tone}>{WHO[turn.who]}: </span> : null}
      <span className={turn.who === "you" ? "text-foreground" : "text-muted"}>{turn.who === "done" ? turn.text.charAt(0).toUpperCase() + turn.text.slice(1) : turn.text}</span>
    </span>
  );
}
