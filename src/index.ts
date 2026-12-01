// @dlab5/inventory: the stock rules and the DynamoDB store that Maker-5 and
// DigitalHome.Cloud share. A product calls configure() once with its profile
// (profile.ts), then uses the store as its Actor allows.
export * from "./profile.js";
export * from "./stock.js";
export * from "./codes.js";
export * from "./intake.js";
export * from "./orders.js";
export * as match from "./match.js";
export * from "./docs.js";
export * from "./pictures.js";
export * from "./connectors.js";
export * from "./datasheet.js";
export * from "./templates.js";
export * as store from "./store.js";
