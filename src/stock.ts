// Stock rules (ADR-0008 and ADR-0010 in maker-5-shared), kept free of AWS so
// they can be tested. store.ts turns them into DynamoDB writes.
//
// An article counts what the workspace has: onHand (in the store, reserved
// or not), reserved (taken by products, not yet used) and free (= onHand −
// reserved, kept as its own attribute so a reservation can be a CONDITIONAL
// write: free >= qty). A serialised article's counts follow its units.

import { randomInt } from "node:crypto";
import { profile } from "./profile.js";

export class Refused extends Error {}

const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const mintId = (prefix: "a" | "u" | "x" | "i" | "o") =>
  `${prefix}-${Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;
export const ARTICLE = /^a-[23456789abcdefghjkmnpqrstuvwxyz]{10}$/;
export const UNIT = /^u-[23456789abcdefghjkmnpqrstuvwxyz]{10}$/;
export const BOX = /^x-[23456789abcdefghjkmnpqrstuvwxyz]{10}$/;

/** Two levels, "top" or "top/sub", from the product's ontology (its profile). */
const CATEGORY_LIST = () => profile().categories;
const CATEGORIES = { includes: (s: string) => CATEGORY_LIST().some((c) => c.code === s) };
/** Old one-level values and what they are now (the product's). */
const isLegacy = (s: string) => Object.hasOwn(profile().legacyCategories, s);
const legacy = (s: string) => profile().legacyCategories[s];
export const categoryCodes = (): string[] => CATEGORY_LIST().map((c) => c.code);
/** A category as it is now: an old value mapped, an unknown one "other". */
export const category = (v: unknown): string => {
  const s = String(v ?? "");
  return CATEGORIES.includes(s) ? s : isLegacy(s) ? legacy(s) : "other";
};
/** Whether an article's category is the filter, or under it ("controllers" holds "controllers/sbc"). */
export const inCategory = (value: string, filter: string): boolean => {
  if (!filter) return true;
  const c = category(value), f = CATEGORIES.includes(filter) || !isLegacy(filter) ? filter : legacy(filter);
  return c === f || c.startsWith(f + "/");
};

/** The catalogue's tiles: per category (top and sub), how many articles and how many free. */
export function catalogue(articles: Array<Pick<Article, "category" | "free"> & { proposed?: unknown }>) {
  const n: Record<string, { articles: number; free: number }> = {};
  for (const c of CATEGORY_LIST()) n[c.code] = { articles: 0, free: 0 };
  for (const a of articles) {
    if (a.proposed) continue;
    const c = category(a.category);
    for (const k of new Set([c, c.split("/")[0]])) { n[k].articles += 1; n[k].free += Math.max(0, a.free || 0); }
  }
  return CATEGORY_LIST().map((c) => ({ code: c.code, top: c.top, label: c.label, ...n[c.code] }));
}
export const TRACKING = ["bulk", "serial"] as const;
export const UNITS_OF = ["pcs", "m", "g", "ml", "set"] as const;
export const UNIT_STATES = ["in-stock", "reserved", "in-use", "retired"] as const;

export type Tracking = (typeof TRACKING)[number];
export interface Article {
  tenantId: string; id: string; name: string; category: string; tracking: Tracking; unit: string;
  manufacturer?: string; mpn?: string; minStock?: number; location?: string; note?: string; datasheet?: string;
  /** Whose name is on it when the maker's is not: a distributor's own brand (AZDelivery, Joy-IT). */
  distributor?: string;
  /** The datasheet as text for people, in Markdown, beside the Turtle for agents. */
  sheetMd?: { md: string; at: string; by: string };
  /** Where it was bought (ADR-0023): "amazon.de:B0…". */
  supplierRefs?: string[];
  /**
   * The same product described elsewhere (owl:sameAs): an article of a
   * marketplace it was taken from, or of another system it was imported from.
   */
  sameAs?: string;
  onHand: number; reserved: number; free: number;
  /** How many of onHand sit in boxes (ADR-0011); never more than onHand. */
  boxed?: number;
  /** Proposed by an edge (a BOM import, ADR-0014) and not yet accepted by an
   *  admin: it has no stock, and nothing may be received or taken for it. */
  proposed?: { by: string; at: string };
  /** dhc: a device a smart home can use; m5 (the default) otherwise (ADR-0022). */
  family?: "dhc";
  /** Made by checking in an item of the intake (ADR-0022): who and when. */
  intake?: { by: string; at: string };
  /** Its documents (ADR-0024): invoices, delivery notes, service reports, datasheets. */
  files?: import("./docs.js").DocFile[];
  /** What it looks like. */
  photos?: import("./pictures.js").Picture[];
  /** Its datasheet as Turtle (ADR-0026), and one proposed and not accepted yet. */
  sheet?: { ttl: string; at: string; by: string };
  /** What it plugs in with (ADR-0029): connectors from m5:Connectors, as plugs or sockets. */
  connectors?: import("./connectors.js").ArticleConnector[];
  sheetProposed?: { ttl: string; at: string; by: string };
  /** Kept in step with its twin in another system (sync.ts): the descriptive fields, both ways. */
  sync?: boolean;
  twin?: import("./sync.js").Twin;
  updatedAt?: string;
}
export interface Unit {
  tenantId: string; id: string; articleId: string; serial?: string; state: (typeof UNIT_STATES)[number];
  spaceId?: string; parentId?: string; location?: string;
  /** The box it is in (ADR-0011), or who has it out of one. */
  boxId?: string; holder?: { by: string; at: string }; name?: string;
  firmware?: { name: string; version: string; at: string; by: string };
  /** This one unit: its rating plate, its state. */
  photos?: import("./pictures.js").Picture[];
  /** What it is linked to (link to): this power supply powers that PC. Kept on both ends. */
  links?: UnitLink[];
  /** The same links, seen from the other end: "powered by". */
  linkedBy?: UnitLinkedBy[];
}

/**
 * Link to: how one thing serves another without being inside it (inside is
 * parentId). powers (brick:feeds): a power supply, a PoE switch; connects: a
 * cable to what it plugs into; serves: anything else that works for another
 * (a remote, a dock).
 */
export const LINK_RELS = ["powers", "connects", "serves"] as const;
export type LinkRel = (typeof LINK_RELS)[number];
export const MAX_UNIT_LINKS = 16;
export interface UnitLink { rel: LinkRel; to: string; at: string; by: string }
export interface UnitLinkedBy { rel: LinkRel; from: string; at: string; by: string }

/** Whether `from` may be linked to `to` by `rel`: the relation, two different live units, not yet linked, room left. */
export function unitLink(from: Pick<Unit, "id" | "state" | "links">, to: Pick<Unit, "id" | "state" | "linkedBy">, rel: unknown): LinkRel {
  if (!(LINK_RELS as readonly string[]).includes(String(rel))) throw new Refused(`No link ${String(rel)}: powers, connects or serves.`);
  if (from.id === to.id) throw new Refused("A thing is not linked to itself.");
  if (from.state === "retired" || to.state === "retired") throw new Refused("That unit is retired.");
  if ((from.links ?? []).some((l) => l.to === to.id && l.rel === rel)) throw new Refused("Those two are linked so already.");
  if ((from.links ?? []).length >= MAX_UNIT_LINKS || (to.linkedBy ?? []).length >= MAX_UNIT_LINKS) {
    throw new Refused(`A unit has at most ${MAX_UNIT_LINKS} links.`);
  }
  return rel as LinkRel;
}

const text = (v: unknown, max: number) => {
  const s = String(v ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, max);
  return s || undefined;
};

export function qty(v: unknown, what = "A quantity"): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 1_000_000) throw new Refused(`${what} is a whole number from 1.`);
  return n;
}

/** Where an article was bought: "<shop's domain>:<its article number>", as amazon.de:B0… (ADR-0023). */
/** An Amazon order number (000-0000000-0000000): never a part's number, which it was once taken for. */
export const ORDER_NUMBER = /^\d{3}-\d{7}-\d{7}$/;
export const SUPPLIER_REF = /^[a-z0-9.-]{2,40}:[A-Z0-9][A-Z0-9-]{3,39}$/;
export const MAX_SUPPLIER_REFS = 5;

/** An article's shops, merged: no doubles, the newest last, at most five. */
export function supplierRefs(had: unknown, more: unknown = []): string[] | undefined {
  const all = [...(Array.isArray(had) ? had : []), ...(Array.isArray(more) ? more : [more])]
    .map((x) => String(x ?? "").trim()).filter(Boolean);
  for (const r of all) if (!SUPPLIER_REF.test(r)) throw new Refused(`${r} is no shop's article number (shop:NUMBER).`);
  const out = [...new Set(all)].slice(-MAX_SUPPLIER_REFS);
  return out.length ? out : undefined;
}

