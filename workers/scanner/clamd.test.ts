import { describe, expect, it } from "vitest";
import { frame, readVerdict } from "./clamd";

describe("clamd replies", () => {
  it("reads a clean file", () => {
    expect(readVerdict("stream: OK\0")).toEqual({ kind: "CLEAN" });
  });

  it("reads a virus", () => {
    expect(readVerdict("stream: Win.Test.EICAR_HDB-1 FOUND\0")).toEqual({
      kind: "VIRUS",
      signature: "Win.Test.EICAR_HDB-1",
    });
  });

  it("treats password-protected and over-limit files as unscannable", () => {
    expect(readVerdict("stream: Heuristics.Encrypted.Zip FOUND\0").kind).toBe("UNSCANNABLE");
    expect(readVerdict("stream: Heuristics.Encrypted.PDF FOUND").kind).toBe("UNSCANNABLE");
    expect(readVerdict("stream: Heuristics.Limits.Exceeded.MaxFileSize FOUND").kind).toBe(
      "UNSCANNABLE",
    );
  });

  it("treats other heuristic findings as threats", () => {
    expect(readVerdict("stream: Heuristics.Phishing.Email.SpoofedDomain FOUND").kind).toBe("VIRUS");
  });

  it("reports anything else as an error to retry", () => {
    expect(readVerdict("INSTREAM size limit exceeded. ERROR\0")).toEqual({
      kind: "ERROR",
      message: "INSTREAM size limit exceeded. ERROR",
    });
    expect(readVerdict("").kind).toBe("ERROR");
  });
});

describe("INSTREAM chunks", () => {
  it("start with the length, big-endian", () => {
    expect([...frame(new Uint8Array([7, 8, 9]))]).toEqual([0, 0, 0, 3, 7, 8, 9]);
    expect([...frame(new Uint8Array(0))]).toEqual([0, 0, 0, 0]);
  });
});
