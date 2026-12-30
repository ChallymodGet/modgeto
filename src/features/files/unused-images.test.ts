import { describe, expect, it, vi } from "vitest";
import type { FilesConfig } from "@/lib/files/storage";
import { removeUnusedImages } from "./unused-images";

const config = { publicBucket: "modgeto-public" } as FilesConfig;
const image = (id: string, bucket = "modgeto-public") => ({
  id,
  bucket,
  object_key: `images/${id}`,
});

function db(
  images: ReturnType<typeof image>[],
  refuse: { retire?: string[]; forget?: string[] } = {},
) {
  const calls: string[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "unused_public_images") return { data: images, error: null };
    const id = String(args.p_asset);
    calls.push(`${name}:${id}`);
    const refused =
      name === "retire_unused_image"
        ? refuse.retire
        : name === "forget_retired_image"
          ? refuse.forget
          : [];
    return { data: !(refused ?? []).includes(id), error: null };
  });
  return { client: { rpc } as never, calls, rpc };
}

describe("removeUnusedImages", () => {
  it("retires each image, deletes its stored object, then its record", async () => {
    const { client, calls } = db([image("a"), image("b")]);
    const order: string[] = [];
    const remove = vi.fn(async (_c: FilesConfig, bucket: string, key: string) => {
      order.push(`${bucket}/${key}`);
      calls.push(`delete:${key}`);
    });
    expect(await removeUnusedImages(client, config, remove)).toEqual({ removed: 2, kept: 0 });
    expect(order).toEqual(["modgeto-public/images/a", "modgeto-public/images/b"]);
    expect(calls).toEqual([
      "retire_unused_image:a",
      "delete:images/a",
      "forget_retired_image:a",
      "retire_unused_image:b",
      "delete:images/b",
      "forget_retired_image:b",
    ]);
  });

  it("leaves an image the database says is in use again", async () => {
    const { client, calls } = db([image("a")], { retire: ["a"] });
    const remove = vi.fn();
    expect(await removeUnusedImages(client, config, remove)).toEqual({ removed: 0, kept: 1 });
    expect(remove).not.toHaveBeenCalled();
    expect(calls).toEqual(["retire_unused_image:a"]);
  });

  it("keeps the record when the stored object can't be deleted, and carries on", async () => {
    const { client, calls } = db([image("a"), image("b")]);
    const remove = vi.fn(async (_c: FilesConfig, _b: string, key: string) => {
      if (key === "images/a") throw new Error("storage down");
    });
    expect(await removeUnusedImages(client, config, remove)).toEqual({ removed: 1, kept: 1 });
    expect(calls).not.toContain("forget_retired_image:a");
    expect(calls).toContain("forget_retired_image:b");
  });

  it("never deletes from another bucket", async () => {
    const { client, calls } = db([image("a", "modgeto-private")]);
    const remove = vi.fn();
    expect(await removeUnusedImages(client, config, remove)).toEqual({ removed: 0, kept: 1 });
    expect(remove).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("does nothing when storage isn't set up", async () => {
    const { client, rpc } = db([image("a")]);
    expect(await removeUnusedImages(client, null, vi.fn())).toEqual({ removed: 0, kept: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports a failed listing", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: "down" } }));
    await expect(removeUnusedImages({ rpc } as never, config, vi.fn())).rejects.toThrow(
      "unused_public_images: down",
    );
  });
});
