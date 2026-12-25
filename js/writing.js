/* =====================================================================
   writing.js  —  the posts on writing.html
   ---------------------------------------------------------------------
   Each post is a <details class="card post"> box. This file:
     1. sorts the posts newest first, by the date in each post's
        "post-date";
     2. turns each post's Markdown text into formatted text, with the
        math typeset by KaTeX;
     3. gives each open post a comment box at its bottom, via giscus
        (https://giscus.app): comments are stored in this repo's
        Discussions tab, and people sign in with GitHub to write one.

   Libraries it uses (loaded by writing.html before this file):
     marked  (marked.parse)          Markdown -> HTML
     KaTeX   (katex.renderToString)  a formula -> HTML

   Contents:
     sortPostsNewestFirst()          the posts in date order
     renderPost(script)              one post's Markdown, formatted
     markdownToHtml(markdown)        ... the Markdown with its math
     setAsideMath, putMathBack       ... the math kept away from marked
     removeIndent(text)              the indent every line shares, gone
     showComments(post)              the comment box under an open post
     giscusLoader(term)              ... the script that loads it
   ===================================================================== */

// The giscus settings, copied from giscus.app. Until repoId and
// categoryId are filled in, the posts simply have no comment box.
const GISCUS = {
  repo:       "nnabahi/Nadya-Nabahi",
  repoId:     "R_kgDOUxMSjQ",
  category:   "Announcements",
  categoryId: "DIC_kwDOUxMSjc4DIj3A",
};

sortPostsNewestFirst();
document.querySelectorAll('script[type="text/markdown"]').forEach(renderPost);
document.querySelectorAll(".post").forEach(function (post) {
  post.addEventListener("toggle", function () { if (post.open) showComments(post); });
});


// Moves the posts into date order, newest at the top. Dates are written
// YEAR-MONTH-DAY, so comparing them as text gives the right order.
function sortPostsNewestFirst() {
  const posts = Array.from(document.querySelectorAll(".post"));
  const dateOf = function (post) { return post.querySelector(".post-date").textContent.trim(); };
  posts.sort(function (a, b) { return dateOf(b).localeCompare(dateOf(a)); });
  posts.forEach(function (post) { post.parentNode.appendChild(post); });  // appending moves it to the end
}

// Replaces one <script type="text/markdown"> block with the formatted post.
// A post written in two languages has one block per language, marked
// lang="en" or lang="fr"; the formatted text keeps that mark, so the
// language menu shows just one of them (see js/site.js).
function renderPost(script) {
  const body = document.createElement("div");
  body.className = "post-body";
  if (script.lang) body.lang = script.lang;
  body.innerHTML = markdownToHtml(removeIndent(script.textContent));
  script.replaceWith(body);
}

// Markdown would mangle math ("_" and "*" mean slanted text to it), so the
// math is set aside first, the rest goes through marked, and then each
// formula is typeset by KaTeX and put back where it was.
function markdownToHtml(markdown) {
  const formulas = [];
  const withoutMath = setAsideMath(markdown, formulas);
  return putMathBack(marked.parse(withoutMath), formulas);
}

// Swaps every $$...$$ (own line) and $...$ (in a sentence) for a marker
// like MATH0END, MATH1END, ..., and remembers the formulas in order.
// "(?<!\\)" skips a dollar written as \$, which marked shows as a plain $.
function setAsideMath(markdown, formulas) {
  return markdown.replace(/(?<!\\)\$\$([\s\S]+?)\$\$|(?<!\\)\$([^$\n]+?)\$/g, function (match, display, inline) {
    const displayMode = display !== undefined;
    formulas.push({ tex: displayMode ? display : inline, displayMode: displayMode });
    return "MATH" + (formulas.length - 1) + "END";
  });
}

// Swaps each marker back for its typeset formula.
function putMathBack(html, formulas) {
  return html.replace(/MATH(\d+)END/g, function (match, i) {
    return katex.renderToString(formulas[i].tex, { displayMode: formulas[i].displayMode, throwOnError: false });
  });
}

// Removes the indent shared by every line, so the text can be indented
// inside writing.html. (Markdown would read 4 leading spaces as code.)
function removeIndent(text) {
  const lines = text.split("\n");
  const indents = lines.filter(function (line) { return line.trim() !== ""; })
    .map(function (line) { return line.match(/^ */)[0].length; });
  const shared = Math.min(...indents);
  return lines.map(function (line) { return line.slice(shared); }).join("\n").trim();
}

// Puts the comment box at the bottom of this post. giscus allows one box
// per page, so the box leaves the post it was in before. Each post's
// comments are filed under its id (the id="..." on its <details>), so
// changing a title keeps its comments.
function showComments(post) {
  if (!GISCUS.repoId || !GISCUS.categoryId) return;
  document.querySelectorAll(".giscus, .giscus-loader").forEach(function (old) { old.remove(); });

  const box = document.createElement("div");
  box.className = "giscus";              // giscus puts its comments into this div
  post.appendChild(box);
  post.appendChild(giscusLoader(post.id));
}

// The <script> that loads giscus, with its settings as data-... attributes.
function giscusLoader(term) {
  const script = document.createElement("script");
  script.className = "giscus-loader";
  script.src = "https://giscus.app/client.js";
  script.crossOrigin = "anonymous";
  script.async = true;
  const settings = {
    "repo": GISCUS.repo,
    "repo-id": GISCUS.repoId,
    "category": GISCUS.category,
    "category-id": GISCUS.categoryId,
    "mapping": "specific",               // file comments under our own name ...
    "term": term,                        // ... the post's id
    "strict": "1",
    "reactions-enabled": "1",
    "emit-metadata": "0",
    "input-position": "bottom",
    "theme": "light",
    "lang": currentLanguage(),           // giscus's own buttons in the language showing (from js/site.js)
  };
  for (const [name, value] of Object.entries(settings)) script.setAttribute("data-" + name, value);
  return script;
}
