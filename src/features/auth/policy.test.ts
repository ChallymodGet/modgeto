import { describe, expect, it } from "vitest";
import {
  fromRecentEmailLink,
  authContext,
  countryNotSupportedMessage,
  describeWait,
  parseCountryCodes,
  phoneCountryAllowed,
  safeNext,
  withNext,
} from "./policy";

describe("safeNext (docs/05 §36)", () => {
  it("allows same-site paths", () => {
    expect(safeNext("/ada/brand-identity/review")).toBe("/ada/brand-identity/review");
    expect(safeNext("/app/client/requests?tab=1")).toBe("/app/client/requests?tab=1");
  });

  it("rejects anything that could leave the site", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "/a\nb",
    ]) {
      expect(safeNext(bad)).toBe("/app");
    }
  });

  it("never returns into the auth flow and falls back when empty", () => {
    expect(safeNext("/auth/sign-in")).toBe("/app");
    expect(safeNext(null, "/x")).toBe("/x");
  });

  // Security review M1: each of these resolved, or could resolve, to another site.
  it.each([
    ["tab after the first slash", "/\t/evil.example/phish"],
    ["tab before the second slash", "/\t\t/evil.example"],
    ["line feed", "/\n/evil.example"],
    ["carriage return", "/\r/evil.example"],
    ["space", "/ /evil.example"],
    ["non-breaking space", "/ /evil.example"],
    ["null byte", "/\u0000/evil.example"],
    ["backslash first", "/\\evil.example"],
    ["backslash later", "/app\\..\\..\\/evil.example"],
    ["encoded tab", "/%09/evil.example"],
    ["encoded line feed", "/%0a/evil.example"],
    ["encoded control in the query", "/app?x=%0d%0aSet-Cookie:a"],
    ["encoded slash", "/%2F/evil.example"],
    ["encoded slash, lower case", "/%2f%2fevil.example"],
    ["encoded backslash", "/%5C/evil.example"],
    ["double-encoded tab, once decoded", "/%09//evil.example"],
    ["absolute URL", "https://evil.example"],
    ["protocol-relative", "//evil.example"],
    ["javascript scheme", "javascript:alert(1)"],
  ])("rejects a %s", (_name, next) => {
    expect(safeNext(next)).toBe("/app");
  });

  it("resolves to a same-origin path and returns it normalised", () => {
    expect(safeNext("/app/./client/../client/requests")).toBe("/app/client/requests");
    expect(safeNext("/ada/brand-identity#brief")).toBe("/ada/brand-identity#brief");
    // An encoded slash in a query value is data, not a path.
    expect(safeNext("/app/client/requests?ref=a%2Fb")).toBe("/app/client/requests?ref=a%2Fb");
  });

  it("still refuses the auth flow after normalising", () => {
    expect(safeNext("/app/../auth/sign-in")).toBe("/app");
  });

  it("carries next between auth screens", () => {
    expect(withNext("/auth/sign-in", "/ada/x/review")).toBe(
      "/auth/sign-in?next=%2Fada%2Fx%2Freview",
    );
    expect(withNext("/auth/sign-in", "https://evil.example")).toBe("/auth/sign-in");
  });

  it("knows when the person is submitting a Request", () => {
    expect(authContext("/ada/brand-identity/review")).toBe("SUBMIT_REQUEST");
    expect(authContext("/app")).toBe("GENERAL");
  });
});

describe("phone code countries (D-053)", () => {
  it("reads calling codes from the setting, ignoring junk", () => {
    expect(parseCountryCodes("234")).toEqual(["234"]);
    expect(parseCountryCodes(" +234, 233 ,abc,0,1234")).toEqual(["234", "233"]);
    expect(parseCountryCodes(undefined)).toEqual([]);
    expect(parseCountryCodes("")).toEqual([]);
  });

  it("allows every country when the list is empty", () => {
    expect(phoneCountryAllowed("+447700900123", [])).toBe(true);
  });

  it("allows only listed countries otherwise", () => {
    expect(phoneCountryAllowed("+2348031234567", ["234"])).toBe(true);
    expect(phoneCountryAllowed("+447700900123", ["234"])).toBe(false);
    expect(phoneCountryAllowed("+447700900123", ["234", "44"])).toBe(true);
  });

  it("names the numbers that work", () => {
    expect(countryNotSupportedMessage(["234"])).toMatch(/starting with \+234\.$/);
    expect(countryNotSupportedMessage(["234", "233", "44"])).toMatch(
      /starting with \+234, \+233 or \+44\.$/,
    );
  });
});

describe("describeWait", () => {
  it("rounds up to minutes, then hours", () => {
    expect(describeWait(30)).toBe("about a minute");
    expect(describeWait(45 * 60)).toBe("about 45 minutes");
    expect(describeWait(5 * 3600)).toBe("about 5 hours");
  });
});

describe("fromRecentEmailLink (D-072)", () => {
  const now = 1_800_000_000;
  const at = (method: string, secondsAgo: number) => ({
    amr: [{ method, timestamp: now - secondsAgo }],
  });

  it("accepts a reset link opened within the hour", () => {
    expect(fromRecentEmailLink(at("otp", 60), now)).toBe(true);
    expect(fromRecentEmailLink(at("recovery", 59 * 60), now)).toBe(true);
  });

  it("refuses a password sign-in, an old link, and odd claims", () => {
    expect(fromRecentEmailLink(at("password", 60), now)).toBe(false);
    expect(fromRecentEmailLink(at("otp", 61 * 60), now)).toBe(false);
    expect(fromRecentEmailLink(at("otp", -600), now)).toBe(false);
    expect(fromRecentEmailLink({}, now)).toBe(false);
    expect(fromRecentEmailLink({ amr: "otp" }, now)).toBe(false);
    expect(fromRecentEmailLink({ amr: [null, { method: "otp" }] }, now)).toBe(false);
  });
});
