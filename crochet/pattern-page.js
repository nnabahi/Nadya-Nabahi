/* =====================================================================
   pattern-page.js  —  the buttons and pictures of the chain net page
                       (crochet/lattice-pattern.html)
   ---------------------------------------------------------------------
   The math (the tiles, the net, the order to work it in) is in
   pattern.js. This file reads the options, draws the chart, and writes
   the instructions. Any change to an option redoes all of it.

   Contents:
     1. Settings and starting values
     2. Reading the options
     3. Making the pattern
     4. The chart
     5. The written instructions
     6. Connecting the buttons
   ===================================================================== */


/* =====================================================================
   1. SETTINGS AND STARTING VALUES
   ---------------------------------------------------------------------
   The gauge is only a place to start (a worsted weight yarn's chain is
   often about 4 to 5 chains to the inch): measure a chain of the real
   yarn and type that in. Colors are placeholders.
   ===================================================================== */

const START = {
  code: "4-3-3,4/r90/r(h2)",     // the snub square tiling (js/sim-tilings.js)
  width: 20, height: 24,         // a sweater front, in inches
  scale: 1.5,                    // one side of a tile, in inches
  chains: 18, inches: 4,         // the chain gauge
};
const ROW_COLORS = ["#3a5a7a", "#b7791f"];   // the chains of odd rows, of even rows
const FOUNDATION_COLOR = "#22252b";
const HOLE_COLORS = ["#e8edf2", "#f6eedf"];   // the holes of odd rows, of even rows
const POINT_COLOR = "#22252b";
const CHART_MARGIN = 12;          // room around the chart, in screen pixels
const SMALLEST_NUMBERED = 28;     // write numbers only if a side is at least this many pixels


/* =====================================================================
   2. READING THE OPTIONS
   ===================================================================== */

// All the options, as one object.
function readOptions() {
  return {
    tiling: TILINGS[Number(byId("lattice").value)],
    corners: checked("cells-are") === "corners",
    angle: readNumber("angle", -360, 360, 0),
    width: readNumber("piece-width", 1, 80, START.width),
    height: readNumber("piece-height", 1, 80, START.height),
    keep: checked("keep"),
    scale: readNumber("scale", 0.2, 20, START.scale),
    chains: readNumber("gauge-chains", 1, 100, START.chains),
    inches: readNumber("gauge-inches", 1, 20, START.inches),
    numbers: byId("show-numbers").checked,
  };
}


/* =====================================================================
   3. MAKING THE PATTERN
   ---------------------------------------------------------------------
   The piece, in inches, is width / scale by height / scale in the
   tiling's units (a side of a tile is 1 unit).
   ===================================================================== */

// Read the options, work out the net and its rows, and show them.
function update() {
  const options = readOptions();
  const block = tilingBlock(options.tiling.code, options.corners);
  const w = options.width / options.scale, h = options.height / options.scale;
  const tiles = pieceTiles(block, { left: 0, bottom: 0, right: w, top: h }, options.keep, options.angle);
  if (tiles.length === 0) {
    showProblem("No whole hole fits in the piece. Make the piece bigger, or the tiles smaller.");
    return;
  }
  const bigger = pieceTiles(block, { left: -MARGIN, bottom: -MARGIN, right: w + MARGIN, top: h }, "cover", options.angle);
  const net = netOf(tiles);
  const work = workNet(net, bigger);
  const chainsOf = function (e) { return chainCount(net.edges[e].length, options); };
  byId("pattern-message").textContent = "";
  drawChart(net, work, { left: 0, bottom: 0, right: w, top: h }, options);
  writeSummary(net, work, chainsOf, options);
  writeRows(net, work, chainsOf);
}

// How many chains make a side "length" units long.
function chainCount(length, options) {
  return Math.max(1, Math.round(length * options.scale * options.chains / options.inches));
}

// Something went wrong: say so, and clear the chart and the rows.
function showProblem(text) {
  byId("pattern-message").textContent = text;
  sharpPen(byId("chart-canvas"), 10, 0);
  byId("summary").innerHTML = "";
  byId("rows").innerHTML = "";
}


/* =====================================================================
   4. THE CHART
   ---------------------------------------------------------------------
   The net as it will look, the piece's box dashed around it: each hole
   filled in its row's light color with its row number in the middle,
   each chain in its row's color (the foundation thick and dark), and
   each point a dot with its number. y goes up in the tiling but down on
   a canvas, so y is flipped.
   ===================================================================== */

