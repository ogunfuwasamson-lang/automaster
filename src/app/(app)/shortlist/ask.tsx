"use client";
import { useRouter } from "next/navigation";
import { SharpenCard } from "@/components/profile/sharpen-card";
import type { SharpenKey } from "@/lib/sharpen";

// the one or two answers that decide how likely a programme is, asked where they're needed. each one redraws the page
export function AskFirst({ only }: { only: SharpenKey[] }) {
  const router = useRouter();
  return <SharpenCard only={only} onAnswered={() => router.refresh()} />;
}
