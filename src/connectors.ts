// An article's connectors (ADR-0029 in maker-5-shared): what a cable, a power
// supply or a device plugs in with, from the ontology's m5:Connectors
// (connectors.generated.ts). Each is a plug or a socket, or not said, with a
// count: a power strip has six sockets, a Y cable two plugs on one side.

import { profile } from "./profile.js";
const vocab = () => profile().connectors;
import { Refused } from "./stock.js";

export const MAX_CONNECTORS = 20;
export const SIDES = ["plug", "socket"] as const;
export interface ArticleConnector { c: string; side?: (typeof SIDES)[number]; n?: number }

/** The codes an article may name: connectors, not their groups. */
const codes = () => new Set(vocab().filter((x) => x.group).map((x) => x.code));

export function connectorFields(raw: unknown): ArticleConnector[] {
  if (!Array.isArray(raw)) throw new Refused("Connectors are a list.");
  if (raw.length > MAX_CONNECTORS) throw new Refused(`At most ${MAX_CONNECTORS} connectors on one article.`);
  const out: ArticleConnector[] = [];
  for (const x of raw as Record<string, unknown>[]) {
    const c = String(x?.c ?? "");
    if (!codes().has(c)) throw new Refused(`No connector ${c || "without a name"}: pick one from the list.`);
    const side = x.side === undefined || x.side === null || x.side === "" ? undefined : String(x.side);
    if (side && !(SIDES as readonly string[]).includes(side)) throw new Refused("A connector is a plug or a socket.");
    const n = x.n === undefined || x.n === null || x.n === "" ? 1 : Number(x.n);
    if (!Number.isInteger(n) || n < 1 || n > 99) throw new Refused("A connector's count is 1 to 99.");
    const same = out.find((o) => o.c === c && o.side === side);
    if (same) { same.n = Math.min(99, (same.n ?? 1) + n); continue; }
    out.push({ c, ...(side ? { side: side as ArticleConnector["side"] } : {}), ...(n > 1 ? { n } : {}) });
  }
  return out;
}

/** The words an article is found by: its connectors' names in every language, and the words people use. */
export function connectorWords(list: ArticleConnector[] | undefined): string {
  if (!list?.length) return "";
  return list.map((x) => {
    const k = vocab().find((c) => c.code === x.c);
    return k ? `${k.code} ${Object.values(k.label).join(" ")} ${k.words ?? ""}` : x.c;
  }).join(" ");
}

/** A plug of the one goes into a socket of the other: the same connector, or one it fits (ontology m5:fitsInto). */
export function goesInto(plug: string, socket: string): boolean {
  return plug === socket || Boolean(vocab().find((c) => c.code === plug)?.fits?.includes(socket));
}

/**
 * Whether two articles plug together (link to): a plug of one in a socket of
 * the other, by the same code or one the plug fits (a hybrid E/F plug in a
 * French socket). Unknown when either lists no connectors.
 */
export function plugsInto(a?: ArticleConnector[], b?: ArticleConnector[]): { fits: string[] } | null {
  if (!a?.length || !b?.length) return null;
  const fits = new Set<string>();
  for (const x of a) for (const y of b) {
    if (x.side === "plug" && y.side === "socket") { if (goesInto(x.c, y.c)) fits.add(x.c); }
    else if (x.side === "socket" && y.side === "plug") { if (goesInto(y.c, x.c)) fits.add(y.c); }
    else if (!x.side || !y.side) { if (goesInto(x.c, y.c)) fits.add(x.c); else if (goesInto(y.c, x.c)) fits.add(y.c); }
  }
  return { fits: [...fits] };
}

/** An article has a connector, or one of a group's ("usb"). */
export function hasConnector(list: ArticleConnector[] | undefined, code: string): boolean {
  if (!code) return true;
  const group = vocab().find((c) => c.code === code && !c.group);
  return (list ?? []).some((x) => x.c === code || (group && vocab().find((c) => c.code === x.c)?.group === code));
}
