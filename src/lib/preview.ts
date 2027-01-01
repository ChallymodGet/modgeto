/**
 * What a production build serves (D-040, D-073). Development servers serve
 * everything.
 *
 * - The product (/app, /admin, /auth, storefronts) opens with
 *   PRODUCT_LAUNCHED=true, the launch switch. ENABLE_DEV_ROUTES=true also opens
 *   it, for protected previews before launch.
 * - The component showcase (/dev) opens only with ENABLE_DEV_ROUTES=true, so
 *   leave that unset in Production.
 *
 * The prelaunch landing page is always public.
 *
 * Fails closed (D-082): at launch the product opens only with real data and
 * sign-in (DATA_SOURCE=supabase). Without it a production build would serve
 * the sample storefronts and a simulated Admin to everyone.
 */
const isProduction = () => process.env.NODE_ENV === "production";
const devRoutesFlag = () => process.env.ENABLE_DEV_ROUTES === "true";

const realData = () => process.env.DATA_SOURCE === "supabase";

export function productRoutesEnabled(): boolean {
  return !isProduction() || devRoutesFlag() || (productLaunched() && realData());
}

export function devRoutesEnabled(): boolean {
  return !isProduction() || devRoutesFlag();
}

/**
 * True once the launch switch is on (D-073). The landing page uses this, not
 * productRoutesEnabled, so it keeps its prelaunch look locally and on previews.
 * Changing the setting needs a new deployment: the page is built ahead.
 */
export function productLaunched(): boolean {
  return process.env.PRODUCT_LAUNCHED === "true";
}

/** Production settings the launched product can't work without, by name only. */
const REQUIRED_AT_LAUNCH = [
  "DATA_SOURCE",
  "SITE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "CRON_SECRET",
  "TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
  "EMAIL_DELIVERY",
  "BREVO_API_KEY",
  "BREVO_SENDER_EMAIL",
  "PHONE_CODE_DELIVERY",
] as const;

/**
 * Names of required settings that are missing or wrong once the launch switch
 * is on in production; empty otherwise. Never returns values.
 */
export function missingLaunchSettings(env: NodeJS.ProcessEnv = process.env): string[] {
  if (env.NODE_ENV !== "production" || env.PRODUCT_LAUNCHED !== "true") return [];
  const missing: string[] = REQUIRED_AT_LAUNCH.filter((name) => !env[name]);
  if (env.DATA_SOURCE && env.DATA_SOURCE !== "supabase")
    missing.push("DATA_SOURCE (must be supabase)");
  if (env.EMAIL_DELIVERY && env.EMAIL_DELIVERY !== "brevo")
    missing.push("EMAIL_DELIVERY (must be brevo)");
  if (env.PHONE_CODE_DELIVERY && env.PHONE_CODE_DELIVERY !== "termii") {
    missing.push("PHONE_CODE_DELIVERY (must be termii)");
  }
  return missing;
}
