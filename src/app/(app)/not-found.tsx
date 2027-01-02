import { ButtonLink } from "@/components/ui/button";
import { Empty } from "@/components/ui/page";

// an application, a school or a report that isn't there any more, inside the app's own frame (the public one is
// app/not-found)
export default function NotFound() {
  return <Empty thing="telescope" title="We can't find that page" body="It may have been removed, or the link is old." action={<ButtonLink href="/dashboard">Go to Home</ButtonLink>} />;
}
