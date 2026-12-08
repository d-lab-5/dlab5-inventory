import * as React from "react";
import { CameraScanner } from "./Scanner.js";
import { TargetPicker, type Target } from "./TargetPicker.js";
import { useInventory, message, type T } from "./context.js";
import { api, LINK_RELS, type Api, type LinkRel } from "./api.js";
import { takeOut, thingById, thingOf, type Done, type Thing } from "./things.js";

/**
 * The scanner's flows (ADR-0027, ADR-0030 in maker-5-shared), from
 * maker-5-cloud's site: Put in, Take out, Link to. Each moves a thing as soon
 * as it is scanned or picked, lists it, and can undo it. `tenantId` is the
 * organisation whose lists the pickers show.
 */

type Parts = Extract<Thing, { kind: "article" }>;
type Place = { kind: "box" | "unit"; tenantId: string; id: string; name: string };

function useFlow() {
  const inv = useInventory();
  const m = React.useMemo(() => api(inv), [inv.client, inv.scope]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const run = async (fn: () => Promise<void>) => {
    setError(""); setBusy(true);
    try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const sys = (s: string) => inv.systemName?.(s) ?? s;
  return { inv, t: inv.t, m, busy, error, setError, run, sys };
}

/** The camera reads the same label many times a second: a repeat within 3 s is not a new scan. */
function useOnce() {
  const last = React.useRef({ raw: "", at: 0 });
  return (raw: string) => {
    const now = Date.now();
    const again = raw === last.current.raw && now - last.current.at < 3000;
    last.current = { raw, at: now };
    return !again;
  };
}

/** A scanner gun types the code and ends with Enter. */
function Typed({ busy, onCode, t }: { busy: boolean; onCode: (v: string) => void; t: T }) {
  const [typed, setTyped] = React.useState("");
  return (
    <form className="inv-form" onSubmit={(e) => { e.preventDefault(); const v = typed.trim(); if (v) { setTyped(""); onCode(v); } }}>
      <input className="inv-input" placeholder={t("sc.type")} value={typed} onChange={(e) => setTyped(e.target.value)}
        aria-label={t("sc.type")} autoComplete="off" spellCheck={false} />
      <button type="submit" className="inv-button inv-button--ghost" disabled={busy || !typed.trim()}>{t("sc.open")}</button>
    </form>
  );
}

/** What was moved now, newest first, each with its undo. */
export function DoneList({ title, done, setDone, run }: {
  title: string; done: Done[]; setDone: React.Dispatch<React.SetStateAction<Done[]>>; run: (fn: () => Promise<void>) => Promise<void>;
}) {
  const { t } = useInventory();
  if (!done.length) return null;
  return (
    <div className="inv-done">
      <h2 className="inv-title">{title}</h2>
      <ul className="inv-list">
        {done.map((x, i) => (
          <li key={`${done.length - i}`}><span>{x.text}</span>{x.undo && <>{" "}
            <button type="button" className="inv-linkbutton" onClick={() => void run(async () => {
              await x.undo!(); setDone((d) => d.filter((y) => y !== x));
            })}>{t("ne.undo")}</button></>}</li>
        ))}
      </ul>
    </div>
  );
}

async function putInto(m: Api, t: T, x: Thing, to: Place, qty?: number, fromBox?: string): Promise<Done> {
  if (x.tenantId !== to.tenantId) throw new Error(t("ne.otherOrg"));
  if (x.id === to.id) throw new Error(t("ne.itself"));
  let undo: Done["undo"];
  if (x.kind === "unit") {
    if (to.kind === "box") await m.checkIn(to.tenantId, to.id, { unitId: x.id });
    else await m.changeUnit(to.tenantId, x.id, { parentId: to.id });
    const was = x.was;
    undo = was.boxId ? () => m.checkIn(x.tenantId, was.boxId!, { unitId: x.id })
      : was.parentId ? () => m.changeUnit(x.tenantId, x.id, { parentId: was.parentId })
        : undefined;
  } else if (x.kind === "box") {
    if (to.kind !== "box") throw new Error(t("ne.boxInUnit"));
    await m.moveBox(to.tenantId, x.id, { parentId: to.id });
    const was = x.was.parentId;
    undo = () => m.moveBox(x.tenantId, x.id, { parentId: was ?? null });
  } else {
    if (to.kind !== "box") throw new Error(t("ne.partsInUnit"));
    const q = Number(qty) || 1;
    await m.moveStock(to.tenantId, x.id, { fromBoxId: fromBox || null, toBoxId: to.id, qty: q });
    undo = fromBox ? () => m.moveStock(x.tenantId, x.id, { fromBoxId: to.id, toBoxId: fromBox, qty: q }) : undefined;
  }
  const what = x.kind === "article" ? `${Number(qty) || 1} ${x.unit} ${x.name}` : x.name;
  return { text: `${what} → ${to.name}`, undo };
}

/**
 * Put in: first the place (a room, a cabinet, a box, or a device), then what
 * goes in, one thing after another, until Stop. What sits inside a thing
 * goes with it. `place` starts with a place already chosen (a room's card).
 */
export function PutIn({ tenantId, place: start }: { tenantId: string; place?: Place }) {
  const { t, m, busy, error, setError, run, sys } = useFlow();
  const once = useOnce();
  const [place, setPlace] = React.useState<Place | null>(start ?? null);
  const [parts, setParts] = React.useState<Parts | null>(null);
  const [count, setCount] = React.useState("1");
  const [from, setFrom] = React.useState("");
  const [done, setDone] = React.useState<Done[]>([]);
  const [round, setRound] = React.useState(0);

  const put = async (x: Thing, to: Place, qty?: number, fromBox?: string) => {
    const line = await putInto(m, t, x, to, qty, fromBox);
    setDone((d) => [line, ...d].slice(0, 30));
  };
  const take = async (x: Thing, to: Place) => {
    if (x.id === to.id) return;   // the place's own label, read again
    if (x.kind === "article") {
      if (to.kind !== "box") throw new Error(t("ne.partsInUnit"));
      setCount("1"); setFrom(x.loose > 0 ? "" : x.boxes.find((b) => b.boxId !== to.id)?.boxId ?? "");
      setParts(x);
      return;
    }
    await put(x, to);
  };
  const scanned = (raw: string) => {
    if (!once(raw) || !place) { setRound((r) => r + 1); return; }
    const to = place;
    void run(async () => { try { await take(await thingOf(m, raw, t, sys), to); } finally { setRound((r) => r + 1); } });
  };

  return (
    <div className="inv-flow">
      {!place ? (<>
        <p className="inv-hint">{t("ne.hintPlace")}</p>
        <TargetPicker tenantId={tenantId} kinds={["box", "unit"]} anyTenant
          onPick={(x: Target) => { setError(""); setPlace({ kind: x.kind, tenantId: x.tenantId ?? tenantId, id: x.id, name: x.name }); }} />
      </>) : (<>
        <div className="inv-flow__place">
          <span className="inv-muted">{t("ne.into")}</span> <b>{place.name}</b>{" "}
          <button type="button" className="inv-button" onClick={() => { setPlace(null); setParts(null); setError(""); }}>{t("ne.stop")}</button>
        </div>
        {parts ? (
          <div className="inv-take">
            <p><span className="inv-muted">{t("ne.thing")}</span> <b>{parts.name}</b></p>
            <div className="inv-toolbar">
              <input className="inv-input inv-input--num" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} aria-label={t("ne.qty")} />
              <span>{parts.unit}</span>
              <select className="inv-select" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("ne.from")}>
                {parts.loose > 0 && <option value="">{t("ne.loose", { n: parts.loose })}</option>}
                {parts.boxes.filter((b) => b.boxId !== place.id).map((b) => <option key={b.boxId} value={b.boxId}>{t("ne.fromBox", { name: b.name ?? b.boxId, n: b.qty })}</option>)}
              </select>
              <button type="button" className="inv-button" disabled={busy} onClick={() => void run(async () => {
                await put(parts, place, Number(count), from); setParts(null); setRound((r) => r + 1);
              })}>{t("ne.putInto", { name: place.name })}</button>
              <button type="button" className="inv-button inv-button--ghost" onClick={() => setParts(null)}>{t("mt.cancel")}</button>
            </div>
          </div>
        ) : (<>
          <p className="inv-hint">{t("ne.hintThings")}</p>
          <CameraScanner key={round} auto onFound={scanned} />
          <Typed busy={busy} t={t} onCode={(v) => void run(() => thingOf(m, v, t, sys).then((x) => take(x, place)))} />
          <details className="inv-more">
            <summary>{t("ne.findThing")}</summary>
            <TargetPicker tenantId={place.tenantId} camera={false} skip={place.id} kinds={place.kind === "box" ? ["unit", "box"] : ["unit"]}
              onPick={async (x) => { await take(await thingById(m, place.tenantId, x.kind, x.id), place); }} />
          </details>
        </>)}
      </>)}
      {error && <p className="inv-error" role="alert">{error}</p>}
      <DoneList title={t("ne.done", { n: done.length })} done={done} setDone={setDone} run={run} />
    </div>
  );
}

