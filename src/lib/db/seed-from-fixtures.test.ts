import { describe, expect, it } from "vitest";
import { buildSeedSql, fixtureUuid } from "./seed-from-fixtures";

describe("local seed from the fixtures", () => {
  it("gives each fixture id one fixed, valid UUID", () => {
    expect(fixtureUuid("u-ada")).toBe(fixtureUuid("u-ada"));
    expect(fixtureUuid("u-ada")).not.toBe(fixtureUuid("u-kemi"));
    expect(fixtureUuid("u-ada")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("keeps supabase/seed.sql in step with the fixtures (regenerate: pnpm db:seed)", async () => {
    await expect(buildSeedSql()).toMatchFileSnapshot("../../../supabase/seed.sql");
  });
});
