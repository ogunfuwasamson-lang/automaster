import { Bone, Skeleton } from "@/components/ui/skeleton";

// one application while it loads: the back link, the school and programme, the steps, then the work
export default function Loading() {
  return (
    <Skeleton className="mx-auto max-w-4xl space-y-8">
      <div className="space-y-3">
        <Bone className="h-4 w-28" />
        <Bone className="h-9 w-80 max-w-full" />
        <Bone className="h-4 w-56" />
      </div>
      <div className="flex gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Bone key={i} className="h-10 flex-1" />
        ))}
      </div>
      <Bone className="h-44 rounded-2xl" />
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    </Skeleton>
  );
}
