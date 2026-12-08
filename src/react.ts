// @dlab5/inventory/react: the scanner, the label sheets and the scanner's flows
// (Put in, Take out, Link to) that Maker-5 and DigitalHome.Cloud show alike
// (ADR-0030 in maker-5-shared). Wrap a page in <InventoryProvider> with the
// product's client and words; import "@dlab5/inventory/labels.css" once.
export * from "./react/context.js";
export * from "./react/api.js";
export * from "./react/things.js";
export { CameraScanner, NfcReader, hasNfc, writeTag } from "./react/Scanner.js";
export { Qr, qrPath, qrModules } from "./react/Qr.js";
export { Label, LabelSheet, LAYOUTS, type LabelItem, type Layout } from "./react/Labels.js";
export { TargetPicker, matchesArticle, type Target } from "./react/TargetPicker.js";
export { PutIn, TakeOut, LinkTo, DoneList } from "./react/Flows.js";
export { STRINGS } from "./react/strings.js";
export { HelpLayer, HelpSwitch, useHelpOn, setHelp, type HelpSwitchProps } from "./react/Help.js";
