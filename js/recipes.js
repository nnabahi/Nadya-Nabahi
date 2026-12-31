/* =====================================================================
   recipes.js  —  the Recipes page (recipes.html)
   ---------------------------------------------------------------------
   The recipes are in recipes/recipe-list.js, the words the search
   understands in recipes/vocabulary.js, and the search itself, which
   any page can use, in js/keyword-search.js. This file puts them
   together on the page:
     - the search box, which suggests ingredients, countries and diets
       as you type, and adds the one you take as a keyword;
     - the chosen keywords, as buttons that take themselves away;
     - buttons to browse by country and by diet;
     - the recipes that fit every keyword, each a box that opens.

   Contents:
     recipeAsItem(recipe)      a recipe as the search sees it
     ingredientIds(recipe)     ... the ingredients it names
     dietOf(recipe)            ... vegan, vegetarian, or can't tell
     addKeywords(keywords)     add to the search, and redraw
     takeSuggestion(row)       what happens when a suggestion is taken
     drawPage()                everything below the search box, again
     drawKeywords, drawBrowse, drawCount, drawRecipes, recipeCard
   ===================================================================== */

// The facets a recipe's values belong to, with their names.
const RECIPE_FACETS = {
  ingredient: { en: "ingredient", fr: "ingrédient" },
  country:    { en: "country",    fr: "pays" },
  diet:       { en: "diet",       fr: "régime" },
};

// The facets that get a row of buttons to browse by, under the search box.
const BROWSE_FACETS = ["diet", "country"];

// Families that rule a diet out: anything that is a kind of one of them.
const NOT_VEGETARIAN = ["ingredient:meat", "ingredient:fish", "ingredient:seafood"];
const NOT_VEGAN = ["ingredient:animal product"];

// Every value with all its kinds. The search works this out too, but the
// diets need it first, while the recipes are being turned into items.
const RECIPE_KINDS = kindsBelowEach(RECIPE_VOCABULARY);
const recipeSearch = makeKeywordSearch(RECIPES.map(recipeAsItem), RECIPE_VOCABULARY, {
  facets: RECIPE_FACETS,
  countWords: { en: ["recipe", "recipes"], fr: ["recette", "recettes"] },
});

let chosenKeywords = [];          // the keywords searched for now, in the order they were added

const findBox = suggestionBox(
  document.getElementById("recipe-find"),
  function (text) { return suggestionsFor(recipeSearch, lastPart(text), chosenKeywords, currentLanguage()); },
  takeSuggestion
);
setPlaceholder();
drawPage();

document.addEventListener("sitelanguagechange", function () { setPlaceholder(); drawPage(); findBox.refresh(); });
document.getElementById("recipe-keywords").addEventListener("click", dropKeyword);
document.getElementById("recipe-browse").addEventListener("click", addClickedValue);
document.getElementById("recipe-list").addEventListener("click", addClickedValue);


/* ---------------------------------------------------------------------
   The recipes, as the search sees them
   --------------------------------------------------------------------- */

// A recipe as an item of the search (see js/keyword-search.js): its
// names, and the ids of its ingredients, countries and diet.
function recipeAsItem(recipe) {
  const countries = asList(recipe.country).map(function (name) { return "country:" + name; });
  return {
    name: recipe.name,
    otherNames: recipe.nameFr ? [recipe.nameFr] : [],
    values: [...ingredientIds(recipe), ...countries, ...dietOf(recipe)],
    recipe: recipe,
  };
}

// A recipe's ingredient lines, without the headings between parts.
function ingredientLines(recipe) {
  return (recipe.ingredients || []).filter(function (line) { return !line.heading; });
}

// The ingredients a recipe names with "is", as ids. A line can name
// several ("Pine Nuts ou Amande").
function ingredientIds(recipe) {
  return ingredientLines(recipe).flatMap(function (line) {
    return asList(line.is).map(function (name) { return "ingredient:" + name; });
  });
}

