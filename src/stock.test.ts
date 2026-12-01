import "./fixtures/maker5";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ARTICLE, BOX, MAX_BATCH, batchNames, MAX_BOX_DEPTH, MAX_PROPOSE, UNIT, Refused, accepted, proposalFields, boxFields, boxFits, boxable, fileName, linkFields, UNIT_STEP, articleFields, counts, deletable, unitDeletable, mintId, qty, wouldLoop, type Article, kindFits, placeText } from "./stock.js";

// Stock rules (ADR-0008, ADR-0010 in maker-5-shared).

test("ids are minted like the workspace's", () => {
  assert.match(mintId("a"), ARTICLE);
  assert.match(mintId("u"), UNIT);
});

test("every step keeps on hand = free + reserved, and asks for what it takes", () => {
  for (const s of ["reserve", "release", "consume", "return"] as const) {
    const c = counts(s, 3);
    assert.equal(c.article.onHand, c.article.free + c.article.reserved, s);
  }
  assert.deepEqual(counts("reserve", 2).need, { free: 2 });
  assert.deepEqual(counts("consume", 2).need, { reserved: 2 });
  assert.deepEqual(counts("return", 2).need, { consumed: 2 });
  assert.equal(UNIT_STEP.consume.to, "in-use");
  assert.equal(UNIT_STEP.return.to, "in-stock");
});

test("quantities are whole and positive", () => {
  assert.equal(qty("4"), 4);
  for (const bad of [0, -1, 1.5, "x", null]) assert.throws(() => qty(bad), Refused);
});

test("an article's fields: a name, a known category, and tracking fixed while in stock", () => {
  const f = articleFields({ name: "  Raspberry  Pi 1 B ", category: "controllers/sbc", tracking: "serial", unit: "m" });
  assert.equal(f.name, "Raspberry Pi 1 B");
  assert.equal(f.unit, "pcs", "a serialised article is counted in pieces");
  assert.throws(() => articleFields({ name: "" }), /needs a name/);
  assert.throws(() => articleFields({ name: "x", category: "food" }), /No category/);
  assert.throws(() => articleFields({ name: "x", datasheet: "http://example.org/a.pdf" }), /https/);
  const inStock = { name: "Card", category: "storage", tracking: "serial", onHand: 2 } as Article;
  assert.throws(() => articleFields({ tracking: "bulk" }, inStock), /cannot change/);
});

test("a unit cannot be installed in itself, however deep", () => {
  const parents: Record<string, string | undefined> = { pi: "case", case: undefined, card: "pi" };
  assert.equal(wouldLoop("card", "pi", (id) => parents[id]), false);
  assert.equal(wouldLoop("pi", "card", (id) => parents[id]), true, "the Pi into the card that sits in it");
  assert.equal(wouldLoop("case", "card", (id) => parents[id]), true);
  assert.equal(wouldLoop("x", "x", () => undefined), true);
});

// Boxes (ADR-0011 in maker-5-shared). Every name here is invented.

test("a box is minted, named and of a known kind", () => {
  assert.match(mintId("x"), BOX);
  assert.deepEqual(boxFields({ name: "  Doorbell   prototype ", kind: "box", location: "Shelf B" }),
    { name: "Doorbell prototype", kind: "box", spaceId: undefined, location: "Shelf B", note: undefined });
  assert.throws(() => boxFields({ name: "" }), Refused);
  assert.throws(() => boxFields({ name: "Crate", kind: "crate" }), Refused);
});

test("a batch of boxes: the names given, or numbered after the highest taken", () => {
  assert.deepEqual(batchNames({ names: "Wall cabinet\n  \nElectronics bench \r\nCabinet" }, []), ["Wall cabinet", "Electronics bench", "Cabinet"]);
  assert.deepEqual(batchNames({ n: 3 }, []), ["Box 01", "Box 02", "Box 03"]);
  assert.deepEqual(batchNames({ n: 2 }, ["Box 07", "box 21", "Box 3a", "Toolbox 40"]), ["Box 22", "Box 23"]);
  assert.deepEqual(batchNames({ n: 1, prefix: "Bin (A)" }, ["Bin (A) 04"]), ["Bin (A) 05"]);
  assert.deepEqual(batchNames({ n: 2, prefix: "Cabinet", start: 3 }, ["Cabinet 01", "Cabinet 02"]), ["Cabinet 03", "Cabinet 04"]);
  assert.deepEqual(batchNames({ n: 1, prefix: "Cabinet", start: "" }, ["Cabinet 01", "Cabinet 02"]), ["Cabinet 03"]);
  assert.throws(() => batchNames({ n: 2, prefix: "Cabinet", start: 2 }, ["Cabinet 01", "Cabinet 02"]), Refused, "never onto a taken name");
  assert.throws(() => batchNames({ n: 1, start: 0 }, []), Refused);
  assert.throws(() => batchNames({ n: 0 }, []), Refused);
  assert.throws(() => batchNames({ n: MAX_BATCH + 1 }, []), Refused);
  assert.throws(() => batchNames({ names: Array.from({ length: MAX_BATCH + 1 }, (_, i) => `B${i}`) }, []), Refused);
  assert.equal(boxFields({ name: "Wall cabinet", kind: "cabinet" }).kind, "cabinet");
  assert.equal(boxFields({ name: "Electronics bench", kind: "bench" }).kind, "bench");
});

