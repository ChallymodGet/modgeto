import { describe, expect, it, vi } from "vitest";
import type { FilesConfig } from "@/lib/files/storage";
import { anonymiseDeletedAccounts, deleteExpiredGuests } from "./scheduled-deletion";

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
      done: 2,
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
      done: 1,
      files: 0,
      kept: 1,
    });
    expect(calls).toEqual(["g2"]);
  });

  it("keeps Guests with files when storage isn't set up", async () => {
    const { client, calls } = db([{ guest_id: "g1", files: [file("files/a")] }]);
    expect(await deleteExpiredGuests(client, null, vi.fn())).toEqual({
      done: 0,
      files: 0,
      kept: 1,
    });
    expect(calls).toEqual([]);
  });

  it("counts a Guest the database declined to delete as kept", async () => {
    const { client } = db([{ guest_id: "g1", files: [] }], ["g1"]);
    expect(await deleteExpiredGuests(client, config, vi.fn())).toEqual({
      done: 0,
      files: 0,
      kept: 1,
    });
  });
});

describe("anonymiseDeletedAccounts", () => {
  it("deletes profile photos, then anonymises; keeps anyone whose photo can't go", async () => {
    const finished: string[] = [];
    const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
      if (name === "accounts_due_for_anonymising") {
        return {
          data: [
            { user_id: "u1", files: [{ bucket: "modgeto-public", key: "avatars/u1.png" }] },
            { user_id: "u2", files: [{ bucket: "modgeto-public", key: "avatars/u2.png" }] },
          ],
          error: null,
        };
      }
      finished.push(String(args.p_user));
      return { data: true, error: null };
    });
    const remove = vi.fn(async (_c: FilesConfig, _b: string, key: string) => {
      if (key.includes("u2")) throw new Error("storage down");
    });
    expect(await anonymiseDeletedAccounts({ rpc } as never, config, remove)).toEqual({
      done: 1,
      files: 1,
      kept: 1,
    });
    expect(finished).toEqual(["u1"]);
  });
});
