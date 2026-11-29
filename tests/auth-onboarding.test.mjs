import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("GitHub sign-in uses no extra OAuth scope", async () => {
  const auth = await readFile(
    new URL("../src/lib/auth-actions.ts", import.meta.url),
    "utf8"
  );
  assert.doesNotMatch(auth, /scopes\s*:/);
  assert.match(auth, /provider:\s*['"]github['"]/);
});

test("onboarding requires institution faculty and consent", async () => {
  const onboarding = await readFile(
    new URL("../src/app/onboarding/page.tsx", import.meta.url),
    "utf8"
  );
  assert.match(onboarding, /institution/);
  assert.match(onboarding, /faculty/);
  assert.match(onboarding, /privacy_consent/);
});
