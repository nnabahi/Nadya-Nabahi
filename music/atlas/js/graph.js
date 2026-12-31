// The mathematics: the walk, the temperature, the deal, likeness and the way across. Citations are on the page, under "How".
import { KIND, KINDS, WAY, SHARE, FACET, FACETS, LIKE } from './data.js';

const RESTART = .3, STEPS = 30, DAMP = .35;
const BRAKE = { ties: 6, crowd: 6, mine: 6 };            // links that rest on little evidence are not followed as if they were certain
const CROWD = 10;                                       // and neither is something only a few on the map have in common
const PURSES = Object.keys(BRAKE), MIX = KINDS.map(k => KIND[k].mix);
const sum = l => l.reduce((a, b) => a + b, 0);

/** What a choice of directions means for every artist: which part of a step goes along links, by purse, and which into the things they stand for.
 *  `ways` holds the directions that count, `off` the facets that don't. Whatever an artist has nothing of leaves its part to the rest. */
export function plan(g, nodes, veins, { ways, off }) {
  const purse = KINDS.map(k => ways.has(KIND[k].way) ? PURSES.indexOf(WAY[KIND[k].way].purse) : -1), degree = PURSES.map(() => new Float64Array(g.n)), send = PURSES.map(() => new Float64Array(g.n));
  for (let i = 0; i < g.n; i++) for (let p = g.at[i]; p < g.at[i + 1]; p++) { const q = purse[g.kind[p]]; if (q >= 0) degree[q][i] += MIX[g.kind[p]] * g.power[p]; }
  const feel = nodes.map(n => {
    const l = ways.has('like') ? n.leads.filter(([v]) => !off.has(v.facet)).map(([v, s]) => [v.i, v.facet, s * v.pull]) : [], most = {}, all = {};
    for (const [, f, w] of l) { most[f] = Math.max(most[f] ?? 0, w); all[f] = (all[f] ?? 0) + w; }
    const total = sum(Object.values(most));             // a facet counts by the most telling thing in it, its values by how telling they are
    return total ? l.map(([v, f, w]) => [v, w / all[f] * most[f] / total]) : [];
  });
  for (let i = 0; i < g.n; i++) {
    const have = sum(PURSES.map((q, k) => degree[k][i] ? SHARE[q] : 0)) + (feel[i].length ? SHARE.like : 0) || 1;
    PURSES.forEach((q, k) => { send[k][i] = (1 - RESTART) * SHARE[q] / have / (degree[k][i] + BRAKE[q]); });
    for (const x of feel[i]) x[1] *= (1 - RESTART) * SHARE.like / have;
  }
  return { g, veins, purse, send, feel };
}

/** Random walk with restart: how often a walker starting from `seed` is found at each artist. It goes along links, or by way of something an artist stands for. */
export function walk({ g, veins, purse, send, feel }, seed) {
  const total = sum(seed) || 1, s = seed.map(x => x / total);
  let r = Float64Array.from(s);
  for (let step = 0; step < STEPS; step++) {
    const n = new Float64Array(g.n), through = new Float64Array(veins.length);
    let kept = 0;
    for (let i = 0; i < g.n; i++) {
      if (!r[i]) continue;
      for (let p = g.at[i]; p < g.at[i + 1]; p++) {
        const k = g.kind[p], q = purse[k];
        if (q < 0) continue;
        const f = r[i] * send[q][i] * MIX[k] * g.power[p];
        n[g.to[p]] += f; kept += f;
      }
      for (const [v, w] of feel[i]) through[v] += r[i] * w;
    }
    veins.forEach((v, k) => {
      if (!through[k]) return;
      const out = through[k] / (v.weight + CROWD);
      for (const [a, x] of v.near) { n[a] += out * x; kept += out * x; }
    });
    for (let i = 0; i < g.n; i++) n[i] += (1 - kept) * s[i];
    r = n;
  }
  return r;
}

/** Closeness of artist i: its visits, softened for artists that every walk comes past (`base` is a walk that started everywhere at once). */
export const closeness = (visits, base, i) => visits[i] / base[i] ** DAMP;

/** Chances at temperature T: p is proportional to closeness^(1/T), given the logarithms of closeness. */
function soften(logs, T) {
  const top = logs.reduce((a, b) => Math.max(a, b), -Infinity), e = logs.map(x => Math.exp((x - top) / T)), all = sum(e) || 1;
  return e.map(x => x / all);
}
/** The effective number of candidates in play: exp(entropy). */
export const inPlay = p => Math.exp(-p.reduce((h, x) => x > 0 ? h + x * Math.log(x) : h, 0));

/** Chances with a wanted number of candidates in play. That number only grows with T, so T is found by halving the interval. */
export function chances(scores, wanted) {
  const logs = scores.map(s => s > 0 ? Math.log(s) : -Infinity);
  let cold = 1e-3, hot = 1e4;
  for (let k = 0; k < 36; k++) { const T = Math.sqrt(cold * hot); if (inPlay(soften(logs, T)) < wanted) cold = T; else hot = T; }
  return soften(logs, hot);
}