// The diet: what the recipe says, else worked out from its ingredients.
// Vegan when none is a kind of animal product, vegetarian when none is
// a kind of meat, fish or seafood. Only when every ingredient line names
// an ingredient that the vocabulary knows: else it can't tell, and says
// nothing.
function dietOf(recipe) {
  if (recipe.diet) return asList(recipe.diet).map(function (diet) { return "diet:" + diet; });
  const lines = ingredientLines(recipe);
  const ids = ingredientIds(recipe);
  const everyLineNamed = lines.length > 0 && lines.every(function (line) { return asList(line.is).length > 0; });
  const allKnown = everyLineNamed && ids.every(function (id) { return RECIPE_KINDS.has(id); });
  if (!allKnown) return [];
  if (!ids.some(function (id) { return isKindOfAny(id, NOT_VEGAN); })) return ["diet:vegan"];
  if (!ids.some(function (id) { return isKindOfAny(id, NOT_VEGETARIAN); })) return ["diet:vegetarian"];
  return [];
}

// Is this ingredient a kind of any of these families (or one of them)?
function isKindOfAny(id, families) {
  return families.some(function (family) { return RECIPE_KINDS.get(family).has(id); });
}


/* ---------------------------------------------------------------------
   Choosing keywords
   --------------------------------------------------------------------- */

// What comes after the last comma: the keyword being typed now.
function lastPart(text) {
  return text.slice(text.lastIndexOf(",") + 1);
}

// The keywords typed before the last comma, read as they are.
function earlierParts(text) {
  return text.split(",").slice(0, -1)
    .filter(function (part) { return part.trim(); })
    .map(function (part) { return understandKeyword(recipeSearch, part); });
}

// A suggestion taken: a recipe opens; a keyword is added, with any typed
// before it. Enter with no suggestion adds what is typed as it is.
function takeSuggestion(row) {
  const input = document.getElementById("recipe-find");
  if (row && row.item) { input.value = ""; openRecipe(row.item.recipe); return; }
  const typed = row ? [row.keyword] : (lastPart(input.value).trim() ? [understandKeyword(recipeSearch, lastPart(input.value))] : []);
  addKeywords([...earlierParts(input.value), ...typed]);
  input.value = "";
}

function addKeywords(keywords) {
  chosenKeywords = [...chosenKeywords, ...keywords];
  drawPage();
}

// A click on the × of a chosen keyword takes it away.
function dropKeyword(event) {
  const button = event.target.closest("[data-drop]");
  if (!button) return;
  chosenKeywords = chosenKeywords.filter(function (keyword, at) { return at !== Number(button.dataset.drop); });
  drawPage();
}

// A click on a browse button, or on a recipe's country or diet, adds it.
function addClickedValue(event) {
  const button = event.target.closest("[data-value]");
  if (!button) return;
  event.preventDefault();                  // a button in a recipe's title doesn't open the recipe too
  addKeywords([keywordForValue(recipeSearch, button.dataset.value)]);
}

// Open one recipe's box and bring it into view, clearing the keywords
// first if they hide it.
function openRecipe(recipe) {
  if (!itemsFitting(recipeSearch, chosenKeywords).some(function (item) { return item.recipe === recipe; })) chosenKeywords = [];
  drawPage();
  const box = document.querySelector('[data-recipe="' + RECIPES.indexOf(recipe) + '"]');
  box.open = true;
  box.scrollIntoView({ block: "start", behavior: "smooth" });
}

// The search box's gray example text, in the language showing.
function setPlaceholder() {
  document.getElementById("recipe-find").placeholder = currentLanguage() === "fr" ? "persil, végan, sans noix" : "parsley, vegan, no nuts";
}


/* ---------------------------------------------------------------------
   Drawing
   --------------------------------------------------------------------- */

function drawPage() {
  const language = currentLanguage();
  const fitting = itemsFitting(recipeSearch, chosenKeywords);
  drawKeywords(language);
  drawBrowse(language);
  drawCount(fitting, language);
  drawRecipes(fitting, language);
}

