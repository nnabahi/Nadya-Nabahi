/* =====================================================================
   uniform-discrete-tiling.js  —  the page of the "Uniform Discrete Tiling" sim
   ---------------------------------------------------------------------
   What it does, in plain words:
     - Builds the domain: a box or torus of cells, an Aztec diamond, or
       a custom one drawn in the graph tool (shown inside this page).
       The cells can also be triangles or hexagons, the triangle and
       hexagon tilings every sim shares (js/sim-tilings.js): a box, a
       torus, or for triangles a hexagon; then the tile is two
       neighboring cells. The domain code is shared with the other sims:
       the domains in js/sim-domains.js, and their options and the graph
       tool in js/sim-controls.js.
     - Reads the tiles (rectangles, each with a number lambda: its weight
       is e^lambda) and the options.
     - Hands everything to the chain (uniform-discrete-tiling-chain.js), which runs
       in a second thread (a "Web Worker"), and draws every packing it
       sends back, with the statistics.
     - With "A click: highlights its cluster" picked, a click on a cell
       highlights its cluster: the cells joined to it through tiles of
       its color (js/sim-highlight.js).
   Small helpers used by every sim page (byId, readWhole, ...) are in
   js/sim-page.js, and the charts (lineChart, ...) in js/sim-charts.js.

   The file is split into numbered sections:
     1. Settings you might want to change
     2. What the page remembers (the "state")
     3. Running the chain
     4. Colors
     5. Drawing the packing
     6. Moving and zooming the picture
     7. Statistics
     8. The domain
     9. The tiles
    10. Connecting the buttons on the page
   ===================================================================== */


/* =====================================================================
   1. SETTINGS YOU MIGHT WANT TO CHANGE
   ===================================================================== */

// The default domain (a 24 x 24 box: 24 x 24 squares, or 24 x 24 side
// lengths of triangles or hexagons), Aztec diamond order, side of the
// hexagon of triangles, mean radius, refill limit, seed, and the periods
// of "Color by: direction and position" (section 4).
const DEFAULTS = { width: 24, height: 24, order: 20, side: 12, radius: 1.5, limit: 10000, seed: "1", period: 3 };

// The tile presets: lists of [width, height]. The page starts with
// 1x1 and 2x2 squares, gaps off, rotations off and the disk hidden
// (nadya, 2026-12-28; the last three are the unticked boxes in the HTML).
const PRESETS = {
  onetwo:   [[1, 1], [2, 2]],
  squares:  [[2, 2], [3, 3]],
  dominoes: [[2, 1]],
};
const DEFAULT_PRESET = "onetwo";

const MAX_SIDE = 500;             // the biggest box or torus is 500 x 500 (squares or side lengths)
const MAX_ORDER = 100;            // the biggest Aztec diamond (20,200 cells)
const MAX_SIDE_HEXAGON = 60;      // the biggest hexagon of triangles (21,600 cells)
const MAX_LAMBDA_SLIDER = 5;      // the lambda sliders go from -5 to 5 (weights e^-5 = 0.0067 to e^5 = 148)
const MAX_LAMBDA = 100;           // the lambda boxes take any number from -100 to 100 (beyond, e^lambda overflows)
const MAX_TILE_SIDE = 20;         // tiles at most 20 x 20
const MAX_PERIOD = 20;            // the periods of "Color by: direction and position" go up to 20
const WORK_LIMIT = 200000;        // search steps per move before it is skipped (see the chain)
const MAX_PICTURE_HEIGHT = 600;   // in screen pixels
const DISK = "#d0312d";           // the outline of the last move's disk
// The vein height pictures (section 7): light lines on black, and in 3D
// a dark gray floor (placeholders); the 3D pictures' height, in screen pixels.
const RIDGE_LOOK = { background: "#111111", line: "#f2f2f2", ground: "#2b2b2b" };
const VEIN_3D_HEIGHT = 480;

// The speeds on the Speed slider, in moves per second. Infinity means
// "as fast as the computer can". The default is slow, so you can watch
// every move.
const SPEEDS = [1, 100, Infinity];   // the slider's starting min and max (boxes at its ends change them)
const DEFAULT_SPEED = 5;


/* =====================================================================
   2. WHAT THE PAGE REMEMBERS (the "state")
   ===================================================================== */

let lattice = "square";         // the cells: "square", "triangle" or "hexagon" (the Cells menu)
let domain = null;              // the domain (js/sim-domains.js); its kind is domains.kind (section 8)
let tiles = [];                 // the tiles: [{ w, h, lambda }, ...] (tile weight e^lambda, section 9)

let placements = null;          // the chain's list of tile positions (section 1 of the chain)
let latest = null;              // the latest packing, numbers and run so far from the chain
let subCount = null;            // the chain's last count of sub-rectangles (section 7)
let clusterCount = null;        // the chain's last count of the cluster sizes (section 7)
const highlight = newHighlight();   // the clicked cell, whose cluster is highlighted (js/sim-highlight.js)

// A small helper for this page: is "Average over time" ticked? (checked
// is in js/sim-page.js. Used below: defaultColor and hexToRGB are in
// js/sim-colors.js.)
function showingAverage() { return checked("show") === "average"; }


/* =====================================================================
   3. RUNNING THE CHAIN
   ---------------------------------------------------------------------
   The chain is the function tilePacking() in
   uniform-discrete-tiling-chain.js, with the helpers it uses from
   js/sim-domains.js (where the cells are, and countPieces with the
   search behind it), the trace (js/sim-worker.js) and the colors
   (section 7 of the chain file) copied in. runInWorker
   (js/sim-page.js) runs it in a second thread, a "Web Worker", so the
   page never freezes, and hands each report to the function below.
   ===================================================================== */
const sim = runInWorker(tilePacking, [wrap, cellAt, blockStart, middleAt, cornersAt, cornersOf, cellMiddle, cellMiddles,
                                      widestCell, blocksNear, tilingCell, pointInPolygon, countPieces, findRegions,
                                      spreadRegion, newTrace, keepSample, wrapNumber, colorScheme, cellColors], function (message) {
  if (message.placements) {    // a new run's first report
    placements = message.placements;
    showMessage(message.error);
  }
  if (message.subRectangles) subCount = message.subRectangles;   // (not every report has a new count)
  if (message.clusterSizes) clusterCount = message.clusterSizes;  // (nor a new count of the cluster sizes)
  latest = message;
  drawSoon();
});

