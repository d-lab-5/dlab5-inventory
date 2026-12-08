import "./fixtures/dhc.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { administers, confined, keeps, mustSee, sees, works, type Actor } from "./rights.js";
import { Refused } from "./stock.js";

// An organisation o-1 with two homes h-a and h-b. The admin keeps all of it;
// the owner of h-a keeps h-a, reads the catalogue, sees nothing of h-b.
const ORG = "o-1";
const admin: Actor = { by: "admin", tenants: new Set([ORG]), admin: () => true, usesSpace: () => false,
  seesSpace: () => false, worksSpace: () => false };
const owner: Actor = { by: "owner-a", tenants: new Set([ORG]), admin: () => false, usesSpace: () => false,
  seesSpace: (s) => s === "h-a", worksSpace: (s) => s === "h-a" };
// Maker-5's Actor: no spaces to keep, every member works everywhere
const member: Actor = { by: "member", tenants: new Set([ORG]), admin: () => false, usesSpace: () => true };
const stranger: Actor = { by: "x", tenants: new Set(["o-2"]), admin: () => true, usesSpace: () => true };

test("an organisation's admin sees and keeps every home, and the catalogue", () => {
  assert.equal(confined(admin, ORG), false);
  for (const s of ["h-a", "h-b", undefined]) {
    assert.equal(sees(admin, ORG, s), true);
    assert.doesNotThrow(() => works(admin, ORG, s));
    assert.doesNotThrow(() => keeps(admin, ORG, s));
  }
  assert.doesNotThrow(() => administers(admin, ORG));
});

test("a home's owner keeps that home, nothing of another, and only reads the catalogue", () => {
  assert.equal(confined(owner, ORG), true);
  assert.equal(sees(owner, ORG, "h-a"), true);
  assert.equal(sees(owner, ORG, "h-b"), false, "another home of the same organisation");
  assert.equal(sees(owner, ORG, undefined), false, "the organisation's own store");
  assert.doesNotThrow(() => works(owner, ORG, "h-a"));
  assert.doesNotThrow(() => keeps(owner, ORG, "h-a"));
  assert.throws(() => works(owner, ORG, "h-b"), Refused);
  assert.throws(() => keeps(owner, ORG, "h-b"), Refused);
  assert.throws(() => keeps(owner, ORG, undefined), Refused);
  assert.throws(() => mustSee(owner, ORG, "h-b", "unit"), /No such unit/, "as if it were not there");
  assert.throws(() => administers(owner, ORG), /admins/);
});

test("Maker-5's members work everywhere; receiving and minting stay the admins'", () => {
  assert.equal(confined(member, ORG), false);
  assert.equal(sees(member, ORG, "s-1"), true);
  assert.doesNotThrow(() => works(member, ORG, undefined));
  assert.throws(() => keeps(member, ORG, "s-1"), /admins/);
});

test("nobody reads another organisation", () => {
  assert.equal(sees(stranger, ORG, "h-a"), false);
  assert.throws(() => works(stranger, ORG, "h-a"), /not in that organisation/);
  assert.throws(() => keeps(stranger, ORG, "h-a"), /not in that organisation/);
});
