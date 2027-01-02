// the grey shapes a page shows while it loads, in the page's own layout so nothing jumps when content arrives
export function Bone({ className = "" }: { className?: string }) {
  return <div className={`bg-soft-line/60 ${/rounded/.test(className) ? "" : "rounded-full"} ${className}`} />;
}

export function Skeleton({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`animate-pulse ${className}`} aria-busy="true" aria-label="Loading">
      {children}
    </div>
  );
}

// a soft list (components/ui/soft)
export function RowBones({ n, className = "rounded-[26px] bg-soft px-4 md:px-5" }: { n: number; className?: string }) {
  return (
    <div className={className}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex min-h-[70px] items-center gap-3.5">
          <Bone className="size-[46px] shrink-0 rounded-[13px]" />
          <div className="flex-1 space-y-2">
            <Bone className="h-4 w-3/5" />
            <Bone className="h-3.5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

// a page that opens with a picture (components/ui/band). a quiet grey, because its colour is the school's or the city's
// and isn't known yet
export function BandBones({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div data-sky="light" data-busy className="min-h-[430px] bg-soft px-5 pt-[72px] md:-mt-6 md:min-h-[380px] md:rounded-[32px] md:px-10 md:pt-9 lg:min-h-[420px]">
        <Bone className="h-11 w-36" />
        <Bone className="mt-5 h-10 w-64 rounded-2xl md:h-14 md:w-[420px]" />
        <Bone className="mt-3 h-10 w-44 rounded-2xl md:h-14 md:w-72" />
        <Bone className="mt-5 h-4 w-56" />
      </div>
      <div className="relative -mt-7 rounded-t-[28px] bg-background px-5 pt-6 md:mt-8 md:rounded-none md:p-0">{children}</div>
    </>
  );
}
