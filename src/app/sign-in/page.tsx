import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/sign-in-form";
import { Card, Container, Notice } from "@/components/ui";
import { safePath } from "@/lib/forms";
import { getViewer } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const params = await searchParams;
  const next = safePath(typeof params.next === "string" ? params.next : null, "/requests");
  const viewer = await getViewer();
  if (viewer) redirect(next);

  return (
    <Container size="narrow">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Sign in or create an account</h1>
      <p className="mt-2 text-muted">Use the same email each time. Organizers and venue staff sign in the same way.</p>
      {params.expired ? (
        <Notice tone="warn" className="mt-4" role="alert">
          That sign-in link has expired or was already used. Enter your email to get a new code.
        </Notice>
      ) : null}
      <Card className="mt-6">
        <SignInForm next={next} />
      </Card>
    </Container>
  );
}
