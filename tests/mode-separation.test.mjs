import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("demo-only UI is guarded by APP_MODE", async () => {
  const shell = await readFile(
    new URL("../src/components/AppShell.tsx", import.meta.url),
    "utf8"
  );

  assert.match(shell, /\{isDemoMode \? \(/);
  assert.match(shell, /\{isDemoMode && isMock \?/);
  assert.doesNotMatch(shell, /<div[^>]*Demo build/);
  const demoBranch = shell.indexOf("{isDemoMode && isMock ? (");
  assert.ok(demoBranch >= 0);
  assert.ok(shell.indexOf("Reset demo data", demoBranch) > demoBranch);
});

test("production mode rejects mock data", async () => {
  const config = await readFile(
    new URL("../src/lib/config.ts", import.meta.url),
    "utf8"
  );

  assert.match(config, /APP_MODE === "production" && DATA_SOURCE === "mock"/);
  assert.match(config, /cannot use mock data/);
});
