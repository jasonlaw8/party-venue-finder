import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * A Supabase client that acts as the signed-in visitor (or as an anonymous
 * visitor when nobody is signed in). Row-level security applies to everything.
 */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}

/** A client with no session at all, for public data and secret-protected job functions. */
export function createAnonClient() {
  return createPlainClient(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type Viewer = {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  notification_prefs: Record<string, string>;
  email_verified: boolean;
  is_admin: boolean;
  has_venue: boolean;
  pending_invites: number;
};

/** The signed-in person, or null. Verified against the auth server's keys. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return null;
  const { data, error } = await supabase.rpc("viewer");
  if (error || !data) return null;
  return data as Viewer;
});

/** Sends visitors who are not signed in to the sign-in page, then back again. */
export async function requireViewer(returnTo: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return viewer;
}
