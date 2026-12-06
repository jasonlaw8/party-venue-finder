import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Opens a private attachment. Row-level security decides whether this visitor
 * may see the file; if so they are sent to a link that works for one minute.
 */
export async function GET(_request: NextRequest, { params }: RouteContext<"/files/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: attachment } = await supabase.from("attachments").select("storage_path, file_name").eq("id", id).maybeSingle();
  if (!attachment) return new NextResponse("Not found", { status: 404 });

  const { data: signed, error } = await supabase.storage.from("attachments").createSignedUrl(attachment.storage_path, 60);
  if (error || !signed) return new NextResponse("Not found", { status: 404 });

  return NextResponse.redirect(signed.signedUrl, { status: 302, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