// Start again, paused: a new starting packing, with the current domain,
// tiles, options and seed.
function restart() {
  latest = null;
  placements = null;
  subCount = null;
  clusterCount = null;
  showMessage("");
  sim.setup({
    domain: domain, tiles: weightedTiles(),
    rotations: byId("rotations").checked, gaps: byId("gaps").checked,
    meanRadius: Number(byId("set-radius").value), sizeLimit: readWhole("set-limit", 1, 1e9, DEFAULTS.limit),
    workLimit: WORK_LIMIT, seed: byId("seed").value, heat: showingAverage(),
    colorBy: byId("color-by").value, period: shownPeriod(),
  });
}

// The mean radius and the refill limit change how fast the chain mixes,
// not where it ends up, so they are sent without restarting.
function sendMoveSettings() {
  sim.send({
    type: "settings", meanRadius: Number(byId("set-radius").value),
    sizeLimit: readWhole("set-limit", 1, 1e9, DEFAULTS.limit),
  });
}

// A new "Color by" choice or new periods (section 4): the chain's heat
// map, for "Average over time", counts in the new colors from now on.
function sendColors() {
  sim.send({ type: "colors", by: byId("color-by").value, period: shownPeriod() });
}

// New weights while it runs: the chain carries on with them, like a
// Desmos slider.
function sendWeights() {
  sim.send({ type: "weights", weights: weightedTiles().map(function (t) { return t.weight; }) });
}


// Play / Pause, Step, Restart and the Speed slider (connectPlay,
// js/sim-page.js). player.playing is true while the sim plays.
const player = connectPlay(sim, SPEEDS, DEFAULT_SPEED, "move", "moves", restart);


/* =====================================================================
   4. COLORS
   ---------------------------------------------------------------------
   The "Color by" menu says how each tile is colored (colorScheme and
   cellColors, in section 7 of uniform-discrete-tiling-chain.js, which
   also says what the CLUSTERS are). For "direction and position", two
   more sliders pick the periods across and up. The colors are the old
   site's (defaultColor in js/sim-colors.js); empty cells are NO_COLOR.
   ===================================================================== */

// The periods picked for "direction and position": { x, y }.
function shownPeriod() {
  return { x: readWhole("set-period-x", 1, MAX_PERIOD, DEFAULTS.period),
           y: readWhole("set-period-y", 1, MAX_PERIOD, DEFAULTS.period) };
}

// The colors of the "Color by" choice picked.
function shownScheme() { return colorScheme(byId("color-by").value, placements, tiles.length, shownPeriod()); }

// Pick a "Color by" choice. showColorChoices: the period sliders show
// only for "direction and position", and that choice only on square
// cells.
function setColorBy(by) {
  byId("color-by").value = by;
  showColorChoices();
}
function showColorChoices() {
  const choice = byId("period-choice");
  choice.hidden = choice.disabled = lattice !== "square";
  byId("period-rows").hidden = byId("color-by").value !== "period";
}

// Each color of a scheme as [red, green, blue], and last the empty
// cells' color.
function schemeRGB(scheme) {
  const colors = defaultColors(scheme.count);
  colors.push(NO_COLOR);   // (js/sim-colors.js)
  return colors.map(hexToRGB);
}

// The color [red, green, blue] of a cell covered by placement p (-1:
// empty), "rgb" being schemeRGB(scheme).
function tileRGB(p, scheme, rgb) { return rgb[p < 0 ? scheme.count : scheme.of(p)]; }


/* =====================================================================
   5. DRAWING THE PACKING
   ---------------------------------------------------------------------
   As in the other sims, the picture goes in a box in the middle of the
   canvas, and can be moved and zoomed (js/sim-view.js): drag it, use
   the mouse wheel or a pinch, or the + / − / Reset buttons. On a torus
   it wraps around, and zoomed out it shows several times.

   The squares are painted by paintCells (js/sim-view.js), as in the
   other sims, each in its tile's color. When cells are big
   enough on screen (zoomed in, or a small domain), a dark line goes
   along every side where two different tiles meet (an empty cell counts
   as different), or where the domain ends. 1x1 tiles of one color side
   by side are melded into one piece, with no lines inside it
   (drawnTiles, below). Then the last move's disk is drawn on top.

   "Average over time" colors each cell by mixing the colors, each
   weighted by the share of the time the cell spent in that color (the
   chain's heat map), with no lines. The chain keeps that time in the
   colors picked, so a new "Color by" choice or new periods start the
   average again; and with too many colors on a big domain it keeps
   none, and the picture is the packing now.

   A highlighted cluster (section 6) stands out in "The packing now":
   every tile outside it fades (js/sim-highlight.js).
   ===================================================================== */
const simCanvas = byId("sim-canvas");

// Draw at the browser's next screen refresh (at most once per refresh,
// however many messages arrive in between).
const drawSoon = oncePerFrame(function () { drawPacking(); showStats(); });

// Where the picture goes, and how far it is moved and zoomed. Cells at
// least SMALLEST_BORDERED_CELL pixels big get a whole number of pixels,
// so the lines sit exactly on the cell edges.
const view = makeView(simCanvas, drawSoon, 0, SMALLEST_BORDERED_CELL);

