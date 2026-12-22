/**
 * The visitor's network address, for the per-network limits (D-053, D-054).
 * Vercel sets x-forwarded-for from the connection, so the first entry is the
 * visitor; local runs may send anything, which only affects local limits.
 */
import "server-only";
import { headers } from "next/headers";

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || h.get("x-real-ip")?.trim();
  return ip ? ip.slice(0, 64) : null;
}