/** Take out: scan one thing after another; each is taken out of what it is in at once. */
export function TakeOut({ tenantId }: { tenantId: string }) {
  const { t, m, busy, error, run, sys } = useFlow();
  const once = useOnce();
  const [parts, setParts] = React.useState<Parts | null>(null);
  const [count, setCount] = React.useState("1");
  const [from, setFrom] = React.useState("");
  const [done, setDone] = React.useState<Done[]>([]);
  const [round, setRound] = React.useState(0);

  const out = async (x: Thing) => {
    if (x.kind === "article") {
      if (!x.boxes.length) throw new Error(t("out.noBox", { name: x.name }));
      setCount("1"); setFrom(x.boxes[0].boxId); setParts(x);
      return;
    }
    const line = await takeOut(m, x, t);
    setDone((d) => [line, ...d].slice(0, 30));
  };
  const scanned = (raw: string) => {
    if (!once(raw)) { setRound((r) => r + 1); return; }
    void run(async () => { try { await out(await thingOf(m, raw, t, sys)); } finally { setRound((r) => r + 1); } });
  };

  return (
    <div className="inv-flow">
      {parts ? (
        <div className="inv-take">
          <p><span className="inv-muted">{t("out.parts")}</span> <b>{parts.name}</b></p>
          <div className="inv-toolbar">
            <input className="inv-input inv-input--num" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} aria-label={t("ne.qty")} />
            <span>{parts.unit}</span>
            <select className="inv-select" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("ne.from")}>
              {parts.boxes.map((b) => <option key={b.boxId} value={b.boxId}>{t("ne.fromBox", { name: b.name ?? b.boxId, n: b.qty })}</option>)}
            </select>
            <button type="button" className="inv-button" disabled={busy} onClick={() => void run(async () => {
              const line = await takeOut(m, parts, t, Number(count), from);
              setDone((d) => [line, ...d].slice(0, 30)); setParts(null); setRound((r) => r + 1);
            })}>{t("un.takeout")}</button>
            <button type="button" className="inv-button inv-button--ghost" onClick={() => setParts(null)}>{t("mt.cancel")}</button>
          </div>
        </div>
      ) : (<>
        <p className="inv-hint">{t("out.hint")}</p>
        <CameraScanner key={round} auto onFound={scanned} />
        <Typed busy={busy} t={t} onCode={(v) => void run(async () => out(await thingOf(m, v, t, sys)))} />
        <details className="inv-more">
          <summary>{t("ne.findThing")}</summary>
          <TargetPicker tenantId={tenantId} camera={false} kinds={["unit", "box"]}
            onPick={async (x) => { await out(await thingById(m, tenantId, x.kind, x.id)); }} />
        </details>
      </>)}
      {error && <p className="inv-error" role="alert">{error}</p>}
      <DoneList title={t("out.done", { n: done.length })} done={done} setDone={setDone} run={run} />
    </div>
  );
}

