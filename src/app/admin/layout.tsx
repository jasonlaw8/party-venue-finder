import type { Metadata } from "next";
import { VenueNav } from "@/components/venue-nav";
import { Container } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <Container size="wide">
      <p className="mb-2 text-xl font-bold tracking-tight">Admin</p>
      <VenueNav
        label="Admin"
        base="/admin"
        tabs={[
          { href: "/admin", label: "Overview" },
          { href: "/admin/venues", label: "Venues" },
          { href: "/admin/requests", label: "Requests" },
          { href: "/admin/ops", label: "Operations" },
          { href: "/admin/settings", label: "Settings" },
        ]}
      />
      {children}
    </Container>
  );
}
