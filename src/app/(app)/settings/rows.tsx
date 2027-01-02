"use client";
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { SwitchRow } from "@/components/ui/switch";
import { Glyph, type Colour } from "@/components/ui/soft";
import { CalendarDays, Coins, FileText, Gift, KeyRound, LifeBuoy, Mail, MessageCircle, Moon, Newspaper, Puzzle, Receipt, ShieldCheck, Sparkles, Trash2 } from "lucide-react";

// the settings' own pictures, and a line with a switch. a line that opens something is components/ui/open-row

const ICONS = { calendar: CalendarDays, coins: Coins, learned: FileText, gift: Gift, help: LifeBuoy, key: KeyRound, mail: Mail, chat: MessageCircle, moon: Moon, news: Newspaper, chrome: Puzzle, fees: Receipt, shield: ShieldCheck, agents: Sparkles, delete: Trash2 } satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof ICONS;
export const Picture = ({ icon, colour }: { icon: IconName; colour: Colour }) => <Glyph icon={ICONS[icon]} colour={colour} />;

// on or off, saved as it's pressed. send: what goes to which address, with the new value under `key`
export function OnOffRow({ icon, colour, title, detail, on: first, url = "/api/controls", send, name = "enabled", said }: { icon: IconName; colour: Colour; title: string; detail?: string; on: boolean; url?: string; send: Record<string, unknown>; name?: string; said: [on: string, off: string] }) {
  const [on, setOn] = useState(first);
  return (
    <li className="line border-t border-soft-line">
      <SwitchRow
        picture={<Picture icon={icon} colour={colour} />}
        title={title}
        detail={detail}
        on={on}
        onChange={async (next) => {
          setOn(next);
          const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...send, [name]: next }) }).catch(() => null);
          if (r?.ok) return void toast.success(next ? said[0] : said[1]);
          setOn(!next);
          toast.error("Couldn't change it");
        }}
      />
    </li>
  );
}
