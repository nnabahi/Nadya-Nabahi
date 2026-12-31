/* =====================================================================
   recipes/recipe-list.js  —  the recipes on recipes.html
   ---------------------------------------------------------------------
   One { ... } block per recipe, with a comma after each. Everything but
   the name can be left out.
     name         the recipe's name
     nameFr       its French name, if it has one
     country      where it comes from: one name, or a list
     ingredients  a list; each is { text, is }:
                    text  the line as it shows, "1 can of chickpeas"
                    is    the ingredient in recipes/vocabulary.js
                          ("chickpea"), which is what the search finds
     steps        a list of the steps, in order
     diet         "vegan" or "vegetarian", to say it outright. Left out,
                  it is worked out from the ingredients (js/recipes.js)
     notes        anything else
   ===================================================================== */

const RECIPES = [
];
