import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./draft-actions", () => ({
  deleteDraftAction: vi.fn(),
  loadDraftAction: vi.fn(),
  saveDraftAction: vi.fn(),
}));
vi.mock("@/features/auth/turnstile-client", () => ({ turnstileToken: vi.fn() }));

import { clearLocalDrafts } from "./draft-store";

function stubStorage(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  const storage = {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
  vi.stubGlobal("window", { localStorage: storage });
  return data;
}

afterEach(() => vi.unstubAllGlobals());

describe("clearLocalDrafts", () => {
  it("removes Request drafts and onboarding drafts on sign-out, and nothing else", () => {
    const data = stubStorage({
      "mg-draft:svc-1": "{}",
      "mg-draft:svc-2": "{}",
      "mg-onboarding:user-1": '{"paymentMethods":[]}',
      "modgeto-theme": "light",
    });
    clearLocalDrafts();
    expect([...data.keys()]).toEqual(["modgeto-theme"]);
  });
});