/** The name it goes by: the maker's, else the distributor's; none when neither is known. */
export const brandOf = (a: Pick<Article, "manufacturer" | "distributor">) => a.manufacturer || a.distributor || undefined;

/** The longest Markdown datasheet kept on an article, in characters. */
export const MAX_SHEET_MD = 20000;

/** The fields a person may set on an article; counts are never set this way. */
export function articleFields(a: Record<string, unknown>, existing?: Article) {
  const name = text(a.name ?? existing?.name, 120);
  if (!name) throw new Refused("An article needs a name.");
  const category = String(a.category ?? existing?.category ?? "other");
  if (!CATEGORIES.includes(category) && !isLegacy(category)) throw new Refused(`No category ${category}.`);
  const allowed = profile().tracking.length ? profile().tracking : [...TRACKING];
  const tracking = String(a.tracking ?? existing?.tracking ?? allowed[0]) as Tracking;
  if (!(TRACKING as readonly string[]).includes(tracking)) throw new Refused("An article is tracked in bulk or unit by unit.");
  if (!allowed.includes(tracking)) throw new Refused(`Here every article is tracked ${allowed[0] === "serial" ? "unit by unit" : "in bulk"}.`);
  if (existing && existing.tracking !== tracking && existing.onHand > 0) {
    throw new Refused("How an article is tracked cannot change while it is in stock.");
  }
  const unit = tracking === "serial" ? "pcs" : String(a.unit ?? existing?.unit ?? "pcs");
  if (!(UNITS_OF as readonly string[]).includes(unit)) throw new Refused(`No unit ${unit}.`);
  const minStock = a.minStock === undefined || a.minStock === null || a.minStock === ""
    ? existing?.minStock : Math.max(0, Math.floor(Number(a.minStock)) || 0);
  if (a.mpn !== undefined && ORDER_NUMBER.test(String(a.mpn).trim())) {
    throw new Refused(`${String(a.mpn).trim()} is an order number, not a part number: it stays with the order.`);
  }
  const datasheet = text(a.datasheet ?? existing?.datasheet, 500);
  if (datasheet && !/^https:\/\//.test(datasheet)) throw new Refused("A datasheet is an https:// link.");
  const sameAs = text(a.sameAs === null ? "" : a.sameAs ?? existing?.sameAs, 300);
  if (sameAs && !/^https:\/\/[^\s<>"{}|\\^`]+$/.test(sameAs)) throw new Refused("The same product elsewhere is an https:// IRI.");
  return {
    name, category: CATEGORIES.includes(category) ? category : legacy(category), tracking, unit, minStock, datasheet,
    manufacturer: text(a.manufacturer ?? existing?.manufacturer, 80),
    distributor: text(a.distributor ?? existing?.distributor, 80),
    mpn: text(a.mpn ?? existing?.mpn, 80),
    location: text(a.location ?? existing?.location, 80),
    note: text(a.note ?? existing?.note, 500),
    // m5, the maker's parts, or dhc, a smart-home device (ADR-0022); m5 when not said
    family: (a.family ?? existing?.family) === "dhc" ? "dhc" as const : undefined,
    supplierRefs: supplierRefs(a.supplierRefs ?? existing?.supplierRefs),
    sameAs,
    // kept in step with its twin elsewhere (sync.ts); the twin itself is set by the sync, not by a person
    sync: a.sync === undefined ? existing?.sync : a.sync === true ? true : undefined,
  };
}

/**
 * A variant's fields from the article it is copied from: all a person set,
 * but the part number and shop numbers, which are what tell variants apart;
 * the name says it is a copy until it is changed.
 */
export function duplicateFields(existing: Article) {
  const f = articleFields({}, existing);
  const name = `${f.name} (copy)`.length <= 120 ? `${f.name} (copy)` : `${f.name.slice(0, 113)} (copy)`;
  return { ...f, name, mpn: undefined, supplierRefs: undefined };
}

/**
 * Whether an article made by mistake may be deleted, and if not, why: nothing
 * of it reserved or in use, nothing installed in its units, no open order
 * line expecting it. What it simply has in stock goes with it.
 */
export function deletable(a: Pick<Article, "name" | "reserved">, x: {
  units: Array<Pick<Unit, "state">>; allocations: Array<{ reserved?: number }>; inside: number; expected: boolean;
}): string | undefined {
  if (a.reserved > 0 || x.allocations.some((l) => (l.reserved ?? 0) > 0)) return `Some of ${a.name} is reserved for a workspace: release it first.`;
  const busy = x.units.find((u) => u.state === "reserved" || u.state === "in-use");
  if (busy) return `A unit of ${a.name} is ${busy.state}: return it first.`;
  if (x.inside > 0) return "Something is installed in a unit of it: take it out first.";
  if (x.expected) return "An open order line expects it: drop that line first.";
  return undefined;
}

/**
 * Why a unit may not be deleted, or undefined. Deleting is for a unit entered
 * by mistake (under the wrong article, twice): one that is out, holds
 * something or serves another is dealt with first.
 */
export function unitDeletable(u: Pick<Unit, "state" | "holder" | "links" | "linkedBy">, inside: number): string | undefined {
  if (u.state === "reserved" || u.state === "in-use") return `That unit is ${u.state}: return it first.`;
  if (u.holder) return `That unit is checked out to ${u.holder.by}: check it in first.`;
  if (inside > 0) return "Something is installed in that unit: take it out first.";
  if ((u.links?.length ?? 0) + (u.linkedBy?.length ?? 0) > 0) return "That unit is linked to another: unlink it first.";
  return undefined;
}

/* -- articles an edge proposes (ADR-0014) ---------------------------------- */

export const MAX_PROPOSE = 50;      // in one call
export const MAX_PROPOSED = 200;    // waiting in one organisation

/** The articles of one proposal, each checked as an admin's would be. */
export function proposalFields(list: unknown) {
  if (!Array.isArray(list) || list.length === 0) throw new Refused("Propose at least one article.");
  if (list.length > MAX_PROPOSE) throw new Refused(`At most ${MAX_PROPOSE} articles at once.`);
  return list.map((a) => articleFields((a ?? {}) as Record<string, unknown>));
}

/** Stock moves only for an accepted article. */
export function accepted(a: Pick<Article, "name" | "proposed">) {
  if (a.proposed) throw new Refused(`${a.name} is proposed, not accepted yet; an admin accepts it on Materials.`);
}

/** A unit may not end up inside itself: walk the new parent's chain. */
export function wouldLoop(unitId: string, parentId: string, parentOf: (id: string) => string | undefined): boolean {
  let at: string | undefined = parentId;
  for (let i = 0; at && i < 32; i++) {
    if (at === unitId) return true;
    at = parentOf(at);
  }
  return Boolean(at);   // deeper than 32: treat as a loop
}

/** What a step does to the article's counts and the product's allocation. */
export type Step = "reserve" | "release" | "consume" | "return";
export function counts(step: Step, q: number) {
  switch (step) {
    case "reserve": return { article: { reserved: +q, free: -q, onHand: 0 }, allocation: { reserved: +q, consumed: 0 }, need: { free: q } };
    case "release": return { article: { reserved: -q, free: +q, onHand: 0 }, allocation: { reserved: -q, consumed: 0 }, need: { reserved: q } };
    case "consume": return { article: { reserved: -q, free: 0, onHand: -q }, allocation: { reserved: -q, consumed: +q }, need: { reserved: q } };
    case "return": return { article: { reserved: 0, free: +q, onHand: +q }, allocation: { reserved: 0, consumed: -q }, need: { consumed: q } };
  }
}

/** The unit's state after a step, and the state it must be in before. */
export const UNIT_STEP: Record<Step, { from: Unit["state"]; to: Unit["state"] }> = {
  reserve: { from: "in-stock", to: "reserved" },
  release: { from: "reserved", to: "in-stock" },
  consume: { from: "reserved", to: "in-use" },
  return: { from: "in-use", to: "in-stock" },
};

/* --------------------------------------------------------------- boxes ---- *
 * A box (ADR-0011 in maker-5-shared) is a cardboard box, a bag, a folder, a
 * drawer or a shelf: something with a large label that holds units, counted
 * parts and other boxes, and keeps the links and files of what is in it.
 */

/** cabinet and bench are the top of a workshop: a wall cabinet, a workbench, holding shelves and boxes. */
export const BOX_KINDS = ["box", "bag", "folder", "drawer", "shelf", "cabinet", "bench", "room"] as const;
/** A room's IRI in the product's twin (rec:Room, rec:Space). */
const SPACE_IRI = /^https:\/\/[^\s<>"{}|\\^`]{1,300}$/;
export const MAX_BATCH = 48;
/** receipt: an invoice, a delivery note or a service report (ADR-0024). */
export const LINK_KINDS = ["firmware", "cad", "schematic", "datasheet", "docs", "receipt", "repo", "other"] as const;
export const MAX_BOX_DEPTH = 8;
export const MAX_LINKS = 30;
export const MAX_FILES = 50;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export interface BoxLink { id: string; kind: (typeof LINK_KINDS)[number]; title: string; url: string; at: string; by: string }
export interface BoxFile { id: string; kind: (typeof LINK_KINDS)[number]; name: string; size: number; type: string; at: string; by: string }
export interface Box {
  tenantId: string; id: string; name: string; kind: (typeof BOX_KINDS)[number];
  parentId?: string; location?: string; spaceId?: string; note?: string;
  links?: BoxLink[]; files?: BoxFile[];
  /** A room: the space of the twin it is (only where the profile has rooms). */
  spaceIri?: string;
}

/** The fields a person sets on a box; where it sits is moveBox's. */
export function boxFields(b: Record<string, unknown>, existing?: Box) {
  const name = text(b.name ?? existing?.name, 120);
  if (!name) throw new Refused("A box needs a name.");
  const kind = String(b.kind ?? existing?.kind ?? "box");
  if (!(BOX_KINDS as readonly string[]).includes(kind)) throw new Refused(`No box kind ${kind}.`);
  if (kind === "room" && !profile().rooms) throw new Refused("No box kind room.");
  const spaceIri = kind !== "room" ? undefined : b.spaceIri === undefined ? existing?.spaceIri : String(b.spaceIri ?? "");
  if (kind === "room" && (!spaceIri || !SPACE_IRI.test(spaceIri))) throw new Refused("A room is a space of the home: pick it from the twin.");
  const spaceId = b.spaceId === undefined ? existing?.spaceId : text(b.spaceId, 40);
  return {
    name, kind: kind as Box["kind"], spaceId, ...(spaceIri ? { spaceIri } : {}),
    location: text(b.location ?? existing?.location, 80),
    note: text(b.note ?? existing?.note, 1000),
  };
}

/**
 * The names of a batch of new boxes, made with their labels at once: the
 * names given (one a line), or `n` numbered after the highest of `prefix`
 * already taken ("Box 01" … "Box 21", then "Box 22" next time), or from
 * `start`, never onto a name that is taken. Two digits,
 * so the labels sort; a number is what stays on the box while its contents
 * change.
 */
export function batchNames(b: { names?: unknown; n?: unknown; prefix?: unknown; start?: unknown }, taken: string[]): string[] {
  const given = (Array.isArray(b.names) ? b.names : String(b.names ?? "").split(/\r?\n/))
    .map((x) => text(x, 120)).filter((x): x is string => Boolean(x));
  if (given.length) {
    if (given.length > MAX_BATCH) throw new Refused(`At most ${MAX_BATCH} boxes at once.`);
    return given;
  }
  const n = Math.floor(Number(b.n));
  if (!(n >= 1 && n <= MAX_BATCH)) throw new Refused(`Between 1 and ${MAX_BATCH} boxes at once.`);
  const prefix = text(b.prefix, 60) ?? "Box";
  const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${esc} (\\d+)$`, "i");
  const top = taken.reduce((m, x) => Math.max(m, Number(re.exec(x)?.[1] ?? 0)), 0);
  const asked = b.start === undefined || b.start === null || b.start === "" ? top + 1 : Math.floor(Number(b.start));
  if (!(asked >= 1 && asked <= 9999)) throw new Refused("Numbers start at 1.");
  const names = Array.from({ length: n }, (_, i) => `${prefix} ${String(asked + i).padStart(2, "0")}`);
  const have = new Set(taken.map((x) => x.toLowerCase()));
  const twice = names.find((x) => have.has(x.toLowerCase()));
  if (twice) throw new Refused(`${twice} exists already: start after it.`);
  return names;
}

/** A link a person adds to a box: an https URL of one of the known kinds. */
export function linkFields(l: Record<string, unknown>) {
  const url = String(l.url ?? "").trim();
  if (!/^https:\/\/[^\s]{3,}$/.test(url) || url.length > 1000) throw new Refused("A link is an https:// address.");
  const kind = String(l.kind ?? "other");
  if (!(LINK_KINDS as readonly string[]).includes(kind)) throw new Refused(`No link kind ${kind}.`);
  const title = text(l.title, 120) ?? url.replace(/^https:\/\//, "").slice(0, 120);
  return { url, kind: kind as BoxLink["kind"], title };
}

/** A file's name as it is kept: no path, no control characters. */
export function fileName(name: unknown) {
  const n = String(name ?? "").split(/[\\/]/).pop()!.replace(/[\u0000-\u001f"]/g, "").trim().slice(0, 160);
  if (!n) throw new Refused("A file needs a name.");
  return n;
}

/**
 * Can `boxId` go into `parentId`? Not into itself or anything inside it, and
 * not deeper than MAX_BOX_DEPTH. `parentOf` walks up from the new parent.
 */
export function boxFits(boxId: string, parentId: string, parentOf: (id: string) => string | undefined): string | null {
  let at: string | undefined = parentId;
  let depth = 1;
  for (; at; depth++) {
    if (at === boxId) return "A box cannot go inside itself.";
    if (depth >= MAX_BOX_DEPTH) return `Boxes nest at most ${MAX_BOX_DEPTH} deep.`;
    at = parentOf(at);
  }
  return null;
}

/**
 * Which kind of place may go into which (ADR-0027): maker5 starts at the
 * cabinet (rooms come later, from DigitalHome.Cloud). A cabinet or a bench
 * goes into nothing; a shelf or a drawer only into a cabinet or a bench; a
 * box, a bag or a folder into any of these, or into another of its own. The
 * reason, or null when it fits.
 */
export const TOP_KINDS = ["cabinet", "bench"] as const;
export const BRANCH_KINDS = ["shelf", "drawer"] as const;
export function kindFits(child: string, parent: string): string | null {
  const top = (TOP_KINDS as readonly string[]).includes(child);
  const branch = (BRANCH_KINDS as readonly string[]).includes(child);
  if (child === "room") return "A room is a space of the home: it goes into no box.";
  // a room holds anything; a cabinet or a bench goes into a room and nothing else
  if (parent === "room") return null;
  if (top) return `A ${child} is a top place: it goes into no other.`;
  if (branch && !(TOP_KINDS as readonly string[]).includes(parent)) return `A ${child} goes into a cabinet or a bench.`;
  return null;
}

/** One step of where a thing is, innermost first: a unit it sits in, or a box. */
export interface PlaceStep { kind: "unit" | "box"; id: string; name: string; boxKind?: string }

/** "PC · Box 3 · Cabinet 02": where a thing is, from the place it sits in outwards. */
export const placeText = (path: PlaceStep[]) => path.map((x) => x.name).join(" · ");

/** May `q` more of an article go into boxes? Boxes never hold more than is on hand. */
export const boxable = (a: Pick<Article, "onHand" | "boxed">, q: number) => (a.boxed ?? 0) + q <= a.onHand;