function drawPacking() {
  if (!domain || !latest || !placements || simCanvas.hidden) return;
  const d = domain, owner = latest.owner;
  const scheme = shownScheme(), rgb = schemeRGB(scheme), classes = rgb.length;   // (the heat map's classes: the colors, and empty)
  const shownColors = cellColors(owner, scheme);   // each cell's color number as shown
  // The heat map in these colors (right after they change, the chain's
  // next report brings it).
  const average = showingAverage() && latest.heat && latest.heatFor === scheme.key;
  byId("average-info").hidden = !(showingAverage() && latest.heatTooBig);
  findHighlight(highlight, d, shownColors);
  showHighlightInfo();

  // 1. Size the canvas and place the picture's box (js/sim-view.js).
  const pen = fitPicture(view, d, MAX_PICTURE_HEIGHT);
  const outside = hexToRGB(OUTSIDE_CELLS);

  // The mix of the colors for "Average over time".
  const averageRGB = function (v) {
    const mix = [0, 0, 0];
    for (let c = 0; c < classes; c++) {
      const share = latest.heat[v * classes + c];
      for (let k = 0; k < 3; k++) mix[k] += share * rgb[c][k];
    }
    return mix;
  };

  if (d.lattice) {
    // 2-3. Triangles or hexagons: each cell drawn as its shape
    //    (paintLattice, js/sim-view.js), with the lines around the tiles.
    const css = function (color) { return "rgb(" + color.map(Math.round).join(",") + ")"; };
    if (average) paintLattice(view, pen, d, function (v) { return css(averageRGB(v)); });
    else {
      paintLattice(view, pen, d, highlightCSS(highlight, function (v) { return css(tileRGB(owner[v], scheme, rgb)); }),
                   cellSize(view) >= SMALLEST_BORDERED_CELL ? function (v) { return owner[v]; } : null,
                   CELL_LINES);
    }
  } else if (average) {
    // 2. "Average over time": each cell is its own group (paintCells,
    //    js/sim-view.js), painted in the mix of the colors.
    paintCells(view, pen, d, function (v) { return v; }, averageRGB, outside);
  } else {
    // 2. Each square's group is the tile it is drawn as (drawnTiles,
    //    below: the tile on it, -1 for an empty cell, or for a melded 1x1
    //    tile one tile of its piece), painted in the tile's color
    //    (faded, outside a highlighted cluster: a tile, or a piece, is all
    //    in it or all out). "tileOn" is that tile on each square that
    //    shows, and -2 outside the domain. (With no lines, when the cells
    //    are small on screen, melding changes nothing, so it is skipped.)
    const lines = view.cell >= SMALLEST_BORDERED_CELL;
    const tilesInAll = placements.anchor.length, drawn = lines ? drawnTiles(d, owner, shownColors) : owner;
    const tileOn = paintCells(view, pen, d, highlightGroups(highlight, function (v) { return drawn[v]; }, tilesInAll),
      highlightRGB(function (tile) { return tileRGB(tile, scheme, rgb); }, tilesInAll), outside);

    // 3. The lines around the tiles: between two squares drawn as
    //    different tiles (so two empty cells side by side get no line,
    //    nor do two 1x1 tiles of one piece, and the domain's edge always
    //    gets one).
    if (lines) drawBorders(view, pen, tileOn, CELL_LINES);
  }

  // 4. The disk. Its center is (i, k) from the top left of the picture's
  //    box (pictureBox, js/sim-domains.js: for squares, cell (x, y) has
  //    its middle (x - xmin + 1/2) from the left and (ymax - y + 1/2)
  //    from the top). On a torus it is drawn again one torus over, in
  //    every direction, as far as the picture shows.
  if (byId("show-disk").checked && !average && latest.stats.lastDisk) {
    const disk = latest.stats.lastDisk, box = pictureBox(d);
    const i = disk.x - box.left, k = box.top - disk.y;
    let W = 0, H = 0;
    if (d.wrap) {
      W = d.lattice ? box.right - box.left : d.wrap.xmax - d.wrap.xmin + 1;
      H = d.lattice ? box.top - box.bottom : d.wrap.ymax - d.wrap.ymin + 1;
    }
    const firstI = -view.scroll.x - 1, lastI = view.width / view.cell - view.scroll.x + 1;
    const firstK = -view.scroll.y - 1, lastK = view.height / view.cell - view.scroll.y + 1;
    const shiftsX = [0], shiftsY = [0];
    if (W) {
      for (let a = Math.floor((firstI - i - disk.r) / W); a <= Math.ceil((lastI - i + disk.r) / W); a++) if (a !== 0) shiftsX.push(a * W);
      for (let b = Math.floor((firstK - k - disk.r) / H); b <= Math.ceil((lastK - k + disk.r) / H); b++) if (b !== 0) shiftsY.push(b * H);
    }
    pen.strokeStyle = DISK;
    pen.lineWidth = 2;
    for (const sx of shiftsX) {
      for (const sy of shiftsY) {
        pen.beginPath();
        pen.arc(view.left + (i + sx + view.scroll.x) * view.cell, (k + sy + view.scroll.y) * view.cell,
                Math.max(disk.r * view.cell, 1), 0, 2 * Math.PI);
        pen.stroke();
      }
    }
  }
  pen.restore();
}

// MELDED 1x1 TILES (nadya, 2026-12-28; square cells only). 1x1 tiles
// side by side (sharing a side: 4 neighbors) and of the same color are
// drawn as one piece, with no lines inside it. Returns, for each cell,
// the tile it is drawn as: for a cell under a 1x1 tile, the same tile
// for its whole piece (the tile of the piece's first cell), so the
// lines (drawBorders, js/sim-view.js) see no change of tile inside the
// piece; for every other cell, the tile on it (owner[v], -1 for a gap).
// "colors" is each cell's color number as shown (cellColors, in the
// chain file). The pieces are found like clusters (spreadRegion,
// js/sim-domains.js), with every cell not under a 1x1 tile left out.
function drawnTiles(d, owner, colors) {
  const drawn = Int32Array.from(owner);
  const single = placements.orientW.map(function (w, o) { return w * placements.orientH[o] === 1; });
  if (!single.includes(true)) return drawn;     // no 1x1 tiles: nothing to meld
  const meldColors = new Int32Array(d.n);       // the color of each cell under a 1x1 tile, -1 for the rest
  for (let v = 0; v < d.n; v++) meldColors[v] = owner[v] >= 0 && single[placements.orient[owner[v]]] ? colors[v] : -1;
  const seen = new Uint8Array(d.n);
  for (let v = 0; v < d.n; v++) {
    if (meldColors[v] === -1 || seen[v]) continue;
    for (const c of spreadRegion(d, meldColors, v, seen)) drawn[c] = owner[v];
  }
  return drawn;
}

window.addEventListener("resize", drawSoon);


/* =====================================================================
   6. MOVING AND ZOOMING THE PICTURE
   ---------------------------------------------------------------------
   The code is shared with the other sims (connectPicture,
   js/sim-view.js): drag to move, mouse wheel or
   pinch to zoom, and the + / − / Reset buttons.

   A click (a press that hardly moves) does what is picked under the
   picture:
     - it makes one move of the chain with its disk centered on the
       clicked cell: the tiles there are deleted and the region is
       refilled at random, as if the chain had dropped its disk on that
       spot.
     - or it highlights the clicked cell's cluster (js/sim-highlight.js),
       which follows that cell as the chain runs. Clicking the cluster
       again, or outside the cells, shows everything again.
   ===================================================================== */
connectPicture(view, { onClick: clickCell });

function clickCell(event) {
  if (!domain) return;
  const v = cellUnder(view, domain, pointerSpot(view, event));
  if (checked("click") === "highlight") {
    if (latest && placements) clickHighlight(highlight, v, cellColors(latest.owner, shownScheme()));
    drawSoon();
    return;
  }
  if (v < 0) return;
  const middle = cellMiddle(domain, v);   // (js/sim-domains.js)
  sim.send({ type: "click", x: middle[0], y: middle[1] });
}


