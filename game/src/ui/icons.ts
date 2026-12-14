/**
 * Inline SVG icons (instead of emoji, which render as empty boxes on some Windows PCs).
 * 24×24, stroke = currentColor, decorative (aria-hidden) — every button also has text.
 */
const P: Record<string, string> = {
  spark: '<path d="M12 2l2.2 6.3L20 10l-5.8 1.7L12 18l-2.2-6.3L4 10l5.8-1.7z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.5 16.5c.8-1.8 2-2.6 3.5-2.6s2.7.8 3.5 2.6M14.5 10h4M14.5 13.5h3"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  kite: '<path d="M12 2l7 8-7 10-7-10z"/><path d="M12 2v18M5 10h14"/><path d="M12 20c-1 1.5 1 2 0 3"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  people: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c.6-3.4 2.8-5.2 5.5-5.2s4.9 1.8 5.5 5.2M14 15.2c.9-.6 1.9-.9 3-.9 2.3 0 4 1.5 4.5 4.5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9.5 17h5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M7 15l4-4 3 3 5-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  diya: '<path d="M3 14c2 4 5 5 9 5s7-1 9-5z"/><path d="M12 13c-2-2-1-5 0-8 1 3 2 6 0 8z"/>',
  bird: '<path d="M2 12c4-1 6-5 10-5 2 0 3 1 4 2l5-1-3 3c0 5-4 8-9 8-3 0-5-1-7-3 3 0 5-1 6-3-3 1-5 0-6-1z"/>',
  feather: '<path d="M20 4C12 4 6 9 5 18l-1 3"/><path d="M20 4c0 8-5 13-13 13M9 13h5M12 9h5"/>',
  gamepad: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="16" cy="11" r=".8"/><circle cx="18" cy="13.5" r=".8"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/>',
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10M10 20v-6h4v6"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 1.5 2.4 2.2 4 2.2s3-.7 4-2.2M9 9.5v.5M15 9.5v.5"/>',
  switch: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>',
  speaker: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  brush: '<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 2 2 7 2 9-1 1-2 1-4-2-6z"/>',
  sticker: '<path d="M4 4h16v10l-6 6H4z"/><path d="M14 20v-6h6M8.5 9.5v.5M14.5 9.5v.5M8.5 13c1 1 2 1.5 3 1.5"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.5M10 10h.5M14 10h.5M18 10h.5M7 14h10"/>',
  head: '<circle cx="12" cy="9" r="5"/><path d="M5 21c1-4 3.5-6 7-6s6 2 7 6"/>',
  relax: '<circle cx="12" cy="12" r="9"/><path d="M8 10h2M14 10h2M9 15c1.8 1 4.2 1 6 0"/>',
};

export function icon(name: string, size = 26): string {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] ?? P.spark}</svg>`;
}

/** An element holding an icon. */
export function ic(name: string, size = 26): HTMLElement {
  const s = document.createElement("span");
  s.className = "ic";
  s.innerHTML = icon(name, size);
  return s;
}
