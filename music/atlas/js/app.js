// Ties it together: the state, what the map should show for it, and what every click does.
import { load, loadSpellings, loadWords, songBook, tuneBook, searchBeyond, searchSongs, readings, outsider, fold, KIND, KINDS, WAY, FACETS, LIKE, NEW, SIDE, PAGE } from './data.js';
import { makeWords } from './words.js';
import { plan, walk, closeness, chances, inPlay, deal, senders, route } from './graph.js';
import { makeMap } from './map.js';
import { makeViews, breadth, temper } from './views.js';
import { makeTunes } from './tunes.js';
import { inArabic } from './sounds.js';
import { combo, standing, time, listened, count, nth } from './html.js';

const $ = id => document.getElementById(id), panel = $('panel');
const HOURS = { both: n => n.lastfm + n.youtube + .15 * n.side, lastfm: n => n.lastfm + .15 * n.side, youtube: n => n.youtube };
const pickOne = l => l[Math.floor(Math.random() * l.length)];

async function start() {
  const data = await load(), { nodes, graph, veins, islands, chapters } = data, loves = chapters.filter(c => c.love);
  const state = { tab: 'digs', chapter: 0, allDigs: false, artist: null, song: null, beyond: null, stranger: null, via: null, words: [], list: '', weight: 'both', showNew: true, showSide: true, start: 'loves', pool: 'new', temp: 32, ways: new Set(Object.keys(WAY)), keep: {}, dealt: [], ends: [null, null], way: null, avoid: [], kinds: new Set('TFC'), asked: false, only: false, sort: 'time', veinKind: 'g', lost: 'gone', tune: null, tuneList: 'changes', trail: [], back: null };
  const app = { data, state, hours: null, order: null, land: null, book: null, spelled: null, words: null };

  // ---- listening time by the chosen source, and everything that follows from it
  /** The hours nadya gave some artists, island by island, most first: [[island, hours]]. */
  app.across = l => {
    const on = new Map;
    for (const i of l) if (app.hours[i]) on.set(nodes[i].island, (on.get(nodes[i].island) ?? 0) + app.hours[i]);
    return [...on].sort((a, b) => b[1] - a[1]);
  };
  function weigh() {
    app.hours = nodes.map(n => HOURS[state.weight](n) / 60);
    app.order = [...nodes].sort((a, b) => app.hours[b.i] - app.hours[a.i]);
    app.land = islands.map(() => 0);
    for (const n of nodes) if (n.island >= 0) app.land[n.island] += app.hours[n.i];
    for (const v of veins) {
      v.fresh = v.who.filter(i => nodes[i].role === NEW).length; v.heard = v.who.length - v.fresh;
      const on = app.across(v.who);
      v.hours = on.reduce((s, x) => s + x[1], 0);
      v.spread = v.hours ? Math.exp(-on.reduce((s, [, h]) => s + h / v.hours * Math.log(h / v.hours), 0)) : 0;
    }
    forget();
  }

  // ---- the walk, once per starting point and choice of directions. Several loves mean several walks: each gets its share of the deal, so the best documented one can't drown the others
  const kept = new Map, forget = () => kept.clear();
  /** Works something out once and remembers it until the listening time is counted another way. */
  const once = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
  // whoever is known only from one old recording or one page is a find, not a rec: they stay in Digs
  const POOL = { new: nodes.filter(n => n.role === NEW && n.own).map(n => n.i), own: nodes.filter(n => n.role === SIDE && n.own).map(n => n.i) };
  const blank = () => new Float64Array(nodes.length);
  const fromArtist = i => ({ key: 'a' + i, i, name: nodes[i].name, seed() { const s = blank(); s[i] = 1; return s; } });
  const fromWords = () => ({ key: 'w' + JSON.stringify(state.words), seed() { const s = blank(), { all } = app.found(); for (const { i, fit } of all) s[i] = fit * Math.sqrt(app.hours[i]); if (!s.some(x => x)) for (const { i, fit } of all) s[i] = fit; return s; } });
  const EVERYTHING = { key: 'all', seed: () => Float64Array.from(app.hours) };
  /** Where the recs start from: a list, because nadya's three loves are three starting points at once. */
  function origins() {
    const k = state.start;
    if (k === 'loves') return loves.map(c => fromArtist(c.i));
    if (k.startsWith('chapter')) return [fromArtist(chapters[+k.slice(7)].i)];
    return [k === 'artist' ? fromArtist(state.artist) : k === 'words' ? fromWords() : EVERYTHING];
  }
  /** The directions that count now. What is to change can't be what leads there, so its facet is left out of the walk. */
  const heading = () => { const off = new Set(FACETS.filter(f => state.keep[f] === 'other')); return { ways: state.ways, off, key: [...state.ways].sort().join() + '|' + [...off].join() }; };
  const ALL_WAYS = { ways: new Set(Object.keys(WAY)), off: new Set, key: 'all' };
  const planned = way => once('plan ' + way.key, () => plan(graph, nodes, veins, way));
  const visits = (from, way = heading()) => once(`walk ${way.key} ${from.key}`, () => walk(planned(way), from.seed()));
  const EVERYWHERE = { key: 'everywhere', seed: () => new Float64Array(nodes.length).fill(1) };
  const near = (from, l, way) => { const v = visits(from, way), base = visits(EVERYWHERE, way); return l.map(i => closeness(v, base, i)); };

  // ---- what to keep and what to change, seen from a starting point
  const TYPICAL = .1;                                    // of a vein, or of everything: what a tenth of the time is spent on
  /** What a starting point stands for, by facet: all of it for one artist, what is typical of it for many. */
  const standsFor = from => once('for ' + from.key, () => {
    const s = from.seed(), all = s.reduce((a, b) => a + b, 0) || 1, got = Object.fromEntries(FACETS.map(f => [f, new Set]));
    for (const v of veins) { let x = 0; for (const [a] of v.has) x += s[a]; if (x / all >= TYPICAL) got[v.facet].add(v); }
    return got;
  });
  /** Does artist i fit the wishes? Null when nothing is known about it that could tell. */
  function fits(i, from) {
    for (const f of FACETS) {
      const want = state.keep[f];
      if (!want) continue;
      if (want.startsWith('v')) { if (!veins[+want.slice(1)].has.has(i)) return false; continue; }
      const theirs = nodes[i].traits.filter(([v]) => v.facet === f), mine = standsFor(from)[f];
      if (!theirs.length || !mine.size) return null;
      if (theirs.some(([v]) => mine.has(v)) !== (want === 'same')) return false;
    }
    return true;
  }
  /** The candidates `l`, their chances `p` over all origins, and for every origin its own scores and chances. From keywords only those who fit them come up, the more the better they do. */
  const odds = () => once(['odds', state.start, state.artist, JSON.stringify(state.words), state.pool, state.temp, heading().key, JSON.stringify(state.keep)].join(), () => {
    const asked = state.start === 'words' ? new Map(app.found().all.map(x => [x.i, x.fit])) : null, l = POOL[state.pool].filter(i => asked ? asked.has(i) : state.start !== 'artist' || i !== state.artist);
    const by = origins().map(from => { const fit = l.map(i => fits(i, from)); return { from, fit, s: near(from, l).map((s, k) => fit[k] ? s * (asked?.get(l[k]) ?? 1) : 0) }; }), some = by.filter(o => o.s.some(x => x > 0));
    for (const o of some) o.p = chances(o.s, breadth(state.temp, o.s.filter(x => x > 0).length) / some.length);
    const p = l.map((_, k) => some.reduce((sum, o) => sum + o.p[k], 0) / (some.length || 1)), any = test => l.filter((_, k) => by.some(o => test(o, k))).length;
    return { l, p, by, inPlay: inPlay(p), fit: any((o, k) => o.s[k] > 0), unknown: l.filter((_, k) => by.every(o => o.fit[k] === null)).length };
  });
  /** Which origin an artist is most owed to: the one that ranks it highest. */
  function owedTo(i, o = odds()) {
    const k = o.l.indexOf(i), ranked = o.by.map(({ from, s }) => ({ from, rank: s[k] > 0 ? s.filter(x => x > s[k]).length + 1 : Infinity }));
    return ranked.reduce((a, b) => b.rank < a.rank ? b : a);
  }
  app.origin = i => owedTo(i).from;
  app.senders = i => senders(planned(heading()), visits(owedTo(i).from), i);
  app.near = i => closeness(visits(EVERYTHING, ALL_WAYS), visits(EVERYWHERE, ALL_WAYS), i);
  /** The men in somebody's bands who also made records of their own, the closest first. */
  app.sidemen = i => {
    const l = new Map;
    for (let p = graph.at[i]; p < graph.at[i + 1]; p++) { const n = nodes[graph.to[p]]; if (KINDS[graph.kind[p]] === 'T' && n.role === SIDE && n.own) l.set(n, Math.max(l.get(n) ?? 0, graph.power[p])); }
    return [...l].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  };

  // ---- the search by keyword
  /** The vocabulary, there soon after the first drawing. */
  const lexicon = () => loadWords().then(l => { app.words ??= makeWords(data, ...l); });
  app.called = words => words.map(w => app.words.understand(w).label).join(' · ');
  /** Whoever fits all of these words: `mine`, those who mostly stand for them first and then by time; `fresh`, not played yet, the same and then the closest first; `bands`, who have it all only together with somebody they play with. */
  app.found = (words = state.words) => once('found ' + JSON.stringify(words), () => {
    const meanings = words.map(app.words.understand), all = app.words.artists(meanings), sides = x => x.aside.filter(Boolean).length, of = test => all.filter(x => test(nodes[x.i].role));
    const got = { meanings, all, mine: of(r => r < NEW).sort((a, b) => sides(a) - sides(b) || app.hours[b.i] - app.hours[a.i]), fresh: of(r => r >= NEW) };
    let bands = null, sorted = false;                    // both take longer than counting, which is all a search box needs
    return Object.assign(got, { bands: () => bands ??= app.words.bands(meanings, all), closest() { if (!sorted) got.fresh.sort((a, b) => sides(a) - sides(b) || b.fit * app.near(b.i) - a.fit * app.near(a.i)); sorted = true; return got.fresh; } });
  });
  /** The songs that fit them, once the list of songs is there. */
  app.songs = () => songBook().then(book => once('songs ' + JSON.stringify(state.words), () => app.words.songs(app.found().meanings, book)));

  // ---- what the map shows
  let scene;
  const visible = n => n.role === NEW ? state.showNew : n.role === SIDE || n.role === PAGE ? state.showSide : true;
  const lineTo = (a, b, extra) => {
    let best = null;
    for (let p = graph.at[a]; p < graph.at[a + 1]; p++) if (graph.to[p] === b) { const k = KINDS[graph.kind[p]], w = KIND[k].mix * graph.power[p]; if (!best || w > best.w) best = { a, b, w, weak: !KIND[k].real }; }
    return { a, b, weak: true, ...best, ...extra };
  };
  const heaviest = (l, k) => [...l].sort((a, b) => app.hours[b] - app.hours[a]).slice(0, k);
  const linked = (a, b) => { for (let p = graph.at[a]; p < graph.at[a + 1]; p++) if (graph.to[p] === b) return true; return false; };
  const NAMED = new Set(['names', 'today', 'raised', 'tradition']);             // the digs whose known artists are written on the map too
  const SHOW = {
    digs() {
      // the people found stand out; lines tie them to the artist of the chapter and to what nadya already knows. Without anybody found, what nadya knows is tied to the artist
      const me = [chapters[state.chapter].i].filter(i => i !== null), found = new Set, known = new Set(me), lines = new Map;
      for (const d of views.shownDigs()) {
        const theirs = [d.head, ...d.finds.flatMap(f => f.who)].filter(i => typeof i === 'number' && !me.includes(i)), mine = d.mine.map(m => m[0]);
        theirs.forEach(i => found.add(i));
        if (NAMED.has(d.kind)) mine.forEach(i => known.add(i));
        for (const i of theirs.length ? theirs : mine) for (const j of theirs.length ? [...me, ...mine] : me) if (i !== j && linked(i, j)) lines.set([i, j].join(), lineTo(i, j, { hot: true, alpha: .45 }));
      }
      return { discs: [...found], lines: [...lines.values()], named: [...known].filter(i => !found.has(i)) };
    },
    recs() {
      const o = odds(), top = Math.max(...o.p, 1e-12), glow = new Map(o.l.map((i, k) => [i, Math.sqrt(o.p[k] / top)]).filter(x => x[1] > .04));
      const via = state.dealt.flatMap(i => app.senders(i).map(j => lineTo(i, j, { hot: true, alpha: .7 })));
      return { glow, discs: state.dealt, lines: via, named: heaviest(new Set(via.map(l => l.b)), 14), selected: state.start === 'artist' ? nodes[state.artist] : null };
    },
    artist() {
      if (state.beyond !== null) { const tied = state.stranger?.tied ?? []; return { focus: new Set(tied), named: tied }; }
      if (state.artist === null) return {};
      const i = state.artist, near = new Map;
      for (let p = graph.at[i]; p < graph.at[i + 1]; p++) near.set(graph.to[p], (near.get(graph.to[p]) ?? 0) + KIND[KINDS[graph.kind[p]]].mix * graph.power[p]);
      const l = [...near].sort((a, b) => b[1] - a[1]), top = l[0]?.[1] ?? 1;
      return { focus: new Set([i, ...near.keys()]), lines: l.slice(0, 90).map(([j, w]) => lineTo(i, j, { alpha: .18 + .6 * w / top, width: 1 + 1.8 * w / top })), named: l.slice(0, 16).map(x => x[0]), selected: nodes[i] };
    },
    bridge() {
      const w = state.way;
      return w ? { focus: new Set(w), lines: w.slice(1).map((j, k) => lineTo(w[k], j, { hot: true, alpha: 1, width: 3 })), named: w } : {};
    },
    veins() {
      if (!state.words.length || !app.words) return {};
      const l = views.onList();
      return { focus: new Set([...app.found().all.map(x => x.i), ...l]), named: l.slice(0, 26) };
    },
    tunes() { const l = app.book ? tunes.onMap() : []; return l.length ? { focus: new Set(l), named: l.slice(0, 16) } : {}; },
    forgotten() { const l = views.lostOnes(); return { focus: new Set(l), named: l.slice(0, 24) }; },
    how: () => ({}),
  };
  function look() { scene = { hours: app.hours, order: app.order, land: app.land, visible, focus: null, lines: [], glow: null, discs: [], named: [], selected: null, ...SHOW[state.tab]() }; map.redraw(); }

  // ---- the panel
  const views = makeViews(app), tunes = makeTunes(app);
  /** The tunes, loaded once and kept where every view finds them. */
  const withBook = async () => app.book ??= await tuneBook();
  const VIEW = { digs: views.digs, recs: views.recs, artist: views.artist, bridge: views.bridge, veins: views.vein, tunes: () => app.book ? tunes.view() : '<div id="tunes"><p class="sub">Loading the tunes…</p></div>', forgotten: views.forgotten, how: () => $('how').innerHTML.replace(/\{([\w ]+)\}/g, (_, k) => (data.about[k] ?? 0).toLocaleString('en')) };
  let turn = 0;                                          // a late answer for a view that is gone is dropped
  async function fill(box, promise) { const t = turn, html = await promise.catch(() => '<p class="note">The sources didn’t load. Check the connection and open this again.</p>'); if (t === turn && $(box)) $(box).innerHTML = html; }
  const AFTER = {
    recs() { gauge(); cards(); },
    artist() { if (state.beyond !== null) fill('more', outsider(state.beyond).then(views.stranger)); else if (state.artist !== null) { const both = views.more(nodes[state.artist]); fill('who', both.then(x => x[0])); fill('more', both.then(x => x[1])).then(() => withBook().then(() => fill('tunesOf', Promise.resolve(tunes.of(state.artist)))).catch(() => {})); } },
    bridge() {
      state.ends.forEach((i, k) => { const id = k ? 'bridgeB' : 'bridgeA'; if (i !== null) $(id).value = nodes[i].name; combo($(id).parentElement, search, j => { state.ends[k] = j; state.avoid = []; if (state.ends.every(x => x !== null)) cross(); }); });
      fill('way', views.way(state.way));
    },
    veins() {
      if (state.words.length && !app.words) { fill('found', lexicon().then(() => { show('veins', true); return ''; })); return; }
      combo($('wordFind').parentElement, searchWords, take, async q => app.words ? [] : lexicon().then(() => searchWords(q)));
      if (state.words.length) fill('lists', app.songs().then(views.lists));
    },
    tunes() {
      if (!app.book) fill('tunes', withBook().then(() => { show('tunes', true); return ''; }));
      else if ($('tuneFind')) combo($('tuneFind').parentElement, searchTunes, take, songsCalled);
      else tunes.fillCharts(panel);
    },
  };
  function show(tab = state.tab, keep = false) {
    turn++;
    state.tab = tab;
    document.querySelectorAll('[role=tab]').forEach(b => { b.setAttribute('aria-selected', b.dataset.tab === tab); b.tabIndex = b.dataset.tab === tab ? 0 : -1; });
    const top = panel.scrollTop;
    panel.innerHTML = VIEW[tab](); panel.scrollTop = keep ? top : 0; panel.setAttribute('aria-labelledby', 'tab-' + tab);
    AFTER[tab]?.(); look();
  }

  function gauge() {
    const o = odds(), wished = FACETS.some(f => state.keep[f]);
    $('inplay').textContent = o.fit ? `about ${count(Math.max(1, Math.round(o.inPlay)), 'artist')} in play${wished ? ` of ${o.fit.toLocaleString('en')} that fit` : ''}` : 'nobody in play';
    const silent = state.start === 'words' && state.pool === 'new' ? app.found().fresh.length - o.l.length : 0;
    $('unknown').textContent = [o.unknown && `${count(o.unknown, 'more artist')} can’t be judged: too little is known about them.`, silent && `${silent.toLocaleString('en')} more ${silent === 1 ? 'fits' : 'fit'} your words, but I know no record of ${silent === 1 ? 'theirs' : 'their own'} to start with. You find them in the list of the search.`].filter(Boolean).join(' ');
    $('temper').textContent = temper(state.temp);
  }
  function draw8() { const o = odds(); state.dealt = deal(o.p, 8).map(k => o.l[k]); }
  function cards() {
    const o = odds(), place = i => { const { from, rank } = owedTo(i, o); return `${nth(rank)} closest${from.name ? ` to ${from.name}` : ''} of ${o.fit.toLocaleString('en')}`; };
    if (!state.dealt.length) { $('cards').innerHTML = `<p class="note">${FACETS.some(f => state.keep[f]) ? 'Nobody on the map fits all of this. Let go of one wish.' : 'Nothing on the map leads anywhere new from here. That is a gap in the data, not in the music.'}</p>`; return; }
    fill('cards', Promise.all(state.dealt.map(i => views.card(i, place(i)))).then(l => l.join('')));
  }
  function redeal() { draw8(); if (state.tab === 'recs') { gauge(); cards(); look(); } }

  // ---- what clicks do
  /** Goes to the Artist tab and remembers where from: another tab, or somebody who isn't on the map. */
  function toArtist(artist, beyond, song = null) {
    if (state.tab !== 'artist') state.back = state.tab;
    Object.assign(state, { artist, beyond, song, via: state.tab === 'artist' && artist !== null ? state.stranger : null, stranger: null });
    show('artist');
  }
  /** Somebody who isn't on the map, and whoever ties them to nadya there. */
  async function openBeyond(k) {
    toArtist(null, k);
    const now = turn, who = await outsider(k).catch(() => null);
    if (!who || now !== turn) return;
    state.stranger = who;
    look(); map.fly(who.tied.map(i => nodes[i]));
  }
  /** A card of the Digs, in its chapter and among all the others. */
  function openDig(k) {
    Object.assign(state, { chapter: data.digs[k].chapter, allDigs: true });
    show('digs'); flyToDigs();
    const card = panel.querySelector(`[data-dig="${k}"]`);
    card.scrollIntoView(); card.focus({ preventScroll: true });
  }
  function open(i, fly = true, song = null) { toArtist(i, null, song); if (fly) map.fly([nodes[i], ...[...scene.named].map(j => nodes[j])], 3.4); }
  /** The search by keyword: whoever fits all of these words, in the panel and on the map. */
  async function openWords(words) {
    Object.assign(state, { words, list: '' });
    show('veins');
    await lexicon().catch(() => {});
    const l = state.tab === 'veins' && state.words === words ? [...scene.focus ?? []].map(i => nodes[i]).filter(n => n.island >= 0) : [];
    if (l.length) map.fly(l);
  }
  /** One value by its kind and name, such as “ioud”: put to the words that are asked for, or in the place of one of them. */
  const picked = only => ({ text: only.slice(1), only }), put = (only, at) => at === undefined ? [...state.words, picked(only)] : state.words.map((w, k) => k === +at ? picked(only) : w);
  /** Opens a tune, or a form by its name, and remembers the way there: from another tune, from an artist's page, or from the list. */
  async function openTune(k, trail = state.tab === 'tunes' ? [...state.trail, ...(state.tune === null ? [] : [{ tune: state.tune }])].slice(-20) : state.tab === 'artist' && state.artist !== null ? [{ artist: state.artist }] : []) {
    Object.assign(state, { tune: k, trail });
    show('tunes');
    await withBook().catch(() => {});
    if (state.tab === 'tunes' && state.tune === k && scene.focus) map.fly([...scene.focus].map(i => nodes[i]), 3.4);
  }
  function recsFrom(kind) { state.start = kind; state.pool = 'new'; if (kind === 'artist' && state.temp > 60) state.temp = 32; draw8(); show('recs'); if (state.dealt.length) map.fly([...state.dealt, ...(kind === 'artist' ? [state.artist] : [])].map(j => nodes[j])); }
  /** Steers round the way taken before, a little harder each time. False when every try ends up on the same one. */
  function elsewhere(before, tries = 5) {
    for (let k = 0; k < tries && state.way.join() === before; k++) { state.avoid.push(...state.way.slice(1, -1)); state.way = route(graph, nodes, ...state.ends, state.kinds, state.avoid); }
    return state.way.join() !== before;
  }
  function cross(again = '') {
    const [a, b] = state.ends;
    if (a === null || b === null || a === b) { state.way = null; $('way').innerHTML = `<p class="note">${a !== null && a === b ? 'Pick two different artists.' : 'Pick an artist at both ends.'}</p>`; return; }
    state.asked = true; state.only = false;
    state.way = route(graph, nodes, a, b, state.kinds, state.avoid);
    if (again && state.way) state.only = !elsewhere(again);
    show('bridge');
    if (state.way) map.fly(state.way.map(j => nodes[j]));
  }
  /** Allows or forbids a kind of step; a way that is on screen is worked out again at once. */
  function switchKind(kind, button) {
    state.kinds.has(kind) ? state.kinds.delete(kind) : state.kinds.add(kind);
    button.setAttribute('aria-pressed', state.kinds.has(kind));
    if (!state.asked) return;
    state.avoid = [];
    cross();
    panel.querySelector(`[data-kind="${kind}"]`)?.focus();
  }
  /** Takes a direction out of the walk or puts it back. The last one stays: without any there is nowhere to go. */
  function switchWay(way, button) {
    if (state.ways.has(way) && state.ways.size === 1) return;
    state.ways.has(way) ? state.ways.delete(way) : state.ways.add(way);
    button.setAttribute('aria-pressed', state.ways.has(way));
    redeal();
  }
  /** The bridge from a rec's starting point to the rec. Shared things only count as steps when no chain of links gets there. */
  function wayTo(i) {
    const from = app.origin(i);
    state.ends = [from.i ?? app.senders(i)[0] ?? null, i]; state.avoid = []; state.kinds.delete(LIKE);
    if (state.ends[0] !== null && !route(graph, nodes, ...state.ends, state.kinds)) state.kinds.add(LIKE);
    state.ends[0] === null ? show('bridge') : cross();
  }
  const ACT = {
    deal: redeal,
    letGo() { state.keep = {}; draw8(); show('recs', true); },
    recsFrom: () => recsFrom('artist'), recsWords: () => recsFrom('words'),
    bridgeFrom() { state.ends = [state.artist, null]; state.way = null; state.asked = false; state.avoid = []; show('bridge'); $('bridgeB').focus(); },
    cross() { state.avoid = []; cross(); },
    another() { state.avoid.push(...state.way.slice(1, -1)); cross(state.way.join()); },
    surprise() {
      const top = app.order.slice(0, 160).filter(n => n.island >= 0);
      state.avoid = [];
      for (let tries = 20; tries--;) {
        const a = pickOne(top), b = pickOne(top.filter(n => n.island !== a.island));
        state.ends = [a.i, b.i];
        if (route(graph, nodes, a.i, b.i, state.kinds)) break;
      }
      cross();
    },
    back() { show(state.back); },
    veins() { state.words = []; if (state.start === 'words') state.start = 'loves'; show('veins'); },
    allDigs() { state.allDigs = true; show('digs', true); },
    tuneBack() { const trail = [...state.trail], at = trail.pop(); if (at?.artist !== undefined) { state.trail = []; open(at.artist); } else if (at) openTune(at.tune, trail); else { state.tune = null; show('tunes'); } },
  };
  const flyToDigs = () => map.fly([...scene.discs, ...scene.named].map(i => nodes[i]), 4);
  const SET = { chapter: () => { state.chapter = +state.chapter; state.allDigs = false; show('digs'); flyToDigs(); }, pool: () => { draw8(); show('recs', true); }, veinKind: () => show('veins'), list: () => show('veins', true), lost: () => show('forgotten'), tuneList: () => show('tunes') };
  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { go, beyond, value, only, at, drop, song, tune, act, set, to, kind, way, lead } = b.dataset;
    if (go !== undefined) open(+go);
    else if (beyond !== undefined) openBeyond(+beyond);
    else if (value !== undefined) openWords([picked(value)]);
    else if (only !== undefined) openWords(put(only, at));
    else if (drop !== undefined) openWords(state.words.filter((_, k) => k !== +drop));
    else if (song !== undefined) app.songs().then(l => OPEN.song(l[+song]));
    else if (tune !== undefined) openTune(/^\d+$/.test(tune) ? +tune : tune);
    else if (act) ACT[act]();
    else if (set) { state[set] = to; SET[set](); }
    else if (kind) switchKind(kind, b);
    else if (way) switchWay(way, b);
    else if (lead) wayTo(+lead);
  });
  panel.addEventListener('input', e => { if (e.target.id === 'temp') { state.temp = +e.target.value; gauge(); look(); } });
  panel.addEventListener('change', e => {
    if (e.target.id === 'temp') redeal();
    if (e.target.id === 'start') { state.start = e.target.value; redeal(); }
    if (e.target.dataset.keep) { state.keep[e.target.dataset.keep] = e.target.value; redeal(); }
    if (e.target.id === 'sort') { state.sort = e.target.value; show('veins'); }
  });

  // ---- searching, by any spelling
  const ranked = (list, q, big) => { const f = fold(q.trim()), hit = x => { const at = x.key.indexOf(f); return at < 0 ? 9 : x.key.split('|').some(k => k === f) ? 0 : at === 0 ? 1 : /[\s|]/.test(x.key[at - 1]) ? 2 : 3; }; return list.map(x => [hit(x), x]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || big(b[1]) - big(a[1])).slice(0, 9).map(x => x[1]); };
  /** Whoever a name typed in Arabic letters means without being written like it, whole names first, then by listening time. */
  function similar(q, alone) {
    for (const fits of readings(q, alone)) {
      const l = nodes.map(n => [fits(n.key), n]).filter(x => x[0] !== null).sort((a, b) => a[0] - b[0] || app.hours[b[1].i] - app.hours[a[1].i]);
      if (l.length) return l.map(x => x[1]);
    }
    return [];
  }
  /** The spelling that was typed, if it isn’t the one shown; or that somebody only sounds like it. */
  const spelledSo = (x, q) => { const f = fold(q.trim()), so = s => fold(s).includes(f); return x.also?.find(so) ?? (so(x.name) || inArabic(x.name) ? '' : x.also?.find(inArabic) ?? 'sounds like it'); };
  const ROOM = 9, NAMES = 6, ENDS = 3;                   // rows in a search box; how many of them are names when keywords want some too, and how many are ways to finish a keyword
  /** How many fit some keywords, as a search box says it. */
  function tally(words) {
    const { mine, fresh, bands } = app.found(words), alone = [mine.length && `${mine.length.toLocaleString('en')} of yours`, fresh.length && `${fresh.length.toLocaleString('en')} not played yet`].filter(Boolean).join(', ');
    return alone || (bands().length ? `nobody alone, ${count(bands().length, 'artist')} with a fellow player` : 'nobody on the map has all of it');
  }
  const wordsRow = (words, note = '') => ({ label: app.called(words), note: [note, tally(words)].filter(Boolean).join(': '), value: { words }, words: true });
  /** A query read as keywords, on top of those in `before`: the row for it, if every word of it is understood, and `most` ways to finish it. */
  function keywords(q, before = [], most = ENDS) {
    const read = app.words.read(q), rows = read.words.length && read.words.every(w => app.words.understand(w)) ? [wordsRow([...before, ...read.words])] : [];
    const ends = app.words.complete(q, 2 * most).filter(({ words }) => { const f = app.found([...before, ...words]); return f.all.length || f.bands().length; }).slice(0, most).map(({ words, spelled }) => wordsRow([...before, ...words], spelled));
    return { ...read, rows, ends: ends.filter(x => !rows.some(r => r.label === x.label)) };
  }
  /** Artists by name and what is asked for by keyword. Whoever is called just so comes first, then the keywords, unless they are only what somebody called something once. */
  function search(q) {
    const f = fold(q.trim()), written = ranked(nodes, q, n => app.hours[n.i]), called = written.filter(n => n.key.split('|').includes(f)).length;
    const people = [...new Set([...written, ...similar(q, !written.length)])].slice(0, ROOM).map(n => ({ label: n.name, note: [spelledSo(n, q), standing(n)].filter(Boolean).join(', '), value: n.i }));
    if (!app.words) return people;
    const k = keywords(q), first = k.clear || k.listed, rows = k.sure || k.words.length > 1 && (k.listed || !written.length) ? k.rows : [];
    return [...people.slice(0, called), ...(first ? rows : []), ...people.slice(called, k.ends.length ? Math.max(called, NAMES) : ROOM), ...(first ? [] : rows), ...k.ends];
  }
  /** What to say when nothing fits: the closest keywords, the keywords without what is none, or that nobody and nothing is called so. */
  function nothing(q, before = []) {
    const guess = app.words?.correct(q), read = app.words?.read(q), clear = read?.words.filter(app.words.understand) ?? [], lost = read?.words.filter(w => !clear.includes(w)).map(w => w.text) ?? [];
    if (guess) return [wordsRow([...before, ...guess.words], guess.instead.map(([typed, meant]) => `“${typed}” read as ${meant}`).join(', '))];
    if (clear.length) return [wordsRow([...before, ...clear], `without “${lost.join('” and “')}”, which is no keyword and nobody’s name`)];
    return [{ label: `Nothing called “${q.trim()}”`, note: before.length ? 'no instrument, genre, place, language, time, kind of endeavor or name' : 'no song, no keyword, and nobody here or tied to anybody you play' }];
  }
  /** The box in the Veins tab takes keywords only, and puts them to those that are asked for already. */
  function searchWords(q) {
    if (!app.words) return [];
    const { rows, ends } = keywords(q, state.words, ROOM - 1), l = [...rows, ...ends];
    return l.length ? l : nothing(q, state.words);
  }
  const searchTunes = q => ranked([...tunes.forms(), ...app.book.tunes], q, t => t.minutes).map(t => ({ label: t.title, note: tunes.note(t), value: { tune: t.k } }));
  const LEAST = 3, CARDS = 3, TUNES = 3, SONGS = 4;      // letters before the long lists are gone through; how many rows each kind may fill
  /** Songs that are called so: first those with a card in the Digs, by any title the card names, then what nadya plays, but for what a card or a tune in `shown` already stands for and for whoever is called so themselves. */
  async function songsCalled(q, shown = []) {
    const f = fold(q.trim());
    if (f.length < LEAST) return [];
    const cards = ranked(data.digs, q, d => d.minutes).slice(0, CARDS), told = new Set(shown.map(x => fold(x.label)));
    const known = s => told.has(fold(s.title)) || nodes[s.who].key.includes(f) || cards.some(d => d.mine.some(m => m[0] === s.who) && d.titles.some(t => fold(s.title).includes(fold(t))));
    const played = await searchSongs(q, 60, w => new Set(nodes.filter(n => n.key.includes(w)).map(n => n.i))).catch(() => []);
    return [...cards.map(d => {
      const title = d.titles.find(t => fold(t).includes(f));
      return { label: title, note: `${typeof d.head === 'string' && d.head !== title ? `“${d.head}”, ` : ''}in the Digs, ${chapters[d.chapter].title}`, value: { dig: d.k } };
    }), ...played.filter(s => !known(s)).slice(0, SONGS).map(s => ({ label: s.title, note: `${nodes[s.who].name}, ${listened(s.minutes)}`, value: { song: s } }))];
  }
  /** Under what the map has by that name: tunes and songs that are called so, and whoever is tied to nadya's artists without a place on it. Keywords too, if they weren't there yet. */
  async function further(q, found) {
    const room = ROOM - found.length;
    if (fold(q.trim()).length < LEAST) return [];
    const late = app.words ? [] : lexicon().then(() => { const k = keywords(q); return k.sure || k.listed ? k.rows : []; }).catch(() => []), heads = withBook().then(() => searchTunes(q).slice(0, TUNES)).catch(() => []);
    const [words, some, songs, l] = await Promise.all([late, heads, heads.then(h => songsCalled(q, h)), room > 0 ? searchBeyond(q, room, !found.some(x => typeof x.value === 'number')) : []]);
    if (![found, words, some, songs, l].some(x => x.length)) return nothing(q);
    return [...words, ...some, ...songs, ...l.map(x => ({ label: x.name, note: [spelledSo(x, q), `not on the map, tied to ${x.ties} of yours`].filter(Boolean).join(', '), value: { beyond: x.k } }))];
  }
  /** Opens what a search box offered: a number is somebody on the map, anything else says what it is. */
  const OPEN = { tune: openTune, dig: openDig, song: s => open(s.who, true, s), beyond: openBeyond, words: openWords };
  const take = x => typeof x === 'number' ? open(x) : Object.entries(x).forEach(([kind, it]) => OPEN[kind](it));

  // ---- the frame around it
  const tip = $('tip');
  const map = makeMap($('c'), data, () => scene, n => { if (n) open(n.i, false); else if (state.tab === 'artist') { state.artist = state.beyond = null; show(); } },
    (n, x, y) => { tip.hidden = !n; if (n) { tip.textContent = `${n.name}\n${standing(n)}`; tip.style.left = Math.min(x + 14, $('map').clientWidth - tip.offsetWidth - 6) + 'px'; tip.style.top = Math.max(4, y - tip.offsetHeight - 10) + 'px'; } });
  combo($('find').parentElement, search, take, further);
  $('weight').onchange = e => { state.weight = e.target.value; weigh(); if (state.dealt.length) draw8(); show(state.tab, true); };
  for (const [id, key] of [['showNew', 'showNew'], ['showSide', 'showSide']]) $(id).onclick = () => { state[key] = !state[key]; $(id).setAttribute('aria-pressed', state[key]); look(); };
  $('in').onclick = () => map.zoom(1.5); $('out').onclick = () => map.zoom(1 / 1.5); $('all').onclick = () => map.whole();
  const tabs = [...document.querySelectorAll('[role=tab]')];
  const turnTo = tab => { if (tab === 'recs' && !state.dealt.length) draw8(); show(tab); history.replaceState(null, '', '#' + tab); };
  tabs.forEach((b, k) => { b.onclick = () => turnTo(b.dataset.tab); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(k + d + tabs.length) % tabs.length]; n.focus(); turnTo(n.dataset.tab); } }; });
  addEventListener('hashchange', () => { const t = location.hash.slice(1); if (VIEW[t] && t !== state.tab) turnTo(t); });

  // ---- begin, or pick up where a new version of the page interrupted
  const hot = self.claude?.hot, KEEP = ['tab', 'chapter', 'allDigs', 'artist', 'song', 'words', 'list', 'weight', 'showNew', 'showSide', 'start', 'pool', 'temp', 'keep', 'dealt', 'ends', 'way', 'asked', 'only', 'avoid', 'sort', 'veinKind', 'lost', 'tune', 'tuneList', 'trail', 'back'];
  const begin = async old => {
    if (old?.nodes === nodes.length) { Object.assign(state, old.state, { kinds: new Set(old.kinds), ways: new Set(old.ways ?? state.ways), keep: old.state.keep ?? {} }); $('weight').value = state.weight; $('showNew').setAttribute('aria-pressed', state.showNew); $('showSide').setAttribute('aria-pressed', state.showSide); }
    else if (VIEW[location.hash.slice(1)]) state.tab = location.hash.slice(1);
    weigh();
    if (state.words.length) await lexicon().then(() => { state.words = state.words.filter(w => app.words.understand(w)); }).catch(() => { state.words = []; });
    if (state.start === 'vein' || state.start === 'words' && !state.words.length) state.start = 'loves';      // “vein” is what an older version of the page called it
    if (state.tab === 'recs' && !state.dealt.length) draw8();
    show();
    if (old?.view) { Object.assign(map.view, old.view); map.redraw(); } else map.whole();
    hot?.snapshot?.(() => ({ nodes: nodes.length, state: Object.fromEntries(KEEP.map(k => [k, state[k]])), kinds: [...state.kinds], ways: [...state.ways], view: { ...map.view } }));
  };
  app.spelled = loadSpellings(nodes).catch(() => {});
  app.spelled.then(lexicon).catch(() => {});
  scene = { hours: nodes.map(() => 0), order: [], land: [], visible, focus: null, lines: [], glow: null, discs: [], named: [], selected: null };
  hot?.ready ? hot.ready(begin) : begin(hot?.data);
  document.fonts?.ready.then(() => map.redraw());
}
start().catch(e => { console.error(e); panel.innerHTML = '<p class="note">The map data didn’t load. Reload the page to try again.</p>'; });
