# @dlab5/inventory

The inventory that D-LAB-5's products share: articles, units, boxes, codes and labels, the intake, orders, and the links between things. It is kept in DynamoDB, through an Actor that says who may do what.

- **Maker-5** keeps its electronics and sanitary stock with it.
- **DigitalHome.Cloud** keeps a home's equipment and its wine cellar with it.

Each product has its own tables and its own vocabulary. The rules, the store and the scanner are the same code, so a fix lands in both.

## Using it

Install it from a tag:

```sh
npm i github:d-lab-5/dlab5-inventory#v0.1.0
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

### What the profile sets

| Field | What it is |
|---|---|
| `labelHost`, `ownUrl`, `families` | The product's own labels: the host printed in the QR, the URLs read back as ours, and the mark printed before a code ("M5 K7Q2M9"). |
| `foreign` | Labels of another system. They are recognised, so the thing can be imported from there, and never bound here. |
| `categories`, `legacyCategories` | The product's two-level category list, from its ontology. |
| `rooms` | Whether places go up to rooms of the product's twin: a box of kind `room` carrying its space's IRI. |
| `connectors` | Plugs and sockets, if the product has them. |
| `spaces` | The product's workspaces, where parts are taken for a product. |
| `alias` | The product's older codes, kept working. |
| `validateSheet` | The SHACL check of a datasheet against the product's shapes. |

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
