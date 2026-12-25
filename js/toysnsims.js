/* =====================================================================
   toysnsims.js  —  the Toys n' Sims list page (toysnsims.html)
   ---------------------------------------------------------------------
   What it does, in plain words:
     1. Sort A to Z by name: the families, the sims inside each family,
        the sporadic models and the tools. A pinned card
        (class="card pinned", the Graph & Domain Tool) goes first in its
        own group.
     2. Families: put a "Simple" arrow on top of each family's Simple
        text. (The family bars open and close by themselves: they are
        <details>, like the Writing posts.)
     3. Genre buttons: make one button per genre written on the
        sporadic models' cards, and hide the cards that don't match.

   You never need to edit this file to add a sim or a family: just add
   the card or family block in toysnsims.html. A new genre needs one
   line here, its French name in GENRE_FRENCH below (until then it shows
   in English on the French page).

   In French, the names are sorted A to Z by their French names, and
   sorted again whenever the language menu switches (see js/site.js).

   If this script is ever missing or broken, the page still works:
   the family bars still open, and every card stays visible.

   A few JavaScript words used below:
     - "const x = ..."   gives a name (x) to a value.
     - "document.querySelectorAll('.card')"  finds every element on the
        page with class="card", like a CSS selector does.
     - "function name(...) { ... }"  a named set of steps you can reuse.
     - "for (const card of cards) { ... }"  do the steps once per card.
   ===================================================================== */


// The French name of each genre written on the cards. The cards say the
// genre in English (<li>Coloring</li>); this script shows the French.
const GENRE_FRENCH = {
  "Automata": "Automates",
  "Coloring": "Coloriage",
  "Graph": "Graphe",
  "Growth": "Croissance",
  "Random walk": "Marche aléatoire",
};

// A genre's name in both languages, marked for the language menu.
function genreLabel(genre) {
  return bothLanguages(genre, GENRE_FRENCH[genre] || genre);
}

// The name of a card or a family, in the language showing: its <h3>
// marked with that language (lang="fr"), or else its first <h3>.
function nameOf(item) {
  const name = item.querySelector('h3[lang="' + currentLanguage() + '"]') || item.querySelector("h3");
  return name.textContent;
}

// Put the items of a grid in order: pinned items (class="pinned") first,
// then A to Z by name. Moving each item to the end of the grid, in that
// order, leaves them sorted.
function sortGrid(grid) {
  const items = Array.from(grid.children).sort(function (a, b) {
    const aPinned = a.classList.contains("pinned"), bPinned = b.classList.contains("pinned");
    if (aPinned !== bPinned) return aPinned ? -1 : 1;
    return nameOf(a).localeCompare(nameOf(b));
  });
  for (const item of items) grid.appendChild(item);
}


/* ---------------------------------------------------------------------
   Families
   --------------------------------------------------------------------- */

// Make the "Simple" arrow: the clickable top of a family's Simple text
// (a <details>). Written here once instead of in every family block.
function addSimpleArrow(family) {
  const arrow = document.createElement("summary");
  arrow.className = "family-arrow";
  arrow.textContent = "Simple";
  family.querySelector(".family-text").prepend(arrow);
}

function setUpFamilies() {
  for (const family of document.querySelectorAll(".family")) addSimpleArrow(family);
}


/* ---------------------------------------------------------------------
   Genre buttons (sporadic models only)
   --------------------------------------------------------------------- */

// Read the genre names off one card, e.g. ["Coloring", "Random walk"].
// (trim() drops stray spaces.) The English name is kept on each label as
// data-genre (by translateGenreLabels below), since the label itself
// ends up holding both languages.
function genresOf(card) {
  return Array.from(card.querySelectorAll(".tags li"), function (item) {
    return item.dataset.genre || item.textContent.trim();
  });
}

// Turn each card's genre labels into both languages, remembering the
// English name first.
function translateGenreLabels() {
  for (const item of document.querySelectorAll(".tags li")) {
    item.dataset.genre = item.textContent.trim();
    item.innerHTML = genreLabel(item.dataset.genre);
  }
}

// Count how many cards have each genre,
// e.g. { "Coloring": 2, "Random walk": 1 }.
function countGenres(cards) {
  const counts = {};
  for (const card of cards) {
    for (const genre of genresOf(card)) {
      counts[genre] = (counts[genre] || 0) + 1;
    }
  }
  return counts;
}

// Show only the cards that have the chosen genre, and highlight its
// button. chosen = null means "All": show every card.
function applyFilter(filterBar, cards, chosen) {
  for (const card of cards) {
    // hidden = true makes the card disappear.
    card.hidden = chosen !== null && !genresOf(card).includes(chosen);
  }
  for (const button of filterBar.querySelectorAll("button")) {
    button.classList.toggle("selected", button.dataset.genre === (chosen || ""));
  }
}

// Make one button. "label" is the text shown (HTML, both languages);
// "genre" is what it filters by (null for "All"), remembered on the button.
function makeFilterButton(filterBar, cards, label, genre) {
  const button = document.createElement("button");
  button.className = "filter-button";
  button.innerHTML = label;
  button.dataset.genre = genre || "";
  button.addEventListener("click", function () { applyFilter(filterBar, cards, genre); });
  filterBar.appendChild(button);
}

// "All" first, then each genre A to Z with its count.
function setUpGenreButtons() {
  const filterBar = document.getElementById("genre-filters");
  const cards = Array.from(document.querySelectorAll("#sporadic .card"));
  const counts = countGenres(cards);
  makeFilterButton(filterBar, cards, bothLanguages("All", "Tout") + " (" + cards.length + ")", null);
  for (const genre of Object.keys(counts).sort()) {
    makeFilterButton(filterBar, cards, genreLabel(genre) + " (" + counts[genre] + ")", genre);
  }
  applyFilter(filterBar, cards, null);   // everything showing to start
}


/* ---------------------------------------------------------------------
   Run the three steps.
   --------------------------------------------------------------------- */
function sortEverything() {
  for (const grid of document.querySelectorAll(".family-list, .card-grid")) sortGrid(grid);
}

sortEverything();
setUpFamilies();
translateGenreLabels();
setUpGenreButtons();

// Sort again, by the names in the new language, when the language
// menu switches.
document.addEventListener("sitelanguagechange", sortEverything);
