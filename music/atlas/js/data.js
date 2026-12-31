// Loads the atlas and turns it into arrays the rest of the page can walk over quickly.
import { inArabic, byEar, heardIn, sameLetters } from './sounds.js';

// Every kind of link. `mix` is how strong one unit of it is; `way` is the direction it belongs to when recs are looked for.
// A compilation that puts two names side by side belongs to none.
export const KIND = {
  T: { name: 'Made music together', mix: 1, way: 'made', real: true },
  F: { name: 'Family, teacher, band, influence', mix: 1.3, way: 'line', real: true },
  C: { name: 'Who wrote what', mix: .7, way: 'tune', real: true },
  S: { name: 'Same tune', mix: .9, way: 'tune', real: true },
  L: { name: 'Same listeners', mix: .35, way: 'crowd' },
  K: { name: 'On the same record', mix: .2 },
  Y: { name: 'In one sitting of yours', mix: .35, way: 'mine' },
};
export const KINDS = Object.keys(KIND);
/** What an entry on a song's card of the digs tells: where the song came from, who had fun with it since, or who else sang it. */
export const MARK = { came: 0, fun: 1, also: 2 };
export const LIKE = 'V';                                // on a bridge: a step between two artists who share something, without a link between them
// The directions a walk can take. Ways with the same `purse` share one part of its steps, `SHARE` says how large the part is.
export const WAY = {
  made: { name: 'Played together', purse: 'ties' },
  line: { name: 'Family, teachers, influence', purse: 'ties' },
  tune: { name: 'Same tunes, who wrote what', purse: 'ties' },
  like: { name: 'What they share', purse: 'like' },
  crowd: { name: 'Other people’s listening', purse: 'crowd' },
  mine: { name: 'Your sittings', purse: 'mine' },
};
export const SHARE = { ties: .5, like: .3, crowd: .15, mine: .05 };
// What two artists can have in common. `part` is how much it counts when two artists are compared.
export const FACET = {
  c: { name: 'Culture', kinds: 'pl', part: 1 }, d: { name: 'Time', kinds: 'd', part: .8 }, g: { name: 'Genre', kinds: 'g', part: 1.2 },
  i: { name: 'Instruments', kinds: 'i', part: 1.2 }, e: { name: 'Kind of endeavor', kinds: 'e', part: .8 },
};
export const FACETS = Object.keys(FACET);
const FACET_OF = Object.fromEntries(FACETS.flatMap(f => [...FACET[f].kinds].map(k => [k, f])));
const LOVES = new Set(['king', 'queen']);               // the artists nadya called that
export const LEADER = 0, SIDE = 1, YOUTUBE = 2, NEW = 3, PAGE = 4;      // role
export const LINKED = 0, NO_CONNECTION = 1, NO_DATA = 2, OURS = 3;      // state

const SOURCE = { m: 'MusicBrainz', w: 'Wikidata', b: 'ListenBrainz', p: 'web page', f: 'your files', y: 'your listens', u: 'YouTube Music', t: 'shared tag', c: 'Claude’s pick' };
const PREFIX = {
  r: 'https://musicbrainz.org/recording/', k: 'https://musicbrainz.org/work/', g: 'https://musicbrainz.org/release-group/',
  e: 'https://musicbrainz.org/release/', a: 'https://musicbrainz.org/artist/', q: 'https://www.wikidata.org/wiki/',
  o: 'https://gramofononline.hu/', l: 'https://labs.api.listenbrainz.org/similar-artists/json?artist_mbids=', v: 'https://www.youtube.com/watch?v=',
};
const LISTENBRAINZ = '&algorithm=session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';

/** The full address behind a shortened one ("r:59a0…"), or '' when the source is not on the web. */
export function address(u) {
  if (/^https?:/.test(u)) return u;
  const base = PREFIX[u[0]];
  return base && u[1] === ':' ? base + u.slice(2) + (u[0] === 'l' ? LISTENBRAINZ : '') : '';
}
/** What to call a source: the site for a web page, nadya for what no page says, a plain name otherwise. */
export function sourceName(code, u) {
  if (code !== 'p') return SOURCE[code] ?? code;
  return address(u) ? new URL(address(u)).hostname.replace(/^www\./, '') : 'you';
}

const cache = new Map;
export function json(name) {
  if (!cache.has(name)) cache.set(name, fetch('data/' + name).then(r => {
    if (!r.ok) throw new Error(name);
    return r.json();
  }).catch(e => { cache.delete(name); throw e; }));
  return cache.get(name);
}