/* =====================================================================
   7. STATISTICS
   ---------------------------------------------------------------------
   The chain counts the tiles and the cells they cover (a tile and its
   turned copy together), and the empty cells. It also keeps the run so
   far for the charts (section 6 of the chain file): over the moves, the
   share of the cells covered by each tile and the share left empty, and
   the clusters of every "Color by" choice, so the clusters chart shows
   the whole run whichever is picked (but those of "direction and
   position" only while it is picked, since it was picked or its periods
   last changed). It counts the clusters of each
   tile type in the packing now, and keeps the size of the origin's
   cluster of each tile type in the run so far. On square cells it also
   counts the sub-rectangles of the packing now, and with gaps off its
   veins.
   ===================================================================== */

// The line under the picture about the highlight: shown while a cluster
// is highlighted, or while a click highlights.
function showHighlightInfo() {
  byId("highlight-info").textContent = highlightTextIf(highlight, checked("click") === "highlight", "cluster", function (k) {
    return byId("color-by").value === "tile" ? plainTileName(k) + " tiles" : "color " + (k + 1);
  });
}

// A tile's name in the table: "2 × 3", or on triangles and hexagons
// the pair of cells.
function tileName(t) {
  if (lattice === "triangle") return "rhombus";
  if (lattice === "hexagon") return "pair of hexagons";
  return t.w + " &times; " + t.h;
}

function showStats() {
  if (!domain || !latest || !placements) return;
  const s = latest.stats;
  const tried = Math.max(s.moves, 1), used = Math.max(s.moves - s.skipped, 1);
  byId("stat-cells").textContent = domain.n.toLocaleString();
  byId("stat-moves").textContent = s.moves.toLocaleString();
  byId("stat-changed").textContent = s.changed.toLocaleString() + " (" + (100 * s.changed / tried).toFixed(1) + "%)";
  byId("stat-skipped").textContent = s.skipped.toLocaleString();
  byId("stat-region").textContent = s.moves ? (s.regionTotal / tried).toFixed(1) : "";
  byId("stat-choices").textContent = s.moves ? (s.choicesTotal / used).toFixed(2) : "";

  // One row per tile, and one for the gaps (colorRow, js/sim-page.js).
  const c = s.cover, names = defaultColors(tiles.length);
  const cellsAndShare = function (cells) { return cells.toLocaleString() + " (" + (100 * cells / domain.n).toFixed(1) + "%)"; };
  let rows = "";
  tiles.forEach(function (t, k) {
    rows += colorRow(names[k], tileName(t), [c.count[k].toLocaleString(), cellsAndShare(c.cells[k])]);
  });
  rows += colorRow(NO_COLOR, "gaps", ["", cellsAndShare(c.empty)]);
  byId("tile-stats").innerHTML = rows;
  drawCoverChart();
  drawClustersChart();
  drawClusterSizeCharts();
  drawVeinCharts();
  drawVeinPictures();
  drawSubChart();
}

// The number of clusters of each color (in the "Color by" choice picked)
// over the moves, and a gray line for all of them (js/sim-charts.js).
// For "direction and position", the clusters since it was picked or its
// periods last changed (right after that, the chain's next report brings
// them).
function drawClustersChart() {
  const by = byId("color-by").value, scheme = shownScheme(), clusters = latest.traceClusters[by];
  if (by === "period" && latest.periodFor !== scheme.key) return;
  const times = by === "period" ? latest.periodTimes : latest.traceTimes;
  const now = clusters.slice(clusters.length - scheme.count);   // the last sample
  byId("stat-clusters").textContent = now.reduce(function (a, b) { return a + b; }, 0).toLocaleString();
  regionsChart(byId("clusters-chart"), times, clusters, scheme.count,
               function (k) { return defaultColor(k, scheme.count); }, "moves");
}

// The veins of the packing now, counted by veins in the chain file. The
// chain sends them only for square cells with gaps off (with gaps on it
// isn't settled what a vein next to a gap should be), so the charts are
// hidden whenever a report comes without them. Two bar charts, one for
// horizontal veins and one for vertical ones: the length k across, how
// many veins of that length up. Both fit the packing now: they go up to
// its longest vein, in either direction, so the two can be compared.
// With "log-log scales" ticked (the default), both scales are
// logarithmic, so a power law shows as bars falling along a straight line.
function drawVeinCharts() {
  const s = latest.veins;
  byId("vein-box-horizontal").hidden = byId("vein-box-vertical").hidden = !s;
  if (!s) return;
  const longest = Math.max(1, s.horizontal.length - 1, s.vertical.length - 1);
  const logLog = byId("vein-log").checked;
  veinChart(byId("vein-chart-horizontal"), byId("vein-info-horizontal"), s.horizontal, "horizontal", longest, logLog);
  veinChart(byId("vein-chart-vertical"), byId("vein-info-vertical"), s.vertical, "vertical", longest, logLog);
}

// One vein chart (sizeBars, below), and the line under it ("info")
// saying how many veins there are and how long the longest is. "word" is
// "horizontal" or "vertical"; the length axis goes up to "longest".
function veinChart(canvas, info, counts, word, longest, logLog) {
  sizeBars(canvas, counts, longest, logLog, "length k", "veins");
  const total = counts.reduce(function (a, b) { return a + b; }, 0);
  info.textContent = (total === 0 ? "No " + word + " veins right now. " :
    total.toLocaleString() + " " + word + " vein" + (total === 1 ? "" : "s") + ", the longest " + (counts.length - 1) + " long. ") +
    "A vein: sides of cells in an unbroken " + word + " line, each side between two different tiles " +
    "(never along the domain's edge), as long as it can go.";
}

// THE VEIN HEIGHTS (nadya, 2026-12-28), in their own box at the bottom
// of the page: only on a box or a torus of squares, with gaps off (the
// chain sends the veins then). Fix the horizontal line at height
// y - 1/2, between rows y - 1 and y, and read its sides from left to
// right, t = 1, 2, ...: a side is OPEN if it is a side of a tile, and
// CLOSED if one tile covers both its cells. H(y, t) is the size so far
// of the vein the reading is in: H(y, 0) = 0, and at side t it grows by
// 1 if the side is open, or drops to 0 if it is closed. V(x, t) is the
// same along the vertical line at x - 1/2, read from the bottom up.
// Each line is drawn as one ridge, climbing and falling in straight
// lines between its values (ridgelines, js/sim-charts.js): H's lines
// from the bottom one (in front) up, V's from the leftmost one (in
// front), each read bottom to top as left to right. So V's picture is
// H's picture of the packing flipped over its diagonal. A peak's height
// is the length of its vein. With "View: 3D" (nadya, 2026-12-28), each
// picture is 3D instead, which can be turned, zoomed and slid (see
// veinViews, below).
function drawVeinPictures() {
  const s = latest.veins, kind = domains.kind;
  byId("vein-pictures").hidden = !(s && lattice === "square" && (kind === "box" || kind === "torus"));
  if (byId("vein-pictures").hidden) return;
  veinPicture("horizontal", s.horizontalLines, "H");
  veinPicture("vertical", s.verticalLines, "V");
}

