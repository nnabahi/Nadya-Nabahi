// The views of the side panel, but for the tunes. Each returns page text; the parts that need an evidence file fill themselves in when it arrives.
import { KIND, KINDS, MARK, WAY, FACET, FACETS, LIKE, NEW, SIDE, PAGE, NO_DATA, NO_CONNECTION, OURS, evidence, address, sourceName, fold } from './data.js';
import { common, alike } from './graph.js';
import { esc, bdi, sentence, count, nth, time, listened, link, youtube, names, list, folded, some, source, reason, because, standing, row, kindSwitches } from './html.js';

const TEMPER = [[15, 'next door'], [32, 'close to home'], [52, 'a walk away'], [72, 'exploring'], [90, 'far out'], [101, 'anything goes']];
export const temper = v => TEMPER.find(w => v < w[0])[1];
const FROM = { q: 'Wikidata', a: 'MusicBrainz', v: 'a video you watched', h: 'source' };      // where a name in Arabic letters is from, by the first letter of its address
const FEWEST = 3;
/** Slider 0…100 to the number of artists in play: from a handful to all of them, evenly in the logarithm. */
export const breadth = (v, all) => Math.min(all, FEWEST * (Math.max(all, FEWEST) / FEWEST) ** (v / 100));
const VEIN = { g: ['genre', 'Genres'], i: ['instrument', 'Instruments'], p: ['country', 'Countries'], l: ['language', 'Languages'], d: ['time', 'Times'], e: ['kind of endeavor', 'Endeavors'] };
const WISH = { c: ['Any culture', 'Same culture', 'Another culture'], d: ['Any time', 'Same time', 'Another time'], g: ['Any genre', 'Same genre', 'Another genre'], i: ['Any instruments', 'Same instruments', 'Other instruments'], e: ['Any endeavor', 'Same endeavor', 'Another endeavor'] };
const ENOUGH = 3;                                       // artists not played yet that make something worth heading for
const TELLING = 7;                                      // how rare the things two artists share must be, added up, before they count as alike
const STATE = {
  [NO_DATA]: ['No data', 'Nothing is known yet, which is not the same as nothing being there.'],
  [NO_CONNECTION]: ['No connection', 'This artist is written down somewhere, but nothing written there leads to another artist on this map.'],
  [OURS]: ['Our own record', 'No entry in MusicBrainz or Wikidata. What is here comes from you, from your files and from pages read for this map.'],
};

