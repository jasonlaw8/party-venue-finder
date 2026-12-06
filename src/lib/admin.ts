import "server-only";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/supabase/server";

/** Admin pages do not exist for anyone who is not a platform admin. */
export async function requireAdmin(path = "/admin") {
  const viewer = await requireViewer(path);
  if (!viewer.is_admin) notFound();
  return viewer;
}
