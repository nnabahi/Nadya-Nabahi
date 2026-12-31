/* =====================================================================
   recipes/vocabulary.js  —  the words the recipe search understands
   ---------------------------------------------------------------------
   Every value a recipe can stand for, one line each:
     id       the facet, a colon, and a short name: "ingredient:chickpea"
              (a recipe in recipes/recipe-list.js names it by the short
              name: is: "chickpea", country: "Lebanon")
     en, fr   what it's called in English and in French
     also     other names people may type: plurals, other languages
     kindOf   what it is a kind of (one id, or a list of them). A kind
              counts for its family: "cheese" finds the recipes with
              feta. Something only related, not a kind, gets no kindOf.

   The facets themselves (ingredient, country, diet) are named in
   js/recipes.js, at the top.

   Vegetarian and vegan are worked out from the ingredients' families
   (see dietOf in js/recipes.js), which is why meat, fish, dairy, egg and
   honey are here: an ingredient that is a kind of one of them says so.
   ===================================================================== */

const RECIPE_VOCABULARY = [

  // ---- diet
  { id: "diet:vegetarian", en: "vegetarian", fr: "végétarien", also: ["veggie", "végétarienne"] },
  { id: "diet:vegan",      en: "vegan",      fr: "végan",      also: ["vegane", "végétalien", "végétalienne"], kindOf: "diet:vegetarian" },

  // ---- the families that decide the diet
  { id: "ingredient:animal product", en: "animal product", fr: "produit animal" },
  { id: "ingredient:meat",    en: "meat",    fr: "viande",   kindOf: "ingredient:animal product" },
  { id: "ingredient:poultry", en: "poultry", fr: "volaille", kindOf: "ingredient:meat" },
  { id: "ingredient:fish",    en: "fish",    fr: "poisson",  kindOf: "ingredient:animal product" },
  { id: "ingredient:seafood", en: "seafood", fr: "fruits de mer", kindOf: "ingredient:animal product" },
  { id: "ingredient:dairy",   en: "dairy",   fr: "produit laitier", also: ["produits laitiers", "laitage"], kindOf: "ingredient:animal product" },
  { id: "ingredient:cheese",  en: "cheese",  fr: "fromage",  kindOf: "ingredient:dairy" },
  { id: "ingredient:egg",     en: "egg",     fr: "œuf",      also: ["eggs", "œufs"], kindOf: "ingredient:animal product" },
  { id: "ingredient:honey",   en: "honey",   fr: "miel",     kindOf: "ingredient:animal product" },

];