test("a box never goes inside itself, and nests at most eight deep", () => {
  const up: Record<string, string> = { "x-b": "x-a", "x-c": "x-b" };
  const parentOf = (id: string) => up[id];
  assert.equal(boxFits("x-d", "x-c", parentOf), null);
  assert.match(boxFits("x-a", "x-c", parentOf) ?? "", /inside itself/);
  const deep: Record<string, string> = {};
  for (let i = 1; i < MAX_BOX_DEPTH + 2; i++) deep[`x-${i}`] = `x-${i - 1}`;
  assert.match(boxFits("x-new", `x-${MAX_BOX_DEPTH + 1}`, (id) => deep[id]) ?? "", /at most/);
});

test("boxes never hold more of an article than is on hand", () => {
  assert.ok(boxable({ onHand: 10 }, 10));
  assert.ok(boxable({ onHand: 10, boxed: 4 }, 6));
  assert.ok(!boxable({ onHand: 10, boxed: 4 }, 7));
});

test("links are https, of a known kind; file names lose their path", () => {
  assert.deepEqual(linkFields({ url: "https://example.org/doorbell/firmware", kind: "firmware" }),
    { url: "https://example.org/doorbell/firmware", kind: "firmware", title: "example.org/doorbell/firmware" });
  assert.throws(() => linkFields({ url: "http://example.org/x" }), Refused);
  assert.throws(() => linkFields({ url: "https://example.org/x", kind: "music" }), Refused);
  assert.equal(fileName("C:\\work\\doorbell.step"), "doorbell.step");
  assert.equal(fileName("../../etc/passwd"), "passwd");
  assert.throws(() => fileName("   "), Refused);
});

test("an edge proposes articles: checked like an admin's, at most 50 at once, never with stock moved", () => {
  const got = proposalFields([{ name: "Optocoupler PC817", category: "electronic" }, { name: "Step-down 12 V to 5 V" }]);
  assert.deepEqual(got.map((a) => [a.name, a.category, a.tracking]), [["Optocoupler PC817", "components", "bulk"], ["Step-down 12 V to 5 V", "other", "bulk"]]);
  assert.throws(() => proposalFields([]), Refused);
  assert.throws(() => proposalFields([{ name: "" }]), Refused);
  assert.throws(() => proposalFields([{ name: "x", category: "food" }]), Refused);
  assert.throws(() => proposalFields(Array.from({ length: MAX_PROPOSE + 1 }, (_, i) => ({ name: `p${i}` }))), Refused);
  assert.throws(() => accepted({ name: "PC817", proposed: { by: "edge:e-1", at: "2026-01-01" } }), /proposed/);
  assert.doesNotThrow(() => accepted({ name: "PC817" }));
});

test("ADR-0019: two levels of category, the old values mapped", async () => {
  const { categoryCodes, category, inCategory, catalogue } = await import("./stock.js");
  assert.ok(categoryCodes().includes("controllers") && categoryCodes().includes("controllers/sbc"));
  assert.equal(category("compute"), "controllers/sbc");
  assert.equal(category("storage"), "controllers/storage");
  assert.equal(category("media/audio"), "media/audio");
  assert.equal(category("constructor"), "other", "no prototype keys");
  assert.equal(articleFields({ name: "Card", category: "storage" }).category, "controllers/storage");
  assert.equal(inCategory("controllers/sbc", "controllers"), true);
  assert.equal(inCategory("compute", "controllers"), true, "an old value is found under its new top");
  assert.equal(inCategory("controllers/sbc", "controllers/mcu"), false);
  assert.equal(inCategory("controllersx", "controllers"), false);
  const tiles = catalogue([{ category: "controllers/sbc", free: 2 }, { category: "compute", free: 1 },
    { category: "media/audio", free: 0 }, { category: "components", free: 5, proposed: true }]);
  const of = (c: string) => tiles.find((x) => x.code === c)!;
  assert.deepEqual([of("controllers").articles, of("controllers").free, of("controllers/sbc").articles], [2, 3, 2]);
  assert.equal(of("media").articles, 1);
  assert.equal(of("components").articles, 0, "a proposed article is not counted");
  assert.equal(of("controllers").label.de, "Steuerungen & Rechner");
});

