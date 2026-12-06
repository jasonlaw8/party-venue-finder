import type { ReactNode } from "react";
import { LinkButton } from "@/components/ui";

export function Hero({ eyebrow, title, lead, children }: { eyebrow?: string; title: string; lead: string; children?: ReactNode }) {
  return (
    <section className="border-b border-line bg-gradient-to-b from-brand-50 to-white">
      <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
        {eyebrow ? <p className="text-sm font-semibold uppercase tracking-wide text-brand-800">{eyebrow}</p> : null}
        <h1 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-ink sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-muted">{lead}</p>
        {children ? <div className="mt-8 flex flex-wrap items-center gap-3">{children}</div> : null}
      </div>
    </section>
  );
}

export function Steps({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="grid gap-6 sm:grid-cols-3">
      {steps.map((step, index) => (
        <li key={step.title} className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-brand-700 text-sm font-bold text-white">
            {index + 1}
          </span>
          <h3 className="mt-3 font-semibold">{step.title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function Band({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function CallToAction({ title, body, href, label }: { title: string; body: string; href: string; label: string }) {
  return (
    <section className="mx-auto max-w-5xl px-4 pb-4 sm:px-6">
      <div className="rounded-2xl bg-brand-900 px-6 py-10 text-white sm:px-10">
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        <p className="mt-2 max-w-2xl text-brand-100">{body}</p>
        <LinkButton href={href} variant="secondary" className="mt-6">
          {label}
        </LinkButton>
      </div>
    </section>
  );
}

export function Faq({ items }: { items: { q: string; a: ReactNode }[] }) {
  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-white">
      {items.map((item) => (
        <details key={item.q} className="group px-5">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
            {item.q}
            <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="pb-4 text-sm leading-6 text-muted">{item.a}</div>
        </details>
      ))}
    </div>
  );
}