// One vein height picture, flat or 3D, from the lines of sides "sides"
// (veinLines, in the chain file), and the line under it. "word" is
// "horizontal" or "vertical", "letter" "H" or "V". In full screen
// (js/sim-page.js) the flat picture is as tall as the popup.
function veinPicture(word, sides, letter) {
  const rows = veinHeights(sides), canvas = byId("vein-ridges-" + word), info = byId("vein-ridges-" + word + "-info");
  if (showing3DVeins()) drawVeinRidges3D(veinViews[word], sides, rows, word === "horizontal");
  else ridgelines(canvas, rows, { background: RIDGE_LOOK.background, line: RIDGE_LOOK.line, shade: shadingVeins() },
                  poppedPicture === canvas.parentElement ? canvas.parentElement.clientHeight : 0);
  let highest = 0;
  for (const row of rows) for (const h of row) highest = Math.max(highest, h);
  info.textContent = sides.lines.toLocaleString() + " " + word + " lines of " + sides.along.toLocaleString() +
    " sides each. The highest peak: " + letter + " = " + highest.toLocaleString() + ", the longest " + word + " vein.";
}

// The heights along each line of "sides" (veinLines, in the chain file):
// for line i, [H(0), H(1), ..., H(along)], with H(t) = H(t - 1) + 1 if
// side t is open and 0 if it is closed. H(0) = 0, except on a torus,
// where the line goes round ("loops") and the vein the reading starts in
// may have begun before it: there H(0) is the number of open sides in a
// row just before side 1 (read round from the line's end), so that
// vein's size is counted whole, and the reading ends at the height it
// started at. A line that is open all the way round is one vein with no
// start: it climbs from 0.
function veinHeights(sides) {
  const rows = [], along = sides.along;
  for (let i = 0; i < sides.lines; i++) {
    const open = sides.open.subarray(i * along, (i + 1) * along);
    let before = 0;
    if (sides.loops && open.includes(0)) while (open[along - 1 - before]) before++;
    const row = [before];
    for (let t = 1; t <= along; t++) row.push(open[t - 1] ? row[t - 1] + 1 : 0);
    rows.push(row);
  }
  return rows;
}

// THE VEIN HEIGHTS IN 3D (nadya, 2026-12-28): a 3D view after each flat
// picture (make3D, js/sim-page.js, which loads the 3D code js/sim-3d.js
// and the library three.js the first time 3D is picked), shown instead
// of it while "View: 3D" is picked. Drag to turn it, the mouse wheel or
// a pinch to zoom, right-drag or two fingers to slide. Each ridge stands
// over its own line of the packing, a height of 1 drawn one cell tall
// (times the Heights slider), with a dark curtain under it when shaded (drawRidges,
// js/sim-3d.js). H's view starts from below the packing (the south), so
// the bottom line is in front, as in the flat picture; V's from its left
// side (the west), the leftmost line in front.
let veinStretch = 1;   // the Heights slider: 2 = twice as tall
const veinViews = { horizontal: veinView("vein-ridges-horizontal", [0, 1]), vertical: veinView("vein-ridges-vertical", [1, 0]) };

// The 3D view after the canvas "id", looking toward "toward" ([x, y] on
// the floor) at the start and after "Reset view".
function veinView(id, toward) {
  const three = make3D(byId(id), VEIN_3D_HEIGHT, {
    ready: function () { lookToward(); drawSoon(); },
    failed: function () { byId("vein-view-flat").checked = true; showVeinView(); },
    reset: lookToward,
  });
  function lookToward() { three.code.resetCamera(three.view, toward); }
  return three;
}

// Is "View: 3D" picked under the vein heights? Is "Shade under the
// lines" ticked (nadya, 2026-12-28; off at the start: they are lines)?
function showing3DVeins() { return checked("vein-view") === "3d"; }
function shadingVeins() { return byId("vein-shade").checked; }

// Show the flat vein pictures, or the 3D ones and their options.
function showVeinView() {
  const on = showing3DVeins();
  for (const word of ["horizontal", "vertical"]) {
    byId("vein-ridges-" + word).hidden = on;
    veinViews[word].show(on);
  }
  byId("vein-3d-options").hidden = !on;
  drawSoon();
}

// One vein picture in 3D ("three", from veinView), from the lines of
// sides "sides" and their heights "rows" (veinHeights); "across": are
// they horizontal lines? Line i of horizontal lines is at height
// y + i + 1/2 (between rows y + i and y + i + 1, with [x, y] =
// sides.start), and its side t (from 1) ends at x + t - 1/2, so the
// ridge runs from x - 1/2 to x + along - 1/2. Vertical lines are the
// same with x and y swapped.
function drawVeinRidges3D(three, sides, rows, across) {
  if (!three.view) return;   // (still loading)
  const [x, y] = sides.start, along = sides.along;
  const lines = rows.map(function (heights, i) {
    return across ? { from: [x - 0.5, y + i + 0.5], to: [x + along - 0.5, y + i + 0.5], heights: heights }
                  : { from: [x + i + 0.5, y - 0.5], to: [x + i + 0.5, y + along - 0.5], heights: heights };
  });
  three.code.drawRidges(three.view, {
    lines: lines, floor: { xmin: domain.xmin, xmax: domain.xmax, ymin: domain.ymin, ymax: domain.ymax },
    color: hexToRGB(RIDGE_LOOK.line), curtain: shadingVeins() ? hexToRGB(RIDGE_LOOK.background) : null,
    ground: hexToRGB(RIDGE_LOOK.ground),
    background: hexToRGB(RIDGE_LOOK.background), stretch: veinStretch,
  });
}

// How many things there are of each size, as bars: counts[k] is how many
// have size k, for k = 1, 2, ... (counts[0] is left out), one bar per
// size (wholeBars, js/sim-charts.js), the size across up to "longest".
// "xWord" and "yWord" say what the size is and what is counted. With
// "logLog", the size goes across on a log scale (bar k still from
// k - 1/2 to k + 1/2, so small sizes get wide bars and big ones thin
// bars packed close together) and the count up on a log scale too, as
// log(count + 1), so a count of 0 sits at the bottom: the same scales as
// the log-log cluster size charts (stackedSizeBars, js/sim-charts.js).
// The vein charts and the cluster charts all use it.
function sizeBars(canvas, counts, longest, logLog, xWord, yWord) {
  let tallest = 1;
  for (let k = 1; k < counts.length; k++) tallest = Math.max(tallest, counts[k]);
  barChart(canvas, wholeBars(counts).slice(1),
           { from: 0.5, to: longest + 0.5, scale: logLog ? "log" : "linear", whole: true, word: xWord },
           { from: 0, to: tallest, scale: logLog ? "log+1" : "linear", round: !logLog, whole: true,
             word: logLog ? yWord + " (log-log)" : yWord });
}

