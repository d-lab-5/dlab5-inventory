import * as React from "react";
import { STRINGS } from "./strings.js";

/**
 * What the scanner, the labels and the flows need from the product around
 * them (ADR-0030 in maker-5-shared): how to call its inventory function, its
 * words, its label URLs and marks, and where a card opens. Maker-5 and
 * DigitalHome.Cloud each give their own; the components are the same.
 */
export interface InventoryClient {
  /** A read of the product's inventory function: `inventory(op, args)`, `materials(op, args)`. */
  read<T = unknown>(op: string, args?: Record<string, unknown>): Promise<T>;
  /** A change through the same function. */
  change<T = unknown>(op: string, args?: Record<string, unknown>): Promise<T>;
}

export interface Inventory {
  client: InventoryClient;
  /**
   * The arguments that say which inventory a call is for, given the tenant a
   * thing is in: Maker-5's { tenantId }, DigitalHome.Cloud's { homeId }.
   */
  scope(tenantId: string): Record<string, unknown>;
  lang: string;
  /** The product's words; a key it does not have falls back to STRINGS. */
  words?: Record<string, string>;
  /** The URL a label's QR holds: "HTTPS://PORTAL.DIGITALHOME.CLOUD/T/K7Q2M9". */
  labelUrl(code: string): string;
  /** The mark printed before a code: "DHC", "M5". */
  mark(family?: string): string;
  /** Another system's name, for "that is a label of …". */
  systemName?(system: string): string;
  /** How a unit's articles' connectors are named (Link to); none where a product has none. */
  connectorName?(code: string): string;
}

const Ctx = React.createContext<Inventory | null>(null);

export function InventoryProvider({ value, children }: { value: Inventory; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export type T = (key: string, vars?: Record<string, string | number>) => string;

/** The product's inventory, and its words: t("ne.into"), t("lk.done", { n: 2 }). */
export function useInventory(): Inventory & { t: T } {
  const inv = React.useContext(Ctx);
  if (!inv) throw new Error("useInventory: wrap the page in <InventoryProvider>.");
  const t = React.useCallback<T>((key, vars) => {
    const lang = (inv.lang in STRINGS ? inv.lang : "en") as keyof typeof STRINGS;
    let s = inv.words?.[key] ?? STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
    for (const [k, v] of Object.entries(vars ?? {})) s = s.split(`{${k}}`).join(String(v));
    return s;
  }, [inv]);
  return { ...inv, t };
}

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
