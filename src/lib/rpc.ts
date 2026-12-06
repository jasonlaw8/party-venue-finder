import "server-only";
import { createClient } from "@/lib/supabase/server";
import { toAppError, type AppError } from "@/lib/errors";

export type RpcResult<T> = { ok: true; data: T } | { ok: false; error: AppError };

/**
 * Calls a database function as the signed-in visitor. Every permission check
 * happens inside the database function itself.
 */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<RpcResult<T>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const appError = toAppError(error);
    if (appError.code === "unexpected") {
      console.error(`[rpc] ${fn} failed`, { code: error.code, message: error.message });
    }
    return { ok: false, error: appError };
  }
  return { ok: true, data: data as T };
}

/** Like `rpc`, for pages: returns the data or throws so the error page shows. */
export async function load<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const result = await rpc<T>(fn, args);
  if (result.ok) return result.data;
  if (result.error.code === "not_found" || result.error.code === "not_allowed") return null;
  throw new Error(`Could not load ${fn}: ${result.error.code}`);
}