test("an article made by mistake goes, unless something of it is reserved, in use or expected", () => {
  const free = { units: [{ state: "in-stock" as const }], allocations: [{ reserved: 0 }], inside: 0, expected: false };
  assert.equal(deletable({ name: "Robot", reserved: 0 }, free), undefined);
  assert.match(deletable({ name: "Robot", reserved: 1 }, free)!, /reserved/);
  assert.match(deletable({ name: "Robot", reserved: 0 }, { ...free, allocations: [{ reserved: 2 }] })!, /reserved/);
  assert.match(deletable({ name: "Robot", reserved: 0 }, { ...free, units: [{ state: "in-use" }] })!, /in-use/);
  assert.match(deletable({ name: "Robot", reserved: 0 }, { ...free, inside: 1 })!, /installed/);
  assert.match(deletable({ name: "Robot", reserved: 0 }, { ...free, expected: true })!, /order line/);
});

test("places nest in order: cabinet on top, shelves and drawers in it, boxes anywhere below", () => {
  assert.equal(kindFits("shelf", "cabinet"), null);
  assert.equal(kindFits("drawer", "bench"), null);
  assert.equal(kindFits("box", "drawer"), null);
  assert.equal(kindFits("bag", "box"), null);
  assert.equal(kindFits("box", "cabinet"), null);
  assert.match(kindFits("cabinet", "cabinet")!, /top place/);
  assert.match(kindFits("drawer", "box")!, /cabinet or a bench/);
  assert.match(kindFits("shelf", "shelf")!, /cabinet or a bench/);
  assert.equal(placeText([{ kind: "unit", id: "u-1", name: "PC" }, { kind: "box", id: "x-1", name: "Box 3" }, { kind: "box", id: "x-2", name: "Cabinet 02" }]),
    "PC · Box 3 · Cabinet 02");
});

test("link to: a relation between two live units, once, on both ends", async () => {
  const { unitLink, MAX_UNIT_LINKS } = await import("./stock.js");
  const psu = { id: "u-aaaaaaaaaa", state: "in-use" as const };
  const pc = { id: "u-bbbbbbbbbb", state: "in-use" as const };
  assert.equal(unitLink(psu, pc, "powers"), "powers");
  assert.throws(() => unitLink(psu, pc, "feeds"), Refused);
  assert.throws(() => unitLink(psu, psu, "powers"), /itself/);
  assert.throws(() => unitLink({ ...psu, links: [{ rel: "powers", to: pc.id, at: "", by: "" }] }, pc, "powers"), /already/);
  assert.equal(unitLink({ ...psu, links: [{ rel: "powers", to: pc.id, at: "", by: "" }] }, pc, "connects"), "connects");
  assert.throws(() => unitLink(psu, { ...pc, state: "retired" }, "powers"), /retired/);
  const full = Array.from({ length: MAX_UNIT_LINKS }, (_, i) => ({ rel: "connects" as const, from: `u-${i}`, at: "", by: "" }));
  assert.throws(() => unitLink(psu, { ...pc, linkedBy: full }, "powers"), /at most/);
});

test("a unit entered by mistake is deleted, unless it is out, holds something or is linked", () => {
  const u = { state: "in-stock" as const };
  assert.equal(unitDeletable(u, 0), undefined);
  assert.equal(unitDeletable({ state: "retired" }, 0), undefined);
  assert.match(unitDeletable({ state: "in-use" }, 0)!, /return it/);
  assert.match(unitDeletable({ ...u, holder: { by: "ann@example.org", at: "2026-01-01" } }, 0)!, /checked out/);
  assert.match(unitDeletable(u, 1)!, /installed/);
  assert.match(unitDeletable({ ...u, links: [{ rel: "powers", to: "u-x", at: "2026-01-01", by: "ann@example.org" }] }, 0)!, /unlink/);
});

test("a brand is the maker's, else the distributor's; the distributor is kept", async () => {
  const { brandOf } = await import("./stock.js");
  const f = articleFields({ name: "Example board", distributor: " Example Distribution " });
  assert.equal(f.distributor, "Example Distribution");
  assert.equal(brandOf(f), "Example Distribution");
  assert.equal(brandOf({ manufacturer: "Example Maker", distributor: "Example Distribution" }), "Example Maker");
  assert.equal(brandOf({}), undefined);
  assert.equal(articleFields({ name: "Example board" }, { ...f, distributor: "Example Distribution" } as never).distributor, "Example Distribution");
});

test("a variant copies all but the part number and shop numbers, and says it is a copy", async () => {
  const { duplicateFields } = await import("./stock.js");
  const a = { ...articleFields({ name: "Example card 16 GB", category: "controllers/storage", tracking: "serial", manufacturer: "Example Maker",
    mpn: "EX-16G", supplierRefs: ["amazon.de:B0EXAMPLE1"], note: "fast" }), tenantId: "t-x", id: "a-23456789ab", onHand: 3, reserved: 0, free: 3 } as Article;
  const d = duplicateFields(a);
  assert.equal(d.name, "Example card 16 GB (copy)");
  assert.equal(d.mpn, undefined);
  assert.equal(d.supplierRefs, undefined);
  assert.equal(d.manufacturer, "Example Maker");
  assert.equal(d.tracking, "serial");
  assert.equal(d.note, "fast");
  assert.ok(!("onHand" in d));
  assert.ok(duplicateFields({ ...a, name: "x".repeat(120) }).name.length <= 120);
});