type End = { tenantId: string; id: string; name: string };

/**
 * Link to: scan a thing, say how it serves another (powers, connects,
 * serves), scan the other; linked at once, on both. Inside another thing is
 * Put in, not a link. When both articles list their connectors, it says
 * whether they plug together.
 */
export function LinkTo() {
  const { inv, t, m, busy, error, run, sys } = useFlow();
  const once = useOnce();
  const [from, setFrom] = React.useState<End | null>(null);
  const [rel, setRel] = React.useState<LinkRel>("powers");
  const [done, setDone] = React.useState<Array<Done & { warn?: string }>>([]);

  const unitOf = async (raw: string): Promise<End> => {
    const r = await m.resolve(raw);
    if (r.status === "foreign") throw new Error(t("sc.foreign", { system: sys(r.system) }));
    if (r.status !== "unit") throw new Error(r.status === "blank" ? t("ne.blank") : r.status === "unknown" ? t("ne.unknown") : t("lk.notUnit"));
    const d = await m.unit(r.tenantId, r.id);
    return { tenantId: r.tenantId, id: r.id, name: d.unit.name || d.article?.name || d.unit.serial || r.id };
  };
  const scanned = (raw: string) => { if (once(raw)) void run(async () => { setFrom(await unitOf(raw)); }); };
  const link = async (a: End, x: End) => {
    const got = await m.linkUnit(x.tenantId, a.id, rel, x.id);
    const fits = got.connectors;
    const warn = fits && !fits.fits.length ? t("lk.noFit") : undefined;
    const ok = fits?.fits.length && inv.connectorName ? ` (${fits.fits.map((c) => inv.connectorName!(c)).join(", ")})` : "";
    setDone((d) => [{ text: `${a.name} ${t(`lk.rel.${rel}`)} ${x.name}${ok}`, warn,
      undo: () => m.unlinkUnit(a.tenantId, a.id, rel, x.id) }, ...d].slice(0, 20));
    setFrom(null);
  };

  return (
    <div className="inv-flow">
      <p className="inv-hint">{t("lk.hint")}</p>
      <div className="inv-seg" role="radiogroup" aria-label={t("lk.how")}>
        {LINK_RELS.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={rel === r}
            className={`inv-seg__option${rel === r ? " inv-seg__option--on" : ""}`} onClick={() => setRel(r)}>{t(`lk.rel.${r}`)}</button>
        ))}
      </div>
      {from ? (
        <p><span className="inv-muted">{t("lk.from")}</span> <b>{from.name}</b> {t(`lk.rel.${rel}`)} …{" "}
          <button type="button" className="inv-linkbutton" onClick={() => setFrom(null)}>{t("mt.cancel")}</button></p>
      ) : <p className="inv-hint">{t("lk.hintFrom")}</p>}
      {from && <p className="inv-hint">{t("lk.hintTo")}</p>}
      {from ? (
        <TargetPicker key={from.id} tenantId={from.tenantId} kinds={["unit"]} skip={from.id}
          onPick={(x) => link(from, { tenantId: from.tenantId, id: x.id, name: x.name })} />
      ) : <>
        <CameraScanner key="from" auto onFound={scanned} />
        <Typed busy={busy} t={t} onCode={scanned} />
      </>}
      {error && <p className="inv-error" role="alert">{error}</p>}
      {done.length > 0 && (
        <div className="inv-done">
          <h2 className="inv-title">{t("lk.done", { n: done.length })}</h2>
          <ul className="inv-list">
            {done.map((x, i) => (
              <li key={i}><span>{x.text}</span>{x.warn && <span className="inv-error"> · {x.warn}</span>}{" "}
                <button type="button" className="inv-linkbutton" onClick={() => void run(async () => {
                  await x.undo!(); setDone((d) => d.filter((_, j) => j !== i));
                })}>{t("ne.undo")}</button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
