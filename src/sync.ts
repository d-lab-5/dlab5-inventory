/**
 * Keeping an article in step with its twin in another system (v0.8.0;
 * darkfactory ADR 0023, maker-5-shared ADR-0037): Maker-5 and
 * DigitalHome.Cloud each keep their own article, with their own id and their
 * own labels, and switch `sync` on to keep the descriptive fields the same
 * both ways. They are the same product by part number (manufacturer + MPN);
 * a unit is the same device by part number and serial.
 *
 * Pure rules here; the store applies them (store.ts: syncedArticles,
 * applyTwin, markSynced, unitBySerial).
 */
import type { Article } from "./stock.js";

/** What is kept the same. Never stock, units, codes, boxes, photos or files: those are each system's own. */
export const SYNC_FIELDS = ["name", "category", "manufacturer", "distributor", "mpn", "datasheet", "sheetMd", "supplierRefs"] as const;
export type SyncField = (typeof SYNC_FIELDS)[number];

/** The article's twin: which system, its id there, and when the two were last the same. */
export interface Twin {
  system: string;
  id: string;
  /** A link to it there, for a person. */
  url?: string;
  /** The `updatedAt` this article had when it was last the same as its twin. */
  syncedAt?: string;
}

/** What one system sends the other of an article. */
export interface SyncView {
  id: string;
  updatedAt: string;
  fields: Partial<Pick<Article, SyncField>>;
  /** Its twin's id in the receiving system, when it knows it. */
  twinId?: string;
}

export const TWIN_SYSTEM = /^[a-z][a-z0-9-]{1,30}$/;

export function twinFields(v: unknown): Twin | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const t = v as Record<string, unknown>;
  const system = String(t.system ?? "");
  const id = String(t.id ?? "").slice(0, 80);
  if (!TWIN_SYSTEM.test(system) || !id) return undefined;
  const url = typeof t.url === "string" && /^https:\/\/\S+$/.test(t.url) ? t.url.slice(0, 300) : undefined;
  const syncedAt = typeof t.syncedAt === "string" ? t.syncedAt.slice(0, 40) : undefined;
  return { system, id, ...(url ? { url } : {}), ...(syncedAt ? { syncedAt } : {}) };
}

export function syncView(a: Article & { updatedAt?: string; twin?: Twin }): SyncView {
  const fields: Record<string, unknown> = {};
  for (const f of SYNC_FIELDS) if (a[f] !== undefined) fields[f] = a[f];
  return { id: a.id, updatedAt: a.updatedAt ?? "", fields, ...(a.twin?.id ? { twinId: a.twin.id } : {}) };
}

/** Changed here since it was last the same as its twin (or never sent). */
export const changedHere = (a: { updatedAt?: string; twin?: Twin }) => !a.twin?.syncedAt || (a.updatedAt ?? "") > a.twin.syncedAt;

/** The same product: the same part number of the same maker (brand). */
export function samePart(a: Pick<Article, "manufacturer" | "distributor" | "mpn">, b: Pick<Article, "manufacturer" | "distributor" | "mpn">) {
  const n = (s?: string) => (s ?? "").toLowerCase().replace(/[\s_-]+/g, "");
  const brand = (x: typeof a) => n(x.manufacturer || x.distributor);
  return Boolean(n(a.mpn)) && n(a.mpn) === n(b.mpn) && brand(a) === brand(b);
}

/**
 * Whether an incoming view replaces this article's fields: yes unless the
 * article changed here since the last sync AND later than the incoming one
 * (then it goes the other way on the next push).
 */
export const takeIncoming = (local: { updatedAt?: string; twin?: Twin }, incoming: SyncView) =>
  !changedHere(local) || incoming.updatedAt >= (local.updatedAt ?? "");
