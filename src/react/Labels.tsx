import * as React from "react";
import { Qr } from "./Qr.js";
import { useInventory } from "./context.js";

/**
 * Label sheets for A4 sticker paper, printed by the browser (ADR-0009 in
 * maker-5-shared; the layouts are digitalhome-pro-edge's labels.py, in mm).
 * Moved here from maker-5-cloud (ADR-0030); Maker-5's print queue and label
 * designer stay in its site.
 *
 *   tiny      10 mm QR and its code: an SD card, a SIM, a cable end
 *   tag       20 mm QR, code and name: a part bag, a board, a device
 *   article   70 × 37 mm: QR, name, part number, code (24 a sheet)
 *   box       63.5 × 38.1 mm (21 a sheet): a 30 mm QR read from 30 to 40 cm,
 *             the name in bold, its code and where; a room's door, a cabinet
 *   smallbox  38.1 × 21.2 mm (65 a sheet): a 17 mm QR, the name and code
 *   cable     88 × 15 mm, a flag: the face, 20 mm that wraps, then a blank
 *
 * Every label prints its code after the product's mark ("DHC K7Q2M9"); the
 * QR holds the product's URL for it. Print at 100 % ("actual size"), never
 * "fit to page". Needs the module's labels.css.
 */

export interface LabelItem { code: string; title?: string; sub?: string; family?: string }
export type Layout = "tiny" | "tag" | "article" | "box" | "smallbox" | "cable";
export const LAYOUTS: Layout[] = ["tiny", "tag", "article", "box", "smallbox", "cable"];

const SIZE: Record<Layout, { qr: number; ecc: "L" | "M" }> = {
  tiny: { qr: 10, ecc: "L" },
  tag: { qr: 20, ecc: "M" },
  article: { qr: 25, ecc: "M" },
  box: { qr: 30, ecc: "M" },
  smallbox: { qr: 17, ecc: "M" },
  cable: { qr: 12, ecc: "M" },
};
/** The cable flag: its printed face and the part that wraps the cable, in mm. */
const CABLE = { face: 34, wrap: 20 };

/** One label's content; its size and layout come from the sheet around it. */
export function Label({ x, kind }: { x: LabelItem; kind: Layout }) {
  const { labelUrl, mark } = useInventory();
  const s = SIZE[kind];
  const code = <span className="inv-label__code"><b className="inv-label__mark">{mark(x.family)}</b> {x.code}</span>;
  if (kind === "cable") {
    return (
      <div className="inv-label inv-label--cable">
        <div className="inv-cable__face" style={{ width: `${CABLE.face}mm` }}>
          <div className="inv-label__qr" style={{ width: `${s.qr}mm`, height: `${s.qr}mm` }}>
            <Qr text={labelUrl(x.code)} size="100%" ecc={s.ecc} quiet={2} label={x.code} />
          </div>
          <div className="inv-label__text">{code}{x.title && <span className="inv-label__title">{x.title}</span>}</div>
        </div>
        <div className="inv-cable__wrap" style={{ width: `${CABLE.wrap}mm` }} aria-hidden="true" />
        <div className="inv-cable__blank" style={{ width: `${CABLE.face}mm` }} />
      </div>
    );
  }
  return (
    <div className="inv-label">
      <div className="inv-label__qr" style={{ width: `${s.qr}mm`, height: `${s.qr}mm` }}>
        <Qr text={labelUrl(x.code)} size="100%" ecc={s.ecc} quiet={kind === "tiny" ? 1 : 4} label={x.code} />
      </div>
      <div className="inv-label__text">
        {code}
        {kind !== "tiny" && x.title && <span className="inv-label__title">{x.title}</span>}
        {(kind === "article" || kind === "box") && x.sub && <span className="inv-label__sub">{x.sub}</span>}
      </div>
    </div>
  );
}

/** A die-cut sheet of one layout, over the page; labels already used on the sheet are skipped. */
export function LabelSheet({ items, layout, onClose }: { items: LabelItem[]; layout: Layout; onClose: () => void }) {
  const { t } = useInventory();
  const [kind, setKind] = React.useState<Layout>(layout);
  const [skip, setSkip] = React.useState(0);
  React.useEffect(() => {
    document.body.classList.add("inv-labels-open");
    return () => document.body.classList.remove("inv-labels-open");
  }, []);
  return (
    <div className="inv-labels" role="dialog" aria-label={t("lb.title")}>
      <div className="inv-labels__bar inv-noprint">
        <strong>{t("lb.title")}</strong>
        <select className="inv-select" value={kind} onChange={(e) => setKind(e.target.value as Layout)} aria-label={t("lb.layout")}>
          {LAYOUTS.map((l) => <option key={l} value={l}>{t(`lb.${l}`)}</option>)}
        </select>
        {kind === "cable" && <span className="inv-muted">{t("lb.cable.how")}</span>}
        <label className="inv-muted">{t("lb.skip")}{" "}
          <input className="inv-input inv-input--num" type="number" min={0} max={200} value={skip}
            onChange={(e) => setSkip(Math.max(0, Number(e.target.value) || 0))} />
        </label>
        <button type="button" className="inv-button" onClick={() => window.print()}>{t("lb.print")}</button>
        <button type="button" className="inv-button inv-button--ghost" onClick={onClose}>{t("lb.close")}</button>
        <span className="inv-muted">{t("lb.hint", { n: items.length })}</span>
      </div>
      <div className={`inv-sheet inv-sheet--${kind}`}>
        {Array.from({ length: skip }, (_, i) => <div key={`skip-${i}`} className="inv-label inv-label--empty" />)}
        {items.map((x) => <Label key={x.code} x={x} kind={kind} />)}
      </div>
    </div>
  );
}
