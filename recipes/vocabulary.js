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
              Something MADE of an ingredient gets it too (mayonnaise is
              made with egg), so that "no egg" and the diets leave it out.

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

  // ---- meat and fish
  { id: "ingredient:beef",    en: "beef",    fr: "bœuf",     also: ["filet mignon"], kindOf: "ingredient:meat" },
  { id: "ingredient:veal",    en: "veal",    fr: "veau",     also: ["veau de lait"], kindOf: "ingredient:meat" },
  { id: "ingredient:halibut", en: "halibut", fr: "flétan",   kindOf: "ingredient:fish" },

  // ---- dairy and egg
  { id: "ingredient:parmesan",   en: "parmesan",   fr: "parmesan",   also: ["parmigiano"], kindOf: "ingredient:cheese" },
  { id: "ingredient:mayonnaise", en: "mayonnaise", fr: "mayonnaise", also: ["mayo"], kindOf: "ingredient:egg" },

  // ---- vegetables
  { id: "ingredient:tomato",      en: "tomato",      fr: "tomate",     also: ["tomatoes", "tomates"] },
  { id: "ingredient:bell pepper", en: "bell pepper", fr: "poivron",    also: ["bell peppers", "poivrons"] },
  { id: "ingredient:onion",       en: "onion",       fr: "oignon",     also: ["onions", "oignons"] },
  { id: "ingredient:shallot",     en: "shallot",     fr: "échalote",   also: ["shallots", "échalotes"] },
  { id: "ingredient:garlic",      en: "garlic",      fr: "ail",        also: ["garlic clove"] },
  { id: "ingredient:broccoli",    en: "broccoli",    fr: "brocoli" },
  { id: "ingredient:celery",      en: "celery",      fr: "céleri" },
  { id: "ingredient:cabbage",     en: "cabbage",     fr: "chou" },
  { id: "ingredient:red cabbage", en: "red cabbage", fr: "chou rouge", kindOf: "ingredient:cabbage" },
  { id: "ingredient:bean",        en: "beans",       fr: "haricots",   also: ["bean", "haricot"] },
  { id: "ingredient:cornichon",   en: "cornichon",   fr: "cornichon",  also: ["cornichons", "pickle", "pickles", "gherkin"] },
  { id: "ingredient:caper",       en: "capers",      fr: "câpres",     also: ["caper", "câpre"] },
  { id: "ingredient:chipotle",    en: "chipotle",    fr: "chipotle",   also: ["chipotles"] },

  // ---- fruit
  { id: "ingredient:lemon",       en: "lemon",       fr: "citron",      also: ["lemons", "citrons", "lemon juice", "jus de citron"] },
  { id: "ingredient:lime",        en: "lime",        fr: "citron vert", also: ["limes", "lime juice", "jus de citron vert"] },
  { id: "ingredient:apple",       en: "apple",       fr: "pomme",       also: ["apples", "pommes"] },
  { id: "ingredient:green apple", en: "green apple", fr: "pomme verte", kindOf: "ingredient:apple" },

  // ---- nuts
  { id: "ingredient:nut",      en: "nuts",      fr: "fruits à coque", also: ["nut", "noix"] },
  { id: "ingredient:pine nut", en: "pine nuts", fr: "pignons de pin", also: ["pine nut", "pignons", "pignon"], kindOf: "ingredient:nut" },
  { id: "ingredient:almond",   en: "almonds",   fr: "amandes",        also: ["almond", "amande"], kindOf: "ingredient:nut" },

  // ---- herbs and spices
  { id: "ingredient:parsley",      en: "parsley",      fr: "persil" },
  { id: "ingredient:chives",       en: "chives",       fr: "ciboulette" },
  { id: "ingredient:cilantro",     en: "cilantro",     fr: "coriandre", also: ["coriander"] },
  { id: "ingredient:black pepper", en: "black pepper", fr: "poivre noir", also: ["poivre"] },
  { id: "ingredient:salt",         en: "salt",         fr: "sel" },
  { id: "ingredient:sugar",        en: "sugar",        fr: "sucre" },

  // ---- mustard, oil, vinegar, sauces
  { id: "ingredient:mustard",        en: "mustard",        fr: "moutarde" },
  { id: "ingredient:Dijon mustard",  en: "Dijon mustard",  fr: "moutarde de Dijon", also: ["dijon"], kindOf: "ingredient:mustard" },
  { id: "ingredient:yellow mustard", en: "yellow mustard", fr: "moutarde jaune", kindOf: "ingredient:mustard" },
  { id: "ingredient:oil",            en: "oil",            fr: "huile" },
  { id: "ingredient:olive oil",      en: "olive oil",      fr: "huile d'olive", kindOf: "ingredient:oil" },
  { id: "ingredient:vinegar",        en: "vinegar",        fr: "vinaigre" },
  { id: "ingredient:rice vinegar",   en: "rice vinegar",   fr: "vinaigre de riz", kindOf: "ingredient:vinegar" },
  { id: "ingredient:adobo sauce",    en: "adobo sauce",    fr: "sauce adobo", also: ["adobo"] },

  // ---- grains and bread
  { id: "ingredient:couscous",    en: "couscous",    fr: "couscous" },
  { id: "ingredient:breadcrumbs", en: "breadcrumbs", fr: "chapelure" },
  { id: "ingredient:panko",       en: "panko",       fr: "panko", kindOf: "ingredient:breadcrumbs" },

];
