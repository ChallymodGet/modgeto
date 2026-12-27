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
 */
const isProduction = () => process.env.NODE_ENV === "production";
const devRoutesFlag = () => process.env.ENABLE_DEV_ROUTES === "true";

export function productRoutesEnabled(): boolean {
  return !isProduction() || process.env.PRODUCT_LAUNCHED === "true" || devRoutesFlag();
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
