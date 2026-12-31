/* =====================================================================
   keyword-search.js  —  search a list of things by several keywords
   ---------------------------------------------------------------------
   The general version of the Music page's search by keyword (the one in
   the Listening atlas, music/atlas/js/words.js and html.js), so that any
   page can use it. The Recipes page is the first. The atlas itself still
   runs on its own copy, unchanged.

   WHAT IT SEARCHES
   A list of ITEMS (recipes, ...). Each item has a name and the VALUES it
   stands for. Every value belongs to a FACET, written before a colon in
   its id:
       "ingredient:chickpea"   "country:Lebanon"   "diet:vegan"
   The VOCABULARY says what each value is called, in English (en), in
   French (fr) and by any other names people type (also), and what it is
   a kind of (kindOf):
       { id: "ingredient:feta", en: "feta", fr: "feta", kindOf: "ingredient:cheese" }

   HOW A SEARCH WORKS
     - Several keywords at once, between commas: "chickpea, Lebanon,
       vegan" leaves the items that have all three.
     - Spelling is forgiving: capitals, accents and dashes don't matter
       ("creme fraiche" finds "crème fraîche"), and a slip of a letter or
       two is put right ("chikpea").
     - A kind of something counts for it: feta is a kind of cheese, so
       "cheese" finds the recipes with feta. (In the atlas: a tenor
       saxophone is a saxophone.)
     - "no", "without", "sans" or a minus in front of a keyword keeps out
       whatever has it: "no nuts", "-pork".
     - A keyword that names nothing in the vocabulary is looked for in
       the items' names: "soup".

   CONTENTS
     makeKeywordSearch(items, vocabulary, settings)   the search, ready to ask
     understandKeyword(search, typed)       what a typed keyword stands for
     keywordForValue(search, id)            the keyword for one value
     itemsFitting(search, keywords)         the items that fit all keywords
     keywordLabel(search, keyword, lang)    a keyword as words, for a button
     valueName(search, id, lang)            a value's name in one language
     facetName(search, facet, lang)         a facet's name in one language
     countText(search, n, lang)             "3 recipes"
     suggestionsFor(search, typed, keywords, lang)   rows for the search box
     valuesToBrowse(search, facet, keywords, lang)   one facet's values, with counts
     kindsBelowEach(vocabulary)             every value, with all its kinds
     foldSpelling(text)                     a word without what spellings differ in
     lettersApart(a, b, most)               how many slips between two words
     suggestionBox(input, suggest, pick)    the text field that suggests as you type
     escapeHtml(text)                       text made safe to put in HTML
   ===================================================================== */


/* ---------------------------------------------------------------------
   Setting up a search
   --------------------------------------------------------------------- */

// Everything a search needs to know, worked out once:
//   items        the list to search, each { name, otherNames?, values }
//   values       each vocabulary entry by its id
//   kinds        each id with the ids of all its kinds (and itself)
//   spellings    each folded spelling with the ids it can stand for
//   names        each item's names, folded, for keywords that are no value
//   facets       { facet: { en, fr } }, the facets' names
//   countWords   { en: ["recipe", "recipes"], fr: [...] }, to count items
function makeKeywordSearch(items, vocabulary, settings) {
  const names = new Map();
  for (const item of items) {
    names.set(item, [item.name, ...(item.otherNames || [])].map(foldSpelling).join(" | "));
  }
  return {
    items: items,
    values: new Map(vocabulary.map(function (value) { return [value.id, value]; })),
    kinds: kindsBelowEach(vocabulary),
    spellings: spellingIndex(vocabulary),
    names: names,
    facets: settings.facets,
    countWords: settings.countWords,
  };
}

// The facet of a value id: the part before the colon.
function facetOf(id) {
  return id.split(":")[0];
}

// kindOf can be one id, a list of them, or missing: always a list.
function asList(x) {
  return x === undefined || x === null ? [] : Array.isArray(x) ? x : [x];
}

