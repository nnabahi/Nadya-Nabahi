// The Tunes tab: a jazz standard or a head, whose changes it is on, who says so, what else is played on them, and two charts side by side.
import { address, sourceName, pairs, fold } from './data.js';
import { esc, bdi, sentence, count, time, listened, link, youtube, names, list, some } from './html.js';

const FIRST = 12;                                       // rows of a long list before the rest is folded away
const NEXT = 6;                                         // on a head's page: how many others on the same changes
const SHOWN = 100;                                      // of the lists on the first page
const FORM = { major: ['Twelve-bar blues', 1, 'blues|12 bar blues'], minor: ['Twelve-bar blues in minor', 2, 'minor blues'] };
const BOOK = { book: ['Impro-Visor’s Imaginary Book', 'https://github.com/Impro-Visor/impro-visor'], real: ['iReal Pro', 'https://github.com/mikeoliphant/JazzStandards'] };
const ROOT = 'C D♭ D E♭ E F G♭ G A♭ A B♭ B'.split(' '), KIND = { M: '', m: 'm', 7: '7', h: 'ø', o: '°' };

export function makeTunes(app) {
  const { data: { nodes }, state } = app;
  const called = x => typeof x === 'number' ? nodes[x].name : x, somebody = x => typeof x === 'number' ? names(nodes[x]) : bdi(x);
  const byTime = (a, b) => b.minutes - a.minutes || b.plays - a.plays, long = t => listened(t.minutes), either = (l, word = 'or') => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${word} ${l.at(-1)}`;
  const button = t => `<button class="name" data-tune="${t.k}">${bdi(t.title)}</button>`;
  const made = t => [t.by.map(called).join(', '), t.year].filter(Boolean).join(', ');
  /** What a tune is on, in a word for a list. */
  const on = t => t.from.length ? `on ${either(t.from.map(f => `“${f.of.title}”`), differ(t) ? 'or' : 'and')}` : '';
  /** Who of nadya's artists plays it, unless that is just its writer. */
  const players = t => { const l = t.players.map(([x]) => called(x)); return !l.length || l.length === 1 && t.by.includes(t.players[0][0]) ? '' : `played by ${l.slice(0, 2).join(', ')}${l.length > 2 ? ` and ${l.length - 2} more` : ''}`; };
  /** Several remarks as short sentences. */
  const remarks = l => l.filter(Boolean).map(s => s[0].toUpperCase() + s.slice(1)).join('. ');

  // ---- families
  const known = new Map;
  /** Everything written on a tune's changes, over any number of steps: a head, and the tune it was written on. */
  function family(root) {
    if (known.has(root)) return known.get(root);
    const on = new Map([[root, null]]), todo = [root];
    for (const t of todo) for (const h of t.heads) if (!on.has(h)) { on.set(h, t); todo.push(h); }
    on.delete(root); known.set(root, on);
    return on;
  }
  /** What the first page lists: a tune with its heads, or a form with the tunes that have it. */
  const group = (key, title, own, heads) => { const yours = heads.filter(h => h.plays); return { key, title, heads, yours, minutes: own + yours.reduce((s, h) => s + h.minutes, 0) }; };
  const form = name => group(name, FORM[name][0], 0, app.book.tunes.filter(t => t.blues === FORM[name][1]).sort(byTime));
  const standard = t => group(t.k, t.title, t.minutes, [...family(t).keys()]);

  // ---- the first page
  const highest = l => Math.max(1, ...l.map(x => x.minutes));
  /** Rows with a bar under each, as wide as the list for `top` minutes. */
  const bars = (l, row, top = highest(l)) => `<ul class="bars">${l.map(x => { const [k, title, right, under] = row(x); return `<li><button class="go" data-tune="${k}"><b>${bdi(title)}</b><span>${right}</span><span class="under">${esc(under)}</span><i style="width:${(100 * x.minutes / top).toFixed(1)}%"></i></button></li>`; }).join('')}</ul>`;
  /** `about` says in a word what else there is to a tune in this list. */
  const tuneBars = (l, about = on, top) => bars(l, t => [t.k, t.title, long(t), remarks([made(t), about(t), players(t)])], top);
  const mine = test => app.book.tunes.filter(t => t.plays && test(t)).slice(0, SHOWN);
  const LISTS = {
    changes: ['By changes', 'Your time with a tune and everything written on its changes.', () => {
      const l = [...app.book.tunes.filter(t => t.heads.length).map(standard), ...Object.keys(FORM).map(form)].filter(g => g.minutes && g.heads.length > 1).sort((a, b) => b.minutes - a.minutes).slice(0, SHOWN);
      return bars(l, g => [g.key, g.title, time(g.minutes), `you play ${g.yours.length || 'none'} of ${typeof g.key === 'string' ? `${g.heads.length} tunes with such a chart` : `the ${g.heads.length} heads on it`}`]);
    }],
    heads: ['Heads you play', 'Tunes of yours that were written on the changes of an older one.', () => tuneBars(mine(t => t.from.length))],
    all: ['All you play', 'Standards and heads, by your time.', () => tuneBars(mine(() => true))],
  };
  const first = () => {
    const [, text, rows] = LISTS[state.tuneList];
    return `<h2>Tunes</h2><p class="sub">Look up a standard or a head, and see what else is played on the same changes.</p><div class="combo"><input id="tuneFind" type="search" placeholder="Find a tune" aria-label="Find a tune"></div>
      <div class="chips">${Object.entries(LISTS).map(([k, [name]]) => `<button data-set="tuneList" data-to="${k}" aria-pressed="${k === state.tuneList}">${name}</button>`).join('')}</div><p class="small">${text}</p>${rows()}`;
  };

  // ---- one tune
  /** One list's word for whose changes a head is on, with the books it names in turn. */
  function claim([source, url, books, other, lacks]) {
    const [code, name, home] = app.book.sources[source];
    return `<p class="why">${code === 'page' ? link(url, sourceName('p', url)) : link(url || home, name)}${books ? `, which names ${bdi(books)}` : ''}${other ? `, with ${bdi(other)} as the writer` : ''}${lacks ? ', where it is marked as lacking a source' : ''}</p>`;
  }
  const folded = (l, row, wrap) => wrap(l.slice(0, FIRST).map(row)) + (l.length > FIRST ? `<details><summary>${l.length - FIRST} more</summary>${wrap(l.slice(FIRST).map(row))}</details>` : '');
  /** Two charts, filled in when they have arrived. */
  const chart = (a, b, [agree, of]) => `<details><summary>The charts agree in ${agree} of ${of} bars</summary><div class="laid" data-a="${a.k}" data-b="${b.k}"><p class="small">Loading the charts…</p></div></details>`;
  const origin = t => f => `<li>${button(f.of)}${f.note ? ` ${esc(f.note)}` : ''} <span class="small">${esc(made(f.of))}</span>${f.of.from.length ? `<p class="why">itself on the changes of ${either(f.of.from.map(g => button(g.of)))}</p>` : ''}${f.said.map(claim).join('')}${f.bars ? chart(t, f.of, f.bars) : ''}</li>`;
  /** Do all lists that name one of the older tunes leave out another? Then they don't mean the same. */
  const differ = t => t.from.length > 1 && !t.from[0].said.some(([s]) => t.from.every(f => f.said.some(([r]) => r === s)));
  const player = ([x, min, how]) => `<li>${somebody(x)} <span class="small">${listened(min)}${how === 2 ? ', going by the title' : typeof how === 'string' ? `, by a page with the ${link(how, 'track list')}` : ''}</span></li>`;
  /** A head nadya doesn't have: the ones by people nadya plays a lot come first. */
  const reach = t => Math.max(0, ...t.by.map(x => typeof x === 'number' ? app.hours[x] : 0));
  const find = via => t => `<li><span>${button(t)}<span class="small">${esc(remarks([made(t), via?.(t), t.there && `${t.by.map(called).includes(t.there[2]) ? '' : `by ${t.there[2]} `}${t.there[3] ? `as “${t.there[3]}” ` : ''}on ${t.there[0]}`]))}</span></span>${t.there ? link(t.there[1], 'Hear it') : link(youtube(`${t.title} ${called(t.by[0] ?? '')}`), 'Search YouTube')}</li>`;
  const finds = (l, via) => folded(l.sort((a, b) => reach(b) - reach(a) || !a.there - !b.there), find(via), items => list(items, 'finds'));
  const hear = t => t.there ? link(t.there[1], `Hear ${called(t.there[2])} on ${t.there[0]}`, 'first') : link(youtube(`${t.title} ${called(t.by[0] ?? '')}`), 'Search YouTube', 'first');
  /** Tunes with the same chart that nobody ties to this one, nor to the heads on it. */
  function alone(t, on) {
    const seen = new Set([t, ...on.keys(), ...t.from.map(f => f.of)]), l = [];
    for (const x of [t, ...on.keys()]) for (const a of x.like) if (!seen.has(a.of)) { seen.add(a.of); l.push([x, a]); }
    return l.length ? '<h3>Same changes, going by the charts alone</h3><p class="small">Nobody I read says that one was written on the other.</p>' + list(l.map(([x, a]) => `<li>${button(a.of)} <span class="small">${esc(made(a.of))}${x === t ? '' : `, like “${esc(x.title)}”`}</span>${chart(x, a.of, a.bars)}</li>`), 'links') : '';
  }
  const siblings = t => f => {
    const l = [...family(f.of).keys()].filter(h => h !== t && h.plays).sort(byTime), all = family(f.of).size;
    return all > 1 ? some((l.length ? tuneBars(l.slice(0, NEXT), () => '') : '<p class="small">You play none of the others yet.</p>') + `<div class="out"><button data-tune="${f.of.k}">${all === 2 ? 'Both' : `All ${all}`} heads on “${bdi(f.of.title)}”</button></div>`, `Others on “${bdi(f.of.title)}” you play`) : '';
  };
  const back = () => { const at = state.trail.at(-1); return `<button data-act="tuneBack" class="back">‹ ${at === undefined ? 'All tunes' : bdi(at.artist === undefined ? title(at.tune) : nodes[at.artist].name)}</button>`; };
  const title = k => typeof k === 'string' ? FORM[k][0] : app.book.tunes[k].title;
  function one(t) {
    const on = family(t), heads = [...on.keys()], yours = heads.filter(h => h.plays).sort(byTime), left = heads.filter(h => !h.plays), all = standard(t), via = h => on.get(h) === t ? '' : `by way of “${on.get(h).title}”`;
    return `${back()}<h2>${bdi(t.title)}</h2><p class="sub">${[t.by.map(somebody).join(', '), t.year].filter(Boolean).join(', ')}${t.also.length ? `${t.by.length || t.year ? '. ' : ''}Also ${either(t.also.map(x => `“${bdi(x)}”`), 'and')}` : ''}</p>
      <p>${t.plays ? `${long(t)} of yours, ${count(t.plays, 'play')}.` : 'Not played yet.'}${heads.length ? ` You play ${yours.length || 'none'} of the ${count(heads.length, 'head')} on its changes${all.minutes > t.minutes ? `, ${time(all.minutes)} with the tune itself` : ''}.` : ''}</p>
      <div class="out">${hear(t)}${t.work ? link(address('k:' + t.work), 'MusicBrainz') : ''}</div>
      ${t.doubts.map(([text, u]) => `<p class="note">${sentence(text)} (${link(u, 'source')})</p>`).join('')}
      ${some(t.from.length && list(t.from.map(origin(t)), 'links'), 'On the changes of')}${differ(t) ? '<p class="small">The sources name different tunes.</p>' : ''}
      ${t.blues ? `<p>Its chart is a <button class="name" data-tune="${t.blues === 1 ? 'major' : 'minor'}">twelve-bar blues${t.blues === 1 ? '' : ' in minor'}</button>.</p>` : ''}
      ${some(yours.length ? folded(yours, h => h, l => tuneBars(l, via, highest(yours))) : '', 'Heads on it you play')}${some(left.length ? finds(left, via) : '', yours.length ? 'Heads on it you don’t have yet' : 'Heads on it')}
      ${some(t.players.length ? folded(t.players, player, items => list(items, 'links')) : '', 'Who plays it for you')}
      ${t.from.map(siblings(t)).join('')}
      ${alone(t, on)}`;
  }
  function oneForm(name) {
    const { title, heads, yours, minutes } = form(name), left = heads.filter(h => !h.plays);
    return `${back()}<h2>${title}</h2><p class="sub">A form, not somebody’s tune. These are the tunes whose chord chart is twelve bars long and moves like a blues: home, the fourth in bar 5, the fifth in bar 9 or 10, and home again.</p>
      <p>${yours.length} of the ${heads.length} are yours, ${time(minutes)}.</p>${some(folded(yours, h => h, l => tuneBars(l, on, highest(yours))), 'Yours')}${some(left.length ? finds(left) : '', 'Not played yet')}`;
  }

  // ---- two charts
  const chord = (root, kind) => root === '-' ? '' : ROOT[root.charCodeAt(0) - 97] + KIND[kind], step = n => `${count(Math.abs(n), 'half step')} ${n > 0 ? 'up' : 'down'}`;
  /** One chart over the other, a cell per bar, in halves where a bar changes. */
  function side(a, b, [, , bookA, bookB, moved, how, text]) {
    const half = text.match(/.{5}/g).map(s => [chord(s[0], s[1]), chord(s[2], s[3]), s[4] === '=']), cell = ([x, y, same]) => `<span${same ? ' class="same"' : ''}><b>${x || '–'}</b><i>${y || '–'}</i></span>`, equal = (p, q) => p.every((x, k) => x === q[k]), books = [...new Set([bookA, bookB])];
    const bar = k => { const [p, q] = [half[k], half[k + 1] ?? half[k]]; return `<li>${equal(p, q) ? cell(p) : cell(p) + cell(q)}</li>`; };
    return `<p class="small">Above “${bdi(a.title)}”, below it “${bdi(b.title)}”${moved ? `, moved ${step(moved)}` : ''}. ${sentence(how)}</p><ol>${half.map((_, k) => k % 2 ? '' : bar(k)).join('')}</ol>
      <p class="small">Shaded: counts as the same. A ii–V counts as its V, a tritone substitute as the chord it stands for. Charts: ${either(books.map(x => link(BOOK[x][1], BOOK[x][0])), 'and')}.</p>`;
  }
  /** Fills the places kept for charts in `box`. */
  async function fillCharts(box) {
    const places = [...box.querySelectorAll('.laid')];
    if (!places.length) return;
    const all = await pairs().catch(() => null), { tunes } = app.book;
    for (const p of places) {
      const a = +p.dataset.a, b = +p.dataset.b, found = all?.find(x => x[0] === a && x[1] === b), turned = found ?? all?.find(x => x[0] === b && x[1] === a);
      p.innerHTML = found ? side(tunes[a], tunes[b], found) : turned ? side(tunes[b], tunes[a], turned) : '<p class="small">The charts didn’t load.</p>';
    }
  }

  // ---- for the other views
  const chosen = () => typeof state.tune === 'number' ? app.book.tunes[state.tune] : null;
  /** The artists the map shows for what is open: whoever of nadya's plays it or a head on it, the most time first. */
  function onMap() {
    const t = chosen(), l = t ? [t, ...family(t).keys()] : typeof state.tune === 'string' ? form(state.tune).heads : [], who = new Map;
    for (const x of l) for (const [i, min] of x.players) if (nodes[i]) who.set(i, (who.get(i) ?? 0) + min);
    return [...who].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }
  /** The tunes an artist plays, for the artist's page. */
  function of(i) {
    const l = app.book.tunes.flatMap(t => { const p = t.players.find(p => p[0] === i); return p ? [[t, p[1]]] : []; }).sort((a, b) => b[1] - a[1]);
    const row = ([t, min]) => `<li><button class="go" data-tune="${t.k}"><b>${bdi(t.title)}</b><span>${esc([listened(min), t.by.includes(i) ? 'their own' : '', on(t)].filter(Boolean).join(', '))}</span></button></li>`;
    return some(l.length ? folded(l, row, items => list(items)) : '', 'Standards and heads');
  }
  const view = () => { const t = chosen(); return t ? one(t) : typeof state.tune === 'string' ? oneForm(state.tune) : first(); };
  /** The forms, as the search box takes tunes. */
  const forms = () => Object.keys(FORM).map(k => { const { title, minutes, yours, heads } = form(k); return { k, title, minutes, key: `${fold(title)}|${FORM[k][2]}`, said: `a form, ${yours.length} of ${heads.length} tunes yours` }; });
  const note = t => t.said ?? [t.by.length ? `tune by ${t.by.map(called).join(', ')}` : 'tune', on(t), t.plays ? `${long(t)} of yours` : 'not played yet'].filter(Boolean).join(', ');
  return { view, fillCharts, onMap, of, note, forms };
}
