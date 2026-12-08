import * as React from "react";

/**
 * Help on hover, shared by Maker-5 and DigitalHome.Cloud (moved here from
 * Maker-5's components/Feedback.tsx in v0.7.0, behaviour unchanged):
 *
 *   - `data-help="…"` on any control shows its help ABOVE it after 600 ms
 *     (below only when there is no room), so it never covers what the pointer
 *     is on. Use it instead of `title`, which the browser draws over the
 *     control. Keyboard focus shows it too; Escape, a press or a scroll hides it.
 *   - The help switch turns it off for someone who knows the app. It is on by
 *     default and remembered per browser.
 *
 * Mount <HelpLayer /> once per page tree; a page needs nothing but the
 * attribute. `prefix` names the tooltip's id and class (`<prefix>-help`), the
 * switch's class (`<prefix>-helpswitch`), the storage key and the
 * `data-<prefix>-help` attribute on <html>: Maker-5 passes "mk", so its
 * styles and a person's saved choice carry over. Nothing interactive renders
 * on the server.
 */

const HELP_AFTER_MS = 600;
let prefix = "inv";
let helpOn = true;
const helpListeners = new Set<(on: boolean) => void>();

const tipId = () => `${prefix}-help`;
const storageKey = () => `${prefix}-help`;

function savedHelp(): boolean {
  try {
    return window.localStorage.getItem(storageKey()) !== "off";
  } catch {
    return true; // storage blocked: the default
  }
}

export function setHelp(on: boolean): void {
  helpOn = on;
  try {
    window.localStorage.setItem(storageKey(), on ? "on" : "off");
  } catch {
    /* storage blocked: this page only */
  }
  document.documentElement.setAttribute(`data-${prefix}-help`, on ? "on" : "off");
  helpListeners.forEach((f) => f(on));
}

export function useHelpOn(): [boolean, (on: boolean) => void] {
  // on during server rendering and the first client render, like the default
  const [on, setOn] = React.useState(true);
  React.useEffect(() => {
    helpListeners.add(setOn);
    setOn(helpOn);
    return () => {
      helpListeners.delete(setOn);
    };
  }, []);
  return [on, setHelp];
}

export interface HelpSwitchProps {
  /** The switch's words, e.g. "Help". */
  label: string;
  /** Its own help while on: what turning it off does. */
  helpOn: string;
  /** Its `title` while off: the one thing that still explains it then. */
  helpOff: string;
  className?: string;
}

/** The switch, for the app's rail or menu. */
export function HelpSwitch({ label, helpOn: whenOn, helpOff, className }: HelpSwitchProps) {
  const [on, set] = useHelpOn();
  const base = className ?? `${prefix}-helpswitch`;
  return (
    <button
      type="button"
      className={`${base}${on ? ` ${base}--on` : ""}`}
      aria-pressed={on}
      data-help={whenOn}
      title={on ? undefined : helpOff}
      onClick={() => set(!on)}
    >
      <span aria-hidden="true">?</span> {label}
    </button>
  );
}

/**
 * One tooltip for the whole document, driven by event delegation, so a
 * control rendered anywhere (a portal, a table row, a dialog) gets help by
 * carrying the attribute. Imperative on purpose: it follows the pointer
 * across components that know nothing of each other.
 */
export function HelpLayer({ prefix: p = "inv" }: { prefix?: string } = {}) {
  React.useEffect(() => {
    prefix = p;
    helpOn = savedHelp();
    document.documentElement.setAttribute(`data-${prefix}-help`, helpOn ? "on" : "off");
    helpListeners.forEach((f) => f(helpOn));

    let timer: number | undefined;
    let pending: HTMLElement | null = null;
    let shown: HTMLElement | null = null;

    const box = (target: HTMLElement): HTMLElement => {
      // inside an open modal dialog, or it would sit beneath the backdrop, and
      // inside a fullscreen element, or it would not be drawn at all
      const full = document.fullscreenElement;
      const host = target.closest("dialog[open]") ?? (full && full.contains(target) ? full : document.body);
      let el = document.getElementById(tipId());
      if (!el) {
        el = document.createElement("div");
        el.id = tipId();
        el.className = tipId();
        el.setAttribute("role", "tooltip");
      }
      if (el.parentElement !== host) host.appendChild(el);
      return el;
    };

    const hide = () => {
      window.clearTimeout(timer);
      timer = undefined;
      pending = null;
      if (shown?.getAttribute("aria-describedby") === tipId()) shown.removeAttribute("aria-describedby");
      shown = null;
      const el = document.getElementById(tipId());
      if (el) el.hidden = true;
    };

    const show = (target: HTMLElement) => {
      if (!target.isConnected || !target.dataset.help) return;
      const el = box(target);
      el.textContent = target.dataset.help;
      el.hidden = false;
      const r = target.getBoundingClientRect();
      const tip = el.getBoundingClientRect();
      const gap = 8;
      const above = r.top - tip.height - gap;
      const top = above >= 4 ? above : r.bottom + gap;
      const left = Math.min(Math.max(4, r.left + r.width / 2 - tip.width / 2), window.innerWidth - tip.width - 4);
      el.style.top = `${Math.round(top)}px`;
      el.style.left = `${Math.round(left)}px`;
      target.setAttribute("aria-describedby", tipId());
      shown = target;
    };

    const start = (target: HTMLElement | null) => {
      if (!helpOn || !target || !target.dataset.help || target === pending || target === shown) return;
      hide();
      pending = target;
      timer = window.setTimeout(() => {
        pending = null;
        show(target);
      }, HELP_AFTER_MS);
    };

    const targetOf = (ev: Event): HTMLElement | null =>
      ev.target instanceof Element ? (ev.target.closest("[data-help]") as HTMLElement | null) : null;

    const over = (ev: PointerEvent) => {
      if (ev.pointerType !== "touch") start(targetOf(ev));
    };
    const out = (ev: PointerEvent) => {
      const t = targetOf(ev);
      if (t && !(ev.relatedTarget instanceof Node && t.contains(ev.relatedTarget))) hide();
    };
    const focus = (ev: FocusEvent) => {
      const t = targetOf(ev);
      if (t && t.matches(":focus-visible")) start(t);
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") hide();
    };
    const switched = (on: boolean) => {
      if (!on) hide();
    };

    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", out);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", hide, true);
    helpListeners.add(switched);
    return () => {
      hide();
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerout", out);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", hide, true);
      helpListeners.delete(switched);
    };
  }, [p]);
  return null;
}
