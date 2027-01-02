import { BandBones, Bone, RowBones, Skeleton } from "@/components/ui/skeleton";

// one application while it loads: the school's picture, its steps, and what's beside them
export default function Loading() {
  return (
    <Skeleton>
      <BandBones>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-12">
          <div>
            <Bone className="h-7 w-44 rounded-xl" />
            <RowBones n={5} className="mt-4 rounded-[26px] bg-soft px-4 md:px-5" />
          </div>
          <RowBones n={4} className="mt-8 rounded-[26px] bg-soft px-4 md:px-5 lg:mt-0" />
        </div>
      </BandBones>
    </Skeleton>
  );
}
