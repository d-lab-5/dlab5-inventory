// Datasheet templates (ADR-0031 in maker-5-shared): which characteristics an
// article's datasheet asks for, from its category. The product's ontology
// names them; the profile carries them.

import { profile, type CharacteristicItem } from "./profile.js";

/** The form for a category: every article's, then the top category's, then its own; each once. */
export function templateFor(category: string, p = profile()): CharacteristicItem[] {
  const top = category.split("/")[0];
  const byCode = new Map((p.characteristics ?? []).map((c) => [c.code, c]));
  const asks = (cat: string) => (p.sheetTemplates ?? []).find((t) => t.category === cat)?.asks ?? [];
  const codes = [...new Set([...asks(""), ...(top !== category ? asks(top) : []), ...asks(category)])];
  return codes.map((c) => byCode.get(c)).filter((c): c is CharacteristicItem => Boolean(c));
}

/** A characteristic by its IRI. */
export const characteristic = (iri: string, p = profile()) => (p.characteristics ?? []).find((c) => c.iri === iri);
