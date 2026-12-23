// what the app gives the form engine, and nothing else. the engine runs in the app's own JavaScript engine
// (JavaScriptCore on iPhone, a JavaScript sandbox on Android), away from the school's page, which can't see it. every
// answer comes back as a promise. the app's side stays small on purpose: it runs a function in a frame, opens an
// address, waits, takes a picture and hands over files it holds. the decisions are all in the engine

export interface Frame {
  id: string;
  url: string;
  main: boolean;
}

export interface PhoneHost {
  // every frame of the page, the main one first
  frames(): Promise<Frame[]>;
  // runs "(source)(arg)" in the agents' own script world of that frame and gives back what it returns. world "page" is the
  // site's own world: only for catching its file pickers, and nothing of the student's is ever passed there
  run(frame: string, source: string, arg: unknown, world?: "agents" | "page"): Promise<unknown>;
  // puts the page reader (window.__am) into that world of the frame, if it isn't there
  helper(frame: string): Promise<void>;
  url(): Promise<string>;
  load(url: string, timeoutMs: number): Promise<void>;
  // the page has loaded, and then nothing has loaded for quietMs
  wait(timeoutMs: number, quietMs: number): Promise<void>;
  back(): Promise<void>;
  // the page on screen as a jpeg in css pixels, base64
  shot(): Promise<string>;
  // puts a file the app holds (HeldFile.handle) into a file box
  attach(frame: string, selector: string, handle: string, name: string, mime: string): Promise<void>;
  // a box that only believes real typing: the app points at it and asks the student to tap it, with the answer one more
  // tap away above the keyboard. true once the box holds something
  tapIn(frame: string, selector: string, text: string): Promise<boolean>;
}
