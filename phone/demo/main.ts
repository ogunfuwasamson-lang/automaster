// the practice form as one file for the apps (phone/dist/demo.js): the made-up school and Ivyward's stand-in, run by the
// app's own JavaScript engine. the app puts the school on an address only this phone can reach (127.0.0.1) and passes on
// what its web view asks for. __demo(what, json) answers at once with json
import { demoIvyward } from "./ivyward";
import { demoSchool, type Req } from "./school";

let address = "http://127.0.0.1";
const site = demoSchool({ fee: false });
const server = demoIvyward(site, () => address);
(globalThis as unknown as Record<string, unknown>).__demo = (what: string, json: string): string => {
  const a = JSON.parse(json) as Record<string, unknown>;
  const answer = () => {
    switch (what) {
      case "at":
        address = a.address as string;
        return { application: "7b0a3f52-0000-4000-8000-000000000001", code: site.code };
      case "school":
        return site.handle(a as unknown as Req);
      case "api":
        return server.api(a.path as string, { method: a.method as string, body: a.body ?? undefined });
      case "file":
        return server.file(a.path as string);
      default:
        return { submitted: site.submitted, submits: site.submits };
    }
  };
  return JSON.stringify(answer());
};
