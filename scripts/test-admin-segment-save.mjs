import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(
  new URL("../src/app/api/admin/segments/[id]/route.ts", import.meta.url),
  "utf8",
);

const update = route.match(/update public\\.event_segments[\\s\\S]*?where id=\\$\\d+/);
assert.ok(update, "Admin schedule save must update an event segment by ID.");

const idPlaceholder = update[0].match(/where id=\\$(\\d+)/)?.[1];
assert.ok(idPlaceholder, "Admin schedule save must use a parameterized event ID.");

const params = route.match(/update public\\.event_segments[\\s\\S]*?\\n\\s*\\[([^\\]]+)\\]/);
assert.ok(params, "Admin schedule save must provide a parameter array.");

const values = params[1].split(",").map((value) => value.trim());
assert.equal(
  Number(idPlaceholder),
  values.length,
  "The WHERE id placeholder must point to the final event ID parameter, not the recovery-gap parameter.",
);
assert.match(
  update[0],
  /buffer_after_minutes=\\$5[\\s\\S]*?where id=\\$6/,
  "The recovery gap is parameter 5 and the event ID is parameter 6.",
);

console.log("Admin schedule save SQL parameter mapping is valid.");
