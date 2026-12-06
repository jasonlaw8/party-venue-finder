import { Container, LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <Container size="narrow">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">We couldn&apos;t find that page</h1>
      <p className="mt-2 text-muted">
        The link may be out of date, or it may belong to a different account. If you followed a link from an email, make sure you&apos;re signed in with
        the address that received it.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <LinkButton href="/">Go to the home page</LinkButton>
        <LinkButton href="/support" variant="secondary">
          Get help
        </LinkButton>
      </div>
    </Container>
  );
}