// Every value with all of its kinds, all the way down, and itself:
// "cheese" -> {cheese, feta, goat cheese, ...}. A Map from id to a Set.
function kindsBelowEach(vocabulary) {
  const children = new Map();      // id -> the ids that say they're a kind of it
  for (const value of vocabulary) {
    for (const parent of asList(value.kindOf)) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(value.id);
    }
  }
  const below = new Map();
  for (const value of vocabulary) below.set(value.id, kindsBelow(value.id, children));
  return below;
}

// One value's kinds, and theirs, and so on: a walk down the family tree
// that visits each value once (so a mistake that loops can't hang it).
function kindsBelow(id, children) {
  const found = new Set([id]);
  const toVisit = [id];
  while (toVisit.length > 0) {
    for (const child of children.get(toVisit.pop()) || []) {
      if (!found.has(child)) { found.add(child); toVisit.push(child); }
    }
  }
  return found;
}

// Every way a value is written (English, French, other names), folded,
// with the ids it can stand for: a Map from spelling to a Set of ids.
// One spelling can stand for several values (both get looked for).
function spellingIndex(vocabulary) {
  const index = new Map();
  for (const value of vocabulary) {
    for (const spelling of spellingsOf(value)) {
      if (!index.has(spelling)) index.set(spelling, new Set());
      index.get(spelling).add(value.id);
    }
  }
  return index;
}

// One value's spellings, folded, without repeats.
function spellingsOf(value) {
  const written = [value.en, value.fr, ...asList(value.also)].filter(Boolean);
  return [...new Set(written.map(foldSpelling))];
}


/* ---------------------------------------------------------------------
   Asking it
   --------------------------------------------------------------------- */

// What one typed keyword stands for:
//   { typed, text, without, ids, covers, corrected }
//   text       the keyword without its "no ..." in front
//   without    true for "no nuts": the items must NOT have it
//   ids        the values it names (none: it's looked for in the names)
//   covers     those values and all their kinds
//   corrected  true when it was a slip of the keyboard, put right
function understandKeyword(search, typed) {
  const { text, without } = splitWithout(typed);
  const spelling = foldSpelling(text);
  const exact = search.spellings.get(spelling);
  const ids = exact ? [...exact] : closestSpellings(search, spelling);
  return keywordOf(search, ids, typed, text, without, !exact && ids.length > 0);
}