// The clusters of one tile type, the one picked in the "Tile type" menu
// (both turns of a tile are one type). A cluster is a connected piece of
// the cells covered by tiles of that type (the clusters of "Color by:
// tile"), and its size is its number of tiles. Two charts:
//   - how many clusters there are of each size in the packing now
//     (clusterSizes in the chain file, counted again only now and then
//     on a big domain: the page keeps the last count, which also says
//     the size of the origin's cluster then);
//   - how often the origin's cluster had each size over the run so far,
//     from the run's samples (originSizes in the chain file; the samples
//     are spread evenly over the run, as for the charts over time). The
//     origin is the middle cell. Size 0 (the origin is not covered by a
//     tile of that type) can't go on a log scale, so its share is
//     written under the chart instead.
function drawClusterSizeCharts() {
  showClusterTileChoices();
  const t = Number(byId("cluster-tile").value), logLog = byId("cluster-log").checked;
  const name = plainTileName(t);
  if (clusterCount && clusterCount.counts[t]) {
    const counts = clusterCount.counts[t];
    sizeBars(byId("cluster-size-chart"), counts, Math.max(1, counts.length - 1), logLog, "size k (tiles)", "clusters");
    const total = counts.reduce(function (a, b) { return a + b; }, 0);
    byId("cluster-size-info").textContent = (total === 0 ? "No " + name + " clusters right now. " :
      total.toLocaleString() + " cluster" + (total === 1 ? "" : "s") + " of " + name + " tiles, the biggest of " +
      (counts.length - 1).toLocaleString() + " tiles. ") +
      "A cluster: tiles of one type joined through shared sides.";
  }

  // The origin's cluster: its size in each sample of the run, for type t
  // (the samples hold one size per tile type, one after another).
  const perSample = tiles.length, samples = latest.traceOrigin;
  let biggest = 0;
  for (let k = t; k < samples.length; k += perSample) biggest = Math.max(biggest, samples[k]);
  const counts = new Array(biggest + 1).fill(0);
  for (let k = t; k < samples.length; k += perSample) counts[samples[k]]++;
  const sampleCount = samples.length / perSample;
  sizeBars(byId("origin-chart"), counts, Math.max(1, biggest), logLog, "size k (tiles)", "samples");
  const now = clusterCount ? clusterCount.origin[t] : 0;
  byId("origin-info").textContent = "The origin is the middle cell. " +
    (now === 0 ? "Now it isn't covered by a " + name + " tile (size 0). "
               : "Now it is in a cluster of " + now.toLocaleString() + " " + name + " tiles. ") +
    "Over the run's " + sampleCount.toLocaleString() + " samples, its size was 0 in " +
    (100 * counts[0] / Math.max(1, sampleCount)).toFixed(1) + "% of them (not on the chart).";
}

// The "Tile type" menu: one choice per tile, named like "2 × 3", made
// again only when the tiles have changed (the choice picked is kept if
// that tile is still there).
function showClusterTileChoices() {
  const menu = byId("cluster-tile");
  const names = tiles.map(function (tile, k) { return plainTileName(k); });
  const now = Array.from(menu.options, function (option) { return option.textContent; });
  if (names.join("|") === now.join("|")) return;
  const picked = Math.min(Number(menu.value) || 0, names.length - 1);
  menu.innerHTML = names.map(function (name, k) { return '<option value="' + k + '">' + name + "</option>"; }).join("");
  menu.value = String(picked);
}

// Tile k's name as plain text (tileName, above, writes "&times;" for
// the page's HTML). When two tiles have the same name (two types of one
// size), each gets its number in the list too: "2 × 2 (tile 3)".
function plainTileName(k) {
  const plain = function (j) { return tileName(tiles[j]).replace("&times;", "×"); };
  const twins = tiles.filter(function (t, j) { return plain(j) === plain(k); }).length;
  return twins > 1 ? plain(k) + " (tile " + (k + 1) + ")" : plain(k);
}

// The sub-rectangles of the packing now (square cells only), counted by
// subRectangles in the chain file: an m x n block tiled exactly by two
// or more tiles, other than the whole box. A heat map with the width m across and the height n
// up, each square colored by how many there are on a log scale
// (heatColor, js/sim-colors.js: dark blue for 1, red for the most), and
// blank where there are none. It fits the last count: it shows the
// sizes up to the widest and the tallest block in it.
function drawSubChart() {
  byId("sub-box").hidden = lattice !== "square";
  if (lattice !== "square" || !subCount) return;
  const canvas = byId("sub-chart"), info = byId("sub-info");
  if (subCount.tooMany) {
    chartPen(canvas);   // (a blank chart)
    info.textContent = "Too many blocks to count in this packing. That happens when it is mostly 1×1 squares, " +
                       "or when its tiles line up in long straight veins, like the starting packing's strips: " +
                       "then a big box holds millions of blocks or more, until the chain breaks the veins up.";
    return;
  }
  const counts = subCount.counts, width = subCount.width;
  let most = 0, columns = 1, rows = 1;   // the most blocks of one size, and the chart's size
  for (let k = 0; k < counts.length; k++) {
    if (counts[k] === 0) continue;
    most = Math.max(most, counts[k]);
    columns = Math.max(columns, k % width + 1);
    rows = Math.max(rows, Math.floor(k / width) + 1);
  }
  heatChart(canvas, columns, rows, function (m, n) {   // (m, n counted from 0 here)
    const count = m < width && n < subCount.height ? counts[n * width + m] : 0;
    return count === 0 ? null : heatColor(most > 1 ? Math.log(count) / Math.log(most) : 1);
  }, { from: 0.5, to: columns + 0.5, whole: true, word: "width m" },
     { from: 0.5, to: rows + 0.5, whole: true, word: "height n" });
  info.textContent = most === 0
    ? "No block (other than the whole box) is tiled exactly by two or more tiles right now."
    : "Color: how many m×n blocks (not the whole box) are tiled exactly by two or more tiles (no gaps, no tile sticking out), " +
      "on a log scale from dark blue (1) to red (" + most.toLocaleString() + ", the most). Blank: none.";
}