function drawChart(net, work, box, options) {
  const canvas = byId("chart-canvas");
  const all = net.points.concat([[box.left, box.bottom], [box.right, box.top]]);
  const xs = all.map(function (p) { return p[0]; }), ys = all.map(function (p) { return p[1]; });
  const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
  const width = canvas.parentElement.clientWidth;
  const unit = (width - 2 * CHART_MARGIN) / (right - left);   // pixels per unit
  const pen = sharpPen(canvas, width, (top - bottom) * unit + 2 * CHART_MARGIN);
  const at = function (p) { return [CHART_MARGIN + (p[0] - left) * unit, CHART_MARGIN + (top - p[1]) * unit]; };
  const numbered = options.numbers && unit >= SMALLEST_NUMBERED;

  drawHoles(pen, net, work, at, numbered);
  drawBox(pen, box, at);
  drawChains(pen, net, work, at, unit);
  drawPoints(pen, net, work, at, unit, numbered);
  if (options.numbers && !numbered) {
    byId("pattern-message").textContent = "The tiles are too small on screen to number. " +
      "Try a smaller piece to see the numbers (the rows are the same, bottom part first).";
  }
}

// Each hole in its row's light color, with its row number.
function drawHoles(pen, net, work, at, numbered) {
  net.faces.forEach(function (face, f) {
    pen.beginPath();
    face.vertices.forEach(function (v, k) {
      const [x, y] = at(net.points[v]);
      if (k === 0) pen.moveTo(x, y); else pen.lineTo(x, y);
    });
    pen.closePath();
    pen.fillStyle = HOLE_COLORS[(work.faceRow[f] + 1) % 2];
    pen.fill();
    if (numbered) writeAt(pen, String(work.faceRow[f]), at(face.middle), "#8a8e96", "10px");
  });
}

// The piece's box, dashed.
function drawBox(pen, box, at) {
  const [x0, y0] = at([box.left, box.top]), [x1, y1] = at([box.right, box.bottom]);
  pen.setLineDash([4, 4]);
  pen.strokeStyle = "#999999";
  pen.lineWidth = 1;
  pen.strokeRect(x0, y0, x1 - x0, y1 - y0);
  pen.setLineDash([]);
}

// Every chain, in its row's color; the foundation thick.
function drawChains(pen, net, work, at, unit) {
  pen.lineCap = "round";
  net.edges.forEach(function (edge, e) {
    const row = work.edgeRow[e];
    pen.strokeStyle = row === 0 ? FOUNDATION_COLOR : ROW_COLORS[(row + 1) % 2];
    pen.lineWidth = Math.max(1, unit * (row === 0 ? 0.08 : 0.04));
    const [x0, y0] = at(net.points[edge.a]), [x1, y1] = at(net.points[edge.b]);
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.lineTo(x1, y1);
    pen.stroke();
  });
}

// A dot at every point, with its number just above it.
function drawPoints(pen, net, work, at, unit, numbered) {
  const radius = Math.max(1.5, unit * 0.05);
  net.points.forEach(function (p, v) {
    const [x, y] = at(p);
    pen.fillStyle = POINT_COLOR;
    pen.beginPath();
    pen.arc(x, y, radius, 0, 2 * Math.PI);
    pen.fill();
    if (numbered) writeAt(pen, "p" + work.number[v], [x, y - radius - 6], POINT_COLOR, "9px");
  });
}

// Write some text centered at a place (in pixels).
function writeAt(pen, text, [x, y], color, size) {
  pen.fillStyle = color;
  pen.font = size + " " + getComputedStyle(document.body).fontFamily;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText(text, x, y);
}


/* =====================================================================
   5. THE WRITTEN INSTRUCTIONS
   ---------------------------------------------------------------------
   The summary, the foundation, then one paragraph per row. Each step
   of a row (pattern.js, section 4) becomes a few words:
     chain to a new point     "ch 6, mark p17"
     chain to a made point    "ch 6, sl st in p12"
     slip stitch along        "sl st along 6 ch to p5"
     fasten off and join      "fasten off; join yarn in p20"
     start new yarn           "fasten off; with new yarn, make a slip knot: p31"
   ===================================================================== */

