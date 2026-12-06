import "server-only";
import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/server";
import type { PublicConfig } from "@/lib/types";

/** Public platform settings and the areas we serve. Safe to show to anyone. */
export const getPublicConfig = cache(async (): Promise<PublicConfig | null> => {
  try {
    const { data, error } = await createAnonClient().rpc("public_config");
    if (error) {
      console.error("[config] public_config failed", error.message);
      return null;
    }
    return data as PublicConfig;
  } catch (error) {
    console.error("[config] public_config failed", error);
    return null;
  }
});