// One line per tile (in its color) and a gray one for gaps: the share of
// the cells, from 0 to 1, against the number of moves.
function drawCoverChart() {
  const lineColors = defaultColors(tiles.length).concat([CHART_TEXT]);
  plotOverTime(byId("cover-chart"), latest.traceTimes, colorLines(latest.traceShares, latest.traceTimes.length,
               lineColors.length, function (k) { return lineColors[k]; }), "moves", 1);
}


/* =====================================================================
   8. THE DOMAIN
   ---------------------------------------------------------------------
   Box / Torus / Aztec diamond / Hexagon / Custom, and their options
   (connectDomains, js/sim-controls.js). Custom swaps the picture for
   the graph tool, where any region will do (it may be in several
   pieces). The Aztec diamond and Custom are on squares only, the
   Hexagon on triangles only.
   ===================================================================== */
const domains = connectDomains({
  view: view, player: player,
  box: boxOfCells,
  custom: {
    help: "Paint the cells to pack (any color counts). Then press Done.",
    check: function (drawing) {
      const cells = drawing.graph.vertices.length;
      return cells === 0 ? ["Paint the region first.", ""] : ["", cells + " cells."];
    },
  },
  kinds: { aztec: function () { useAztec(true); }, hexagon: function () { useHexagon(true); } },
  use: function (d) {
    domain = d;
    clearHighlight(highlight);
    restart();
  },
  show: function () {
    const kind = domains.kind;
    byId("aztec-choice").hidden = byId("custom-choice").hidden = lattice !== "square";
    byId("hexagon-choice").hidden = lattice !== "triangle";
    if (kind === "aztec" || kind === "hexagon") byId("size-row").hidden = true;
    byId("order-row").hidden = kind !== "aztec";
    byId("side-row").hidden = kind !== "hexagon";
  },
});

// The tilings of the Cells menu's triangles and hexagons: the second
// and third of TILINGS (js/sim-tilings.js), each built the first time
// it is needed (tilingBlock), and kept.
const CELL_CODES = { triangle: TILINGS[1].code, hexagon: TILINGS[2].code };
const cellTilings = {};
function cellTiling() {
  if (!cellTilings[lattice]) cellTilings[lattice] = tilingBlock(CELL_CODES[lattice], false);
  return cellTilings[lattice];
}

// The box or torus the options say, of the cells in use: squares
// (boxFromOptions, js/sim-controls.js, with 4 neighbors), or triangles
// or hexagons (tilingBoxFromOptions, the same file), its size in side
// lengths. A torus of triangles or hexagons is a whole number of the
// tiling's repeating blocks, so the pattern carries on across its veins.
function boxOfCells() {
  if (lattice === "square") return boxFromOptions(1, MAX_SIDE, DEFAULTS);
  return tilingBoxFromOptions(cellTiling(), 1, MAX_SIDE, DEFAULTS);
}

// The hexagon of triangles (tilingHexagon, js/sim-domains.js): the
// lozenge tilings of the arctic circle pictures. Choosing it switches to
// no gaps, colored by direction; both can be changed afterwards.
function useHexagon(switchOptions) {
  const side = readWhole("set-side", 1, MAX_SIDE_HEXAGON, DEFAULTS.side);
  if (switchOptions) {
    byId("gaps").checked = false;
    showGapsInfo();
    setColorBy("direction");
  }
  domains.use("hexagon", tilingHexagon(cellTiling(), side));
}

// The Aztec diamond (aztecDiamond is in js/sim-domains.js). Choosing it
// switches to dominoes, both ways round (rotations on), with no gaps,
// the tiling of the arctic circle theorem, colored by direction and
// checkerboard (the 4 colors of the arctic circle pictures); all can be
// changed afterwards.
function useAztec(switchTiles) {
  const order = readWhole("set-order", 1, MAX_ORDER, DEFAULTS.order);
  if (switchTiles) {
    usePreset("dominoes");
    byId("rotations").checked = true;
    byId("gaps").checked = false;
    showGapsInfo();
    setColorBy("checker");
  }
  domains.use("aztec", aztecDiamond(order));
}

// The Cells menu: squares, triangles or hexagons. Squares go back to the
// tile preset and a box; triangles start on the hexagon; hexagons on a
// box. On triangles and hexagons the only tile is a pair of cells.
function useLattice() {
  lattice = byId("set-lattice").value;
  byId("square-tiles").hidden = lattice !== "square";
  byId("pair-tiles").hidden = lattice === "square";
  showColorChoices();
  if (lattice === "square") { usePreset(DEFAULT_PRESET); domains.useBox(); return; }
  tiles = [{ w: 2, h: 1, lambda: 0 }];
  if (lattice === "triangle") useHexagon(true);
  else { setColorBy("direction"); domains.useBox(); }
}


/* =====================================================================
   9. THE TILES
   ---------------------------------------------------------------------
   One row per tile: its width and height, a button to remove it, and
   under them its number lambda, as a number box and a slider. Changing
   a size restarts the chain (a new starting packing). Moving a lambda
   lets the chain carry on with the new weight, like a Desmos slider.

   LAMBDA (nadya, 2026-12-19). The chain weighs a packing with k_t tiles
   of type t by the product of e^(lambda_t * k_t) over the types: tile
   type t has weight e^lambda_t (weightedTiles, below, hands the chain
   those weights). So lambda = 0 is weight 1 (all 0 is the uniform
   distribution), lambda = 1 is weight e = 2.72 and lambda = -1 is weight
   1/e = 0.37. To leave a tile out (lambda = -infinity), remove it.
   ===================================================================== */

// The tiles as the chain takes them: { w, h, weight } with weight
// e^lambda.
function weightedTiles() {
  return tiles.map(function (t) { return { w: t.w, h: t.h, weight: Math.exp(t.lambda) }; });
}

function showTileRows() {
  const names = defaultColors(tiles.length);
  let html = "";
  tiles.forEach(function (t, k) {
    html += '<div class="option-row">' + swatch(names[k]) +
      '<input type="number" min="1" max="' + MAX_TILE_SIDE + '" step="1" value="' + t.w + '" data-tile="' + k + '" data-side="w">' +
      ' &times; <input type="number" min="1" max="' + MAX_TILE_SIDE + '" step="1" value="' + t.h + '" data-tile="' + k + '" data-side="h">' +
      (tiles.length > 1 ? ' <button class="tool-button" data-remove="' + k + '" title="Remove this tile">Remove</button>' : "") +
      "</div>" +
      '<div class="option-row">&lambda; <input type="number" min="' + (-MAX_LAMBDA) + '" max="' + MAX_LAMBDA +
      '" step="0.05" value="' + t.lambda + '" data-lambda-box="' + k + '">' +
      ' <input type="range" class="wide-range" min="' + (-MAX_LAMBDA_SLIDER) + '" max="' + MAX_LAMBDA_SLIDER +
      '" step="0.05" value="' + sliderLambda(t.lambda) + '" data-lambda-slider="' + k + '"></div>';
  });
  byId("tile-rows").innerHTML = html;
}

