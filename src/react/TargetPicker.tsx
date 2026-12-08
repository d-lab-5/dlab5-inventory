import * as React from "react";
import { CameraScanner } from "./Scanner.js";
import { useInventory, message } from "./context.js";
import { api, type ArticleRow, type BoxRow, type UnitRow } from "./api.js";

/**
 * Where a thing goes, or what it serves: scan the target's label, or find it
 * by a few words. Places are listed with where they sit; a unit is found by
 * its article (a PC, a TV), then picked among that article's units. No codes
 * to type: the camera reads them, the list names them. From maker-5-cloud
 * (ADR-0030).
 */

export type Target = { kind: "box" | "unit"; id: string; name: string; tenantId?: string };
type Kind = Target["kind"];

const LIMIT = 12;

/** Every word typed appears in the article's name, maker, part number or category. */
export const matchesArticle = (a: ArticleRow, q: string) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${a.name} ${a.manufacturer ?? ""} ${a.mpn ?? ""} ${a.category}`.toLowerCase();
  return words.every((w) => hay.includes(w));
};

export function TargetPicker({ tenantId, kinds, skip, onPick, auto = true, camera = true, anyTenant = false }: {
  tenantId: string; kinds: Kind[]; skip?: string; onPick: (t: Target) => void | Promise<void>; auto?: boolean;
  /** false: the list only, where the page has its own camera */
  camera?: boolean;
  /** a scanned label of another of the person's organisations is taken, with its tenant */
  anyTenant?: boolean;
}) {
  const inv = useInventory();
  const { t } = inv;
  const m = React.useMemo(() => api(inv), [inv.client, inv.scope]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = React.useState("");
  const [boxes, setBoxes] = React.useState<BoxRow[]>([]);
  const [articles, setArticles] = React.useState<ArticleRow[]>([]);
  const [open, setOpen] = React.useState<string>("");
  const [units, setUnits] = React.useState<UnitRow[]>([]);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (kinds.includes("box")) m.boxes(tenantId).then(setBoxes).catch(() => setBoxes([]));
    if (kinds.includes("unit")) m.articles(tenantId).then((a) => setArticles(a.filter((x) => x.tracking === "serial" && !x.proposed))).catch(() => setArticles([]));
  }, [tenantId]);   // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    setUnits([]);
    if (open) m.article(tenantId, open).then((d) => setUnits(d.units.filter((u) => u.state !== "retired" && u.id !== skip))).catch((e) => setError(message(e)));
  }, [open, tenantId, skip]);   // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (x: Target) => {
    setError(""); setBusy(true);
    try { await onPick(x); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const scanned = async (raw: string) => {
    setError("");
    try {
      const r = await m.resolve(raw);
      if (r.status === "foreign") throw new Error(t("sc.foreign", { system: inv.systemName?.(r.system) ?? r.system }));
      if ((r.status === "box" || r.status === "unit") && kinds.includes(r.status)) {
        if (r.tenantId !== tenantId && !anyTenant) throw new Error(t("ne.otherOrg"));
        if (r.id === skip) return;   // the camera read the thing's own label again
        const name = r.status === "box" ? (await m.box(r.tenantId, r.id)).box.name
          : await m.unit(r.tenantId, r.id).then((d) => d.unit.name || d.article?.name || d.unit.serial || r.id);
        await pick({ kind: r.status, id: r.id, name, tenantId: r.tenantId });
        return;
      }
      throw new Error(kinds.includes("box") ? t("ne.notPlace") : t("tp.notDevice"));
    } catch (e) { setError(message(e)); }
  };

  const words = q.trim().toLowerCase();
  const shownBoxes = boxes.filter((b) => b.id !== skip && (!words || `${b.name} ${b.parentName ?? ""} ${b.location ?? ""} ${t(`bx.kind.${b.kind}`)}`.toLowerCase().includes(words))).slice(0, LIMIT);
  const shownArticles = articles.filter((a) => matchesArticle(a, q)).slice(0, LIMIT);
  const where = (u: UnitRow) => u.place ?? u.boxName ?? u.location ?? "";

  return (
    <div className="inv-target">
      {camera && <CameraScanner auto={auto} onFound={(raw) => void scanned(raw)} />}
      <input className="inv-input" type="search" placeholder={t("tp.find")} aria-label={t("tp.find")} value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(""); }} autoComplete="off" />
      {kinds.includes("box") && shownBoxes.length > 0 && (
        <ul className="inv-list">
          {shownBoxes.map((b) => (
            <li key={b.id} className="inv-list__row">
              <span><strong>{b.name}</strong> <span className="inv-muted">· {t(`bx.kind.${b.kind}`)}{b.parentName ? ` · ${b.parentName}` : b.location ? ` · ${b.location}` : ""}</span></span>
              <button type="button" className="inv-button inv-button--ghost" disabled={busy} onClick={() => void pick({ kind: "box", id: b.id, name: b.name, tenantId })}>{t("tp.pick")}</button>
            </li>
          ))}
        </ul>
      )}
      {kinds.includes("unit") && (
        <ul className="inv-list">
          {shownArticles.map((a) => (
            <li key={a.id} className="inv-list__row inv-list__row--wrap">
              <button type="button" className="inv-linkbutton" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? "" : a.id)}>
                {open === a.id ? "▾" : "▸"} <strong>{a.name}</strong> <span className="inv-muted">· {a.onHand}</span></button>
              {open === a.id && (
                <ul className="inv-list">
                  {units.length === 0 && <li className="inv-muted">{t("un.which.none")}</li>}
                  {units.map((u) => (
                    <li key={u.id} className="inv-list__row">
                      <span>{u.name || u.serial || u.id}{where(u) && <span className="inv-muted"> · {where(u)}</span>}</span>
                      <button type="button" className="inv-button inv-button--ghost" disabled={busy}
                        onClick={() => void pick({ kind: "unit", id: u.id, name: u.name || a.name, tenantId })}>{t("tp.pick")}</button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {words && !shownBoxes.length && !shownArticles.length && <p className="inv-muted">{t("tp.none")}</p>}
      {error && <p className="inv-error" role="alert">{error}</p>}
    </div>
  );
}
