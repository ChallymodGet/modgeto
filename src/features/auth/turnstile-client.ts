/**
 * Runs Cloudflare Turnstile in this browser when the server asks for it:
 * before starting a Guest session (D-068), and on the sign-up, sign-in and
 * password reset forms (D-072). Cloudflare's script loads only then, never on
 * plain browsing. The check is usually invisible; when
 * Cloudflare wants the visitor to confirm, a small panel under the header
 * shows its box, clear of the page's own actions. Not now closes it; the
 * choices stay in this browser either way.
 */
import { buttonVariants } from "@/components/ui/button";

/** Matches the server's TurnstileAction (features/auth/turnstile.ts). */
export type TurnstileAction = "guest_start" | "sign_up" | "sign_in" | "password_reset";

const REASONS: Record<TurnstileAction, string> = {
  guest_start: "Confirm you're a person so we can keep your choices.",
  sign_up: "Confirm you're a person to create your account.",
  sign_in: "Confirm you're a person to sign in.",
  password_reset: "Confirm you're a person to get a reset link.",
};

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      appearance: "interaction-only";
      size: "flexible";
      callback: (token: string) => void;
      "error-callback": () => boolean;
      "expired-callback": () => void;
      "timeout-callback": () => void;
      "before-interactive-callback": () => void;
    },
  ) => string | undefined;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** How long the visitor has to finish a shown check. */
const WAIT_MS = 120_000;

let script: Promise<TurnstileApi | null> | null = null;
let running: Promise<string | null> | null = null;

function loadScript(): Promise<TurnstileApi | null> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  script ??= new Promise((resolve) => {
    const tag = document.createElement("script");
    tag.src = SCRIPT_URL;
    tag.async = true;
    tag.onload = () => resolve(window.turnstile ?? null);
    tag.onerror = () => {
      script = null; // try again next time
      tag.remove();
      resolve(null);
    };
    document.head.appendChild(tag);
  });
  return script;
}

/** The panel that holds the widget; hidden until Cloudflare wants a click. */
function panel(reason: string, onClose: () => void): { root: HTMLElement; box: HTMLElement } {
  const root = document.createElement("div");
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", "Security check");
  // Announced when it appears, without taking focus from the form.
  root.setAttribute("aria-live", "polite");
  root.hidden = true;
  root.className =
    "fixed inset-x-4 top-[calc(4.5rem+env(safe-area-inset-top))] z-50 mx-auto max-w-sm rounded-lg border border-border bg-surface-elevated p-4 text-foreground shadow-md";
  const text = document.createElement("p");
  text.className = "mb-3 text-sm text-foreground-secondary";
  text.textContent = reason;
  const box = document.createElement("div");
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Not now";
  close.className = buttonVariants({ variant: "ghost", size: "sm", className: "mt-2" });
  close.addEventListener("click", onClose);
  root.append(text, box, close);
  document.body.appendChild(root);
  return { root, box };
}

async function run(siteKey: string, action: TurnstileAction): Promise<string | null> {
  const api = await loadScript();
  if (!api) return null;
  let finish: (value: string | null) => void = () => undefined;
  const { root, box } = panel(REASONS[action], () => finish(null));
  let id: string | undefined;
  const token = await new Promise<string | null>((resolve) => {
    const timer = window.setTimeout(() => resolve(null), WAIT_MS);
    const done = (value: string | null) => {
      window.clearTimeout(timer);
      resolve(value);
    };
    finish = done;
    try {
      id = api.render(box, {
        sitekey: siteKey,
        action,
        appearance: "interaction-only",
        size: "flexible",
        callback: (t) => done(t),
        "error-callback": () => {
          done(null);
          return true; // handled here
        },
        "expired-callback": () => done(null),
        "timeout-callback": () => done(null),
        "before-interactive-callback": () => {
          root.hidden = false;
        },
      });
    } catch {
      done(null);
    }
  });
  if (id) {
    try {
      api.remove(id);
    } catch {
      // already gone
    }
  }
  root.remove();
  return token;
}

/** A one-use Turnstile token, or null if the check couldn't finish. One check at a time. */
export function turnstileToken(
  siteKey: string,
  action: TurnstileAction = "guest_start",
): Promise<string | null> {
  running ??= run(siteKey, action).finally(() => {
    running = null;
  });
  return running;
}