/** k different candidates drawn with those chances, without replacement (Gumbel top-k). */
export function deal(p, k) {
  return p.map((x, i) => [x > 0 ? Math.log(x) - Math.log(-Math.log(Math.random())) : -Infinity, i])
    .filter(x => x[0] > -Infinity).sort((a, b) => b[0] - a[0]).slice(0, k).map(x => x[1]);
}

/** The neighbours that sent most of the walk to artist i along links. */
export function senders({ g, purse, send }, visits, i, k = 3) {
  const flow = new Map;
  for (let p = g.at[i]; p < g.at[i + 1]; p++) {
    const j = g.to[p], q = purse[g.kind[p]];
    if (q >= 0) flow.set(j, (flow.get(j) ?? 0) + visits[j] * send[q][j] * MIX[g.kind[p]] * g.power[p]);
  }
  return [...flow].filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, k).map(x => x[0]);
}

/** What two artists both stand for, rarest first. A family is only named when nothing more exact is shared. */
export function common(a, b) {
  const l = a.traits.filter(([v]) => v.has.has(b.i)).map(x => x[0]), said = new Set(l.map(v => v.family));
  return l.filter(v => !said.has(v)).sort((x, y) => y.rarity - x.rarity);
}
/** The k artists most like artist i: a cosine for every facet, over values weighted by how rare they are, averaged over the facets something is known about. */
export function alike(nodes, i, k = 12) {
  const size = n => { const q = {}; for (const [v, s] of n.traits) q[v.facet] = (q[v.facet] ?? 0) + (s * v.rarity) ** 2; return q; }, mine = size(nodes[i]), dot = new Map;
  for (const [v, s] of nodes[i].traits) for (const [a, x] of v.has) { if (a === i) continue; if (!dot.has(a)) dot.set(a, {}); const q = dot.get(a); q[v.facet] = (q[v.facet] ?? 0) + s * x * v.rarity ** 2; }
  const on = FACETS.filter(f => mine[f]), whole = sum(on.map(f => FACET[f].part)) || 1;
  return [...dot].map(([a, q]) => { const his = size(nodes[a]); return [sum(on.map(f => q[f] ? FACET[f].part * q[f] / Math.sqrt(mine[f] * his[f]) : 0)) / whole, a]; }).sort((x, y) => y[0] - x[0]).slice(0, k).map(x => x[1]);
}

const STEP = { T: 1, F: 1, C: 1.3, S: 1.7, L: 2.6, K: 2.4, Y: 3 };         // what one step costs, before its strength
const VIA = 2, WIDE = .45;                                                // a step by way of something shared costs more, the more artists have it
const HUB = .22;                                                          // passing through somebody everybody played with costs a little more
const AGAIN = 3;                                                         // so does passing through somebody an earlier way went through

/** Cheapest chain from a to b (Dijkstra) over the allowed kinds of link. `used` lists the artists on earlier ways, once for each time. */
export function route(g, nodes, a, b, kinds, used = []) {
  const toll = new Float64Array(g.n);
  for (const j of used) toll[j] += AGAIN;
  const cost = KINDS.map(k => kinds.has(k) ? STEP[k] : Infinity), best = new Float64Array(g.n).fill(Infinity), from = new Int32Array(g.n).fill(-1), done = new Uint8Array(g.n), spent = new Set;
  const heap = [[0, a]];
  best[a] = 0;
  const push = x => { heap.push(x); for (let c = heap.length - 1; c;) { const q = c - 1 >> 1; if (heap[q][0] <= heap[c][0]) break; [heap[q], heap[c]] = [heap[c], heap[q]]; c = q; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; for (let q = 0; ;) { let c = 2 * q + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[q][0] <= heap[c][0]) break; [heap[q], heap[c]] = [heap[c], heap[q]]; q = c; } }
    return top;
  };
  while (heap.length) {
    const [d, i] = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === b) break;
    const reach = (j, c) => { c += d + toll[j]; if (c < best[j]) { best[j] = c; from[j] = i; push([c, j]); } };
    for (let p = g.at[i]; p < g.at[i + 1]; p++) { const j = g.to[p], c = cost[g.kind[p]]; if (c < Infinity) reach(j, c * (1 + .5 / (.5 + g.power[p])) + HUB * Math.log2(1 + g.degree[j])); }
    // whoever is reached first spreads a shared thing to everybody who has it: nobody later could do it cheaper
    if (kinds.has(LIKE)) for (const [v] of nodes[i].traits) if (!spent.has(v)) { spent.add(v); for (const j of v.who) reach(j, VIA + WIDE * Math.log2(1 + v.who.length)); }
  }
  if (!done[b]) return null;
  const way = [b];
  while (way[0] !== a) way.unshift(from[way[0]]);
  return way;
}