export function makeViews(app) {
  const { data, state } = app, { nodes, veins, islands, about, forgotten, chapters, digs } = data;
  const years = (a, b) => a || b ? `${a ?? '?'}–${b ?? ''}` : '';
  /** One line on who this is, from Wikidata's description or MusicBrainz's basics. */
  const who = e => esc((e.de ?? [e.mi?.[0], e.mi?.[3], years(e.mi?.[1], e.mi?.[2]), e.mi?.[4]].filter(Boolean).join(', ')).replace(/\.$/, ''));
  const released = ([title, type, year]) => `<b>${bdi(title)}</b>${year || type ? ` (${esc([type, year].filter(Boolean).join(', '))})` : ''}`;
  const group = gid => address('g:' + gid);
  /** What is written down about an artist by hand, each with the words it rests on: only what comes from the addresses that `fit`. */
  const facts = (e, fit) => { const l = (e.f ?? []).filter(([, u]) => fit(u)); return l.length ? list(l.map(([t, u, words]) => `<li>${sentence(t)}<p class="why">${because([words, u])}</p></li>`), 'links') : ''; };
  /** Where a record can be heard: at its own address (`there`), else on the artist’s own pages, else by another piece of theirs, and only when nobody has written down any of these, by a search.
   *  Whoever no database knows is never searched for: a name brings up other people who have it. A record's address is a full one, or the number of a MusicBrainz release group. */
  function hear(n, r, there = [], e) {
    const at = r?.[3] ?? '';
    if (at.includes(':')) return link(address(at), 'Hear it', 'first');
    const own = there.length ? there.map(([s, u, track]) => [track ? `Hear “${track}” from it on ${s}` : `Hear it on ${s}`, u]) : e.at ? e.at.map(([s, u]) => [`Their page on ${s}`, u]) : (e.hr?.[1] ?? []).map(([s, u]) => [`Hear “${e.hr[0]}”${e.hr[2] ? ` by ${e.hr[2]}` : ''} on ${s}`, u]);
    const l = own.length || !(e.mb || e.wd) ? own : [['Search YouTube', youtube(`${n.name} ${r?.[0] ?? ''}`.trim())]];
    return l.map(([text, u], k) => link(u, text, k ? '' : 'first')).join('') + (at ? link(group(at), 'The record on MusicBrainz') : '');
  }
  const called_ = l => l.map(v => bdi(v.name)).join(', ');
  /** What two artists have in common, and what the second one is in the rest. */
  function compare(a, b) {
    const both = common(a, b), shared = new Set(both.map(v => v.facet)), rest = FACETS.filter(f => !shared.has(f) && a.traits.some(([v]) => v.facet === f)).map(f => b.traits.filter(([v]) => v.facet === f).sort((x, y) => y[1] - x[1])[0]?.[0]).filter(Boolean);
    return both.length || rest.length ? `<p class="small">${both.length ? `In common with ${bdi(a.name)}: ${called_(both.slice(0, 5))}.` : `Nothing in common with ${bdi(a.name)}.`}${rest.length ? ` Different: ${called_(rest)}.` : ''}</p>` : '';
  }
  /** How many people play an artist, as far as open listening data goes. */
  const crowd = (n, e) => n.listeners < 0 ? '' : `<p class="small">${n.listeners ? `${count(n.listeners, 'person', 'people')} on ${link(`https://listenbrainz.org/artist/${e.mb}/`, 'ListenBrainz')} ${n.listeners === 1 ? 'plays' : 'play'} them.` : 'Nobody on ListenBrainz plays them yet.'}</p>`;
  const day = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const segment = (key, now, options) => `<div class="chips">${options.map(([v, t]) => `<button data-set="${key}" data-to="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;

  // ---- digs
  const PART = {
    names: [''], more: [''], man: [''], today: [''], song: [''], tune: ['Tunes he plays for you'], others: ['Tunes your other prímások play for you'],
    raised: [''], heirs: ['Others who go back to one of your artists'], tradition: [''],
    beside: ['Next to something you play'], maybe: ['Same tune? Your ears decide', 'The old label and your title start alike. I can read, but I can’t listen.'],
  };
  const FIRST = 12, LONG = { others: n => count(n, 'more tune'), heirs: n => `${n} more` };      // the long lists show their first few until asked for all
  const somebody = x => typeof x === 'number' ? names(nodes[x]) : bdi(x), called = x => typeof x === 'number' ? nodes[x].name : x;
  const known = mine => mine.length ? `<p class="small">You know it from ${mine.slice(0, 3).map(([i, min]) => names(nodes[i]) + (min ? ` (${time(min)})` : '')).join(', ')}${mine.length > 3 ? ` and ${mine.length - 3} more` : ''}</p>` : '';
  /** What ties somebody found to nadya: the artists of theirs that a page names. */
  const shared = (mine, title = 'Common ground') => mine.length ? `<p class="small">${title}: ${mine.map(([i]) => `${names(nodes[i])} (${standing(nodes[i])})`).join(', ')}</p>` : '';
  /** A composer's tunes as nadya plays them by other people: whose, how long, and which. */
  const TUNES = 5, byOther = ([i, min, tunes]) => row(nodes[i], `${time(min)}: ${tunes.slice(0, TUNES).map(bdi).join(', ')}${tunes.length > TUNES ? ` and ${tunes.length - TUNES} more` : ''}`);
  const others = mine => list(mine.slice(0, FIRST).map(byOther)) + (mine.length > FIRST ? `<details><summary>${mine.length - FIRST} more</summary>${list(mine.slice(FIRST).map(byOther))}</details>` : '');
  const together = l => l.length < 3 ? l.join(' with ') : `${l[0]} with ${l.slice(1, -1).join(', ')} and ${l.at(-1)}`;
  /** One find. The title leads where the page has already said whose it is: on a card about that person, or in that person's chapter. */
  const find = (d, me) => ({ who, title, text, url, page }) => {
    const whose = together(who.map(somebody)), said = who[0] === d.head || who[0] === me, note = [title === d.head || said ? '' : `“${bdi(title)}”`, text && sentence(text)].filter(Boolean).join(', ') + (page && ` (${source('p', page)})`);
    return `<li><span>${said ? `<b>${bdi(title)}</b>` : whose}${note ? `<span class="small">${note}</span>` : ''}</span>${url ? link(address(url), 'Hear it') : link(youtube(`${called(who[0])} ${title}`), 'Search YouTube')}</li>`;
  };
  /** The pages a dig rests on: those that are quoted one by one, the rest in a line, site by site. */
  const within = words => words.replace(/[“„]/g, '‘').replace(/”/g, '’');      // quotation marks inside a quotation
  const bySite = pages => [...new Set(pages.map(u => sourceName('p', u)))].map(site => {
    const same = pages.filter(u => sourceName('p', u) === site);
    return same.length > 1 ? `${esc(site)} (${same.map((u, k) => link(address(u), String(k + 1))).join(', ')})` : source('p', same[0]);
  }).join(', ');
  const readOn = pages => {
    const plain = pages.filter(p => !p[1]).map(([u]) => u);
    return pages.filter(p => p[1]).map(([u, words]) => `<p class="why">“${bdi(within(words))}” (${source('p', u)})</p>`).join('') + (plain.length ? `<p class="why">Read on ${bySite(plain)}</p>` : '');
  };
  /** The finds as rows. A song's card tells them apart: where the song came from, who had fun with it since, and, folded away, who else sang it. */
  const found = d => {
    const rows = l => l.length ? list(l.map(find(d, chapters[d.chapter].i)), 'finds') : '', marked = mark => d.finds.filter(f => f.mark === mark), titled = (title, html) => html && `<h4>${title}</h4>${html}`;
    if (d.kind !== 'song') return rows(d.finds);
    const also = marked(MARK.also), singers = [...new Set(also.flatMap(f => f.who).map(called))];
    return titled('Where it came from', rows(marked(MARK.came))) + titled('Who had fun with it', rows(marked(MARK.fun)))
      + (also.length ? `<details><summary><span>Also sung by ${singers.map(bdi).join(', ')}</span></summary>${rows(also)}</details>` : '');
  };
  const heard = x => typeof x === 'number' && nodes[x].role !== NEW && nodes[x].role !== PAGE ? `<p class="small">${standing(nodes[x])}</p>` : '';
  const person = d => heard(d.head) + shared(d.mine);
  const ABOVE = { man: d => heard(d.head), today: person, tradition: person, raised: d => shared(d.mine, 'Goes back to'), heirs: d => heard(d.head), names: () => '' };
  const dig = d => `<article class="card" data-dig="${d.k}" tabindex="-1"><h3>${typeof d.head === 'number' ? names(nodes[d.head]) : bdi(d.head)}</h3>${(ABOVE[d.kind] ?? (d => known(d.mine)))(d)}
      ${d.say ? `<p>${sentence(d.say)}</p>` : ''}${d.kind === 'names' ? others(d.mine) : ''}${found(d)}${readOn(d.pages)}</article>`;
  /** Cards one after the other, with a heading wherever a new part of the chapter begins. */
  const inParts = l => l.map((d, k) => `${d.part && d.part !== l[k - 1]?.part ? `<h3 class="part">${sentence(d.part)}</h3>` : ''}${dig(d)}`).join('');
  const ofChapter = k => digs.filter(d => d.chapter === k);
  /** The digs on screen for the chapter that is chosen. */
  const shownDigs = () => ofChapter(state.chapter).filter((d, k, all) => state.allDigs || !LONG[d.kind] || all.filter(x => x.kind === d.kind).indexOf(d) < FIRST);
  function digsView() {
    const { i: me, intro } = chapters[state.chapter], shown = shownDigs(), all = ofChapter(state.chapter);
    const more = all.some(d => d.kind === 'man') ? app.sidemen(me).filter(n => !all.some(d => d.finds.some(f => f.who.includes(n.i)))).slice(0, 15) : [];
    return `<h2>Digs</h2><p class="sub">Looked up for you, not worked out from what other people play. I can’t open YouTube or SoundCloud, so what plays there is going by its title.</p>${segment('chapter', state.chapter, chapters.filter(c => ofChapter(c.k).length).map(c => [c.k, bdi(c.title)]))}
      <p>${sentence(intro)}</p>
      ${Object.entries(PART).map(([kind, [title, text]]) => {
        const l = shown.filter(d => d.kind === kind), left = all.filter(d => d.kind === kind).length - l.length;
        return l.length ? `${title ? `<h3 class="part">${title}</h3>` : ''}${text ? `<p class="sub">${text}</p>` : ''}${inParts(l)}${left ? `<p><button data-act="allDigs">Show ${LONG[kind](left)}</button></p>` : ''}` : '';
      }).join('')}
      ${some(more.length ? list(more.map(n => row(n))) : '', 'More of his sidemen who made records of their own')}`;
  }

  // ---- recs
  const century = name => name.startsWith('before') ? 0 : /century/.test(name) ? (parseInt(name) - 1) * 100 : parseInt(name);
  /** What can be headed for in a facet: whatever enough artists nadya hasn't played stand for. */
  const goals = kind => veins.filter(v => v.kind === kind && v.fresh >= ENOUGH).sort(kind === 'd' ? (a, b) => century(a.name) - century(b.name) : (a, b) => a.name.localeCompare(b.name));
  const option = (v, text, now) => `<option value="${v}"${v === (now ?? '') ? ' selected' : ''}>${esc(text)}</option>`;
  const wish = f => `<select data-keep="${f}" aria-label="${FACET[f].name}">${WISH[f].map((text, k) => option(['', 'same', 'other'][k], text, state.keep[f])).join('')}${[...FACET[f].kinds].map(k => `<optgroup label="Head for ${VEIN[k][0] === 'time' ? 'the' : `a ${VEIN[k][0]}`}">${goals(k).map(v => option('v' + v.i, v.name, state.keep[f])).join('')}</optgroup>`).join('')}</select>`;
  function recs() {
    const s = state, starts = [['loves', 'Csócsi, Dalida, Bennie Green'], ...chapters.filter(c => c.i !== null && c.rank !== 'heart').map(c => ['chapter' + c.k, c.title]), ['all', 'everything you play'], ...(s.artist === null ? [] : [['artist', nodes[s.artist].name]]), ...(s.words.length ? [['words', s.words.length > 1 ? app.called(s.words) : `the ${app.called(s.words)} vein`]] : [])];
    return `<div class="row"><label for="start" class="sub">Start from</label><select id="start">${starts.map(([v, t]) => `<option value="${v}"${v === s.start ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      ${segment('pool', s.pool, [['new', 'Not played yet'], ['own', 'Contributing artists’ own records']])}
      <div class="wishes">${FACETS.map(wish).join('')}<button data-act="letGo">Let go of all</button></div>
      <details class="ways"><summary>What leads there</summary><div class="chips">${Object.entries(WAY).map(([w, { name }]) => `<button data-way="${w}" aria-pressed="${s.ways.has(w)}">${name}</button>`).join('')}</div></details>
      <div class="temp"><label for="temp">Temp</label><span class="sub" id="inplay"></span><input id="temp" type="range" min="0" max="100" step="1" value="${s.temp}"><output for="temp" id="temper"></output><span><button data-act="deal">Deal again</button></span></div>
      <p class="small" id="unknown"></p><div id="cards" aria-live="polite"><p class="small">Dealing…</p></div>`;
  }
  async function card(i, place) {
    const n = nodes[i], e = await evidence(n), own = n.role !== NEW, r = own ? e.ow?.[0] : e.r, led = own || !r || r[4], leads = app.senders(i), from = app.origin(i).i ?? leads[0];
    const why = leads.map(j => [nodes[j], e.l.find(l => l[0] === j)?.[2][0]]).filter(x => x[1]);
    return `<article class="card"><h3>${names(n)}</h3><p class="small">${[who(e), place].filter(Boolean).join('. ')}</p>
      ${from === undefined ? '' : compare(nodes[from], n)}
      ${own ? `<p>${time(n.side)} of your listening has them in the band, never as the leader.</p>` : ''}
      ${r ? `<p>${led ? 'Start with' : 'Heard on'} ${released(r)}${led ? '' : ` by ${bdi(r[5])}`}</p>` : ''}
      ${why.map(([m, w]) => `<p class="why">via ${names(m)}: ${reason(w)}</p>`).join('')}
      ${crowd(n, e)}
      <div class="out">${hear(n, r, own ? r?.[5] : r?.[8], e)}<button data-lead="${i}">The way there</button></div></article>`;
  }

  // ---- somebody who isn't on the map
  const NAMESAKE = new Set(['name', 'band']);
  /** Why somebody has no place on the map, from what scripts/beyond.py wrote down: the word it uses for the reason, and what belongs to it. */
  const WHYNOT = {
    room: (who, steps, rank, room, ...near) => `There isn’t room for everybody. Around ${near.map(i => names(nodes[i])).join(' and ')} ${room === 1 ? 'only the closest one' : `the closest ${room}`} of those ${['tied straight to an artist of yours', 'two steps away from yours'][steps - 1] ?? 'three steps or more away from yours'} got a place, and ${bdi(who)} came ${nth(rank)}.`,
    record: () => 'MusicBrainz knows hardly any record of their own, so there would be nothing to suggest.',
    far: () => 'Only the closest few thousand were looked at, and they weren’t among them.',
    thin: () => 'Too little is written down about them to tell how close they are.',
    name: (who, i, sure) => i === undefined ? 'The name is, or sounds like, one you play already.' : sure ? `You have them already, as ${names(nodes[i])}.` : `This may be ${names(nodes[i])}, whom you play already.`,
    band: (who, i) => `It is named after somebody who has a place here already: ${names(nodes[i])}.`,
    film: () => 'Mostly film music, and more than a step away from yours.',
    covers: () => 'Covers by the yard, karaoke, lullabies and children’s records are left out.',
    purpose: () => 'Left out on purpose.',
    lone: () => 'MusicBrainz has no entry for them, and only one artist here leads to them.',
  };
  function stranger(x) {
    const [why, ...more] = x.why, rest = x.count - x.tied.length;
    return `<h2>${bdi(x.name)}</h2>${x.about ? `<p class="sub">${sentence(x.about)}</p>` : ''}
      <p class="note"><b>Not on the map.</b>${NAMESAKE.has(why) ? '' : ' Nor in your Last.fm, your files or YouTube, as far as names can be matched.'}</p>
      <h3>Who ties them to you</h3><p>${count(x.count, 'artist')} of yours.</p>
      ${list(x.ties.map(({ i, said }) => `<li>${names(nodes[i])}${said.map(s => `<p class="why">${reason(s)}</p>`).join('')}</li>`), 'links')}
      ${x.others.length ? `<p class="small">Also ${x.others.map(i => names(nodes[i])).join(', ')}${rest ? ` and ${count(rest, 'other')}` : ''}${x.page ? ` (${link(x.page, 'source')})` : ''}.</p>` : ''}
      <h3>Why they have no place here</h3><p>${WHYNOT[why](x.name, ...more)}</p>`;
  }

  // ---- one artist
  /** Where the Artist tab was opened from: somebody who isn't on the map, or another tab. */
  function backTo() {
    const { via, back } = state, tab = { digs: 'Digs', recs: 'Recs', bridge: 'Bridge', veins: 'Veins', tunes: 'Tunes', forgotten: 'Forgotten' }[back];
    return via ? `<button data-beyond="${via.k}" class="back">‹ ${bdi(via.name)}</button>` : tab ? `<button data-act="back" class="back">‹ ${tab}</button>` : '';
  }
  function artist() {
    if (state.beyond !== null) return `${backTo()}<div id="more"><p class="sub">Loading the sources…</p></div>`;
    if (state.artist === null) return `<h2>${count(about.heard, 'artist')} of yours</h2><p>Click a dot, or search. A dot is as big as the time you gave it.</p>${list(app.order.slice(0, 30).map(n => row(n)))}`;
    const n = nodes[state.artist], bits = [n.lastfm && `${time(n.lastfm)} on Last.fm (${count(n.scrobbles, 'scrobble')})`, n.youtube && `${time(n.youtube)} on YouTube (${count(n.watches, 'watch', 'watches')})`, n.side && `${time(n.side)} as contributing artist`].filter(Boolean);
    const said = chapters.find(c => c.i === n.i);
    return `${backTo()}<h2>${bdi(n.name)}</h2>${state.song ? `<p class="note">“${bdi(state.song.title)}”: ${state.song.never ? 'in your files, not played yet' : `${listened(state.song.minutes)} of your listening`}. ${link(youtube(`${n.name} ${state.song.title}`), 'Search YouTube')}</p>` : ''}${said ? `<p class="note">“${esc(said.words)}” You, ${day(said.day)}.</p>` : ''}<p id="who" class="sub"></p><p>${bits.length ? esc(bits.join(', ')) : n.role === NEW ? 'Not played yet.' : esc(standing(n))}</p><div id="more"><p class="sub">Loading the sources…</p></div>`;
  }
  const links = (n, e) => KINDS.map(k => {
    const l = e.l.map(([j, , st]) => [nodes[j], st.filter(s => s[0] === k)]).filter(x => x[1].length).sort((a, b) => b[1][0][1] - a[1][0][1] || b[0].lastfm - a[0].lastfm);
    const line = ([m, st]) => `<li>${names(m)}${m.role === NEW ? ' <span class="small">not played yet</span>' : ''}${st.map(s => `<p class="why">${reason(s)}</p>`).join('')}</li>`;
    return l.length ? `<details${KIND[k].real && l.length < 40 || l.length < 6 ? ' open' : ''}><summary>${KIND[k].name}: ${l.length}</summary>${list(l.slice(0, 60).map(line), 'links')}${l.length > 60 ? `<p class="small">and ${l.length - 60} more</p>` : ''}</details>` : '';
  }).join('');
  async function more(n) {
    const [e] = await Promise.all([evidence(n), app.spelled]), chip = ([t, k]) => `<button data-value="${esc(k + t)}">${bdi(t)}</button>`;
    const tagsOf = f => { const l = (e.t ?? []).filter(([, k]) => FACET[f].kinds.includes(k)), main = l.filter(t => t[2]), rest = l.filter(t => !t[2]); return l.length ? `<h4>${FACET[f].name}</h4>${main.length ? `<div class="chips">${main.map(chip).join('')}</div>` : ''}${rest.length ? `<p class="small">${main.length ? 'also ' : ''}${rest.map(([t]) => bdi(t)).join(', ')}</p>` : ''}` : ''; };
    const like = alike(nodes, n.i).map(a => nodes[a]).map(m => [m, common(n, m)]).filter(([, both]) => both.reduce((s, v) => s + v.rarity, 0) >= TELLING);
    const latin = e.la ? `${bdi(e.la)}. ` : '', state = STATE[n.state], new_ = n.role === NEW;
    return [`${latin}${who(e)}`, `
      ${state ? `<p class="note"><b>${state[0]}.</b> ${e.x ? sentence(e.x) + ' ' : ''}${state[1]}</p>` : ''}${(e.n ?? []).map(t => `<p class="note">${sentence(t)}</p>`).join('')}
      ${e.r ? `<p>${e.r[4] ? 'Start with' : 'Heard on'} ${released(e.r)}${e.r[4] ? '' : ` by ${bdi(e.r[5])}`}${e.r[6].length ? `, with ${e.r[6].map(j => names(nodes[j])).join(', ')}` : ''}.</p>` : ''}
      ${e.vh ? `<p class="small">Picked by Claude from MusicBrainz for the ${esc(e.vh[0])} vein, by this record: “${bdi(e.vh[1])}” (${link(group(e.vh[2]), 'source')}).</p>` : ''}
      <div class="out">${hear(n, new_ ? e.r : null, e.r?.[8], e)}${n.state !== NO_DATA ? '<button data-act="recsFrom">Recs from here</button>' : ''}<button data-act="bridgeFrom">Bridge from here</button>${e.mb ? link(address('a:' + e.mb), 'The artist on MusicBrainz') : ''}${e.wd ? link(address('q:' + e.wd), 'Wikidata') : ''}</div>
      ${some(e.ow ? list(e.ow.map(r => `<li>${released(r)} ${r[5].map(([s, u, track]) => link(u, track ? `“${track}” on ${s}` : s) + ' ').join('')}${link(group(r[3]), 'MusicBrainz')}${r[4] ? ' <span class="small">in your files</span>' : ''}</li>`), 'links') : '', 'Records under their own name')}
      <div id="tunesOf"></div>
      ${some(e.sh ? list(e.sh.slice(0, 40).map(([t, words, u, others]) => `<li>${link(address(u), t)} <span class="small">${esc(words)}${others.length ? `, with ${others.map(bdi).join(', ')}` : ''}</span></li>`), 'links') + (e.sh.length > 40 ? `<p class="small">and ${e.sh.length - 40} more</p>` : '') : '', 'Old shellacs you can hear')}
      ${some(facts(e, u => !address(u)), 'What you told me')}
      ${some(facts(e, address), 'Read on the web for this map')}
      ${e.t ? `<h3>What they stand for</h3>${FACETS.map(tagsOf).join('')}<details><summary>Where this comes from</summary>${list(e.t.map(([t, k, , src]) => `<li>${bdi(t)} <span class="small">${VEIN[k][0]}</span>${src.map(s => `<p class="why">${because(s)}</p>`).join('')}</li>`), 'links')}</details>` : ''}
      ${some(list(like.map(([m, both]) => row(m, `${esc(standing(m))}. Both: ${called_(both.slice(0, 5))}`))), 'Most alike')}
      ${some(links(n, e), 'Links')}
      ${e.v ? `<h3>Your videos</h3>${list(e.v.map(([v, t, p, how]) => `<li>${link('https://www.youtube.com/watch?v=' + v, t)} <span class="small">${count(p, 'watch', 'watches')}, ${esc(how)}</span></li>`), 'links')}${e.vn > e.v.length ? `<p class="small">and ${e.vn - e.v.length} more</p>` : ''}` : ''}
      <h3>How this artist was matched</h3><p class="small">${sentence(e.id?.[1] ?? (e.se ? `Picked for the map: ${e.se}.` : 'Named on a page read for this map.'))}</p>
      ${e.or ? `<p class="small">In your data: ${e.or.map(([o, c]) => `${bdi(o)} ×${c}`).join(', ')}</p>` : ''}${e.al ? `<p class="small">Also written: ${e.al.map(bdi).join(', ')}</p>` : ''}${n.arabic?.length ? `<p class="small">In Arabic script: ${n.arabic.map(([s, u]) => `${bdi(s)} (${link(address(u), FROM[u[0]])})`).join(', ')}</p>` : ''}`];
  }

  // ---- bridge
  const bridge = () => `<h2>Bridge</h2><p class="sub">The shortest chain of sourced links between two artists. With “What they share” on, two artists who have something in common can stand next to each other too.</p>
    <div class="row"><div class="combo"><input id="bridgeA" type="search" placeholder="From" aria-label="From"></div><div class="combo"><input id="bridgeB" type="search" placeholder="To" aria-label="To"></div></div>
    <p class="small">Steps may use</p>${kindSwitches(state.kinds)}
    <div class="row"><button data-act="cross">Show the way</button><button data-act="another"${state.way ? '' : ' disabled'}>Another way</button><button data-act="surprise">Surprise me</button></div><div id="way" aria-live="polite"></div>`;
  async function way(chain) {
    if (!chain) return state.asked && state.ends.every(x => x !== null) ? '<p class="note">No way across with these kinds of link. Allow another kind to go on.</p>' : '';
    const steps = await Promise.all(chain.slice(1).map(async (j, k) => {
      const l = ((await evidence(nodes[chain[k]])).l.find(l => l[0] === j)?.[2] ?? []).filter(s => state.kinds.has(s[0]));
      return l.length ? l.slice(0, 2).map(reason) : [`both: ${called_(common(nodes[chain[k]], nodes[j]).slice(0, 5))}`];
    }));
    return `<h3>${count(chain.length - 1, 'step')}</h3>${state.only ? '<p class="note">This is the only way with these kinds of link.</p>' : ''}${list(chain.map((i, k) => `<li>${names(nodes[i])}${steps[k] ? steps[k].map(s => `<p class="why">↓ ${s}</p>`).join('') : ''}</li>`), 'links')}`;
  }

  // ---- veins
  const SORT = { time: ['Your time', v => v.hours, v => time(Math.round(v.hours * 60))], cross: ['Runs through most islands', v => v.heard >= 8 ? v.spread : 0, v => `${v.spread.toFixed(1)} islands`], share: ['Most of it already yours', v => v.known >= 4 ? v.known / v.everywhere : 0, v => `${v.known} of ${v.everywhere}`], fresh: ['Most left to hear', v => v.fresh, v => `${v.fresh} new`] };
  function vein() {
    if (state.words.length) return app.words ? search() : '<div id="found"><p class="sub">Loading the words…</p></div>';
    const [, value, label] = SORT[state.sort], l = veins.filter(v => v.kind === state.veinKind && value(v) > 0).sort((a, b) => value(b) - value(a)).slice(0, 60), top = value(l[0] ?? {});
    return `<h2>Veins</h2><p class="sub">What runs through your music: genres, instruments, countries, languages, times and kinds of endeavor, each with its source on the artist’s page. Look for one, or for several at once.</p><div class="combo"><input id="wordFind" type="search" placeholder="Arabic, عود, 1950" aria-label="Search by keyword: instruments, genres, countries, languages, times, kinds of endeavor"></div>
      ${segment('veinKind', state.veinKind, Object.entries(VEIN).map(([k, [, many]]) => [k, many]))}
      <div class="row"><label for="sort" class="sub">Order</label><select id="sort">${Object.entries(SORT).map(([k, [t]]) => `<option value="${k}"${k === state.sort ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      ${state.sort === 'share' ? '<p class="small">How many of all the artists in MusicBrainz who stand for it you have played.</p>' : ''}
      <ul class="bars">${l.map(v => `<li><button class="go" data-value="${esc(v.kind + v.name)}"><b>${bdi(v.name)}</b><span>${label(v)}</span><i style="width:${(100 * value(v) / top).toFixed(1)}%"></i></button></li>`).join('')}</ul>`;
  }

  // ---- the search by keyword: a vein is one with a single word
  const ROWS = 40, NAMED = 26;                            // rows before the rest is folded away; how many of a list the map writes out
  const page = u => address(u) ? ` (${link(address(u), u.startsWith('q:') ? 'Wikidata' : sourceName('p', u))})` : '';
  /** A value as a button inside a sentence, that takes the place of word `at`. */
  const swap = at => v => `<button class="name" data-only="${esc(app.words.idOf(v))}" data-at="${at}">${v.kind === 'l' ? 'the language ' : ''}${bdi(v.name)}</button>`;
  const few = (l, most, show) => l.slice(0, most).map(show).join(', ') + (l.length > most ? ` and ${l.length - most} more` : '');
  /** What a word was taken for, where the heading doesn't say so already. */
  function taken(m, k) {
    const quoted = `“${bdi(m.text)}”`, of = kinds => m.main.filter(v => kinds.includes(v.kind)), places = of('p');
    if (m.who) return `${quoted} goes by name: ${few([...m.who].map(i => nodes[i]), 3, names)}.`;
    if (m.region) return `${quoted} is ${few(of('lgide'), 4, swap(k))}${places.length < m.main.length ? ' and ' : ''}${places.length > 3 ? count(places.length, 'country', 'countries') : few(places, 3, swap(k))}${page(m.region.page)}.`;
    if (m.only || m.span) return '';
    if (m.main.length !== 1) return `${quoted} is ${few(m.main.length ? m.main : [...m.to.keys()], 5, swap(k))}. All of them count.`;
    return fold(m.text) === fold(m.main[0].name) ? '' : `${quoted} is ${bdi(m.main[0].name)}${page(app.words.sourceOf(m.main[0]))}.`;
  }
  /** Ways on from a word: its kinds, what it is a kind of, what else it could be, and what is related to it but a thing of its own. */
  function beside(m, k) {
    const v = m.main.length === 1 ? m.main[0] : null, { kindsOf, familyOf, relatives } = app.words;
    return Object.entries({ 'All kinds of it count': v ? kindsOf(v) : [], 'A kind of': v?.isKind ? [familyOf(v)].filter(Boolean) : [], 'Could also mean': m.others, 'Related, but not the same': v ? relatives(v) : [] })
      .filter(([, l]) => l.length).map(([title, l]) => `<p class="small"><b>${bdi(m.label)}</b> ${title.toLowerCase()}: ${few(l, 12, swap(k))}</p>`).join('');
  }
  /** What fits the words in somebody, where that says more than the words; “also” is for what is only a side of theirs. */
  const fitting = ({ by, aside = [] }, meanings) => [...new Set(by.map((v, k) => v && (aside[k] || meanings[k].main.length !== 1 || meanings[k].main[0] !== v) ? (aside[k] ? 'also ' : '') + bdi(v.name) : '').filter(Boolean))];
  /** Somebody in a few words, without those in `but`: the country and the instrument they stand for the most (two countries, where that is even), and the two genres that say the most. */
  const surest = l => l.filter(([, x]) => x === Math.max(...l.map(t => t[1]))), telling = l => [...l].sort((a, b) => b[1] * b[0].rarity - a[1] * a[0].rarity);
  const inShort = (n, but) => [['p', 2, surest], ['i', 1, l => telling(surest(l))], ['g', 2, telling]].flatMap(([kind, most, best]) => best(n.traits.filter(([v]) => v.kind === kind)).filter(([v]) => !but.includes(v)).slice(0, most)).map(([v]) => bdi(v.name));
  const said = l => l.filter(Boolean).join(', ');
  /** The players who have the rest of the instruments: “violin, with Lukács István (cimbalom)”. */
  function company({ by, beside }) {
    const on = new Map;
    beside.forEach((j, k) => { if (j !== null) on.set(j, [...on.get(j) ?? [], bdi(by[k].name)]); });
    return said([...by.filter((v, k) => v && beside[k] === null).map(v => bdi(v.name)), `with ${[...on].map(([j, l]) => `${bdi(nodes[j].name)} (${l.join(', ')})`).join(', ')}`]);
  }
  const songText = s => said([bdi(nodes[s.who].name), s.year, ...new Set(s.on.map(([i, v]) => i === s.who ? bdi(v.name) : `${bdi(nodes[i].name)} on ${bdi(v.name)}`)), s.named ? 'by its title' : '', s.never ? 'in your files, not played yet' : listened(s.minutes)]);
  const LISTS = {
    mine: ['Yours', f => f.mine, f => x => row(nodes[x.i], said([...fitting(x, f.meanings), esc(standing(nodes[x.i]))]))],
    fresh: ['Not played yet', f => f.fresh, f => x => row(nodes[x.i], said([...fitting(x, f.meanings), ...inShort(nodes[x.i], x.by), nodes[x.i].role === PAGE ? standing(nodes[x.i]) : '']))],
    bands: ['With a fellow player', f => f.bands(), () => x => row(nodes[x.i], company(x))],
    songs: ['Songs', (f, songs) => songs ?? [], () => (s, k) => `<li><button class="go" data-song="${k}"><b>${bdi(s.title)}</b><span>${songText(s)}</span></button></li>`],
  };
  const NOTE = { bands: 'They play some of it, and have recorded with somebody on each of the rest.', songs: 'By the year and the players in your files, or an instrument in the title. The other words go by the artist.' };
  /** The list on screen: the one that was picked, else the first with somebody in it. */
  const onScreen = (f, songs) => [state.list, ...Object.keys(LISTS)].find(k => k && LISTS[k][1](f, songs).length) ?? '';
  /** Everything that fits, one list at a time. `songs` are null while they are being looked for. */
  function lists(songs) {
    const f = app.found(), on = onScreen(f, songs), sizes = Object.entries(LISTS).map(([k, [title, of]]) => [k, title, of(f, songs).length]).filter(x => x[2]);
    if (!on) return songs ? nobody(f) : '<p class="small">Looking through the songs…</p>';
    const [, of, line] = LISTS[on], l = on === 'fresh' ? f.closest() : of(f, songs);
    return `${segment('list', on, sizes.map(([k, title, n]) => [k, `${title} ${n.toLocaleString('en')}`]))}${NOTE[on] ? `<p class="small">${NOTE[on]}</p>` : ''}${folded(l.map(line(f)), ROWS)}`;
  }
  /** Nobody fits: how many there would be without one of the words. */
  function nobody({ meanings }) {
    const left = meanings.map((m, k) => [k, m.label, app.found(state.words.filter((_, j) => j !== k)).all.length]).filter(x => meanings.length > 1 && x[2]);
    return `<p class="note">Nobody on the map has all of it.</p>${left.length ? `<div class="chips">${left.map(([k, label, n]) => `<button data-drop="${k}">Without ${bdi(label)} ${n.toLocaleString('en')}</button>`).join('')}</div>` : ''}`;
  }
  /** Whoever the list on screen is about, in its order. */
  const onList = () => { const f = app.found(), on = onScreen(f); return on === 'bands' ? [...new Set(f.bands().flatMap(x => [x.i, ...x.beside.filter(j => j !== null)]))] : on ? LISTS[on][1](f).map(x => x.i) : []; };
  function search() {
    const f = app.found(), { meanings, all } = f, v = meanings.length === 1 && meanings[0].main.length === 1 ? meanings[0].main[0] : null, on = app.across(all.map(x => x.i)), hours = on.reduce((s, x) => s + x[1], 0);
    const narrow = app.words.narrower(all, meanings, 3), ways = meanings.map(beside).join(''), runs = on.slice(0, 6).map(([k, h]) => `<li>${k < 0 ? 'off the islands' : bdi(islands[k].name)} <span class="small">${time(Math.round(h * 60))}</span></li>`);
    return `<button data-act="veins" class="back">‹ All veins</button><h2 class="asked">${meanings.map((m, k) => `<span>${sentence(m.label)}${meanings.length > 1 ? `<button data-drop="${k}" aria-label="Without ${esc(m.label)}">×</button>` : ''}</span>`).join(' ')}</h2>
      <p class="sub">${v ? `${VEIN[v.kind][0]}, ` : ''}${hours ? `${time(Math.round(hours * 60))} of your listening` : 'nothing played yet'}. <span class="small">${meanings.map(taken).filter(Boolean).join(' ')}</span></p>
      <div class="row"><div class="combo"><input id="wordFind" type="search" placeholder="Add a word" aria-label="Add a word to the search"></div>${f.fresh.some(x => nodes[x.i].own) ? '<button data-act="recsWords">Recs from here</button>' : ''}</div>
      ${narrow.length || ways ? `<details class="ways"><summary>Narrow it down</summary>${ways}${narrow.length ? `<div class="chips">${narrow.map(([x, n]) => `<button data-only="${esc(app.words.idOf(x))}">${bdi(x.name)} ${n.toLocaleString('en')}</button>`).join('')}</div>` : ''}</details>` : ''}
      <div id="lists">${lists(null)}</div>
      ${some(runs.length > 1 ? list(runs, 'links') : '', 'Runs through')}
      ${v?.everywhere ? `<p class="small">In all of MusicBrainz ${count(v.everywhere, 'artist')} mostly ${v.everywhere === 1 ? 'stands' : 'stand'} for it; you have played ${v.known.toLocaleString('en')}.</p>` : ''}
      <div class="out">${link(youtube(state.words.map(w => w.text).join(' ') + (v ? v.kind === 'i' ? ' solo' : ' music' : '')), 'Search YouTube')}</div>`;
  }

  // ---- forgotten
  const LOST = {
    gone: ['Heard, then gone', 'A real sitting with someone, five days in all at most, then nothing for months. None are in your files. Khaled Jubran is the one you told me about; the others I can only offer.',
      () => forgotten.filter(f => f[0] === 'gone').map(([, i, date, tracks, min, record, , last, again]) => row(nodes[i], `${record ? `${bdi(record)}. ` : ''}${count(tracks, 'track')}, ${time(min)} on ${day(date)}${again > 3 ? `, ${again} replays` : ''}${last !== date ? `. Last heard ${day(last)}` : ''}`))],
    side: ['Always the sideman', 'People you know only from inside other people’s bands, who made records of their own. By how long you have been listening to them.',
      () => nodes.filter(n => n.own && n.role === SIDE).sort((a, b) => b.side - a.side).slice(0, 150).map(n => row(n))],
    never: ['In your files, unplayed', 'Records in your Mp3tag export where most tracks never show up in your scrobbles.',
      () => forgotten.filter(f => f[0] === 'never').map(([, i, record, year, n, all, min]) => row(nodes[i], `${bdi(record)}${year ? ` (${year})` : ''}. ${n} of ${count(all, 'track')} unplayed, ${time(min)}`))],
    yt: ['Only on YouTube', 'Fifteen minutes or more on YouTube, nothing on Last.fm.',
      () => forgotten.filter(f => f[0] === 'yt').map(([, i, watches, min, last, videos]) => row(nodes[i], `${time(min)}, ${count(watches, 'watch', 'watches')} of ${count(videos, 'video')}, last ${day(last)}`))],
  };
  const forgottenView = () => { const [, text, items] = LOST[state.lost]; return `<h2>Forgotten</h2>${segment('lost', state.lost, Object.entries(LOST).map(([k, [t]]) => [k, t]))}<p class="sub">${text}</p>${list(items())}`; };
  const lostOnes = () => state.lost === 'side' ? nodes.filter(n => n.own && n.role === SIDE).map(n => n.i) : forgotten.filter(f => f[0] === state.lost).map(f => f[1]);

  return { digs: digsView, shownDigs, recs, card, artist, stranger, more, bridge, way, vein, lists, onList, forgotten: forgottenView, lostOnes };
}
