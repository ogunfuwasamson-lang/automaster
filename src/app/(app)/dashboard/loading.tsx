import { Bone, Skeleton } from "@/components/ui/skeleton";

// the home page while it loads: the greeting, what needs you, then the two columns
export default function Loading() {
  return (
    <Skeleton className="space-y-6">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 pb-4 pt-4 sm:pt-8">
        <Bone className="h-6 w-40 rounded-full" />
        <Bone className="h-10 w-72 max-w-full" />
        <Bone className="h-4 w-96 max-w-full" />
      </div>
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <Bone key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Bone className="h-64 rounded-2xl" />
          <Bone className="h-40 rounded-2xl" />
        </div>
        <div className="space-y-4">
          <Bone className="h-48 rounded-2xl" />
          <Bone className="h-32 rounded-2xl" />
        </div>
      </div>
    </Skeleton>
  );
}
