import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { bearerOf } from "@/lib/bearer";
import { previewMode, previewClient, PREVIEW_USER } from "./preview";

// user-scoped client for server components and route handlers. RLS applies.
export async function serverClient() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // called from a server component: middleware refreshes the session instead
          }
        },
      },
    },
  );
}

// the same client for the phone apps, which send their session as a bearer token (lib/bearer). RLS applies just the same
function bearerClient(token: string) {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) as unknown as Awaited<ReturnType<typeof serverClient>>;
}

// asked once for a page: its frame and the page itself get the same answer, and what either reads can be shared
// (lib/app/home waitingNow)
export const requireUser = cache(async () => {
  if (previewMode()) return { sb: previewClient() as unknown as Awaited<ReturnType<typeof serverClient>>, user: PREVIEW_USER };
  const token = bearerOf(await headers());
  const sb = token ? bearerClient(token) : await serverClient();
  const { data, error } = await (token ? sb.auth.getUser(token) : sb.auth.getUser());
  // auth didn't answer (an overloaded or restarting database): that's an outage, not "signed out". the page shows its
  // error with Try again, instead of a 404 for the operator's own console (2 dec 2026)
  if (error && isAuthRetryableFetchError(error)) throw new Error(`sign-in check unavailable: ${error.message}`);
  if (error || !data.user) return null;
  return { sb, user: data.user };
});
