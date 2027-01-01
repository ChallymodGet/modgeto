import { resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { PRUNE_AFTER_DAYS, localPath, parseListing, plan, recordCopy } from "./files-backup.mjs";

describe("parseListing", () => {
  it("reads keys, sizes, etags and the next page", () => {
    const xml = `<?xml version="1.0"?><ListBucketResult>
      <IsTruncated>true</IsTruncated>
      <Contents><Key>files/a&amp;b.pdf</Key><Size>10</Size><ETag>&quot;abc&quot;</ETag></Contents>
      <Contents><Key>images/x</Key><Size>2</Size><ETag>"def"</ETag></Contents>
      <NextContinuationToken>tok+1</NextContinuationToken></ListBucketResult>`;
    expect(parseListing(xml)).toEqual({
      objects: [
        { key: "files/a&b.pdf", size: 10, etag: "abc" },
        { key: "images/x", size: 2, etag: "def" },
      ],
      truncated: true,
      nextToken: "tok+1",
    });
  });

  it("reads the last page", () => {
    expect(
      parseListing("<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>"),
    ).toEqual({
      objects: [],
      truncated: false,
      nextToken: null,
    });
  });
});

describe("localPath", () => {
  const root = resolve("backup-root");
  it("keeps an object inside its bucket's folder", () => {
    expect(localPath(root, "pub", "images/abc")).toBe(resolve(root, "pub", "images", "abc"));
  });
  it.each(["../escape", "files/../../x", "/abs", "a\\b", "C:/x", "a//b", "./x", ""])(
    "refuses %j",
    (key) => {
      expect(localPath(root, "pub", key)).toBeNull();
    },
  );
  it("never leaves the root", () => {
    const p = localPath(root, "pub", "files/a");
    expect(p?.startsWith(resolve(root, "pub") + sep)).toBe(true);
  });
});

describe("plan", () => {
  const day = 86_400_000;
  const t0 = new Date("2027-01-01T00:00:00Z");
  const o = (bucket, key, size = 1, etag = "e") => ({ bucket, key, size, etag });

  it("downloads new and changed files, skips temporary uploads", () => {
    const index = {};
    const first = plan(index, [o("p", "files/a"), o("p", "incoming/b")], ["p"], t0);
    expect(first.download.map((x) => x.key)).toEqual(["files/a"]);
    expect(index["p/incoming/b"]).toBeUndefined();
    recordCopy(index, o("p", "files/a"));
    expect(plan(index, [o("p", "files/a")], ["p"], t0).download).toEqual([]);
    expect(plan(index, [o("p", "files/a", 2, "f")], ["p"], t0).download).toHaveLength(1);
  });

  it("retries a download that didn't finish", () => {
    const index = {};
    plan(index, [o("p", "files/a")], ["p"], t0);
    expect(plan(index, [o("p", "files/a")], ["p"], t0).download).toHaveLength(1);
  });

  it(`prunes a file gone for more than ${PRUNE_AFTER_DAYS} days, and only then`, () => {
    const index = {};
    plan(index, [o("p", "files/a")], ["p"], t0);
    recordCopy(index, o("p", "files/a"));
    expect(plan(index, [], ["p"], new Date(t0.getTime() + day)).prune).toEqual([]);
    expect(index["p/files/a"].missingSince).toBe(new Date(t0.getTime() + day).toISOString());
    const later = new Date(t0.getTime() + (PRUNE_AFTER_DAYS + 2) * day);
    expect(plan(index, [], ["p"], later).prune).toEqual(["p/files/a"]);
  });

  it("forgets a file's absence when it comes back", () => {
    const index = {};
    plan(index, [o("p", "files/a")], ["p"], t0);
    plan(index, [], ["p"], new Date(t0.getTime() + day));
    plan(index, [o("p", "files/a")], ["p"], new Date(t0.getTime() + 2 * day));
    expect(index["p/files/a"].missingSince).toBeNull();
  });

  it("leaves other buckets' files alone", () => {
    const index = {};
    plan(index, [o("q", "files/a")], ["q"], t0);
    plan(index, [], ["p"], new Date(t0.getTime() + 200 * day));
    expect(index["q/files/a"].missingSince).toBeNull();
  });
});
