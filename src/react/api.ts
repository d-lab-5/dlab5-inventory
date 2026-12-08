// The calls the components make, over the product's client (context.tsx). The
// operations are the store's (store.ts), as both products' functions name them;
// scope() adds what says which inventory a call is for.
import type { Inventory } from "./context.js";

export type LinkRel = "powers" | "connects" | "serves";
export const LINK_RELS: LinkRel[] = ["powers", "connects", "serves"];

export interface PlaceStep { kind: "unit" | "box"; id: string; name: string; boxKind?: string }
export interface UnitRow {
  id: string; tenantId: string; articleId: string; state: string; serial?: string; name?: string; location?: string;
  boxId?: string; parentId?: string; spaceId?: string; holder?: { by: string; at: string };
  boxName?: string; place?: string; articleName?: string; path?: PlaceStep[];
}
export interface BoxRow {
  id: string; tenantId: string; name: string; kind: string; parentId?: string; parentName?: string; location?: string;
  spaceId?: string; spaceIri?: string;
}
export interface ArticleRow {
  id: string; tenantId: string; name: string; category: string; tracking: "bulk" | "serial"; unit: string;
  manufacturer?: string; mpn?: string; onHand: number; boxed?: number; proposed?: boolean; sameAs?: string;
}
export interface CodeRow { pk: string; kind: string; value: string }
export interface UnitDetail {
  unit: UnitRow; article: ArticleRow | null; codes: CodeRow[]; path: PlaceStep[];
  parent: (UnitRow & { articleName?: string }) | null; children: Array<UnitRow & { articleName?: string }>;
  links: Array<{ rel: LinkRel; at: string; to: { id: string; name?: string; serial?: string } }>;
  linkedBy: Array<{ rel: LinkRel; at: string; from: { id: string; name?: string; serial?: string } }>;
  space: { id: string; name: string } | null; box: { id: string; name: string } | null;
}
export interface BoxDetail {
  box: BoxRow; path: Array<{ id: string; name: string }>; codes: CodeRow[];
  space: { id: string; name: string } | null; boxes: BoxRow[];
  units: Array<UnitRow & { articleName?: string; codes: string[]; inside: Array<UnitRow & { articleName?: string }> }>;
  lines: Array<{ articleId: string; qty: number; name?: string; unit: string }>;
}
export interface ArticleDetail {
  article: ArticleRow; units: UnitRow[]; codes: CodeRow[];
  boxes: Array<{ boxId: string; qty: number; name?: string }>;
}
export type Resolved =
  | { status: "article" | "unit" | "box"; tenantId: string; id: string; articleId?: string; code: { kind: string; value: string; serial?: string } }
  | { status: "blank"; tenantId: string; code: { kind: string; value: string }; family?: string }
  | { status: "unknown"; code?: { kind: string; value: string } }
  | { status: "foreign"; system: string; value: string };

export function api(inv: Pick<Inventory, "client" | "scope">) {
  const { client: c, scope } = inv;
  return {
    resolve: (code: string) => c.read<Resolved>("resolve", { code }),
    unit: (t: string, id: string) => c.read<UnitDetail>("unit", { ...scope(t), id }),
    box: (t: string, id: string) => c.read<BoxDetail>("box", { ...scope(t), id }),
    boxes: (t: string, q = "") => c.read<BoxRow[]>("boxes", { ...scope(t), q }),
    articles: (t: string) => c.read<ArticleRow[]>("articles", { ...scope(t) }),
    article: (t: string, id: string) => c.read<ArticleDetail>("article", { ...scope(t), id }),
    checkIn: (t: string, boxId: string, r: { unitId?: string; articleId?: string; qty?: number }) =>
      c.change("checkIn", { ...scope(t), boxId, ...r }),
    checkOut: (t: string, boxId: string, r: { unitId?: string; articleId?: string; qty?: number }) =>
      c.change("checkOut", { ...scope(t), boxId, ...r }),
    changeUnit: (t: string, unitId: string, ch: Record<string, unknown>) => c.change("changeUnit", { ...scope(t), unitId, ...ch }),
    moveBox: (t: string, id: string, to: { parentId?: string | null; location?: string }) => c.change("moveBox", { ...scope(t), id, ...to }),
    moveStock: (t: string, articleId: string, r: { fromBoxId?: string | null; toBoxId: string; qty: number }) =>
      c.change("moveStock", { ...scope(t), articleId, ...r }),
    linkUnit: (t: string, from: string, rel: LinkRel, to: string) =>
      c.change<{ connectors?: { fits: string[] } }>("linkUnit", { ...scope(t), from, rel, to }),
    unlinkUnit: (t: string, from: string, rel: LinkRel, to: string) => c.change("unlinkUnit", { ...scope(t), from, rel, to }),
    bindCode: (t: string, code: string, kind: "article" | "unit" | "box", id: string) => c.change("bindCode", { ...scope(t), code, kind, id }),
  };
}
export type Api = ReturnType<typeof api>;