// What turns a keyword around, in front of it: "no", "not", "without",
// "sans", "pas de", "pas d'" (as in "pas d'œufs") or a minus. The "i" at
// the end means capitals don't matter. A word must be followed by a
// space, so "nori" stays nori.
const WITHOUT_IN_FRONT = /^(?:(?:no|not|without|sans|pas de)\s+|pas d['’]\s*|-\s*)/i;

// "no nuts" -> { text: "nuts", without: true }; "-pork" too.
function splitWithout(typed) {
  const text = typed.trim();
  const front = text.match(WITHOUT_IN_FRONT);
  return front ? { text: text.slice(front[0].length).trim(), without: true } : { text: text, without: false };
}

// A keyword made from the values it stands for (see understandKeyword).
function keywordOf(search, ids, typed, text, without, corrected) {
  const covers = new Set();
  for (const id of ids) for (const kind of search.kinds.get(id) || [id]) covers.add(kind);
  return { typed: typed, text: text, without: without, ids: ids, covers: covers, corrected: corrected };
}

// The keyword for one value, as when its button is clicked.
function keywordForValue(search, id) {
  const name = valueName(search, id, "en");
  return keywordOf(search, [id], name, name, false, false);
}

// How many slips of the keyboard to forgive: none in a short word, where
// one changed letter makes another word, one in a middling word, two in
// a long one.
function slipsAllowed(spelling) {
  return spelling.length <= 3 ? 0 : spelling.length <= 7 ? 1 : 2;
}

// The values whose spelling is the fewest slips away from the typed one
// (within what slipsAllowed forgives), or [] when none is close.
function closestSpellings(search, spelling) {
  let fewest = slipsAllowed(spelling), closest = [];
  for (const [known, ids] of search.spellings) {
    const slips = lettersApart(spelling, known, fewest);
    if (slips < fewest) { fewest = slips; closest = []; }
    if (slips === fewest) closest.push(...ids);
  }
  return [...new Set(closest)];
}

// Does an item fit one keyword? It has one of the values the keyword
// covers or, for a keyword that names no value, has it in its names.
// "without" turns the answer around.
function itemHasKeyword(search, item, keyword) {
  const has = keyword.ids.length > 0
    ? item.values.some(function (id) { return keyword.covers.has(id); })
    : search.names.get(item).includes(foldSpelling(keyword.text));
  return keyword.without ? !has : has;
}

// The items that fit every keyword, in the order they come in.
function itemsFitting(search, keywords) {
  return search.items.filter(function (item) {
    return keywords.every(function (keyword) { return itemHasKeyword(search, item, keyword); });
  });
}


/* ---------------------------------------------------------------------
   Saying it in words
   --------------------------------------------------------------------- */

// A value's name in one language ("en" or "fr"), else in English, else
// the id's part after the colon.
function valueName(search, id, language) {
  const value = search.values.get(id);
  return value ? value[language] || value.en : id.slice(id.indexOf(":") + 1);
}

// A facet's name in one language: "ingredient", "ingrédient".
function facetName(search, facet, language) {
  const names = search.facets[facet];
  return names ? names[language] || names.en : facet;
}

// "1 recipe", "3 recipes", in one language.
function countText(search, n, language) {
  const [one, many] = search.countWords[language] || search.countWords.en;
  return n + " " + (n === 1 ? one : many);
}

// A keyword as words, for its button: the names of its values (with " / "
// when one word stands for several), or the typed text in quotes when
// it names none; "no ..." / "sans ..." in front for a without.
function keywordLabel(search, keyword, language) {
  const words = keyword.ids.length > 0
    ? keyword.ids.map(function (id) { return valueName(search, id, language); }).join(" / ")
    : "“" + keyword.text + "”";
  return keyword.without ? (language === "fr" ? "sans " : "no ") + words : words;
}


/* ---------------------------------------------------------------------
   What the search box suggests
   ---------------------------------------------------------------------
   A row is { label, note, keyword } to add a keyword, or
   { label, note, item } to go straight to one item.
   --------------------------------------------------------------------- */

const MOST_VALUE_ROWS = 6, MOST_ITEM_ROWS = 4;

// The rows for what is being typed, given the keywords already chosen:
//   1. values whose name starts like it (a slip put right when none
//      does), as long as some item would still fit;
//   2. when it is no value's name, the same words looked for in names;
//   3. items whose name has it, to open at once.
function suggestionsFor(search, typed, keywords, language) {
  const { text, without } = splitWithout(typed);
  const start = foldSpelling(text);
  if (!start) return [];
  const values = valueRows(search, start, typed, text, without, keywords, language);
  const named = values.some(function (row) { return row.exact; }) ? [] : nameRows(search, typed, text, without, keywords, language);
  return [...values, ...named, ...(without ? [] : itemRows(search, start, language))];
}

// How close a value comes to what is typed: 0 when one of its spellings
// is it, 1 when one starts with it, 2 when a word inside one does
// ("chiche" in "pois chiche"), and null when it is none of these.
function closeness(value, start) {
  let best = null;
  for (const spelling of spellingsOf(value)) {
    const here = spelling === start ? 0 : spelling.startsWith(start) ? 1 : spelling.includes(" " + start) ? 2 : null;
    if (here !== null && (best === null || here < best)) best = here;
  }
  return best;
}

// Row kind 1 (see suggestionsFor), best first: the closest, then the
// ones that leave the most items. Values already chosen are left out.
function valueRows(search, start, typed, text, without, keywords, language) {
  const chosen = new Set(keywords.flatMap(function (keyword) { return keyword.ids; }));
  let close = [...search.values.values()]
    .filter(function (value) { return !chosen.has(value.id); })
    .map(function (value) { return { id: value.id, closeness: closeness(value, start) }; })
    .filter(function (x) { return x.closeness !== null; });
  if (close.length === 0) {
    close = closestSpellings(search, start).filter(function (id) { return !chosen.has(id); }).map(function (id) { return { id: id, closeness: 3 }; });
  }
  const rows = close.map(function (x) {
    const keyword = keywordOf(search, [x.id], typed, text, without, x.closeness === 3);
    const left = itemsFitting(search, [...keywords, keyword]).length;
    return { label: keywordLabel(search, keyword, language), note: facetName(search, facetOf(x.id), language) + " · " + countText(search, left, language), keyword: keyword, left: left, exact: x.closeness === 0, closeness: x.closeness };
  });
  return rows
    .filter(function (row) { return row.left > 0; })
    .sort(function (a, b) { return a.closeness - b.closeness || b.left - a.left || a.label.localeCompare(b.label); })
    .slice(0, MOST_VALUE_ROWS);
}

// Row kind 2: the typed words, looked for in the items' names.
function nameRows(search, typed, text, without, keywords, language) {
  const keyword = keywordOf(search, [], typed, text, without, false);
  const left = itemsFitting(search, [...keywords, keyword]).length;
  if (left === 0) return [];
  const where = language === "fr" ? "dans les noms" : "in the names";
  return [{ label: keywordLabel(search, keyword, language), note: where + " · " + countText(search, left, language), keyword: keyword }];
}

// Row kind 3: items whose names have the typed words.
function itemRows(search, start, language) {
  return search.items
    .filter(function (item) { return search.names.get(item).includes(start); })
    .slice(0, MOST_ITEM_ROWS)
    .map(function (item) { return { label: item.name, note: search.countWords[language][0] || search.countWords.en[0], item: item }; });
}

// One facet's values that some item fitting the keywords has, each with
// how many items it would leave: [{ id, name, left }], most first.
// For the "browse" buttons under a search box.
function valuesToBrowse(search, facet, keywords, language) {
  const chosen = new Set(keywords.flatMap(function (keyword) { return keyword.ids; }));
  return [...search.values.keys()]
    .filter(function (id) { return facetOf(id) === facet && !chosen.has(id); })
    .map(function (id) {
      const keyword = keywordForValue(search, id);
      return { id: id, name: valueName(search, id, language), left: itemsFitting(search, [...keywords, keyword]).length };
    })
    .filter(function (x) { return x.left > 0; })
    .sort(function (a, b) { return b.left - a.left || a.name.localeCompare(b.name); });
}


/* ---------------------------------------------------------------------
   Spelling
   --------------------------------------------------------------------- */

// A word without what spellings differ in, so that two ways of writing
// it compare equal: lower case, no accents (é -> e), œ -> oe, curly
// quotes and dashes made plain, dashes and apostrophes as spaces, and
// for Arabic and Persian letters (as in the atlas) no short vowels and
// one shape of the letters written in several.
function foldSpelling(text) {
  return String(text)
    .normalize("NFKD")                                   // é -> e + a separate accent ...
    .replace(/[\u0300-\u036f]/g, "")                     // ... and the accent goes
    .replace(/œ/g, "oe").replace(/Œ/g, "oe").replace(/æ/g, "ae").replace(/ß/g, "ss")
    .replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u200e\u200f]/g, "")   // Arabic vowel marks
    .replace(/ٱ/g, "ا").replace(/[ىيے]/g, "ی").replace(/ك/g, "ک").replace(/[ةەہھ]/g, "ه")
    .toLowerCase()
    .replace(/[‘’ʻʼ`´'"“”«»]/g, " ")                     // quotes and apostrophes
    .replace(/[-‐‑‒–—_/.,]/g, " ")                       // dashes and other joiners
    .replace(/\s+/g, " ")
    .trim();
}

// How many letters must be changed, added, left out or swapped with
// their neighbor to turn word a into word b. Gives up early, with
// Infinity, once it is sure to be more than "most".
// (The "optimal string alignment" distance, a kind of Levenshtein
// distance; the atlas's slips() in music/atlas/js/words.js.)
function lettersApart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return Infinity;
  // table[i][j] = slips between the first i letters of a and the first j of b
  const table = [[...Array(b.length + 1).keys()]];       // from nothing: j letters added
  for (let i = 1; i <= a.length; i++) {
    table.push([i]);                                     // to nothing: i letters left out
    for (let j = 1; j <= b.length; j++) {
      const changed = a[i - 1] === b[j - 1] ? 0 : 1;
      let slips = Math.min(table[i - 1][j] + 1, table[i][j - 1] + 1, table[i - 1][j - 1] + changed);
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      if (swapped) slips = Math.min(slips, table[i - 2][j - 2] + 1);
      table[i].push(slips);
    }
    if (Math.min(...table[i]) > most) return Infinity;   // every way on is already too far
  }
  const slips = table[a.length][b.length];
  return slips <= most ? slips : Infinity;
}


/* ---------------------------------------------------------------------
   The search box: a text field that suggests as you type
   ---------------------------------------------------------------------
   suggestionBox(input, suggest, pick) puts a list of suggestions under
   an <input>. suggest(text) gives the rows for what is typed, each
   { label, note }; pick(row) is called when one is taken (with a click,
   or Enter), and pick(null) on Enter when there is no row.
   Arrow keys move through the rows, Escape closes them. The page should
   put the <input> inside a <div class="suggest-box">, which places the
   list right under it.
   It gives back { refresh }, to redo the rows (e.g. in a new language).
   --------------------------------------------------------------------- */
function suggestionBox(input, suggest, pick) {
  const list = document.createElement("ul");
  list.className = "suggestions";
  list.id = input.id + "-suggestions";
  list.setAttribute("role", "listbox");
  input.after(list);
  // These tell screen readers that the field has a list of suggestions.
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("autocomplete", "off");

  let rows = [], chosen = 0;                  // the rows shown, and which one Enter takes

  function show(newRows) {
    rows = newRows;
    chosen = 0;
    draw();
  }
  function draw() {
    list.innerHTML = rows.map(function (row, at) {
      return '<li role="option" data-at="' + at + '" aria-selected="' + (at === chosen) + '">' +
               "<span>" + escapeHtml(row.label) + "</span><small>" + escapeHtml(row.note || "") + "</small></li>";
    }).join("");
    input.setAttribute("aria-expanded", rows.length > 0);
  }
  function move(step) {
    if (rows.length === 0) return;
    chosen = (chosen + step + rows.length) % rows.length;
    draw();
    list.children[chosen].scrollIntoView({ block: "nearest" });
  }
  function take(at) {
    const row = rows[at];
    show([]);
    pick(row || null);
  }

  input.addEventListener("input", function () { show(suggest(input.value)); });
  input.addEventListener("focus", function () { if (input.value.trim()) show(suggest(input.value)); });
  input.addEventListener("keydown", function (event) {
    if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
    else if (event.key === "Enter") { event.preventDefault(); take(chosen); }
    else if (event.key === "Escape") show([]);
  });
  // A short wait before closing on blur, so that a click on a row lands first.
  input.addEventListener("blur", function () { setTimeout(function () { show([]); }, 150); });
  list.addEventListener("mousedown", function (event) { event.preventDefault(); });   // the field keeps the focus
  list.addEventListener("click", function (event) {
    const row = event.target.closest("li");
    if (row) take(Number(row.dataset.at));
  });

  return { refresh: function () { if (rows.length > 0) show(suggest(input.value)); } };
}

// Text made safe to put inside HTML: < > & " ' written as codes, so a
// recipe that says "<3" shows "<3" instead of breaking the page.
function escapeHtml(text) {
  return String(text === undefined || text === null ? "" : text).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
}
