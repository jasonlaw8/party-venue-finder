/** Helpers for reading values out of a submitted form. */

export function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function optional(form: FormData, name: string): string | null {
  const value = text(form, name);
  return value === "" ? null : value;
}

export function flag(form: FormData, name: string): boolean {
  const value = form.get(name);
  return value === "on" || value === "true" || value === "1" || value === "yes";
}

export function integer(form: FormData, name: string): number | null {
  const value = text(form, name);
  if (!/^-?\d+$/.test(value)) return null;
  return Number(value);
}

export function decimal(form: FormData, name: string): number | null {
  const value = text(form, name);
  if (value === "" || Number.isNaN(Number(value))) return null;
  return Number(value);
}

/** Dollars typed by a person ("1,200" or "$45.50") -> cents. */
export function cents(form: FormData, name: string): number | null {
  const value = text(form, name).replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}

export function list(form: FormData, name: string): string[] {
  return form.getAll(name).filter((v): v is string => typeof v === "string" && v !== "");
}

/** Only same-site paths are allowed as redirect targets. */
export function safePath(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || value.includes("\n")) return fallback;
  return value;
}
