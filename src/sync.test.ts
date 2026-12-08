import "./fixtures/maker5";
import assert from "node:assert/strict";
import { test } from "node:test";
import { articleFields } from "./stock.js";
import { SYNC_FIELDS, changedHere, samePart, syncView, takeIncoming, twinFields } from "./sync.js";

// Keeping an article in step with its twin elsewhere. Every name and number is invented.

const base = { tenantId: "t-1", id: "a-aaaaaaaaaa", name: "Example switch", category: "other", tracking: "serial" as const, unit: "pcs", onHand: 2, reserved: 0, free: 2 };

test("only the descriptive fields travel, never stock, codes or photos", () => {
  const v = syncView({ ...base, manufacturer: "Example Co", mpn: "EX-1", photos: [], updatedAt: "2026-12-08T10:00:00Z" } as never);
  assert.deepEqual(Object.keys(v.fields).sort(), ["category", "manufacturer", "mpn", "name"]);
  assert.ok(!("onHand" in v.fields));
  assert.ok(SYNC_FIELDS.every((f) => !["onHand", "photos", "files", "connectors"].includes(f)));
});

test("an article changed here since the last sync is sent; one just taken is not", () => {
  assert.equal(changedHere({ updatedAt: "2026-12-08T10:00:00Z" }), true, "never sent");
  assert.equal(changedHere({ updatedAt: "2026-12-08T10:00:00Z", twin: { system: "maker5", id: "a-x", syncedAt: "2026-12-08T10:00:00Z" } }), false);
  assert.equal(changedHere({ updatedAt: "2026-12-08T11:00:00Z", twin: { system: "maker5", id: "a-x", syncedAt: "2026-12-08T10:00:00Z" } }), true);
});

test("the later change wins", () => {
  const twin = { system: "maker5", id: "a-x", syncedAt: "2026-12-08T10:00:00Z" };
  const incoming = (updatedAt: string) => ({ id: "a-x", updatedAt, fields: { name: "Other name" } });
  assert.equal(takeIncoming({ updatedAt: "2026-12-08T10:00:00Z", twin }, incoming("2026-12-08T09:00:00Z")), true, "unchanged here: taken");
  assert.equal(takeIncoming({ updatedAt: "2026-12-08T12:00:00Z", twin }, incoming("2026-12-08T11:00:00Z")), false, "changed here later: kept");
  assert.equal(takeIncoming({ updatedAt: "2026-12-08T11:00:00Z", twin }, incoming("2026-12-08T12:00:00Z")), true, "changed there later: taken");
});

test("the same product is the same part number of the same brand", () => {
  assert.equal(samePart({ manufacturer: "Example Co", mpn: "EX-1" }, { manufacturer: "example co", mpn: "ex1" }), true);
  assert.equal(samePart({ manufacturer: "Example Co", mpn: "EX-1" }, { manufacturer: "Other", mpn: "EX-1" }), false);
  assert.equal(samePart({ distributor: "Example Brand", mpn: "EX-1" }, { manufacturer: "Example Brand", mpn: "EX-1" }), true);
  assert.equal(samePart({ manufacturer: "Example Co" }, { manufacturer: "Example Co" }), false, "no part number, no match");
});

test("a twin names a system and an id; anything else is no twin", () => {
  assert.deepEqual(twinFields({ system: "maker5", id: "a-x", url: "https://example.org/a" }), { system: "maker5", id: "a-x", url: "https://example.org/a" });
  assert.equal(twinFields({ system: "Bad System", id: "a-x" }), undefined);
  assert.equal(twinFields({ system: "maker5" }), undefined);
  assert.equal(twinFields(null), undefined);
  assert.equal(twinFields({ system: "maker5", id: "a-x", url: "javascript:alert(1)" })?.url, undefined);
});

test("a person switches it on and off; leaving it out keeps it", () => {
  assert.equal(articleFields({ name: "Example", sync: true }).sync, true);
  assert.equal(articleFields({ name: "Example" }, { ...base, sync: true } as never).sync, true);
  assert.equal(articleFields({ name: "Example", sync: false }, { ...base, sync: true } as never).sync, undefined);
});