/** Compressed neighbour lists: the links of artist i are at[i] … at[i + 1] in `to`, `kind` and `power`. */
function neighbours(n, links) {
  const at = new Uint32Array(n + 1), size = links.length * 2;
  for (const [a, b] of links) { at[a + 1]++; at[b + 1]++; }
  for (let i = 0; i < n; i++) at[i + 1] += at[i];
  const to = new Uint32Array(size), kind = new Uint8Array(size), power = new Float32Array(size), next = at.slice();
  const put = (a, b, k, w) => { const p = next[a]++; to[p] = b; kind[p] = k; power[p] = w; };
  for (const [a, b, k, w] of links) { const t = KINDS.indexOf(k); put(a, b, t, w / 100); put(b, a, t, w / 100); }
  return { n, at, to, kind, power };
}

/** How much an artist has to do with other musicians: the summed strength of the real links. */
function degrees(g) {
  const d = new Float64Array(g.n), mix = KINDS.map(k => KIND[k].real ? KIND[k].mix : 0);
  for (let i = 0; i < g.n; i++) for (let p = g.at[i]; p < g.at[i + 1]; p++) d[i] += mix[g.kind[p]] * g.power[p];
  return d;
}

const RARE = 20;                                        // a value fewer artists have than this counts as this rare
/** The values of the five facets with who stands for them (`has`, and an artist's `traits`). A family counts whoever has a kind of it, at half strength: a tenor saxophone is a saxophone.
 *  What is only related to it, as the oud is to the lute, is a thing of its own; just the walk may go from one to the other (`near`, and an artist's `leads`). */
function traits(nodes, rows, about) {
  const rare = (kind, n) => Math.log(about['known ' + kind] / Math.max(n, RARE));
  const veins = rows.map(([name, kind, everywhere, known, who, how, family, isKind, wide = everywhere], i) => ({
    i, name, kind, facet: FACET_OF[kind], everywhere, known, family, isKind: !!isKind, rarity: rare(kind, everywhere), pull: rare(kind, wide), has: new Map(who.map((a, k) => [a, how[k] / 9])),
  }));
  const at = new Map(veins.map(v => [v.kind + v.name, v])), own = veins.map(v => [...v.has]), half = (has, l) => { for (const [a, s] of l) if ((has.get(a) ?? 0) < s / 2) has.set(a, s / 2); };
  for (const v of veins) { v.family = v.family ? at.get(v.kind + v.family) ?? null : null; v.near = new Map(v.has); }
  veins.forEach((v, i) => { if (v.family) { half(v.family.near, own[i]); if (v.isKind) half(v.family.has, own[i]); } });
  for (const n of nodes) { n.traits = []; n.leads = []; }
  for (const v of veins) {
    v.who = [...v.has.keys()]; v.weight = [...v.near.values()].reduce((a, b) => a + b, 0);
    for (const [a, s] of v.has) nodes[a].traits.push([v, s]);
    for (const [a, s] of v.near) nodes[a].leads.push([v, s]);
  }
  return veins;
}

