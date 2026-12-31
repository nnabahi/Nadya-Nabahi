// The map: one canvas, drawn from the current state. Knows how to draw, zoom, fly and tell what is under the pointer.
import { SIDE, NEW, PAGE, NO_CONNECTION, NO_DATA, KINDS, KIND } from './data.js';

const LAND = 11, FONT = 'Rubik,system-ui,sans-serif', TAU = 7;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** @param get returns the scene: {hours: per artist, order: artists by hours, land: hours per island, visible(node), focus, lines, glow, discs, named, selected} */
export function makeMap(canvas, data, get, onPick, onHover) {
  const g = canvas.getContext('2d'), { nodes, islands, seas, chapters } = data;
  const view = { x: 0, y: 0, k: 1 };
  let W = 0, H = 0, covered = [], want = 0, flight = 0, dark = false, ink = '#000', paper = '#fff', hot = '#c00';
  const sx = x => (x - view.x) * view.k + W / 2, sy = y => (y - view.y) * view.k + H / 2;
  const grow = () => Math.max(.62, view.k ** .6);
  const radius = n => 1.5 + 1.05 * Math.sqrt(get().hours[n.i]);
  const colour = (hue, a = 1) => `oklch(${dark ? .76 : .54} .15 ${hue} / ${a})`, ground = hue => `oklch(${dark ? .27 : .945} ${dark ? .05 : .035} ${hue})`;
  const hueOf = n => n.island < 0 ? null : islands[n.island].hue;
  const soft = a => `rgb(${ink.match(/[\d.]+/g).slice(0, 3).join(' ')} / ${.55 * a})`, tint = (n, a = 1) => hueOf(n) === null ? soft(a) : colour(hueOf(n), a);
  const redraw = () => { want ||= requestAnimationFrame(() => { want = 0; draw(); }); };

  // land is the same shape at every zoom, so each island is built once
  const land = islands.map(o => {
    const p = new Path2D;
    for (const n of nodes) if (n.island === o.i) { p.moveTo(n.x + LAND, n.y); p.arc(n.x, n.y, LAND, 0, TAU); }
    return p;
  });

  function theme() {
    const s = getComputedStyle(document.body), probe = getComputedStyle(document.querySelector('.probe'));
    paper = s.backgroundColor; ink = s.color; hot = probe.color;
    dark = +paper.match(/[\d.]+/)[0] < 100;
    redraw();
  }

  const inView = (n, pad) => { const x = sx(n.x), y = sy(n.y); return x > -pad && x < W + pad && y > -pad && y < H + pad; };
  const dot = (n, r) => { const x = sx(n.x), y = sy(n.y); g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); };
  /** Draws many dots with one style in one go. */
  function batch(list, size, style) {
    const by = new Map;
    for (const n of list) { const c = style(n); by.has(c) ? by.get(c).push(n) : by.set(c, [n]); }
    for (const [c, l] of by) { g.beginPath(); for (const n of l) dot(n, size(n)); yieldStyle(c); }
  }
  const yieldStyle = c => { const [how, paint, width] = c.split('|'); if (how === 'fill') { g.fillStyle = paint; g.fill(); } else { g.strokeStyle = paint; g.lineWidth = +width; g.stroke(); } };

  function drawLand() {
    g.save();
    g.translate(W / 2 - view.x * view.k, H / 2 - view.y * view.k); g.scale(view.k, view.k);
    islands.forEach((o, i) => { g.fillStyle = ground(o.hue); g.fill(land[i]); });
    g.restore();
    seas.forEach((s, i) => {
      g.strokeStyle = soft(.7); g.lineWidth = 1.5; g.setLineDash(i ? [] : [5, 5]);
      g.beginPath(); g.arc(sx(s.x), sy(s.y), s.r * view.k, 0, TAU); g.stroke(); g.setLineDash([]);
    });
  }

  function drawLines(lines) {
    for (const l of lines) {
      const a = nodes[l.a], b = nodes[l.b];
      g.strokeStyle = l.hot ? hot : ink; g.globalAlpha = l.alpha ?? .75; g.lineWidth = l.width ?? 1.4; g.setLineDash(l.weak ? [3, 5] : []);
      g.beginPath(); g.moveTo(sx(a.x), sy(a.y)); g.lineTo(sx(b.x), sy(b.y)); g.stroke();
    }
    g.setLineDash([]); g.globalAlpha = 1;
  }

  // the strongest musical links, drawn faintly when nothing is singled out
  const spine = data.links.filter(l => KIND[l[2]].real && l[2] !== 'S').sort((a, b) => b[3] - a[3]).slice(0, 5200);
  function drawSpine() {
    g.strokeStyle = ink; g.globalAlpha = dark ? .13 : .1; g.lineWidth = 1; g.beginPath();
    for (const [a, b] of spine) { const p = nodes[a], q = nodes[b]; if (!inView(p, 0) && !inView(q, 0)) continue; g.moveTo(sx(p.x), sy(p.y)); g.lineTo(sx(q.x), sy(q.y)); }
    g.stroke(); g.globalAlpha = 1;
  }

  const loves = chapters.filter(c => c.love).map(c => nodes[c.i]);      // always written out on the map

  function drawDisc(n, r) {
    const x = sx(n.x), y = sy(n.y), ring = (q, c, fill) => { g.beginPath(); g.arc(x, y, q, 0, TAU); if (fill) { g.fillStyle = c; g.fill(); } else { g.strokeStyle = c; g.lineWidth = .8; g.stroke(); } };
    ring(r + 1.5, paper, 1); ring(r, ink, 1); ring(r * .76, paper); ring(r * .46, hot, 1); ring(r * .1 + .6, paper, 1);
  }

  function draw() {
    const s = get(), d = devicePixelRatio || 1, z = grow(), focus = s.focus, size = n => radius(n) * z;
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = paper; g.fillRect(0, 0, W, H); g.textAlign = 'center';
    drawLand();
    if (!focus && !s.glow) drawSpine();
    drawLines(s.lines);
    const vis = nodes.filter(n => (s.visible(n) || focus?.has(n.i)) && inView(n, 30));
    const dim = focus ? .28 : s.glow ? .55 : 1;
    const plain = focus ? vis.filter(n => !focus.has(n.i)) : vis, lit = focus ? vis.filter(n => focus.has(n.i)) : [];
    const look = n => n.role === NEW || n.role === PAGE ? `line|${tint(n)}|1.2` : n.role === SIDE ? `fill|${tint(n, .6)}` : `fill|${tint(n)}`;
    g.globalAlpha = dim; batch(plain, size, look); marks(plain, size); g.globalAlpha = 1;
    if (s.glow) for (const [i, a] of s.glow) { const n = nodes[i]; if (!inView(n, 30)) continue; g.fillStyle = hot; g.globalAlpha = .22 * a; g.beginPath(); dot(n, size(n) + 9 * a * Math.min(1.8, z)); g.fill(); g.globalAlpha = .35 + .65 * a; g.beginPath(); dot(n, size(n) + 2.2 * a); g.fill(); }
    g.globalAlpha = 1;
    batch(lit, n => Math.max(2.4, size(n)), look); marks(lit, size);
    const big = clamp(8.5 * z, 8, 15);
    for (const i of s.discs) drawDisc(nodes[i], big);
    if (s.selected) { g.strokeStyle = ink; g.lineWidth = 2.5; g.beginPath(); dot(s.selected, Math.max(2.4, size(s.selected)) + 4.5); g.stroke(); }
    label(s, size, big);
  }

  // a ring says how an artist hangs in the graph: dashed for "no data", closed for "no connection"
  function marks(list, size) {
    if (view.k < 2.4) return;
    for (const [state, dash] of [[NO_DATA, [2.5, 2.5]], [NO_CONNECTION, []]]) {
      const l = list.filter(n => n.state === state);
      g.setLineDash(dash); batch(l, n => size(n) + 3, () => `line|${soft(1)}|1.1`);
    }
    g.setLineDash([]);
  }

  const widths = new Map, wide = (t, f) => { const k = f + t; if (!widths.has(k)) { g.font = f; widths.set(k, g.measureText(t).width); } return widths.get(k); };
  function label(s, size, big) {
    const boxes = [...covered];
    /** Writes one name if there is room. `whole` keeps it off the edge, `must` writes it over others too. */
    const put = (t, x, y, weight, px, paint, whole, must) => {
      const f = `${weight} ${px}px ${FONT}`, w = wide(t, f) / 2 + 3;
      if (whole) x = clamp(x, w + 4, W - w - 4);
      const b = [x - w, y - px * .85, x + w, y + px * .3];
      if (boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) && !must) return false;
      boxes.push(b);
      g.font = f; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = paper; g.strokeText(t, x, y); g.fillStyle = paint; g.fillText(t, x, y);
      return true;
    };
    const below = n => sy(n.y) + (s.discs.includes(n.i) ? big : size(n)) + 14, small = W < 500;
    const picked = n => inView(n, 0) && (put(n.name, sx(n.x), below(n), 700, small ? 12 : 14, ink, true) || put(n.name, sx(n.x), sy(n.y) - big - 6, 700, small ? 12 : 14, ink, true));
    if (s.selected) put(s.selected.name, sx(s.selected.x), below(s.selected) + 4, 700, 16, ink, true, true);
    for (const i of s.discs) picked(nodes[i]);
    for (const n of loves) if (n !== s.selected && !s.discs.includes(n.i)) picked(n);
    for (const i of s.named ?? []) if (nodes[i] !== s.selected && !loves.includes(nodes[i])) put(nodes[i].name, sx(nodes[i].x), below(nodes[i]), 500, 13, ink);
    for (const o of seas) put(o.name, sx(o.x), sy(o.y - o.r) - 8, 700, small ? 12 : 14, soft(1));
    if (view.k < 3) for (const o of [...islands].sort((a, b) => s.land[b.i] - s.land[a.i])) { const px = clamp((small ? 10.5 : 13) + 5 * Math.sqrt(view.k), 12, 22); put(o.name, sx(o.x), sy(o.y), 700, px, colour(o.hue, s.focus || s.glow ? .8 : 1)); }
    const enough = small ? 6.4 : 5.6;
    let n = 0;
    if (!(s.focus || s.glow) || view.k > 1.4) for (const v of s.order) {
      if (n > (small ? 60 : 150)) break;
      if (v === s.selected || s.discs.includes(v.i) || loves.includes(v) || !s.visible(v) || !inView(v, 0)) continue;
      const r = size(v);
      if (r < enough && !(view.k > 5 && r > 3) && view.k < 8.5) continue;
      if (s.focus && !s.focus.has(v.i)) { if (r < enough * 1.7) continue; g.globalAlpha = .5; }
      put(v.name, sx(v.x), below(v) - 1, 400, 13, ink); g.globalAlpha = 1; n++;
    }
  }

  function hit(x, y) {
    const s = get(), z = grow();
    let best = null, least = 9;
    for (const i of s.discs) { const n = nodes[i], d = Math.hypot(sx(n.x) - x, sy(n.y) - y); if (d < 17) return n; }
    for (const n of nodes) {
      if (!(s.visible(n) || s.focus?.has(n.i))) continue;
      const d = Math.hypot(sx(n.x) - x, sy(n.y) - y) - radius(n) * z - (s.focus?.has(n.i) ? 3 : 0);
      if (d < least) { least = d; best = n; }
    }
    return best;
  }

  /** Moves the view so that all of `list` fits. */
  function fly(list, max = 5) {
    const xs = list.map(n => n.x), ys = list.map(n => n.y), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
    const to = { x: (a + b) / 2, y: (c + d) / 2, k: clamp(Math.min(max, (W - 90) / (b - a + 1), (H - 90) / (d - c + 1)), .2, 14) }, from = { ...view }, t0 = performance.now();
    cancelAnimationFrame(flight);
    const step = t => {
      let p = still ? 1 : clamp((t - t0) / 480, 0, 1);
      p = 1 - (1 - p) ** 3;
      view.k = from.k * (to.k / from.k) ** p; view.x = from.x + (to.x - from.x) * p; view.y = from.y + (to.y - from.y) * p;
      draw();
      if (p < 1) flight = requestAnimationFrame(step);
    };
    flight = requestAnimationFrame(step);
  }
  const whole = () => fly([{ x: Math.min(...nodes.map(n => n.x)), y: Math.min(...nodes.map(n => n.y)) }, { x: Math.max(...nodes.map(n => n.x)), y: Math.max(...nodes.map(n => n.y)) }]);

  function zoom(f, x = W / 2, y = H / 2) {
    cancelAnimationFrame(flight);
    const k = clamp(view.k * f, .2, 16), wx = (x - W / 2) / view.k + view.x, wy = (y - H / 2) / view.k + view.y;
    view.k = k; view.x = wx - (x - W / 2) / k; view.y = wy - (y - H / 2) / k;
    redraw();
  }

  const fingers = new Map;
  let moved = 0;
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.offsetX, e.offsetY); }, { passive: false });
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); if (!fingers.size) moved = 0; fingers.set(e.pointerId, [e.offsetX, e.offsetY]); cancelAnimationFrame(flight); onHover(null); });
  canvas.addEventListener('pointermove', e => {
    const p = fingers.get(e.pointerId), q = [e.offsetX, e.offsetY];
    if (!p) { const n = hit(...q); canvas.style.cursor = n ? 'pointer' : 'grab'; onHover(n, ...q); return; }
    if (fingers.size === 1) { view.x -= (q[0] - p[0]) / view.k; view.y -= (q[1] - p[1]) / view.k; redraw(); }
    else { const o = [...fingers].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(q[0] - o[0], q[1] - o[1]); if (a > 5) zoom(b / a, (q[0] + o[0]) / 2, (q[1] + o[1]) / 2); }
    moved += Math.hypot(q[0] - p[0], q[1] - p[1]); fingers.set(e.pointerId, q);
  });
  canvas.addEventListener('pointerup', e => { if (fingers.delete(e.pointerId) && moved < 7) onPick(hit(e.offsetX, e.offsetY)); });      // only a press that began on the map: one that began on a list above it isn’t meant for the dots
  canvas.addEventListener('pointercancel', e => fingers.delete(e.pointerId));
  canvas.addEventListener('pointerleave', () => onHover(null));

  function measure() { const r = canvas.parentElement.getBoundingClientRect(), d = devicePixelRatio || 1; W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; covered = [...canvas.parentElement.children].filter(e => e !== canvas && !e.hidden).map(e => { const q = e.getBoundingClientRect(); return [q.left - r.left, q.top - r.top, q.right - r.left, q.bottom - r.top]; }); }
  new ResizeObserver(() => { const w = W, h = H; measure(); if (w && h) view.k *= Math.min(W / w, H / h) || 1; draw(); }).observe(canvas.parentElement);
  new MutationObserver(theme).observe(document.documentElement, { attributes: true });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
  measure(); theme();
  return { redraw, fly, whole, zoom, view };
}
