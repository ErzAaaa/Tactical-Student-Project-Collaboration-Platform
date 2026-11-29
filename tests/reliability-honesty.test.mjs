import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Supabase production profiles do not expose numeric reliability", async () => {
  const client = await readFile(
    new URL("../src/lib/data/supabaseClient.ts", import.meta.url),
    "utf8"
  );
  assert.match(client, /APP_MODE === "production"/);
  assert.match(client, /score: null, commitmentsCount: 0, completionRate: null/);
});

test("production project detail hides response rate", async () => {
  const page = await readFile(
    new URL("../src/app/projects/[id]/page.tsx", import.meta.url),
    "utf8"
  );
  assert.match(page, /APP_MODE === "demo"/);
  assert.match(page, /Response rate/);
});
