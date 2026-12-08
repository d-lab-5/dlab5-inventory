// Who may do what with the inventory, apart from the tables, so the rules can
// be tested without them.
//
// An organisation (the tenant) has admins: they keep the catalogue and may do
// everything. Maker-5 stops there: every member works with every box and unit.
//
// DigitalHome.Cloud adds spaces a person works in without being an admin: a
// home's owners keep the units and places of their home (its space) and read
// the organisation's catalogue, but see nothing of its other homes. The Actor
// says so with seesSpace/worksSpace; an Actor without them is Maker-5's.

import type { Space } from "./profile.js";
import { Refused } from "./stock.js";

/** Who is asking, and what they may do. */
export interface Actor {
  /** For the log: an e-mail, or edge:<id>. */
  by: string;
  /** Organisations whose inventory this caller reads. */
  tenants: Set<string>;
  /** Edits the catalogue, receives and adjusts stock, mints codes. */
  admin(tenantId: string): boolean;
  /** May take parts for this product (it is a member, or an admin of its workspace). */
  usesSpace(space: Space): boolean;
  /**
   * Confines a caller who is not an admin to the spaces it sees: units,
   * places and their history in other spaces are hidden, and things in no
   * space (the organisation's own store) too. Absent: everything is seen.
   */
  seesSpace?(spaceId: string): boolean;
  /**
   * Lets a caller who is not an admin keep the units and places of a space:
   * receive units into it, label them, correct, retire and delete them, make
   * and delete its places. Absent: every member works everywhere, and those
   * steps stay the admins'.
   */
  worksSpace?(spaceId: string): boolean;
}

export function reads(actor: Actor, tenantId: string) {
  if (!actor.tenants.has(tenantId)) throw new Refused("You are not in that organisation.");
}

export function administers(actor: Actor, tenantId: string) {
  reads(actor, tenantId);
  if (!actor.admin(tenantId)) throw new Refused("Only the organisation's admins do that.");
}

/** Whether the caller is kept to some spaces (a home's owner, not an admin). */
export const confined = (actor: Actor, tenantId: string) =>
  Boolean(actor.seesSpace || actor.worksSpace) && !actor.admin(tenantId);

/** Whether the caller sees a thing in this space (or in none). */
export function sees(actor: Actor, tenantId: string, spaceId?: string): boolean {
  if (!actor.tenants.has(tenantId)) return false;
  if (!confined(actor, tenantId)) return true;
  const see = actor.seesSpace ?? actor.worksSpace!;
  return Boolean(spaceId) && see(spaceId!);
}

/** A thing the caller does not see is, to it, not there. */
export function mustSee(actor: Actor, tenantId: string, spaceId: string | undefined, what: string) {
  reads(actor, tenantId);
  if (!sees(actor, tenantId, spaceId)) throw new Refused(`No such ${what} in this organisation.`);
}

/**
 * Work with a thing in this space: what every member does in Maker-5
 * (check in and out, move, link, bind a code), kept to the caller's spaces
 * where it is confined.
 */
export function works(actor: Actor, tenantId: string, spaceId?: string) {
  reads(actor, tenantId);
  if (!confined(actor, tenantId)) return;
  if (!spaceId || !actor.worksSpace?.(spaceId)) throw new Refused("That is in a place you do not keep.");
}

/**
 * Keep the units and places of this space: an admin's step in Maker-5
 * (receive, mint labels, retire, delete), also a space keeper's where the
 * Actor has worksSpace.
 */
export function keeps(actor: Actor, tenantId: string, spaceId?: string) {
  reads(actor, tenantId);
  if (actor.admin(tenantId)) return;
  if (actor.worksSpace && spaceId && actor.worksSpace(spaceId)) return;
  throw new Refused(actor.worksSpace ? "That is in a place you do not keep." : "Only the organisation's admins do that.");
}
