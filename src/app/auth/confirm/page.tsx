import type { Metadata } from "next";
import { confirmEmailLink } from "@/app/actions/auth";
import { SubmitButton } from "@/components/forms";
import { Card, Container, LinkButton } from "@/components/ui";
import { env } from "@/lib/env";
import { safePath } from "@/lib/forms";

export const metadata: Metadata = { title: "Confirm sign-in", robots: { index: false } };

/**
 * Where the link in the sign-in email lands. The visitor presses a button to
 * finish, so that email scanners that open links cannot use up the link.
 */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const params = await searchParams;
  const tokenHash = typeof params.token_hash === "string" ? params.token_hash : "";
  const redirectTo = typeof params.redirect_to === "string" ? params.redirect_to : "";
  // The email carries a full URL; keep only a path on this site.
  const next = safePath(redirectTo.startsWith(env.siteUrl) ? redirectTo.slice(env.siteUrl.length) || "/" : redirectTo, "/requests");

  return (
    <Container size="narrow">
      <Card>
        <h1 className="text-2xl font-bold tracking-tight">Finish signing in</h1>
        {tokenHash ? (
          <form action={confirmEmailLink} className="mt-4 space-y-4">
            <p className="text-muted">Press the button to sign in on this device.</p>
            <input type="hidden" name="token_hash" value={tokenHash} />
            <input type="hidden" name="next" value={next} />
            <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
          </form>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-muted">This sign-in link is incomplete. Request a new one.</p>
            <LinkButton href="/sign-in">Go to sign in</LinkButton>
          </div>
        )}
      </Card>
    </Container>
  );
}
