import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { radii, scales, semanticGroups, shadows, typeRoles } from "./tokens";

const css = readFileSync(new URL("../../globals.css", import.meta.url), "utf8");
// Light values only: the block before the marketing dark theme.
const root = css.slice(css.indexOf(":root {"), css.indexOf(':root[data-theme="dark"]'));

function declared(block: string, name: string): string | undefined {
  const escaped = name.replace(/[-]/g, "\\-");
  return block.match(new RegExp(`--${escaped}:\\s*([^;]+);`))?.[1].trim();
}

describe("/dev/tokens matches globals.css", () => {
  it("lists every semantic colour with its light value", () => {
    for (const token of semanticGroups.flatMap((g) => g.tokens)) {
      expect(declared(root, token.name), token.name).toBe(token.value);
    }
  });

  it("lists every semantic colour the CSS declares as a Tailwind colour", () => {
    const listed = new Set(semanticGroups.flatMap((g) => g.tokens.map((t) => t.name)));
    const inline = css.slice(css.indexOf("@theme inline"), css.indexOf("/* shadcn/ui names */"));
    const mapped = [...inline.matchAll(/--color-([a-z-]+):/g)].map((m) => m[1]);
    const missing = mapped.filter((name) => name !== "overlay" && !listed.has(name));
    expect(missing).toEqual([]);
  });

  it("lists scale steps that exist", () => {
    for (const scale of scales) {
      for (const step of scale.steps) {
        expect(declared(css, `color-${scale.name}-${step}`), `${scale.name}-${step}`).toMatch(
          /^#[0-9a-f]{6}$/,
        );
      }
    }
  });

  it("matches radius, shadow and type utilities", () => {
    for (const r of radii.filter((r) => r.name !== "full")) {
      expect(declared(css, `radius-${r.name}`)).toBe(r.value);
    }
    for (const s of shadows) expect(declared(css, `shadow-${s.name}`)).toBe(s.value);
    for (const t of typeRoles) expect(css).toContain(`@utility ${t.className} {`);
  });
});
