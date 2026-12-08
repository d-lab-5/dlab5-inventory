# @dlab5/inventory

The inventory that D-LAB-5's products share: articles, units, boxes, codes and labels, the intake, orders, and the links between things. It is kept in DynamoDB, through an Actor that says who may do what.

- **Maker-5** keeps its electronics and sanitary stock with it.
- **DigitalHome.Cloud** keeps a home's equipment and its wine cellar with it.

Each product has its own tables and its own vocabulary. The rules, the store and the scanner are the same code, so a fix lands in both.

## Using it

Install it from a tag:

```sh
npm i github:d-lab-5/dlab5-inventory#v0.2.0
```

Configure it once, when a function starts. Everything a product decides is in its profile (`src/profile.ts`):

```ts
import { configure } from "@dlab5/inventory/profile";

configure({
  labelHost: "INVENTORY.EXAMPLE.ORG",
  ownUrl: /^https?:\/\/(?:[a-z0-9-]+\.)*inventory\.example\.org\/t\/([0-9a-z]{6})\/?$/i,
  foreign: [{ system: "other", url: /^https?:\/\/other\.example\.org\/t\/([0-9a-z]{6})\/?$/i, mark: "OT" }],
  families: [{ code: "inv", mark: "INV" }],
  categories: [{ code: "other", top: null, label: { en: "Other" } }],
  rooms: true,
});
```

Then use the store as an Actor:

```ts
import * as store from "@dlab5/inventory/store";

await store.resolve(actor, "HTTPS://INVENTORY.EXAMPLE.ORG/T/K7Q2M9");
```

An Actor's `admin(tenant)` keeps everything of a tenant. A product whose people keep only some spaces of a tenant adds `seesSpace(spaceId)` and `worksSpace(spaceId)` (`src/rights.ts`): such a person sees and works the units, places and codes of those spaces, reads the catalogue, and changes nothing else. Without them an Actor is as before.

### The web side

`@dlab5/inventory/react` (React 18; `qrcode-generator` and `@zxing/library` as peers) has the camera and NFC scanner, the QR, the label sheets and the scanner's flows Put in, Take out and Link to. Wrap a page in `<InventoryProvider>` with the product's client (`read(op, args)`, `change(op, args)`), a `scope(tenantId)` that says which inventory a call is for, its label URL and mark, and its words (a key it lacks falls back to the module's en/de/fr). Import `@dlab5/inventory/labels.css` once: it holds the label geometry and print rules; the product styles the `.inv-*` buttons and inputs.

Help on hover is here too, for the whole app and not only the inventory: mount `<HelpLayer />` once and any control with `data-help="…"` shows that sentence above it after a moment (keyboard focus shows it too); `<HelpSwitch label helpOn helpOff />` turns it off, remembered per browser. `prefix` (default `inv`) names the tooltip (`#<prefix>-help`, `.<prefix>-help`), the switch's class and the storage key; the product styles both.

### What the profile sets

| Field | What it is |
|---|---|
| `labelHost`, `ownUrl`, `families` | The product's own labels: the host printed in the QR, the URLs read back as ours, and the mark printed before a code ("M5 K7Q2M9"). |
| `foreign` | Labels of another system. They are recognised, so the thing can be imported from there, and never bound here. |
| `categories`, `legacyCategories` | The product's two-level category list, from its ontology. |
| `rooms` | Whether places go up to rooms of the product's twin: a box of kind `room` carrying its space's IRI. |
| `connectors` | Plugs and sockets, if the product has them. |
| `spaces` | The product's spaces: Maker-5's workspaces, where parts are taken for a product; DigitalHome.Cloud's homes. |
| `tracking` | Which trackings an article may have: `["bulk", "serial"]` (the default), or `["serial"]` where every thing is one unit (DigitalHome.Cloud). |
| `spacesFollowPlaces` | Whether a unit put into a place of another space becomes that space's (a device carried into another home). Default `false`. |
| `alias` | The product's older codes, kept working. |
| `validateSheet` | The SHACL check of a datasheet against the product's shapes. |

### Keeping an article in step with another system

`sync.ts` and four store functions keep the descriptive fields of an article
(`SYNC_FIELDS`: name, category, maker, distributor, part number, datasheet,
shop numbers) the same in two systems that each keep their own article, id,
stock, units and labels. A person switches `sync` on; the other system reads
`syncedArticles` (what changed here since the last sync), writes with
`applyTwin` (matched by the twin's id, else by part number; the later change
wins) and confirms with `markSynced`. `findUnitBySerial` finds the same
device by article and serial. Maker-5 and DigitalHome.Cloud use it
(maker-5-shared ADR-0037, darkfactory ADR 0023).

### Tables

A product passes its table names in the environment:
- `ARTICLES_TABLE_NAME`
- `UNITS_TABLE_NAME`
- `ALLOCATIONS_TABLE_NAME`
- `MOVEMENTS_TABLE_NAME`
- `CODES_TABLE_NAME`
- `BOXES_TABLE_NAME`
- `BOXSTOCK_TABLE_NAME`
- `INTAKE_TABLE_NAME`
- `ORDERS_TABLE_NAME`
- `OBJECT_BUCKET_NAME`

Their keys and indexes are listed at the top of `src/store.ts`.

## Developing

```sh
npm ci
npm test         # the rules, codes, intake, orders, links (node:test)
npm run typecheck
npm run build    # dist/, also run on install from git
```

The tests run against two profiles in `src/fixtures/`, one shaped like each product.

The decisions behind it are in each product's docs:
- maker-5-shared, ADR-0030;
- DigitalHome.Cloud, `docs/adr/0021`.

## Licence

AGPL-3.0-only, as Maker-5, where the code began.
