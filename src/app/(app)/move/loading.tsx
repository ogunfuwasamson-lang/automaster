import { Bone, Skeleton } from "@/components/ui/skeleton";

// Your move while it loads: the boarding pass, the tabs, then the cards
export default function Loading() {
  return (
    <Skeleton className="mx-auto max-w-5xl space-y-6">
      <Bone className="h-48 rounded-3xl" />
      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Bone key={i} className="h-9 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    </Skeleton>
  );
}
