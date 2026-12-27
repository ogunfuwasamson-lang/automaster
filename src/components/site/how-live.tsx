"use client";
import { useEffect, useRef, useState } from "react";
import { IPhone } from "@/components/site/bits";

// the phone beside the chapters: its screen follows the chapter on screen, and the road behind it moves as you scroll.
// with reduced motion the road steps from chapter to chapter instead
export function Road() {
  const box = useRef<HTMLDivElement>(null);
  const road = useRef<HTMLImageElement>(null);
  const [screen, setScreen] = useState("tell");
  useEffect(() => {
    const list = document.getElementById("chapters");
    if (!list) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setScreen((e.target as HTMLElement).dataset.app ?? "tell")), { rootMargin: "-48% 0px -48% 0px" });
    [...list.children].forEach((li) => io.observe(li));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let busy = false;
    const move = () => {
      busy = false;
      const r = list.getBoundingClientRect();
      if (!r.height || !road.current || !box.current) return;
      const p = Math.min(1, Math.max(0, (innerHeight * 0.5 - r.top) / r.height));
      road.current.style.transform = `translateY(${Math.max(0, road.current.offsetHeight - box.current.offsetHeight) * (still ? Math.round(p * 5) / 5 : p)}px)`;
    };
    const on = () => {
      if (busy) return;
      busy = true;
      requestAnimationFrame(move);
    };
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    const img = road.current;
    img?.addEventListener("load", on);
    on();
    return () => {
      io.disconnect();
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      img?.removeEventListener("load", on);
    };
  }, []);
  return (
    <div className="stick" aria-hidden>
      <div className="roadbox" ref={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={road} id="roadimg" src="/site/art/journey.webp" alt="" />
        <IPhone screen={screen} alt="" />
      </div>
    </div>
  );
}
