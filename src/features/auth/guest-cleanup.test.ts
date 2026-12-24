import { describe, expect, it, vi } from "vitest";
import type { FilesConfig } from "@/lib/files/storage";
import { deleteExpiredGuests } from "./guest-cleanup";

const config = { endpoint: "https://r2.example" } as FilesConfig;
const file = (key: string) => ({ bucket: "modgeto-private", key });

function db(guests: { guest_id: string; files: unknown }[], refuse: string[] = []) {
  const calls: string[] = [];
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "expired_guests") return { data: guests, error: null };
    calls.push(String(args.p_guest));
    return { data: !refuse.includes(String(args.p_guest)), error: null };
  });
  return { client: { rpc } as never, calls };
}

describe("deleteExpiredGuests", () => {
  it("deletes each Guest's stored files, then the Guest", async () => {
    const order: string[] = [];
    const { client, calls } = db([
      { guest_id: "g1", files: [file("files/a"), file("files/b")] },
      { guest_id: "g2", files: [] },
    ]);
    const remove = vi.fn(async (_c: FilesConfig, _b: string, key: string) => {
      order.push(key);
    });
    expect(await deleteExpiredGuests(client, config, remove)).toEqual({
      guests: 2,
      files: 2,
      kept: 0,
    });
    expect(order).toEqual(["files/a", "files/b"]);
    expect(calls).toEqual(["g1", "g2"]);
  });

  it("keeps a Guest whose files couldn't be deleted, and carries on", async () => {
    const { client, calls } = db([
      { guest_id: "g1", files: [file("files/a")] },
      { guest_id: "g2", files: [] },
    ]);
    const remove = vi.fn(async () => {
      throw new Error("storage down");
    });
    expect(await deleteExpiredGuests(client, config, remove)).toEqual({
      guests: 1,
      files: 0,
      kept: 1,
    });
    expect(calls).toEqual(["g2"]);
  });

  it("keeps Guests with files when storage isn't set up", async () => {
    const { client, calls } = db([{ guest_id: "g1", files: [file("files/a")] }]);
    expect(await deleteExpiredGuests(client, null, vi.fn())).toEqual({
      guests: 0,
      files: 0,
      kept: 1,
    });
    expect(calls).toEqual([]);
  });

  it("counts a Guest the database declined to delete as kept", async () => {
    const { client } = db([{ guest_id: "g1", files: [] }], ["g1"]);
    expect(await deleteExpiredGuests(client, config, vi.fn())).toEqual({
      guests: 0,
      files: 0,
      kept: 1,
    });
  });
});
