import { Bone, RowBones, Skeleton } from "@/components/ui/skeleton";

// shown while a signed-in page loads: its title, its filters and its list
export default function Loading() {
  return (
    <Skeleton>
      <Bone className="h-11 w-56 rounded-2xl md:h-14 md:w-80" />
      <Bone className="mt-3 h-4 w-72 max-w-full" />
      <div className="mt-6 flex gap-2 overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} className="h-10 w-28 shrink-0" />
        ))}
      </div>
      <RowBones n={6} className="mt-6 rounded-[26px] bg-soft px-4 py-1 md:px-5" />
    </Skeleton>
  );
}
