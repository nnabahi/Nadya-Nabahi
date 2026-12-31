/* =====================================================================
   recipes/recipe-list.js  —  the recipes on recipes.html
   ---------------------------------------------------------------------
   One { ... } block per recipe, with a comma after each. Everything but
   the name can be left out.
     name         the recipe's name
     nameFr       its French name, if it has one
     country      where it comes from: one name, or a list
     ingredients  a list; each line is { text, is }:
                    text  the line as it shows, "1 cup mayo"
                    is    the ingredient(s) in recipes/vocabulary.js, by
                          their short name: "mayonnaise", or a list,
                          ["pine nut", "almond"]. This is what the
                          search finds, and what the diet is worked
                          out from.
                  A line { heading: "Sauce:" } starts a part of the list.
     steps        a list of the steps, in order
     diet         "vegan" or "vegetarian", to say it outright. Left out,
                  it is worked out from the ingredients (js/recipes.js)
     notes        anything else
   ===================================================================== */

const RECIPES = [

  {
    name: "Tartare Boeuf",
    ingredients: [
      { text: "Viande ( filet mignon OU vaux de lait œil de ronde coupé a la main)", is: ["beef", "veal"] },
      { text: "Moutarde Dijon", is: "Dijon mustard" },
      { text: "moutarde jaune", is: "yellow mustard" },
      { text: "cornichon", is: "cornichon" },
      { text: "exchallot", is: "shallot" },
      { text: "ciboulette", is: "chives" },
      { text: "persil", is: "parsley" },
      { text: "poivre noire", is: "black pepper" },
      { text: "huile d'olive", is: "olive oil" },
      { text: "citron", is: "lemon" },
      { text: "capre + vinaigre de capre", is: ["caper", "vinegar"] },
    ],
  },

  {
    name: "Pesto",
    ingredients: [
      { text: "Pine Nuts ou Amande", is: ["pine nut", "almond"] },
      { text: "Parmesan", is: "parmesan" },
      { text: "Huile", is: "oil" },
      { text: "Aïe", is: "garlic" },
    ],
  },

  {
    name: "Salade Couscous",
    ingredients: [
      { text: "Couscous Fin", is: "couscous" },
      { text: "Tomate", is: "tomato" },
      { text: "Poivron", is: "bell pepper" },
      { text: "Haricots", is: "bean" },
      { text: "Persil", is: "parsley" },
      { text: "Onions", is: "onion" },
      { text: "Broccoli", is: "broccoli" },
      { text: "Céleri", is: "celery" },
    ],
  },

  {
    name: "Fried Fish Tacos",
    ingredients: [
      { heading: "Garnish Dressing:" },
      { text: "1/2 cup Rice Vinegar", is: "rice vinegar" },
      { text: "1/3 sugar", is: "sugar" },
      { text: "Salt", is: "salt" },
      { text: "3/4 cilantro", is: "cilantro" },
      { text: "2 cups red cabbage", is: "red cabbage" },
      { text: "1 green apple", is: "green apple" },
      { heading: "Sauce:" },
      { text: "1 cup mayo", is: "mayonnaise" },
      { text: "chipotle + adobo sauce", is: ["chipotle", "adobo sauce"] },
      { text: "garlic clove", is: "garlic" },
      { text: "salt", is: "salt" },
      { text: "2 tbsp lime juice", is: "lime" },
      { heading: "fish:" },
      { text: "1.5 lbs halibut", is: "halibut" },
      { text: "salt", is: "salt" },
      { text: "2 eggs", is: "egg" },
      { text: "panko", is: "panko" },
    ],
  },

];
