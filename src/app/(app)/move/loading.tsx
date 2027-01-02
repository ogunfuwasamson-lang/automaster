import { BandBones, Bone, RowBones, Skeleton } from "@/components/ui/skeleton";

// Your move while it loads: the city, the tabs, then the cards
export default function Loading() {
  return (
    <Skeleton>
      <BandBones>
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Bone key={i} className="h-11 w-28 shrink-0" />
          ))}
        </div>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <RowBones n={4} />
          <RowBones n={4} />
        </div>
      </BandBones>
    </Skeleton>
  );
}
