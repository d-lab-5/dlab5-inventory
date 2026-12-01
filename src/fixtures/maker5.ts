// A profile shaped like Maker-5's, for the tests: its categories and
// connectors (copied from its generated lists), its hosts and families, and
// DigitalHome.Cloud as the foreign system.
import { configure } from "../profile.js";
import { CATEGORY_LIST } from "./categories.generated.js";
import { CONNECTOR_LIST } from "./connectors.generated.js";
import { CHARACTERISTICS, SHEET_TEMPLATES } from "./sheetTemplates.generated.js";
import { validateAbox } from "./validate.js";

export const MAKER5 = configure({
  labelHost: "MAKER5.CLOUD",
  ownUrl: /^https?:\/\/(?:[a-z0-9-]+\.)*(?:maker5\.cloud|maker-5\.cloud|amplifyapp\.com)\/t\/([0-9a-z]{6})\/?$/i,
  foreign: [{ system: "dhc", url: /^https?:\/\/(?:[a-z0-9-]+\.)*digitalhome\.cloud\/t\/([0-9a-z]{6})\/?$/i, mark: "DHC" }],
  families: [{ code: "m5", mark: "M5" }, { code: "dhc", mark: "DHC" }],
  categories: CATEGORY_LIST as never,
  legacyCategories: {
    compute: "controllers/sbc", storage: "controllers/storage", electronic: "components", mechanical: "mechanical",
    cable: "cables", consumable: "consumables", tool: "tools", other: "other",
  },
  connectors: CONNECTOR_LIST as never,
  characteristics: CHARACTERISTICS,
  sheetTemplates: SHEET_TEMPLATES,
  validateSheet: validateAbox,
});
