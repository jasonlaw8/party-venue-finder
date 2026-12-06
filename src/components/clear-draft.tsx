"use client";

import { useEffect } from "react";

/** Removes the saved request draft once the request has been published. */
export function ClearDraft() {
  useEffect(() => {
    try {
      window.localStorage.removeItem("pvf:request-draft:v1");
    } catch {
      // ignore
    }
  }, []);
  return null;
}
