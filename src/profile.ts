// The product's side of the inventory. Maker-5 and DigitalHome.Cloud keep the
// same rules and tables in the same shape; what differs is set here once, when
// a function starts (configure), and read wherever it matters (profile()):
//
//   the label's host and the hosts whose /T/ codes are ours;
//   other systems whose labels are recognised as theirs (to import, not bind);
//   the families of our codes and the mark each prints;
//   the categories (a two-level SKOS list from the product's ontology);
//   whether places go up to rooms of the product's twin;
//   how articles are tracked (in bulk, unit by unit, or only unit by unit);
//   whether units take on the space of the place they are put in;
//   the product's own adapters: its workspaces (spaces), connectors, and the
//   SHACL check of a datasheet.

export interface CategoryItem { code: string; top: string | null; label: Record<string, string> }
export interface ConnectorItem { code: string; group?: string; label: Record<string, string>; words?: string; hint?: Record<string, string>;
  /** the other sockets its plug goes into: a hybrid E/F plug into a German and a French one */
  fits?: string[] }
/** What a datasheet value means (ADR-0031 in maker-5-shared): one characteristic of a template. */
export interface CharacteristicItem {
  code: string; iri: string; label: Record<string, string>; kind: "number" | "range" | "text" | "choice" | "yesno";
  unitCode?: string; unitText?: string; match?: { kind: "exact" | "close"; iri: string };
  choices?: Array<{ code: string; label: Record<string, string> }>;
}
/** The characteristics a category's datasheet asks for; category "" is every article's. */
export interface SheetTemplateItem { category: string; asks: string[] }
export interface Space { id: string; tenantId: string; tenantName?: string; name: string; kind: "shared" | "private" }

export interface Foreign {
  /** The other system's name, as the scanner shows it: "maker5", "dhc". */
  system: string;
  /** Its label URLs: the six-character code is group 1. */
  url: RegExp;
  /** The mark it prints before a code ("M5 K7Q2M9"), when typed. */
  mark?: string;
}

export interface FamilyItem { code: string; mark: string }

export interface Profile {
  /** Printed into a label's QR, in capitals: "MAKER5.CLOUD". */
  labelHost: string;
  /** URLs whose /t/<code> is one of our codes. */
  ownUrl: RegExp;
  /** Labels of other systems: recognised, never bound as an alias. */
  foreign: Foreign[];
  /** Our code families; the first is the default. */
  families: FamilyItem[];
  /** The category list; "other" must be in it. */
  categories: CategoryItem[];
  /** Old one-level category values and what they are now. */
  legacyCategories: Record<string, string>;
  /** Places may sit in a room of the twin (a box of kind "room" carrying its space's IRI). */
  rooms: boolean;
  /**
   * How articles may be tracked; the first is the default. ["serial"] where
   * every thing is its own unit (a home's devices: no counted parts).
   */
  tracking: Array<"bulk" | "serial">;
  /**
   * Places belong to spaces (a room to its home), and a unit put into a
   * place takes on its space. Off where spaces are workspaces that reserve
   * parts (Maker-5): there a unit's space is its reservation.
   */
  spacesFollowPlaces: boolean;
  /** Connectors (ADR-0029 in maker-5-shared); empty where a product has none. */
  connectors: ConnectorItem[];
  /** Datasheet characteristics and templates (ADR-0031); none where a product has none. */
  characteristics?: CharacteristicItem[];
  sheetTemplates?: SheetTemplateItem[];
  /** The product's workspaces, where parts are taken for a product; none in a home. */
  spaces: {
    get(id: string): Promise<Space | null>;
    ofTenant(tenantId: string): Promise<Space[]>;
    /** When an edge last used each space; and whether that is recent. */
    seen(tenantId: string): Promise<Record<string, string>>;
    active(at: string | undefined, now: number): boolean;
  };
  /**
   * The product's older codes, kept working as aliases: a text they are
   * stored under ("tag:t-…" for a DHC /id/?t= tag), or null.
   */
  alias(raw: string): string | null;
  /** A datasheet's Turtle against the product's shapes. */
  validateSheet(ttl: string): Promise<{ ok: boolean; problems: string[] }>;
}

const LOCAL = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/t\/([0-9a-z]{6})\/?$/i;

const none: Profile = {
  labelHost: "EXAMPLE.ORG",
  ownUrl: LOCAL,
  foreign: [],
  families: [{ code: "m5", mark: "M5" }],
  categories: [{ code: "other", top: "other", label: { en: "Other" } }],
  legacyCategories: {},
  rooms: false,
  tracking: ["bulk", "serial"],
  spacesFollowPlaces: false,
  connectors: [],
  spaces: { get: async () => null, ofTenant: async () => [], seen: async () => ({}), active: () => false },
  alias: () => null,
  validateSheet: async () => ({ ok: true, problems: [] }),
};

let current: Profile = none;

/** Set once, at a function's start, before any call. */
export function configure(p: Partial<Profile>): Profile {
  current = { ...none, ...p };
  return current;
}

export const profile = (): Profile => current;

/** Whether a URL is a label of ours: the product's own hosts, or a local test page. */
export const ownUrl = (s: string) => current.ownUrl.exec(s) ?? LOCAL.exec(s);
