import "./fixtures/maker5.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Refused, boxFields } from "./stock.js";
import { foreignOf } from "./codes.js";

test("a product without rooms refuses them; its typed DHC mark stays its own family", () => {
  assert.throws(() => boxFields({ name: "Cellar", kind: "room", spaceIri: "https://example.org/home#cellar" }), Refused);
  assert.equal(foreignOf("DHC K7Q2M9"), null, "Maker-5 prints DHC on its own dhc family");
  assert.deepEqual(foreignOf("https://portal.digitalhome.cloud/T/K7Q2M9"), { system: "dhc", value: "K7Q2M9" });
});
