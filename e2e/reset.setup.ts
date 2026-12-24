import { execFileSync } from "node:child_process";
import { test as setup } from "@playwright/test";

// A fresh local database (migrations and seed) before each device's journeys.
setup("reset the local database", async () => {
  setup.setTimeout(300_000);
  execFileSync("pnpm", ["exec", "supabase", "db", "reset"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
});