// The list at the top: what it is, how big, how many holes and rows.
function writeSummary(net, work, chainsOf, options) {
  const counts = new Map();
  for (const face of net.faces) counts.set(face.sides, (counts.get(face.sides) || 0) + 1);
  const holes = Array.from(counts.entries()).sort(function (x, y) { return x[0] - y[0]; })
    .map(function ([sides, count]) { return count + " " + holeName(sides, count); }).join(", ");
  const sideChains = Array.from(new Set(net.edges.map(function (edge, e) { return chainsOf(e); }))).sort(function (x, y) { return x - y; });
  const restarts = work.rows.reduce(function (sum, row) {
    return sum + row.steps.filter(function (s) { return s.kind === "join" || s.kind === "start"; }).length;
  }, 0);
  const lines = [
    options.tiling.name + (options.corners ? ", holes the shapes around the corners" : "") +
      (options.angle !== 0 ? ", turned " + options.angle + "°" : "") + ".",
    "Piece: " + options.width + " in wide by " + options.height + " in tall; " +
      holes + "; " + work.rows.length + " rows.",
    "Each side of a hole is " + (sideChains.length === 1 ? sideChains[0] + " chains" : sideChains.join(", ") + " chains (it depends on the side)") +
      " (one side of a tile is " + options.scale + " in, at " + options.chains + " chains per " + options.inches + " in).",
    "Fasten off and join again " + restarts + " times in all (where the next hole is too far to slip stitch to).",
  ];
  byId("summary").innerHTML = lines.map(function (line) { return "<li>" + line + "</li>"; }).join("");
}

// "triangle" or "triangles", and so on.
function holeName(sides, count) {
  const names = { 3: "triangle", 4: "square", 5: "pentagon", 6: "hexagon", 8: "octagon", 12: "dodecagon" };
  const name = names[sides] || sides + "-sided hole";
  return count === 1 ? name : name + "s";
}

// The foundation, then every row.
function writeRows(net, work, chainsOf) {
  const paragraphs = [foundationText(net, work, chainsOf)];
  work.rows.forEach(function (row, r) {
    const way = row.direction < 0 ? "right to left" : "left to right";
    const steps = row.steps.map(function (step) { return stepText(step, work, chainsOf); }).join("; ");
    paragraphs.push("<p><strong>Row " + (r + 1) + " (" + way + "):</strong> " + steps + ".</p>");
  });
  byId("rows").innerHTML = paragraphs.join("");
}

// "Foundation (left to right): make a slip knot: p1; ch 6, mark p2; ..."
function foundationText(net, work, chainsOf) {
  const f = work.foundation, parts = ["make a slip knot and mark it: p" + work.number[f[0]]];
  for (let t = 1; t < f.length; t++) {
    parts.push("ch " + chainsOf(edgeBetween(net, f[t - 1], f[t])) + ", mark p" + work.number[f[t]]);
  }
  return "<p><strong>Foundation (left to right):</strong> " + parts.join("; ") + ".</p>";
}

// One step of a row, in words.
function stepText(step, work, chainsOf) {
  const p = "p" + work.number[step.to];
  if (step.kind === "chain") return "ch " + chainsOf(step.edge) + (step.isNew ? ", mark " + p : ", sl st in " + p);
  if (step.kind === "slip") return "sl st along " + chainsOf(step.edge) + " ch to " + p;
  if (step.kind === "travel") {
    const total = step.edges.reduce(function (sum, e) { return sum + chainsOf(e); }, 0);
    return "sl st along " + total + " ch to " + p;
  }
  if (step.kind === "join") return "fasten off; join yarn in " + p;
  return "fasten off; with new yarn, make a slip knot: " + p;   // "start"
}


/* =====================================================================
   6. CONNECTING THE BUTTONS
   ===================================================================== */

// The lattice menu: the sims' tilings (js/sim-tilings.js).
addTilingOptions(byId("lattice"));

// Starting values.
byId("lattice").value = String(TILINGS.findIndex(function (t) { return t.code === START.code; }));
byId("piece-width").value = START.width;
byId("piece-height").value = START.height;
byId("scale").value = START.scale;
byId("gauge-chains").value = START.chains;
byId("gauge-inches").value = START.inches;

// Any change to any option redoes the pattern; so does a new window
// width (the chart fills its box).
for (const box of document.querySelectorAll(".panel-controls input, .panel-controls select")) {
  box.addEventListener("change", update);
}
window.addEventListener("resize", oncePerFrame(update));

byId("print").addEventListener("click", function () { window.print(); });

update();
