import "./fixtures/dhc.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ForeignLabel, foreignOf, labelUrl, markOf, normalise } from "./codes.js";
import { Refused, articleFields, boxFields, kindFits } from "./stock.js";

test("a product's own labels: its host, its mark", () => {
  assert.equal(labelUrl("K7Q2M9"), "HTTPS://PORTAL.DIGITALHOME.CLOUD/T/K7Q2M9");
  assert.deepEqual(normalise("https://portal.digitalhome.cloud/T/K7Q2M9"), { kind: "m5", value: "K7Q2M9" });
  assert.deepEqual(normalise("DHC K7Q2M9"), { kind: "m5", value: "K7Q2M9" });
  assert.equal(markOf("dhc"), "DHC");
});

test("another system's label is recognised, never bound as an alias", () => {
  assert.deepEqual(foreignOf("HTTPS://MAKER5.CLOUD/T/K7Q2M9"), { system: "maker5", value: "K7Q2M9" });
  assert.deepEqual(foreignOf("https://stage.maker5.cloud/t/k7q2m9"), { system: "maker5", value: "K7Q2M9" });
  assert.deepEqual(foreignOf("M5 K7Q2M9"), { system: "maker5", value: "K7Q2M9" });
  assert.equal(foreignOf("https://portal.digitalhome.cloud/T/K7Q2M9"), null, "our own");
  assert.throws(() => normalise("HTTPS://MAKER5.CLOUD/T/K7Q2M9"), (e: unknown) => e instanceof ForeignLabel && e.label.system === "maker5");
});

test("older codes stay working as aliases", () => {
  assert.deepEqual(normalise("https://portal.digitalhome.cloud/fr/id/?t=t-abcdefghjk"), { kind: "qr", value: "tag:t-abcdefghjk" });
  assert.deepEqual(normalise("https://example.org/anything"), { kind: "qr", value: "https://example.org/anything" });
});

test("rooms: a space of the twin, at the top, holding cabinets", () => {
  const room = boxFields({ name: "Cellar", kind: "room", spaceIri: "https://example.org/home#cellar" });
  assert.equal(room.spaceIri, "https://example.org/home#cellar");
  assert.throws(() => boxFields({ name: "Cellar", kind: "room" }), Refused, "picked from the twin, never typed");
  assert.equal(boxFields({ name: "Box", kind: "box", spaceIri: "https://example.org/x" }).spaceIri, undefined);
  assert.equal(kindFits("cabinet", "room"), null);
  assert.equal(kindFits("box", "room"), null);
  assert.match(kindFits("room", "cabinet") ?? "", /no box/);
  assert.match(kindFits("cabinet", "box") ?? "", /top place/);
});

test("a home has no counted parts: every article is tracked unit by unit", () => {
  assert.equal(articleFields({ name: "Router" }).tracking, "serial", "serial by default");
  assert.equal(articleFields({ name: "Router" }).unit, "pcs");
  assert.throws(() => articleFields({ name: "Screws", tracking: "bulk" }), /unit by unit/);
});

test("an article taken from a marketplace keeps that article's IRI (owl:sameAs)", () => {
  const iri = "https://digitalhome.cloud/id/market/digitalhome-cloud/HmIP-SWDO";
  assert.equal(articleFields({ name: "Door contact", sameAs: iri }).sameAs, iri);
  assert.throws(() => articleFields({ name: "X", sameAs: "urn:x" }), /https/);
  assert.equal(articleFields({ name: "X", sameAs: null }, { sameAs: iri } as never).sameAs, undefined, "null clears it");
});
