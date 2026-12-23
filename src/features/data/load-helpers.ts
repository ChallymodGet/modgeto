/** Small server loaders that several screens share. */
import "server-only";
import type { Participant } from "@/lib/domain";
import type { RequestDetail } from "@/types";
import { repositories } from "./index";

/**
 * Names by user id for the people on the other side of a Request or Project:
 * Clients by full name ("Client" if unknown), Creatives by display name
 * ("Creative" if unknown). Duplicate ids are looked up once.
 */
export async function loadParticipantNames(
  role: Participant,
  ids: Iterable<string>,
): Promise<Record<string, string>> {
  const unique = [...new Set(ids)];
  const names = await repositories.users.namesFor(unique);
  return Object.fromEntries(
    unique.map((id) => {
      const n = names[id];
      return [
        id,
        role === "CLIENT"
          ? (n?.fullName ?? "Client")
          : (n?.displayName ?? n?.fullName ?? "Creative"),
      ] as const;
    }),
  );
}

/** Full details for a list of Requests, skipping any that can't be found. */
export async function loadRequestDetails(requests: readonly { id: string }[]) {
  const details = await Promise.all(requests.map((r) => repositories.requests.getDetail(r.id)));
  return details.filter((d): d is RequestDetail => d !== null);
}