export const fold = s => s.normalize('NFKD').replace(/[\u0300-\u036f\u0610-\u061a\u0640\u064b-\u065f\u0670\u200e\u200f]/g, '').replace(/[‘’ʻʼʿʾ`´]/g, "'").replace(/[‐‑‒–—]/g, '-').replace(/[“”]/g, '"').replace(/ٱ/g, 'ا').replace(/[ىيے]/g, 'ی').replace(/ك/g, 'ک').replace(/[ةەہھ]/g, 'ه').replace(/\u200c/g, ' ').toLowerCase();

export async function load() {
  const [artists, links, islands, seas, tags, forgotten, about, chapters, digs] = await Promise.all(
    ['artists', 'links', 'islands', 'seas', 'tags', 'forgotten', 'about', 'chapters', 'digs'].map(n => json(n + '.json')));
  const nodes = artists.map(([name, role, state, x, y, island, lastfm, side, youtube, scrobbles, watches, shard, own, listeners], i) =>
    ({ i, name, role, state, x, y, island, lastfm, side, youtube, scrobbles, watches, shard, own, listeners, key: fold(name) }));
  const graph = neighbours(nodes.length, links);
  graph.degree = degrees(graph);
  const facts = Object.fromEntries(about), veins = traits(nodes, tags, facts);
  return {
    nodes, graph, veins, links, forgotten, about: facts,
    // what nadya asked to dig from: an artist (i), or a subject (i is null)
    chapters: chapters.map(([i, rank, title, words, day, intro], k) => ({ k, i, rank, title, words, day, intro, love: LOVES.has(rank) })),
    digs: digs.map(([chapter, kind, head, say, mine, finds, pages, part], k) => {
      const titles = [...new Set([head, ...finds.map(f => f[1])])].filter(t => t && typeof t === 'string');      // whatever the card can be looked up by
      return { k, chapter, kind, head, say, mine, pages, part, titles, key: titles.map(fold).join('|'), minutes: mine.reduce((a, m) => a + m[1], 0), finds: finds.map(([who, title, text, url, mark = MARK.came, page = '']) => ({ who, title, text, url, mark, page })) };
    }),
    islands: islands.map(([name, x, y, hue, size, why], i) => ({ i, name, x, y, hue, size, why })),
    seas: seas.map(([name, x, y, r, size, why]) => ({ name, x, y, r, size, why })),
  };
}

/** Other spellings, loaded after the first drawing: they only matter for searching. Those in Arabic letters that were looked up come with their source: [name, address]. */
export async function loadSpellings(nodes) {
  for (const [i, others, arabic = []] of await json('names.json')) {
    const n = nodes[i]; n.arabic = arabic; n.also = [...others.split('|').filter(Boolean), ...arabic.map(a => a[0])];
    n.key = [n.key, ...n.also.map(fold)].join('|');
  }
}
/** Ways to read a name typed in Arabic letters, to be tried one after the other: by the letters alone, then by ear for whoever is only known in Latin ones. Each tells how well a name fits that isn't written as typed: 0 is best, null is not at all. `alone`: nobody is written so. */
export function readings(q, alone) {
  if (!inArabic(q)) return [];
  const typed = fold(q.trim()), same = sameLetters(typed), best = l => l.length ? Math.min(...l) : null;
  return [key => same(key) ? 0 : null, ...byEar(typed, { alone }).map(like => key => best([...heardIn(like, key)].map(h => h[1])))];
}

/** What the search by keyword knows, loaded after the first drawing too: the words with what they stand for, and whoever a value is only a side of. */
export const loadWords = () => Promise.all([json('words.json'), json('also.json')]);

// ---- tunes: who wrote them, whose changes they are on and who says so
/** Loads something once, when it is first needed, and again after a failure. */
const once = load => { let got = null; return () => got ??= load().catch(e => { got = null; throw e; }); };
const NOTHING = 0, plainly = t => t.replace(/["'.,!?()]/g, '').replace(/-/g, ' ');
/** Every tune, tied to the ones it was written on (`from`) and those written on it (`heads`), with the lists that say so. Loaded when a view or the search box first needs it. */
export const tuneBook = once(() => json('tunes.json').then(([sources, ...rows]) => {
  const tunes = rows.map(([title, by, year, own, from, like, there, work, also, doubts, blues, slips], k) => {
    const [minutes, plays, players] = own || [0, 0, []], others = also ? also.split('|') : [], spelled = [title, ...others, ...slips.split('|').filter(Boolean)].map(fold);
    return { k, title, by, year, minutes, plays, players, from, like, there: there || null, work, also: others, doubts: doubts || [], blues, heads: [], key: [...new Set([...spelled, ...spelled.map(plainly)])].join('|') };
  });
  for (const t of tunes) {
    t.from = t.from.map(([of, note, said, bars]) => ({ of: tunes[of], note, said, bars: bars === NOTHING ? null : bars }));
    t.like = t.like.map(([of, ...bars]) => ({ of: tunes[of], bars }));
    for (const f of t.from) f.of.heads.push(t);
  }
  return { sources, tunes };
}));
/** Two charts laid over each other: [tune, tune, where each chart is from, how far the second is moved, what was left out, the bars]. */
export const pairs = () => json('changes.json');

// ---- lists too long to go through line by line, which only the search boxes need
const EDGE = /[\n|]/, BEFORE = /[\s\-('"/[]/;           // what ends a spelling; what a word can stand behind
/** A list as one long text to search in, a line for each entry with “|” between its spellings. */
function longList(text) {
  const names = text.split('\n'), key = fold(text), start = new Uint32Array(names.length);
  for (let at = 0, k = 0; k < names.length; k++) { start[k] = at; at = key.indexOf('\n', at) + 1; }
  return { names, key, start };
}
/** The lines that hold what was typed: those that are called just that, those that start with it, those with a word that does. */
function linesWith({ key, start }, f) {
  const found = [new Set, new Set, new Set];
  for (let at = key.indexOf(f), k = 0; at >= 0; at = key.indexOf(f, at + 1)) {
    const opens = !at || EDGE.test(key[at - 1]);
    if (!opens && !BEFORE.test(key[at - 1])) continue;
    while (k + 1 < start.length && start[k + 1] <= at) k++;
    found[opens ? at + f.length === key.length || EDGE.test(key[at + f.length]) ? 0 : 1 : 2].add(k);
  }
  return found;
}
const firstOf = (heaps, most) => [...new Set(heaps.flatMap(s => [...s]))].slice(0, most);

// ---- every song nadya plays, the longest heard first
const songs = once(() => json('songs.json').then(([who, minutes, titles]) => ({ ...longList(titles), who, minutes })));
/** Songs whose title has what was typed; where none does, those with every word of it in the title or in the name of whoever plays them, at least one of them in the title. `called(word)` gives the artists with that word in their name. */
export async function searchSongs(q, most, called) {
  const l = await songs(), f = fold(q.trim()), whole = linesWith(l, f), words = f.split(' ');
  if (whole.some(s => s.size) || words.length < 2) return firstOf(whole, most).map(songLine(l));
  const titles = words.map(w => new Set(linesWith(l, w).flatMap(s => [...s]))), artists = words.map(called);
  return [...new Set(titles.flatMap(s => [...s]))].filter(k => words.every((w, i) => titles[i].has(k) || artists[i].has(l.who[k]))).sort((a, b) => a - b).slice(0, most).map(songLine(l));
}
const songLine = l => k => ({ who: l.who[k], title: l.names[k], minutes: l.minutes[k] });
/** The lines with one of these words in them, as a word of its own; one in Arabic letters may have an article or a little word written onto it. */
function linesNaming({ key, start }, words) {
  const l = words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ -]')).sort((a, b) => b.length - a.length), found = new Set;
  let k = 0;
  if (l.length) for (const m of key.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:[وب]?ال|لل|[وب])?(?:${l.join('|')})(?![\\p{L}\\p{N}])`, 'gu'))) { while (k + 1 < start.length && start[k + 1] <= m.index) k++; found.add(k); }
  return [...found];
}
/** The songs with what nadya's files say about them, for the search by keyword: years, and who plays what. */
export const songBook = once(() => Promise.all([songs(), json('lineups.json')]).then(([list, files]) => ({ list, files, titled: words => linesNaming(list, words) })));

