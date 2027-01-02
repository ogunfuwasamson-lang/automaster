import { Bone, Skeleton } from "@/components/ui/skeleton";

// the home page while it loads: the same shape, so nothing jumps. the opening is a quiet grey, because its colour is the
// school's and isn't known yet
export default function Loading() {
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => (
      <div key={i} className="flex min-h-[70px] items-center gap-3">
        <Bone className="size-[46px] rounded-[13px]" />
        <div className="flex-1 space-y-2">
          <Bone className="h-4 w-3/5 rounded-full" />
          <Bone className="h-3.5 w-2/5 rounded-full" />
        </div>
      </div>
    ));
  return (
    <Skeleton>
      <div className="lg:grid lg:grid-cols-6 lg:gap-x-5 lg:gap-y-8">
        <div data-sky="light" data-busy className="min-h-[462px] bg-soft px-5 pt-[72px] md:min-h-[380px] md:rounded-[32px] md:px-10 md:pt-9 lg:col-span-4 lg:min-h-[404px]">
          <Bone className="h-4 w-36 rounded-full" />
          <Bone className="mt-4 h-10 w-64 rounded-2xl md:h-12 md:w-[360px]" />
          <Bone className="mt-3 h-10 w-44 rounded-2xl md:h-12 md:w-72" />
          <Bone className="mt-5 h-4 w-56 rounded-full" />
          <Bone className="mt-5 h-[50px] w-40 rounded-full" />
        </div>
        <div className="relative -mt-7 flex flex-col gap-8 rounded-t-[28px] bg-background px-4 pt-5 md:mt-6 md:rounded-none md:bg-transparent md:p-0 lg:contents">
          <div className="md:rounded-[26px] md:px-5 md:pb-3 md:pt-3 md:shadow-[inset_0_0_0_1.5px_var(--line)] lg:col-span-2">
            <Bone className="my-3 h-5 w-40 rounded-full" />
            {rows(4)}
          </div>
          <div className="lg:col-span-full">
            <Bone className="my-3 h-5 w-44 rounded-full" />
            <div className="mt-1.5 flex gap-3 overflow-hidden md:gap-4">
              {[0, 1, 2, 3].map((k) => (
                <Bone key={k} className={`h-[336px] w-[78%] max-w-[300px] shrink-0 rounded-[26px] md:w-auto md:max-w-none md:flex-1 ${k === 3 ? "max-lg:hidden" : ""}`} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Skeleton>
  );
}
