// Small pieces of page that every view is made of. All data text goes through esc().
import { KIND, KINDS, LIKE, address, sourceName, NEW, PAGE, SIDE, YOUTUBE } from './data.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const bdi = s => `<bdi>${esc(s)}</bdi>`;
const RTL = /[\u0590-\u08ff\ufb1d-\ufefc]+(?:[\s\u200c\d\\/.-]+[\u0590-\u08ff\ufb1d-\ufefc]+)*/g;
/** An English sentence that may quote Arabic, Persian or Hebrew: it reads left to right, and every quoted run stays whole. */
export const sentence = s => `<span dir="ltr">${esc(s).replace(RTL, run => `<bdi>${run}</bdi>`)}</span>`;
export const count = (n, one, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
export const nth = n => n.toLocaleString('en') + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
export const time = min => min >= 600 ? `${Math.round(min / 60).toLocaleString('en')} h` : min >= 60 ? `${(min / 60).toFixed(1)} h` : `${min} min`;
/** The same for listening that is known to be there, however short. */
export const listened = min => min ? time(min) : 'under a minute';
export const link = (url, text, cls = '') => `<a href="${esc(url)}" target="_blank" rel="noopener"${cls && ` class="${cls}"`}>${bdi(text)}</a>`;
export const youtube = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
export const names = n => `<button class="name" data-go="${n.i}"><bdi>${esc(n.name)}</bdi></button>`;
export const list = (items, cls = '') => `<ul${cls && ` class="${cls}"`}>${items.join('')}</ul>`;
export const some = (html, title) => html ? `<h3>${title}</h3>${html}` : '';
/** A long list: the first `few` rows, and the rest, up to `most`, folded away. */
export const folded = (items, few, most = 300) => list(items.slice(0, few)) + (items.length > few ? `<details><summary>${(items.length - few).toLocaleString('en')} more</summary>${list(items.slice(few, most))}${items.length > most ? `<p class="small">and ${(items.length - most).toLocaleString('en')} more</p>` : ''}</details>` : '');

/** A source as a link when it is on the web, as a word when it is nadya's own data. */
export const source = (code, u) => { const a = address(u); return a ? link(a, sourceName(code, u)) : esc(sourceName(code, u)); };
/** One reason for a link: [kind, strength, source, address, text]. */
export const reason = ([, , code, u, text]) => `${sentence(text)} (${source(code, u)})`;
/** Why something is said, for tags and facts: the words and, when there is one, the page. */
export const because = ([text, u]) => address(u) ? `${sentence(text)} (${link(address(u), 'source')})` : sentence(text);

/** What an artist is to nadya, in a few words. */
export function standing(n) {
  if (n.role === NEW) return 'not played yet';
  if (n.role === PAGE) return 'known here only from a page';
  if (n.role === SIDE) return `${listened(n.side)} as contributing artist`;
  if (n.role === YOUTUBE && n.watches) return `${listened(n.youtube)} on YouTube only`;
  return n.lastfm + n.youtube ? time(n.lastfm + n.youtube) : n.scrobbles ? count(n.scrobbles, 'scrobble') : 'no listening time counted';
}
export const row = (n, text) => `<li><button class="go" data-go="${n.i}"><b><bdi>${esc(n.name)}</bdi></b><span>${text ?? esc(standing(n))}</span></button></li>`;

/** Name buttons for the kinds of link, to switch on and off. */
export const kindSwitches = on => `<div class="chips">${[...KINDS.map(k => [k, KIND[k].name]), [LIKE, 'What they share']].map(([k, name]) => `<button data-kind="${k}" aria-pressed="${on.has(k)}">${name}</button>`).join('')}</div>`;

/** A text field that suggests as you type. `search(q)` gives [{label, note, value, words}], `pick(value)` takes one, and `further(q, n)` may promise more to put under the first n. A row without a value only says something; `words` marks a label that is a row of words and no name. */
export function combo(box, search, pick, further) {
  const input = box.querySelector('input'), ul = document.createElement('ul');
  let found = [], at = 0, turn = 0;
  ul.role = 'listbox'; ul.id = input.id + '-list'; box.append(ul);
  Object.entries({ role: 'combobox', 'aria-expanded': 'false', 'aria-controls': ul.id, 'aria-autocomplete': 'list', autocomplete: 'off' }).forEach(([k, v]) => input.setAttribute(k, v));
  const row = (f, i) => `<li role="option" data-at="${i}" aria-selected="${i === at}">${(f.words ? sentence : bdi)(f.label)}<small>${sentence(f.note)}</small></li>`;
  const add = more => {      // below the rows that stand, which stay as they are under a finger
    ul.insertAdjacentHTML('beforeend', more.map((f, i) => row(f, found.length + i)).join('')); found = [...found, ...more];
    input.setAttribute('aria-expanded', found.length > 0);
  };
  const show = (list = found) => { ul.innerHTML = ''; found = []; add(list); ul.children[at]?.scrollIntoView({ block: 'nearest' }); };
  const close = () => { turn++; show([]); };
  const take = i => { const f = found[i]; if (!f || f.value === undefined) return; input.value = f.label; close(); pick(f.value); };
  async function look() {
    const q = input.value, first = q.trim() ? search(q) : [], now = ++turn;
    at = 0; show(first);
    if (!further || !q.trim()) return;
    const more = await further(q, first).catch(() => []);
    if (now === turn && document.activeElement === input) add(more);      // unless something else was typed or taken meanwhile
  }
  input.addEventListener('input', look);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % (found.length || 1); show(); }
    else if (e.key === 'Enter') { e.preventDefault(); found.length ? take(at) : look().then(() => take(at)); }
    else if (e.key === 'Escape') close();
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('focus', () => input.select());
  ul.addEventListener('mousedown', e => e.preventDefault());      // the box keeps the focus, so the list stays until the click is done
  ul.addEventListener('click', e => { const li = e.target.closest('li'); if (li) take(+li.dataset.at); });
}
