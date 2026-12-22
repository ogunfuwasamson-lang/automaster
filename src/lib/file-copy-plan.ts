// what one sweep of the second copies does (lib/file-copies). pure, so the rule that protects the copies is tested

// the worker's address for a file's copy
export const copyPath = (path: string) => `/_copies/${path.split("/").map(encodeURIComponent).join("/")}`;

// a file here with no copy is sent. A copy whose file is gone was deleted by the applicant, so it's dropped. But a copy
// exists for the day the files here vanish: when many go at once that may be the accident itself, so nothing is dropped
// and a person looks
export function planCopies(files: readonly string[], copies: readonly string[]): { send: string[]; drop: string[]; held: number } {
  const here = new Set(files);
  const kept = new Set(copies);
  const send = [...here].filter((f) => !kept.has(f));
  const gone = copies.filter((c) => !here.has(c));
  const tooMany = gone.length > Math.max(50, Math.floor(copies.length / 20));
  return tooMany ? { send, drop: [], held: gone.length } : { send, drop: gone, held: 0 };
}
