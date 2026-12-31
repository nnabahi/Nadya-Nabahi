// The search by keyword: what a typed word can mean, and who and what fits several words at once.
// A word is { text } as it was typed, or { text, only } when one value was picked: `only` is its kind and name in one, such as “ioud”.
import { fold, KINDS } from './data.js';

const TYPED = 0, GIVEN = 1, OTHER = 2;                  // how sure a word is: what a value is called or people type for it; its name in another language; another name somebody wrote down, or an abbreviation
const PART = .8;                                        // a genre that only has the word in its name fits a little less than the one that is called so
const EMPTY = new Set('music song songs of the and with for others new old love female de la los del'.split(' '));      // say nothing by themselves in the name of a genre
const FILLER = new Set('and with the a an of in on from by for who some music song songs tune tunes play plays playing played player players artist artists musician musicians record records style musique música musica musik muzica müzik zene موسيقى موسیقی موسيقي مزيكا اغنية اغاني اغنيات آهنگ ترانه instrument instruments عازف عازفة عازفين نوازنده نوازندگان آلة آلات و مع في من على'.split(' ').map(fold));
const TOGETHER = 'T', ENOUGH = .5, TOLD = .7, LESS = .25, SINGS = .35;      // the kind of link that means playing together; how strongly somebody must stand for an instrument to be who plays it, and to be so by more than a word on Wikidata; how far behind their first instrument one that they play too is, and the same for their voice
const sum = l => l.reduce((a, b) => a + b, 0);
const digits = s => s.replace(/[٠-٩۰-۹]/g, d => d.charCodeAt(0) & 15);
/** A word without what spellings differ in: accents, hyphens, dots, the Arabic article, the shape of digits. */
export const plain = s => digits(fold(s)).replace(/[-/]/g, ' ').replace(/['"._]/g, '').replace(/(^| )ال(?=\S{3})/g, '$1').replace(/\s+/g, ' ').trim();

// ---- time
const TENS = ['twenties huszas', 'thirties harmincas', 'forties negyvenes', 'fifties otvenes', 'sixties hatvanas', 'seventies hetvenes', 'eighties nyolcvanas', 'nineties kilencvenes'].map(l => l.split(' '));
const ARABIC_TENS = ['عشر', 'ثلاث', 'اربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع'], IN_ARABIC = new RegExp(`^(?:ال)?(\\S+)${fold('ين')}(?:ات|${fold('ي')}ات)(?: ${fold('القرن')} (?:${fold('العشرين')}|${fold('الماضي')}))?$`);
/** “années 50”, “50er Jahre”, “1950-es évek” and “1950’ler” as “50s” or “1950s”. */
const asInEnglish = t => t.replace(/^(?:annees|anni|anos|anii) '?(\d+)$/, '$1s').replace(/^(\d+)[- ']?(?:[aeo]s|er|l[ae]r)(?: evek| jahre)?$/, '$1s').replace(/ evek$/, '');
const LAST = 2029, decade = tens => (tens < 20 ? 2000 : 1900) + tens;
/** The years a word stands for, [first, last], or null. “1950” is the fifties, “1957” that year. */
export function years(text) {
  const t = asInEnglish(digits(fold(text)).replace(/^(?:the|early|mid|late) /, '').trim()), full = y => +y < 100 ? decade(+y) : +y, ten = y => [y, y + 9];
  let m;
  if (m = /^(\d{4}|\d\d)'?s?\s*(?:-|to|until|till)\s*(\d{4}|\d\d)'?s?$/.exec(t)) { const a = full(m[1]), b = full(m[2]); return a <= b ? [a, b % 10 ? b : b + 9] : null; }
  if (m = /^(before|until|till|after|since)\s+(\d{4})'?s?$/.exec(t)) return /^(?:after|since)/.test(m[1]) ? [+m[2], LAST] : [0, +m[2] - (m[1] === 'before')];
  if (m = /^(\d\d)(?:st|nd|rd|th) century$/.exec(t)) return [m[1] * 100 - 100, m[1] * 100 - 1];
  if (m = /^(1[4-8])00'?s$/.exec(t)) return [m[1] * 100, m[1] * 100 + 99];
  if (m = /^((?:1[4-9]|20)\d\d)('?s)?$/.exec(t)) return +m[1] % 10 ? m[2] ? null : [+m[1], +m[1]] : ten(+m[1]);
  if (m = /^'?(\d0)'?s$/.exec(t)) return ten(decade(+m[1]));
  const k = Math.max(TENS.findIndex(l => l.includes(t)), ARABIC_TENS.indexOf(IN_ARABIC.exec(t)?.[1]));
  return k < 0 ? null : ten(1920 + 10 * k);
}
/** The years a value of the kind “time” covers. */
const covers = name => { const m = /^(\d{4})s$/.exec(name); return m ? [+m[1], +m[1] + 9] : years(name) ?? [0, 1599]; };

/** How many letters must be changed, added, left out or swapped to get from one word to the other; Infinity when it is more than `most`. */
function slips(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return Infinity;
  let last = null, row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      if (last && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], last[j - 2] + 1);
    }
    if (Math.min(...next) > most) return Infinity;
    last = row; row = next;
  }
  return row[b.length] <= most ? row[b.length] : Infinity;
}

/** Puts the vocabulary together. `veins` are the values with whoever mostly stands for them, `also` the rest: whoever a value is only a side of, and the values that aren't enough for a vein. */
export function makeWords({ nodes, veins, graph }, { values: spelled, regions, both }, also) {
  const idOf = v => v.kind + v.name, at = new Map(veins.map(v => [idOf(v), v])), values = [...veins], none = new Map;
  for (const [name, kind, who, how, family, isKind] of also) {
    if (!at.has(kind + name)) { const v = { i: null, name, kind, has: none, who: [], family, isKind: !!isKind }; at.set(kind + name, v); values.push(v); }
    at.get(kind + name).side = new Map(who.map((a, k) => [a, how[k] / 9]));
  }
  const size = v => new Set([...v.has.keys(), ...v.side?.keys() ?? []]).size, bySize = l => l.map(v => [size(v), v]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  // a family, and who belongs to it: a tenor saxophone is a kind of saxophone, an oud is related to the lute and a thing of its own
  const members = new Map, familyOf = v => typeof v.family === 'string' ? at.get(v.kind + v.family) : v.family || null;
  for (const v of values) { const f = familyOf(v); if (f) members.set(f, [...members.get(f) ?? [], v]); }
  const kindsOf = v => (members.get(v) ?? []).filter(m => m.isKind);
  /** Whatever is related to a value but a thing of its own. */
  const relatives = v => { const f = familyOf(v), of = x => (members.get(x) ?? []).filter(m => !m.isKind && m !== v); return bySize([...of(v), ...(f && !v.isKind ? [f, ...of(f)] : [])]); };

  // ---- the index: a word, and what it can stand for
  const index = new Map, source = new Map;
  const put = (word, entry) => { const w = plain(word); if (!w) return; index.has(w) ? index.get(w).push(entry) : index.set(w, [entry]); };
  const ABOUT = / (?:music|songs?|tunes?|players?|musicians?|artists?)$/;      // says no more than that this is about music
  for (const v of values) {
    put(v.name, { v, sure: TYPED, part: 1, own: true });
    if (ABOUT.test(v.name)) put(v.name.replace(ABOUT, ''), { v, sure: TYPED, part: 1 });
    const parts = 'ge'.includes(v.kind) ? plain(v.name.replace(/,/g, '')).split(' ') : [];
    if (parts.length > 1) for (const w of new Set(parts)) if (w.length > 1 && !EMPTY.has(w)) put(w, { v, sure: TYPED, part: PART });
  }
  for (const [id, ...said] of spelled) {
    const v = at.get(id), [typed, given, other, brief, item] = said;
    if (!v) continue;
    if (item) source.set(v, 'q:' + item);
    [typed, given, other].forEach((l, sure) => { for (const w of l.split('|')) put(w, { v, sure, part: 1, spelled: w }); });
    for (const w of brief.split('|')) put(w, { v, sure: OTHER, part: 1, spelled: w, brief: true });
  }
  for (const [typed, name, ids, page] of regions) for (const w of typed.split('|')) for (const id of ids) if (at.has(id)) put(w, { v: at.get(id), sure: TYPED, part: 1, region: { name, page } });

  const FORMS = [/s$/, /es$/, /^(?:وال|بال|لل|و|ب)(?=\S{3})/];
  /** What a word can stand for: as it was typed, else in the singular or without a little word written onto it; and without “music” or “player” behind it. `brief`: abbreviations count too. */
  function entries(p, brief) {
    const look = w => (index.get(w) ?? []).filter(e => brief || !e.brief), base = p.replace(ABOUT, '');
    let l = look(p);
    for (const f of FORMS) if (!l.length && f.test(p)) l = look(p.replace(f, ''));
    return base === p ? l : [...l, ...entries(base, brief).filter(e => e.part === 1)];
  }
  /** Keeps every value once, with the most it counts, and adds the kinds of it. */
  function widened(l) {
    const t = new Map, take = (v, part) => { if ((t.get(v) ?? 0) < part) t.set(v, part); };
    for (const { v, part } of l) { take(v, part); for (const k of kindsOf(v)) take(k, part); }
    return t;
  }

  // ---- meanings
  const known = new Map;
  /** What a word means: { text, label, to: Map(value, how much of it), main, others, span, region, sure }, or null when it is no keyword. `main` are the values it names, `to` those and their kinds, `others` what else it could be. */
  function meaning({ text, only }, brief = true) {
    const id = [only ?? '', text, brief].join('|');
    if (!known.has(id)) known.set(id, only ? picked(text, only) : timed(text) ?? means(text, brief));
    return known.get(id);
  }
  const picked = (text, only) => { const v = at.get(only); return v ? { text, only, label: v.name, to: widened([{ v, part: 1 }]), main: [v], others: [], span: v.kind === 'd' ? covers(v.name) : null, sure: TYPED } : null; };
  function timed(text) {
    const span = years(text), main = span ? values.filter(v => v.kind === 'd' && covers(v.name)[0] <= span[1] && covers(v.name)[1] >= span[0]) : [];
    return main.length ? { text, label: main.find(v => covers(v.name).join() === span.join())?.name ?? text.trim(), to: new Map(main.map(v => [v, 1])), main, others: [], span, sure: TYPED } : null;
  }
  function means(text, brief) {
    const l = entries(plain(text), brief), whole = l.filter(e => e.part === 1), sure = Math.min(...whole.map(e => e.sure)), best = l.filter(e => e.part < 1 || e.sure === sure), to = widened(best), main = [...new Set(best.filter(e => e.part === 1).map(e => e.v))];
    if (!l.length) return null;
    return { text, label: main.length === 1 ? main[0].name : text.trim(), to, main, others: [...new Set(l.map(e => e.v))].filter(v => !to.has(v) && size(v)), region: best.find(e => e.region)?.region ?? null, span: null, sure: main.length ? sure : OTHER };
  }
  const APART = /[\s|\-('"/]/;
  const starts = (key, f, whole) => { for (let k = key.indexOf(f); k >= 0; k = key.indexOf(f, k + 1)) if ((!k || APART.test(key[k - 1])) && (!whole || k + f.length === key.length || /[\s|\-)'",]/.test(key[k + f.length]))) return true; return false; };
  const SHORT = 4;                                      // letters from which the beginning of a name is enough
  /** A word that is no keyword may be somebody's name, or the beginning of one. */
  function named({ text }) {
    const f = fold(text.trim()), who = f.length > 1 ? nodes.filter(n => starts(n.key, f, f.length < SHORT)) : [];
    return who.length ? { text, label: who.length === 1 ? who[0].name : text.trim(), who: new Set(who.map(n => n.i)), to: new Map, main: [], others: [], span: null, sure: OTHER } : null;
  }
  const understand = w => meaning(w) ?? named(w);
  // one word that says two things at once: whoever is a prímás plays the violin and leads a gypsy band
  const twofold = new Map;
  for (const [typed, says] of both) for (const w of typed.split('|')) { twofold.set(plain(w), says.map(text => ({ text }))); put(w, { v: meaning({ text: says[0] }).main[0], sure: TYPED, part: 1, spelled: w }); }
  const inFull = w => twofold.get(plain(w.text)) ?? [w];
  /** The keyword closest to a misspelt one, or null. */
  function nearest(text) {
    const p = plain(text), most = p.length > 8 ? 2 : p.length > 4 ? 1 : 0;
    let best = null;
    if (most) for (const [w, l] of index) {
      const d = l.some(e => e.sure < OTHER && e.part === 1) ? slips(p, w, most) : Infinity;
      if (d < Infinity && (!best || d < best.d || d === best.d && sum(l.map(e => size(e.v))) > sum(best.l.map(e => size(e.v))))) best = { d, w, l };
    }
    return best && { text: best.l.find(e => e.own)?.v.name ?? best.l.find(e => e.spelled)?.spelled ?? best.w };
  }

  // ---- reading what was typed
  /** Splits a run of words into the longest keywords it holds; what is none stays together and is marked as strange. */
  function cut(run) {
    const l = run.split(/[\s/]+/).filter(Boolean), out = [];
    let rest = [];
    const close = () => { if (rest.length) out.push({ text: rest.join(' '), strange: true }); rest = []; };
    for (let i = 0; i < l.length;) {
      let j = l.length;
      while (j > i && !meaning({ text: l.slice(i, j).join(' ') }, false)) j--;
      if (j > i) { close(); out.push({ text: l.slice(i, j).join(' ') }); i = j; } else { if (!FILLER.has(fold(l[i]))) rest.push(l[i]); i++; }
    }
    close();
    return out;
  }
  const BREAK = /[,،;؛·\n]|\s\+\s/;
  /** The words of a query. What stands between commas is one word if it is known as one, or as a name, else it is cut up. `listed`: it has commas, so it can't be a name; `sure`: everything in it is a keyword; `clear`: and called so or typed so, not only once by somebody. */
  function read(q) {
    const listed = BREAK.test(q), whole = p => meaning({ text: p }) ? [{ text: p }] : null, name = (p, l) => listed && l.length > 1 && l.some(w => w.strange) && named({ text: p }) ? [{ text: p, strange: true }] : l;
    const words = q.split(BREAK).map(s => s.trim()).filter(Boolean).flatMap(p => whole(p) ?? name(p, cut(p))), sure = words.length > 0 && words.every(w => !w.strange);
    return { listed, sure, clear: sure && words.every(w => meaning(w).sure < OTHER), words: words.flatMap(({ text }) => inFull({ text })), strange: words.filter(w => w.strange).map(w => w.text) };
  }
  /** The query with the closest keyword in the place of every word nobody is called by: { words, instead: [[typed, taken for]] }, or null where nothing comes close. */
  function correct(q) {
    const instead = [], words = read(q).words.map(w => { if (understand(w)) return w; const n = nearest(w.text); if (n) instead.push([w.text, n.text]); return n; });
    return instead.length && words.every(Boolean) ? { words, instead } : null;
  }
  /** Values a word may be the beginning of, those that are called so first, then the most common: [value, the spelling that was begun]. */
  function begun(text) {
    const p = plain(text), found = new Map;
    if (p.length > 1) for (const [w, l] of index) if (w !== p && starts(w, p)) for (const e of l) {
      const rank = (w.startsWith(p) ? 0 : 1) + (e.own ? 0 : 2 + e.sure);
      if (e.part === 1 && !e.region && !e.brief && !(found.get(e.v)?.[0] <= rank)) found.set(e.v, [rank, e.own ? '' : e.spelled]);
    }
    return [...found].map(([v, [rank, spelled]]) => ({ v, rank, spelled, n: size(v) })).filter(x => x.n).sort((a, b) => a.rank - b.rank || b.n - a.n);
  }
  /** Ways to finish the query: the longest end of it that begins a keyword, behind the words that stand before it. Each is { words, spelled }. */
  function complete(q, most) {
    const parts = q.split(BREAK), before = parts.slice(0, -1).map(s => s.trim()).filter(Boolean).map(text => ({ text })), l = parts.at(-1).split(/\s+/).filter(Boolean);
    for (let i = 0; i < l.length; i++) {
      const lead = [...before, ...cut(l.slice(0, i).join(' '))], ends = l.slice(i).every(w => FILLER.has(fold(w))) ? [] : begun(l.slice(i).join(' '));
      if (ends.length && lead.every(understand)) return ends.slice(0, most).map(({ v, spelled }) => ({ words: [...lead.flatMap(({ text }) => inFull({ text })), ...twofold.get(plain(spelled)) ?? [{ text: v.name, only: idOf(v) }]], spelled }));
    }
    return [];
  }

  // ---- who fits
  const foremost = new Map, spreads = new Map, voice = at.get('ivoice'), sings = a => voice?.has.get(a) ?? voice?.side?.get(a) ?? 0;      // foremost: how strongly somebody stands for whatever they play before all else
  for (const v of values) if (v.kind === 'i') for (const l of [v.has, v.side ?? none]) for (const [a, x] of l) if (x > (foremost.get(a) ?? 0)) foremost.set(a, x);
  /** Whether that is what somebody mostly stands for. An instrument comes second for whoever plays another one more, and for a singer of whom only Wikidata says that they play it. */
  const mostly = (v, a, x) => v.kind !== 'i' || (v === voice ? foremost.get(a) - x <= SINGS : foremost.get(a) - x <= LESS && (x >= TOLD || sings(a) < x));
  /** Everybody a meaning reaches: artist -> [how strongly, by which value, whether they mostly stand for it]. */
  function spread(m) {
    if (!spreads.has(m)) {
      const s = new Map, take = (a, x, v, first) => { const had = s.get(a); if (!had || first > had[2] || first === had[2] && x > had[0]) s.set(a, [x, v, first]); };
      for (const [v, part] of [...m.to].sort((a, b) => (b[0].kind === 'p') - (a[0].kind === 'p'))) { for (const [a, x] of v.has) take(a, x * part, v, mostly(v, a, x)); for (const [a, x] of v.side ?? none) take(a, x * part, v, v.i === null && x >= ENOUGH && mostly(v, a, x)); }      // a country says more than the language; a value too rare for a vein has all of its people here, also those who mostly stand for it
      for (const a of m.who ?? []) s.set(a, [1, null, true]);
      spreads.set(m, s);
    }
    return spreads.get(m);
  }
  const mean = l => Math.exp(sum(l.map(Math.log)) / (l.length || 1));
  /** Whoever fits all of them: { i, fit, by, aside }. `by` holds the value that fits each word, `aside` whether that is only a side of theirs. */
  function artists(meanings) {
    const l = meanings.map(spread), least = l.reduce((a, b) => b.size < a.size ? b : a, l[0] ?? none), out = [];
    for (const i of least.keys()) if (l.every(s => s.has(i))) { const got = l.map(s => s.get(i)); out.push({ i, fit: mean(got.map(g => g[0])), by: got.map(g => g[1]), aside: got.map(g => !g[2]) }); }
    return out;
  }
  const isPlayed = m => [...m.to.keys()].some(v => v.kind === 'i') && ![...m.to.keys()].some(v => 'pld'.includes(v.kind));
  /** Whole bands: whoever fits only some of the instruments and has made music with somebody for each of the others. `beside` holds that somebody for every word, null for what the artist brings. */
  function bands(meanings, found) {
    const played = meanings.map(isPlayed), l = meanings.map(spread), must = l.filter((_, k) => !played[k]), some = l.filter((_, k) => played[k]), have = new Set(found.map(x => x.i)), out = [];
    if (some.length < 2) return out;
    for (const i of new Set(some.flatMap(s => [...s.keys()]))) {
      if (have.has(i) || !must.every(s => s.has(i))) continue;
      const best = l.map(s => s.has(i) ? null : [0, null]);
      for (let p = graph.at[i]; p < graph.at[i + 1]; p++) if (KINDS[graph.kind[p]] === TOGETHER) l.forEach((s, k) => {
        const x = s.get(graph.to[p])?.[0] ?? 0, w = x * Math.min(1, graph.power[p]);
        if (best[k] && x >= ENOUGH && w > best[k][0]) best[k] = [w, graph.to[p]];
      });
      if (best.every(b => !b || b[1] !== null)) out.push({ i, fit: mean(l.map((s, k) => best[k]?.[0] ?? s.get(i)[0])), by: l.map((s, k) => s.get(best[k]?.[1] ?? i)[1]), beside: best.map(b => b?.[1] ?? null) });
    }
    return out.sort((a, b) => a.beside.filter(x => x !== null).length - b.beside.filter(x => x !== null).length || b.fit - a.fit);
  }
  /** Values that would narrow a list down, those that most of it has first, `most` of each kind: [value, how many have it]. */
  function narrower(list, meanings, most) {
    const inList = new Set(list.map(x => x.i)), asked = new Set(meanings.flatMap(m => [...m.to.keys()])), kinds = {};
    for (const v of veins) if (!asked.has(v)) { let n = 0; for (const i of v.who) n += inList.has(i); if (n > 1 && n < .8 * list.length) (kinds[v.kind] ??= []).push([v, n]); }
    return ['i', 'g', 'p', 'd', 'e'].flatMap(k => (kinds[k] ?? []).sort((a, b) => b[1] - a[1]).slice(0, most));
  }

  // ---- which songs fit
  const LONG = 3, written = new Map;                    // letters a word must have to be looked for in titles; the ways to write an instrument
  for (const [w, l] of index) if (w.length >= LONG) for (const { v, part, brief } of l) if (v.kind === 'i' && part === 1 && !brief) written.set(v, [...written.get(v) ?? [], w]);
  const spellings = m => [...new Set([...m.to.keys()].flatMap(v => written.get(v) ?? []))];
  /** Songs that fit every word, at least one of them by what is said of the song itself: its year or its players in nadya's files, or an instrument in its title. The other words go by the artist.
   *  `list` holds the songs nadya has played, `files` what the files say, `titled(words)` the lines of the list that have one of the words in the title.
   *  Each is { who, title, minutes, year, on, named, never }: `on` the players that fit with what they play, `named` whether the title says it, `never` that the song is in the files and wasn't played yet. */
  function songs(meanings, { list, files, titled }) {
    const played = meanings.map(isPlayed), reach = meanings.map(spread), plays = files.plays.map(name => at.get('i' + name)), found = new Map, out = [];
    if (!meanings.some((m, k) => m.span || played[k])) return out;
    /** Who plays what was asked for on a recording [year, player, instrument, player, instrument …], or null if a word doesn't fit. `named` are the words its title fits. */
    function test(who, [year, ...pairs], named = new Set) {
      const on = [];
      let own = 0;
      for (const [k, m] of meanings.entries()) {
        if (named.has(k)) own++;
        else if (m.span) { if (!year || year < m.span[0] || year > m.span[1]) return null; own++; }
        else if (played[k] && pairs.length) { const l = pairs.flatMap((x, p) => p % 2 === 0 && m.to.has(plays[pairs[p + 1]]) ? [[x, plays[pairs[p + 1]]]] : []); if (!l.length) return null; on.push(...l); own++; }
        else if (!((reach[k].get(who)?.[0] ?? 0) >= (played[k] ? ENOUGH : Number.MIN_VALUE))) return null;
      }
      return own ? on : null;
    }
    const add = (k, take, named) => { const on = found.has(k) ? null : test(list.who[k], take, named); if (on) found.set(k, { who: list.who[k], title: list.names[k], minutes: list.minutes[k], year: take[0], on, named: !!named }); };
    for (const [k, ...takes] of files.songs) for (const t of takes) add(k, t);
    const inTitle = new Map, year = new Map(files.songs.map(([k, t]) => [k, t[0]])), silent = i => !nodes[i].traits.some(([v]) => v.kind === 'i');
    meanings.forEach((m, w) => { if (played[w]) for (const k of titled(spellings(m))) if (reach[w].has(list.who[k]) || silent(list.who[k])) inTitle.set(k, (inTitle.get(k) ?? new Set).add(w)); });
    for (const [k, words] of inTitle) add(k, [year.get(k) ?? 0], words);
    for (const [who, title, ...take] of files.never) { const on = test(who, take); if (on) out.push({ who, title, minutes: 0, year: take[0], on, named: false, never: true }); }
    return [...[...found].sort((a, b) => a[0] - b[0]).map(x => x[1]), ...out];      // the list has the longest heard first
  }
  return { read, understand, correct, complete, artists, bands, narrower, songs, kindsOf: v => bySize(kindsOf(v)), familyOf, relatives, size, idOf, sourceOf: v => source.get(v) ?? '' };
}
