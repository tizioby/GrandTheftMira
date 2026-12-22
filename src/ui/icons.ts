// Icone disegnate (niente emoji): tracciati SVG 24×24, usati nell'interfaccia HTML e sui canvas delle mappe.
type Icon = { d: string; fill?: boolean };
export const ICONS = {
  heart: { d: 'M12 21s-7.5-4.6-9.5-9.2C1 8.1 3.2 4.5 6.8 4.5c2.1 0 3.6 1.2 5.2 3.1 1.6-1.9 3.1-3.1 5.2-3.1 3.6 0 5.8 3.6 4.3 7.3C19.5 16.4 12 21 12 21z', fill: true },
  bank: { d: 'M3 10 12 4l9 6zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18' },
  gem: { d: 'M6 4h12l4 6-10 11L2 10zM2 10h20M9 10l3 11 3-11-3-6z' },
  star: { d: 'M12 2l3 6.6 7.2.8-5.4 4.8 1.5 7.1L12 17.700l-6.300 3.600 1.500-7.100L1.800 9.400 9 8.600z', fill: true },
  shield: { d: 'M12 2l8 3v6c0 5-3.400 9.200-8 11-4.600-1.800-8-6-8-11V5z', fill: true },
  bolt: { d: 'M13 2 4 14h6l-1 8 9-12h-6l1-8z', fill: true },
  play: { d: 'M7 4v16l13-8z', fill: true },
  map: { d: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' },
  gear: { d: 'M8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1' },
  keys: { d: 'M2 6h20v12H2zM6 10h1M10 10h1M14 10h1M18 10h1M7 14h10' },
  scissors: { d: 'M3 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M8.1 8.1 20 20M8.1 15.9 20 4' },
  chat: { d: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9h10M7 13h6' },
  drop: { d: 'M12 2.500S5 10 5 15a7 7 0 0 0 14 0c0-5-7-12.500-7-12.500z', fill: true },
  user: { d: 'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7' },
  trophy: { d: 'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v1a4 4 0 0 0 4 4M17 5h4v1a4 4 0 0 1-4 4M12 14v4M8 21h8M9.500 18h5' },
  lock: { d: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2' },
  taxi: { d: 'M4 13 6 8.500C6.400 7.600 7.200 7 8.200 7h7.600c1 0 1.800.6 2.200 1.500L20 13v6h-3v-2H7v2H4zM10 7V4h4v3M7 14h.5M16.500 14h.5' },
  call: { d: 'M6.600 2.500 10 3l1 5-2.500 2a13 13 0 0 0 5.500 5.500l2-2.500 5 1 .5 3.400c.1 1.600-1.200 3.100-2.900 3.100C10.500 20.500 3.500 13.500 3.500 5.400c0-1.700 1.500-3 3.100-2.900z', fill: true },
  phone: { d: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2' },
  car: { d: 'M4 11 6 6.5C6.4 5.6 7.2 5 8.2 5h7.6c1 0 1.8.6 2.2 1.5L20 11a2 2 0 0 1 1 1.7V17h-2v2h-3v-2H8v2H5v-2H3v-4.3A2 2 0 0 1 4 11zM6.3 10.5h11.4l-1.4-3.3a.8.8 0 0 0-.7-.5H8.4a.8.8 0 0 0-.7.5z', fill: true },
  cup: { d: 'M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2M7 3v3M11 3v3' },
  fork: { d: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-2 1-3 4-3 8h3' },
  cart: { d: 'M3 4h2l2.5 11h10L20 7H6.2M8.5 19.5a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0M15.5 19.5a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 1 0-2.6 0' },
  cross: { d: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', fill: true },
  smoke: { d: 'M2 15h15v3H2zM19 15v3M21.5 15v3M18 4c0 2 2 2 2 4s-2 2-2 4' },
  bag: { d: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2' },
  close: { d: 'M6 6l12 12M18 6 6 18' },
  target: { d: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M9.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M12 1v4M12 19v4M1 12h4M19 12h4' },
  pin: { d: 'M12 22s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12zM9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0', fill: true },
  center: { d: 'M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0' },
  burst: { d: 'M12 1l2.4 6.3L21 5l-3.3 5.9L23 14l-6.6.9L17 22l-5-4.5L7 22l.6-7.1L1 14l5.3-3.1L3 5l6.6 2.3z', fill: true },
  run: { d: 'M5 6l6 6-6 6M13 6l6 6-6 6' },
  knife: { d: 'M21 3C14 5 9.500 9.500 7.500 13.500l3 3C14.500 14.500 19 10 21 3zM6.500 12.500l5 5M8 16l-5 5' },
  fist: { d: 'M7 11V7.5a1.5 1.5 0 0 1 3 0V11M10 10V6.5a1.5 1.5 0 0 1 3 0V10M13 10V7a1.5 1.5 0 0 1 3 0v3M16 10V8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5A5.5 5.5 0 0 1 6 15.5V13a2 2 0 0 1 2-2h3' },
  shirt: { d: 'M8 3 3 6l2 5 3-1.5V21h8V9.5l3 1.5 2-5-5-3c-.5 1.7-2 2.8-4 2.8S8.5 4.7 8 3z', fill: true },
  crouch: { d: 'M12 4v14M6 13l6 6 6-6M5 22h14' },
  jump: { d: 'M12 20V6M6 11l6-6 6 6M5 22h14' },
  cash: { d: 'M2 6h20v12H2zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M5 9v.01M19 15v.01' },
  home: { d: 'M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z', fill: true },
  wrench: { d: 'M14.7 3.3a5 5 0 0 0-6.2 6.4L3 15.2V21h5.8l5.5-5.5a5 5 0 0 0 6.4-6.2l-3 3-3.4-.9-.9-3.4z', fill: true },
  handbrake: { d: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v6M12 16.5v.5M4.5 5.5 3 4M19.5 5.5 21 4' },
  left: { d: 'M15 5l-7 7 7 7' },
  right: { d: 'M9 5l7 7-7 7' },
  food: { d: 'M3 12h18M4 12a8 5 0 0 1 16 0M4 15h16l-1.5 4h-13zM8 8.5h.5M12 7.5h.5M16 8.5h.5' },
  reload: { d: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7' },
} satisfies Record<string, Icon>;
export type IconName = keyof typeof ICONS;

/** icona SVG da mettere nell'HTML (prende il colore del testo, grande 1em) */
export function icon(name: IconName, cls = '') {
  const i: Icon = ICONS[name];
  const paint = i.fill ? 'fill="currentColor" fill-rule="evenodd"' : 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${i.d}" ${paint}/></svg>`;
}

const paths = new Map<string, Path2D>();
/** la stessa icona su un canvas, centrata in (x, y), grande size pixel, con il fillStyle attuale */
export function drawIcon(g: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number) {
  const i: Icon = ICONS[name];
  let p = paths.get(name);
  if (!p) { p = new Path2D(i.d); paths.set(name, p); }
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 24, size / 24);
  if (i.fill) g.fill(p, 'evenodd');
  else { g.strokeStyle = g.fillStyle; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(p); }
  g.restore();
}
