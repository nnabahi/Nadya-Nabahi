/* =====================================================================
   site.js  —  the pieces of HTML that many pages share, written once
   ---------------------------------------------------------------------
   A page holds an empty placeholder where a shared piece goes, and the
   script that owns that piece fills it in as the page loads, with
   fillBlocks below. The placeholder's data-... settings say how this
   page's copy differs (for example which link is the active one).

   Every page loads this file first. It fills the top bar: a page with
   one has
     <header class="topbar" data-active="toysnsims.html"></header>
     <script src="js/site.js"></script>
   (data-active is the file whose link stands out), with the script
   right after the bar so the bar is there before the rest of the page
   shows. The other pieces are filled by the files that make them work:
   the Play, Speed and Seed rows and the 3D view's Heights row and help
   line by js/sim-page.js, and the Domain options by js/sim-controls.js.

   It also runs the language menu (US / FRA) at the right of the top
   bar. How the two languages work, in short:
     - Text written in a page's HTML comes in both languages, side by
       side, each marked with lang="en" or lang="fr":
         <p lang="en">Hi everyone!</p>
         <p lang="fr">Bonjour à tous !</p>
       The stylesheet (section 2 of css/style.css) hides whichever
       language isn't chosen. Text with no lang mark shows in both.
     - A page's tab title: <title data-fr="...">, the French in data-fr.
     - Text that a script writes uses bothLanguages(english, french)
       below, which gives the same pair of marked pieces.
     - The choice is remembered (in the browser's localStorage), so the
       next page opens in the same language.
   ===================================================================== */


// The way from this page to the site's main folder, e.g. "../../" on a
// sim page: this script's own address, as the page wrote it, without
// the "js/site.js" at its end. Links the code writes start with it.
const SITE_ROOT = document.currentScript.getAttribute("src").replace("js/site.js", "");


// Fill every placeholder that matches "selector" (a CSS selector) with
// the HTML that build(settings) returns, where settings are that
// placeholder's data-... values (data-active="..." is settings.active).
// It goes before anything the placeholder already holds (like a page's
// own buttons after Play, Step and Restart).
function fillBlocks(selector, build) {
  for (const place of document.querySelectorAll(selector)) place.insertAdjacentHTML("afterbegin", build(place.dataset));
}

// The top bar's links, left to right: [file, English label, French label].
const SITE_LINKS = [
  ["about.html", "About Me", "À propos"],
  ["writing.html", "Writing", "Écrits"],
  ["index.html", "Home", "Accueil"],
  ["resume-and-publications.html", "Resume &amp; Publications", "CV &amp; publications"],
  ["toysnsims.html", "Toys n' Sims", "Jouets &amp; simulations"],
  ["music.html", "Music", "Musique"],
  ["recipes.html", "Recipes", "Recettes"],
];

// The languages in the menu, in menu order: the code that lang="..."
// uses, the short label shown, and its flag picture in images/flags/.
const LANGUAGES = [
  { code: "en", label: "US",  flag: "us.svg" },
  { code: "fr", label: "FRA", flag: "fr.svg" },
];


/* ---------------------------------------------------------------------
   Languages
   --------------------------------------------------------------------- */

// The two versions of a piece of text, each marked with its language,
// so the stylesheet shows only the chosen one. For scripts that write
// text, e.g. button.innerHTML = bothLanguages("All", "Tout").
function bothLanguages(english, french) {
  return '<span lang="en">' + english + '</span><span lang="fr">' + french + "</span>";
}

// The language last chosen in this browser, or English the first time.
// (try/catch: a browser with storage turned off just gets English.)
function savedLanguage() {
  try { return localStorage.getItem("site-language") || "en"; } catch (error) { return "en"; }
}

// Switch the whole page to one language ("en" or "fr"):
//   1. <html data-lang="fr" lang="fr">: the stylesheet now hides the
//      other language's text, and the browser knows what it's reading;
//   2. the tab title, from <title data-fr="..."> when the page has one;
//   3. the menu offers only the other languages;
//   4. remember the choice for the next page;
//   5. tell the page's own scripts, so they can redo anything that
//      depends on the language (js/toysnsims.js re-sorts its cards A to
//      Z by their names in the new language). They listen with
//      document.addEventListener("sitelanguagechange", ...).
function setLanguage(code) {
  document.documentElement.dataset.lang = code;
  document.documentElement.lang = code;

  const title = document.querySelector("title");
  if (title) {
    if (title.dataset.en === undefined) title.dataset.en = title.textContent;   // keep the English once
    document.title = code === "fr" && title.dataset.fr ? title.dataset.fr : title.dataset.en;
  }

  for (const button of document.querySelectorAll(".language-list button")) {
    button.hidden = button.dataset.choose === code;
  }

  try { localStorage.setItem("site-language", code); } catch (error) { /* not remembered, still switched */ }
  document.dispatchEvent(new CustomEvent("sitelanguagechange"));
}

// The language now showing.
function currentLanguage() {
  return document.documentElement.dataset.lang || "en";
}

// One language's flag and label, e.g. [US flag] US.
function languageBadge(language) {
  return '<img class="flag" src="' + SITE_ROOT + "images/flags/" + language.flag + '" alt="">' +
         "<span>" + language.label + "</span>";
}

// The menu at the right of the top bar. It's a <details>, which the
// browser opens and closes by itself when its <summary> is clicked.
//   - The <summary> holds every language's badge, each marked lang="..",
//     so the stylesheet shows just the chosen one (and a small arrow).
//   - Below it, one button per language; setLanguage hides the button
//     of the language already showing.
function languageMenu() {
  const shown = LANGUAGES.map(function (language) {
    return '<span class="language-badge" lang="' + language.code + '">' + languageBadge(language) + "</span>";
  });
  const choices = LANGUAGES.map(function (language) {
    return '<button type="button" data-choose="' + language.code + '">' + languageBadge(language) + "</button>";
  });
  return '<details class="language-menu">' +
           '<summary aria-label="Language / Langue">' + shown.join("") + "</summary>" +
           '<div class="language-list">' + choices.join("") + "</div>" +
         "</details>";
}

// Make the menu's buttons work: a click picks that language and closes
// the menu. A click anywhere else on the page closes it too.
function setUpLanguageMenu() {
  for (const menu of document.querySelectorAll(".language-menu")) {
    for (const button of menu.querySelectorAll("button")) {
      button.addEventListener("click", function () {
        setLanguage(button.dataset.choose);
        menu.open = false;
      });
    }
    document.addEventListener("click", function (event) {
      if (!menu.contains(event.target)) menu.open = false;
    });
  }
}


/* ---------------------------------------------------------------------
   The top bar: the links above, then the language menu.
   --------------------------------------------------------------------- */
fillBlocks("header.topbar", function (settings) {
  const links = SITE_LINKS.map(function ([file, english, french]) {
    const active = file === settings.active ? ' class="active"' : "";
    return '<a href="' + SITE_ROOT + file + '"' + active + ">" + bothLanguages(english, french) + "</a>";
  });
  return "<nav>" + links.join("") + "</nav>" + languageMenu();
});
setUpLanguageMenu();

// Open the page in the language chosen last time. This runs right after
// the top bar, before the rest of the page shows, so the page never
// flashes in the other language first.
setLanguage(savedLanguage());
