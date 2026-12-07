// the grey shapes a page shows while it loads, in the page's own layout so nothing jumps when content arrives
export function Bone({ className = "" }: { className?: string }) {
  return <div className={`rounded-lg bg-neutral-200 dark:bg-neutral-800 ${className}`} />;
}

export function Skeleton({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`animate-pulse ${className}`} aria-busy="true" aria-label="Loading">
      {children}
    </div>
  );
}
