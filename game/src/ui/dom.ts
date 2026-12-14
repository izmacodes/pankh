/** Tiny DOM helper: h("div.card#id", {attrs}, ...children). */
type Child = Node | string | number | false | null | undefined | Child[];
export function h<K extends keyof HTMLElementTagNameMap>(sel: K | string, attrs: Record<string, any> = {}, ...children: Child[]): HTMLElement {
  const [tagPart, ...rest] = sel.split(/(?=[.#])/);
  const el = document.createElement(tagPart || "div");
  for (const r of rest) { if (r[0] === ".") el.classList.add(r.slice(1)); else if (r[0] === "#") el.id = r.slice(1); }
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "html") el.innerHTML = v;
    else if (k in el && k !== "list" && typeof v !== "string") (el as any)[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  const add = (c: Child) => {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  };
  children.forEach(add);
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;

export function toast(text: string, kind: "info" | "good" | "warn" = "info", ms = 3500) {
  const box = $("#toasts");
  if (!box) return;
  const t = h("div.toast." + kind, { role: "status" }, text);
  box.append(t);
  setTimeout(() => t.classList.add("out"), ms);
  setTimeout(() => t.remove(), ms + 400);
}

export const fmt = (n: number, d = 0) => (Number.isFinite(n) ? n.toFixed(d) : "–");