// Use a new lambda for tile k (from its box or its slider): a number
// from -MAX_LAMBDA to MAX_LAMBDA (0 if the box holds no number).
function setLambda(k, lambda) {
  if (!isFinite(lambda)) lambda = 0;
  lambda = Math.min(Math.max(lambda, -MAX_LAMBDA), MAX_LAMBDA);
  tiles[k].lambda = lambda;
  const row = byId("tile-rows");
  row.querySelector('[data-lambda-box="' + k + '"]').value = lambda;
  row.querySelector('[data-lambda-slider="' + k + '"]').value = sliderLambda(lambda);
  sendWeights();
}

// Where the slider sits for this lambda: at its end if lambda is past it.
function sliderLambda(lambda) { return Math.min(Math.max(lambda, -MAX_LAMBDA_SLIDER), MAX_LAMBDA_SLIDER); }

function usePreset(name) {
  tiles = PRESETS[name].map(function (t) { return { w: t[0], h: t[1], lambda: 0 }; });
  byId("preset").value = name;
  showTileRows();
}

// Any change by hand makes the preset "My own tiles".
function tilesEdited() {
  byId("preset").value = "mine";
  showTileRows();
  restart();
}

byId("tile-rows").addEventListener("input", function (event) {
  const slider = event.target.dataset.lambdaSlider;
  if (slider !== undefined) setLambda(Number(slider), Number(event.target.value));
});
byId("tile-rows").addEventListener("change", function (event) {
  const box = event.target;
  if (box.dataset.lambdaBox !== undefined) { setLambda(Number(box.dataset.lambdaBox), Number(box.value)); return; }
  if (!box.dataset.tile) return;
  let v = Math.round(Number(box.value));
  if (!isFinite(v) || v < 1) v = 1;
  tiles[Number(box.dataset.tile)][box.dataset.side] = Math.min(v, MAX_TILE_SIDE);
  tilesEdited();
});
byId("tile-rows").addEventListener("click", function (event) {
  const remove = event.target.dataset.remove;
  if (remove === undefined) return;
  tiles.splice(Number(remove), 1);
  tilesEdited();
});
byId("add-tile").addEventListener("click", function () {
  tiles.push({ w: 2, h: 1, lambda: 0 });
  tilesEdited();
});
byId("preset").addEventListener("change", function () {
  if (this.value === "mine") return;
  usePreset(this.value);
  restart();
});


/* =====================================================================
   10. CONNECTING THE BUTTONS ON THE PAGE
   ===================================================================== */

// What "Allow gaps" means, under the box.
function showGapsInfo() {
  byId("gaps-info").textContent = byId("gaps").checked
    ? "Gaps allowed: empty cells only where no tile fits (a maximal packing)."
    : "No gaps: every cell covered. The start is built without a search, so some domains can't get one.";
}

// The Aztec diamond's order, the hexagon's side, and the Cells menu.
byId("set-order").addEventListener("change", function () { useAztec(false); });
byId("set-side").addEventListener("change", function () { useHexagon(false); });
byId("set-lattice").addEventListener("change", useLattice);

// Rotations and gaps: a new start.
byId("rotations").addEventListener("change", restart);
byId("gaps").addEventListener("change", function () { showGapsInfo(); restart(); });

// The move: the radius slider and number box move together
// (connectSliderAndBox, js/sim-page.js), and the chain carries on with
// the new value while you drag, like a Desmos slider.
const showRadius = connectSliderAndBox("radius-slider", "set-radius", function (r) { showRadius(r); sendMoveSettings(); });
byId("set-limit").addEventListener("change", sendMoveSettings);
byId("show-disk").addEventListener("change", drawSoon);
byId("vein-log").addEventListener("change", drawSoon);   // the vein charts' log-log scales
// The vein heights: View (flat or 3D), and in 3D the Heights slider
// (connectStretch, js/sim-page.js).
for (const radio of document.querySelectorAll('input[name="vein-view"]')) radio.addEventListener("change", showVeinView);
byId("vein-shade").addEventListener("change", drawSoon);
connectStretch(function (value) { veinStretch = value; drawSoon(); });
byId("cluster-log").addEventListener("change", drawSoon);   // the cluster charts' log-log scales
byId("cluster-tile").addEventListener("change", drawSoon);  // the cluster charts' tile type

// The picture. Color by, and the periods of "direction and position":
// each period's slider and number box move together (connectSliderAndBox,
// js/sim-page.js). The chain is told (sendColors, section 3), for the
// heat map.
function colorsChanged() {
  showColorChoices();
  sendColors();
  drawSoon();
}
byId("color-by").addEventListener("change", colorsChanged);
const showPeriodX = connectSliderAndBox("period-x-slider", "set-period-x", function (a) { showPeriodX(a); colorsChanged(); });
const showPeriodY = connectSliderAndBox("period-y-slider", "set-period-y", function (b) { showPeriodY(b); colorsChanged(); });
for (const radio of document.querySelectorAll('input[name="click"]')) radio.addEventListener("change", drawSoon);
for (const radio of document.querySelectorAll('input[name="show"]')) {
  radio.addEventListener("change", function () {
    sim.send({ type: "heat", on: showingAverage() });
    drawSoon();
  });
}
byId("reset-average").addEventListener("click", function () { sim.send({ type: "resetHeat" }); });


// Seed: the same seed gives the same run every time.
connectSeed(restart);


// --- Start ------------------------------------------------------------
fillDomainOptions(DEFAULTS, MAX_SIDE);
byId("set-order").value = DEFAULTS.order;
byId("set-order").max = MAX_ORDER;
byId("set-side").value = DEFAULTS.side;
byId("set-side").max = MAX_SIDE_HEXAGON;
showRadius(DEFAULTS.radius);
for (const id of ["set-period-x", "period-x-slider", "set-period-y", "period-y-slider"]) byId(id).max = MAX_PERIOD;
showPeriodX(DEFAULTS.period);
showPeriodY(DEFAULTS.period);
showColorChoices();
byId("set-limit").value = DEFAULTS.limit;
byId("seed").value = DEFAULTS.seed;
showGapsInfo();
usePreset(DEFAULT_PRESET);
domains.useTicked();