// The chosen keywords, each a pill with a × to take it away. One that
// was a slip of the keyboard says what was typed.
function drawKeywords(language) {
  document.getElementById("recipe-keywords").innerHTML = chosenKeywords.map(function (keyword, at) {
    const typed = keyword.corrected ? ' <small>(' + escapeHtml(keyword.text) + ")</small>" : "";
    const take = language === "fr" ? "Retirer " : "Remove ";
    return "<li>" + escapeHtml(keywordLabel(recipeSearch, keyword, language)) + typed +
           ' <button type="button" data-drop="' + at + '" aria-label="' + take + escapeHtml(keywordLabel(recipeSearch, keyword, language)) + '">×</button></li>';
  }).join("");
}

// A row of buttons for each browse facet: its values that some fitting
// recipe has, with how many recipes each would leave.
function drawBrowse(language) {
  document.getElementById("recipe-browse").innerHTML = BROWSE_FACETS.map(function (facet) {
    const values = valuesToBrowse(recipeSearch, facet, chosenKeywords, language);
    if (values.length === 0) return "";
    const buttons = values.map(function (value) {
      return '<button type="button" class="filter-button" data-value="' + escapeHtml(value.id) + '">' +
               escapeHtml(value.name) + ' <span class="muted">' + value.left + "</span></button>";
    });
    return '<div class="browse-row"><span class="muted">' + escapeHtml(facetName(recipeSearch, facet, language)) + "</span>" + buttons.join("") + "</div>";
  }).join("");
}

// "3 of 12 recipes", or that none fits, or that there are none yet.
function drawCount(fitting, language) {
  const fr = language === "fr";
  const total = RECIPES.length;
  let text;
  if (total === 0) text = fr ? "Pas encore de recettes ici." : "No recipes here yet.";
  else if (chosenKeywords.length === 0) text = countText(recipeSearch, total, language);
  else if (fitting.length === 0) text = fr ? "Aucune recette ne correspond à tous ces mots." : "No recipe fits all of these.";
  else text = fitting.length + (fr ? " sur " : " of ") + countText(recipeSearch, total, language);
  document.getElementById("recipe-count").textContent = text;
}

function drawRecipes(fitting, language) {
  document.getElementById("recipe-list").innerHTML = fitting.map(function (item) { return recipeCard(item, language); }).join("");
}

// One recipe as a box that opens: its name and its country and diet as
// small buttons (a click searches for them) on top; inside, the
// ingredients, the steps and the notes.
function recipeCard(item, language) {
  const recipe = item.recipe;
  const name = language === "fr" && recipe.nameFr ? recipe.nameFr : recipe.name;
  const tags = item.values
    .filter(function (id) { return facetOf(id) !== "ingredient"; })
    .map(function (id) { return '<button type="button" class="tag-button" data-value="' + escapeHtml(id) + '">' + escapeHtml(valueName(recipeSearch, id, language)) + "</button>"; });
  const fr = language === "fr";
  return '<details class="card recipe" data-recipe="' + RECIPES.indexOf(recipe) + '">' +
           "<summary><span class=\"recipe-name\">" + escapeHtml(name) + '</span><span class="recipe-tags">' + tags.join("") + "</span></summary>" +
           ingredientList(recipe, fr) +
           listPart(fr ? "Étapes" : "Steps", "ol", recipe.steps || []) +
           (recipe.notes ? "<p>" + escapeHtml(recipe.notes) + "</p>" : "") +
         "</details>";
}

// The ingredients as a list with dots, where a heading line ("Sauce:")
// shows in bold without a dot.
function ingredientList(recipe, fr) {
  const lines = recipe.ingredients || [];
  if (lines.length === 0) return "";
  const items = lines.map(function (line) {
    return line.heading ? '<li class="ingredient-heading">' + escapeHtml(line.heading) + "</li>" : "<li>" + escapeHtml(line.text) + "</li>";
  });
  return "<h3>" + (fr ? "Ingrédients" : "Ingredients") + "</h3><ul>" + items.join("") + "</ul>";
}

// A heading and a list (<ul> with dots, <ol> with numbers), or nothing
// when the list is empty.
function listPart(heading, tag, lines) {
  if (lines.length === 0) return "";
  return "<h3>" + heading + "</h3><" + tag + ">" + lines.map(function (line) { return "<li>" + escapeHtml(line) + "</li>"; }).join("") + "</" + tag + ">";
}