// ---- whoever is tied to nadya's artists but has no place on the map
const FILE = 2000;                                      // people a file
/** Their names, whoever ties to most of nadya's artists first. */
const outsiders = once(() => json('beyond.json').then(rows => ({ ...longList(rows.map(r => r[1]).join('\n')), ties: Uint16Array.from(rows.flatMap(([n, some]) => some.split('\n').map(() => n))) })));
/** The best of them for what was typed: the very name, then names that start with it, then words that do; or, if nobody is written so and it was typed in Arabic letters, whoever sounds like it (`alone`: nobody on the map fits either). */
export async function searchBeyond(q, most, alone) {
  const l = await outsiders(), { names, key, start, ties } = l, f = fold(q.trim()), found = [...linesWith(l, f), new Set, new Set, new Set];
  for (const like of inArabic(q) ? byEar(f, { alone }) : []) {
    if (found.some(s => s.size)) break;
    let k = 0;
    for (const [at, how] of heardIn(like, key)) { while (k + 1 < start.length && start[k + 1] <= at) k++; found[3 + how].add(k); }
  }
  return firstOf(found, most).map(k => ({ k, name: names[k].split('|')[0], also: names[k].split('|').slice(1), ties: ties[k] }));
}
const hex = b64 => [...atob(b64.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
const unpack = u => { const m = /^([a-z]:)([\w-]{22})(~?)$/.exec(u); return m ? m[1] + hex(m[2]) + (m[3] && '/relationships') : u; };      // a MusicBrainz id in 22 letters; “~” is the page of their relationships
const together = t => { const [n, title, roles] = t.split('|'); return `on ${n} recording${n === '1' ? '' : 's'} together${title ? `, e.g. “${title}”` : ''}${roles ? ` (${roles})` : ''}`; };
/** One of them, with who ties them to nadya and why they aren't on the map. */
export async function outsider(k) {
  const { names, ties } = await outsiders(), [about, why, rows, others, page] = (await json(`beyond/${Math.floor(k / FILE)}.json`))[k % FILE], [name, ...also] = names[k].split('|');
  return { k, name, also, count: ties[k], about, why, others, page: address(unpack(page)), tied: [...rows.map(r => r[0]), ...others], ties: rows.map(([i, ...said]) => ({ i, said: said.map(([kind, code, u, text]) => [kind, 0, code, unpack(u), /^\d+(\||$)/.test(text) ? together(text) : text]) })) };
}

/** Everything known about one artist, with its sources. */
export async function evidence(node) {
  const rows = await json(`why/${node.shard}.json`), e = rows.find(r => r[0] === node.i)[1];
  for (const [, , , why] of e.t ?? []) for (const w of why) if (w[1].startsWith('a:~')) w[1] = `a:${e.mb}${w[1].slice(3)}`;      // “~” is the artist’s own page
  return e;
}
