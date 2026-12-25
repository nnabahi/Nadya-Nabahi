/* =====================================================================
   pattern.js  —  the math behind the chain net page
                  (crochet/lattice-pattern.html)
   ---------------------------------------------------------------------
   What it does, in plain words:
     Every lattice in the sims' Lattice menu (js/sim-tilings.js) is a
     tiling by polygons. As crochet lace, every side of a tile is a
     CHAIN (so many chain stitches long), every corner is a stitch where
     chains are JOINED, and the tiles themselves are the HOLES. So the
     fabric is the whole graph: bond percolation at p = 1.

     This file finds the tiles of one rectangular piece (say a sweater's
     front), and works out an order to crochet the net in, from the
     bottom up, the way lace is crocheted:
       - a FOUNDATION chain along the bottom edge of the piece, then
       - ROWS. Each row is one layer of holes. For each hole, the
         bottom part of its outline is already there (made by the row
         below), so chain the rest of its outline (its top) and join it
         at the far end. Between holes, the hook slip stitches along
         chains already made, to get to the next hole. Rows go right to
         left, then left to right, and so on.

   Units. The tiling's sides are 1 long. The page turns lengths into
   chain stitches with the gauge.

   Contents:
     1. The tiles of a piece             pieceTiles
     2. The net: its corners, chains and holes   netOf
     3. The foundation chain             foundationPath
     4. The rows                         workNet, holeLevels, faceWalk
     5. Little geometry helpers          insideBox, overlapsBox, ...
   ===================================================================== */

/* =====================================================================
   1. THE TILES OF A PIECE
   ---------------------------------------------------------------------
   block (from tilingBlock, js/sim-tilings.js) is the tiling's repeating
   rectangle: a = [A, 0] and b = [0, B], and its cells, each a polygon
   with its corners (going around counterclockwise) and middle. Block
   (I, J) is the block shifted by I a + J b.

   The piece is a box { left, bottom, right, top }, in units.
   "keep" says which tiles are in it:
     "inside"   only tiles wholly inside the box (the edge is jagged,
                inside the box)
     "cover"    every tile that overlaps the box at all (the edge is
                jagged, outside the box, and the box is covered)
   "angle" turns the tiling first, by that many degrees counterclockwise
   (0 = as in the sims, 45 = an eighth of a turn, and so on).
   ===================================================================== */

// The tiles of the piece: [{ sides, corners, middle }].
function pieceTiles(block, box, keep, angle) {
  const move = turner(angle);
  const tiles = [];
  for (const [I, J] of blocksNear(block, box, angle)) {
    const shift = [I * block.a[0], J * block.b[1]];
    for (const cell of block.cells) {
      const corners = cell.corners.map(function (c) { return move(plusPoint(c, shift)); });
      const isIn = keep === "inside" ? insideBox(corners, box) : overlapsBox(corners, box);
      if (isIn) tiles.push({ sides: cell.sides, corners: corners, middle: move(plusPoint(cell.middle, shift)) });
    }
  }
  return tiles;
}

// Every block (I, J) that could hold a tile of the box: the box is
// turned back (by -angle), and the blocks under it,
// with two more all around (a tile can stick out of its block).
function blocksNear(block, box, angle) {
  const boxCorners = [[box.left, box.bottom], [box.right, box.bottom], [box.left, box.top], [box.right, box.top]]
    .map(turner(-angle));
  const xs = boxCorners.map(function (p) { return p[0]; }), ys = boxCorners.map(function (p) { return p[1]; });
  const A = block.a[0], B = block.b[1];
  const out = [];
  for (let J = Math.floor(Math.min(...ys) / B) - 2; J <= Math.ceil(Math.max(...ys) / B) + 1; J++) {
    for (let I = Math.floor(Math.min(...xs) / A) - 2; I <= Math.ceil(Math.max(...xs) / A) + 1; I++) out.push([I, J]);
  }
  return out;
}


/* =====================================================================
   2. THE NET: ITS CORNERS, CHAINS AND HOLES
   ---------------------------------------------------------------------
   The tiles' corners become the net's points (two corners at the same
   place, to 6 decimals, are the same point), their sides its chains
   (edges), and the tiles its holes (faces):
     points   [[x, y]]
     edges    [{ a, b, length }]       a and b are points
     faces    [{ sides, middle, vertices, edges }]   vertices and edges
              going around the hole counterclockwise; edges[e] joins
              vertices[e] and vertices[e + 1]
     edgeIds  the edge joining two points, by the name "v-w" (v < w)
   ===================================================================== */

function netOf(tiles) {
  const points = [], pointIds = new Map(), edges = [], edgeIds = new Map();
  const pointId = function (p) {
    const key = Math.round(p[0] * 1e6) + "," + Math.round(p[1] * 1e6);
    if (!pointIds.has(key)) { pointIds.set(key, points.length); points.push(p); }
    return pointIds.get(key);
  };
  const edgeId = function (a, b) {
    const key = Math.min(a, b) + "-" + Math.max(a, b);
    if (!edgeIds.has(key)) {
      edgeIds.set(key, edges.length);
      edges.push({ a: a, b: b, length: Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]) });
    }
    return edgeIds.get(key);
  };
  const faces = tiles.map(function (tile) {
    const corners = isCounterclockwise(tile.corners) ? tile.corners : tile.corners.slice().reverse();
    const vertices = corners.map(pointId);
    const faceEdges = vertices.map(function (v, e) { return edgeId(v, vertices[(e + 1) % vertices.length]); });
    return { sides: tile.sides, middle: tile.middle, vertices: vertices, edges: faceEdges };
  });
  return { points: points, edges: edges, faces: faces, edgeIds: edgeIds };
}

// Do a polygon's corners go around counterclockwise? (Its area by the
// shoelace formula is then positive.)
function isCounterclockwise(corners) {
  let twiceArea = 0;
  corners.forEach(function (p, k) {
    const q = corners[(k + 1) % corners.length];
    twiceArea += p[0] * q[1] - q[0] * p[1];
  });
  return twiceArea > 0;
}

// The other end of edge e from point v.
function otherEnd(net, e, v) { return net.edges[e].a === v ? net.edges[e].b : net.edges[e].a; }


/* =====================================================================
   3. THE FOUNDATION CHAIN
   ---------------------------------------------------------------------
   The piece's outline is the edges with a hole on one side only. The
   foundation runs along the bottom of the outline, from its leftmost
   point to its rightmost (of those, the lowest), as a list of points.
   To keep to the bottom, it is the "cheapest" way along the outline
   between them, where an edge costs more the higher it is (Dijkstra's
   shortest path: E. W. Dijkstra, "A note on two problems in connexion
   with graphs", Numerische Mathematik 1 (1959), 269-271).
   ===================================================================== */

function foundationPath(net) {
  const holesOn = new Int32Array(net.edges.length);
  for (const f of net.faces) for (const e of f.edges) holesOn[e]++;
  const outline = new Map();   // point -> the outline edges at it
  net.edges.forEach(function (edge, e) {
    if (holesOn[e] !== 1) return;
    for (const v of [edge.a, edge.b]) {
      if (!outline.has(v)) outline.set(v, []);
      outline.get(v).push(e);
    }
  });
  const onOutline = Array.from(outline.keys());
  const lowestY = Math.min(...onOutline.map(function (v) { return net.points[v][1]; }));
  const start = extremePoint(net, onOutline, -1);
  const end = extremePoint(net, reachable(net, outline, start), 1);   // (in the same part, if the piece is in parts)
  const cost = function (e) {
    const edge = net.edges[e], middleY = (net.points[edge.a][1] + net.points[edge.b][1]) / 2;
    return edge.length * (1 + 10 * (middleY - lowestY));
  };
  return cheapestPath(net, outline, cost, start, end);
}

// The leftmost (side -1) or rightmost (side 1) of some points; of
// those, the lowest.
function extremePoint(net, ids, side) {
  let best = ids[0];
  for (const v of ids) {
    const dx = side * (net.points[v][0] - net.points[best][0]);
    if (dx > 1e-6 || (Math.abs(dx) <= 1e-6 && net.points[v][1] < net.points[best][1])) best = v;
  }
  return best;
}

// The points that can be reached from "start" along the edges listed
// at each point in "along" (start included).
function reachable(net, along, start) {
  const seen = new Set([start]), todo = [start];
  while (todo.length > 0) {
    const v = todo.pop();
    for (const e of along.get(v)) {
      const w = otherEnd(net, e, v);
      if (!seen.has(w)) { seen.add(w); todo.push(w); }
    }
  }
  return Array.from(seen);
}

// The cheapest path from "start" to "end" along the edges listed at
// each point in "along", as a list of points ("end" must be reachable). (A plain Dijkstra: the
// outline has only a few hundred points, so no heap is needed.)
function cheapestPath(net, along, cost, start, end) {
  const best = new Map([[start, 0]]), from = new Map(), done = new Set();
  while (!done.has(end)) {
    let v = null;
    for (const [u, c] of best) if (!done.has(u) && (v === null || c < best.get(v))) v = u;
    done.add(v);
    for (const e of along.get(v)) {
      const w = otherEnd(net, e, v), c = best.get(v) + cost(e);
      if (!best.has(w) || c < best.get(w)) { best.set(w, c); from.set(w, v); }
    }
  }
  const path = [end];
  while (path[0] !== start) path.unshift(from.get(path[0]));
  return path;
}


/* =====================================================================
   4. THE ROWS
   ---------------------------------------------------------------------
   Which holes go in which row. Every tile here has a middle such that
   the step from one tile's middle to its neighbor's is at right angles
   to the side they share (for a regular polygon the middle is its
   center; for the corners-as-cells tiles it is the old corner, and the
   new side crosses the old side at right angles). So a hole's sides
   split into its BOTTOM sides (going outward from the hole, they point
   down) and its TOP sides, and the neighbor across a bottom side is
   lower. ("Down" is tipped very slightly, by TIP, so no side is
   exactly upright.) The bottom sides of a convex hole are all in one
   stretch, one after another.

   A hole's LEVEL is 0 if no hole is under it, and otherwise one more
   than the highest level of the holes under it (across its bottom
   sides). Holes of the same level never share a side (of two holes
   sharing a side, one is under the other), so a row is one level: by
   the time a row comes, every hole under it is done. Levels are worked
   out on a bigger piece (MARGIN more on the left, right and bottom), so
   holes at the sides of the piece get the same level as their
   neighbors would in the whole tiling.

   Working a hole (faceWalk): its bottom sides are already chains, made
   by the row below (or the foundation). Starting at one end of them,
   chain around the rest of the hole to the other end, joining there.
   (At the sides of the piece a hole may have fewer chains made; then it
   is the same walk from the longest stretch already made, slip
   stitching along any other chain on the way; and a hole with no chains
   made at all is chained all around, as a ring.)

   Between holes, the hook slip stitches along chains already made (at
   most MOST_TRAVEL of them; farther, it fastens off and joins the yarn
   again where the next hole starts).

   What comes out:
     rows        [{ direction, steps }], direction -1 = right to left,
                 1 = left to right; each step is one of
                   { kind: "travel", edges, to }   slip stitch along these
                                                    chains to point "to"
                   { kind: "join", to }            fasten off; join the
                                                    yarn at point "to"
                   { kind: "start", to }           fasten off; start new
                                                    yarn at a new point "to"
                   { kind: "chain", edge, to, isNew }   chain this side,
                                                    to point "to": new
                                                    (mark it) or already
                                                    made (join into it)
                   { kind: "slip", edge, to }      slip stitch along a
                                                    chain already made
     foundation  the foundation's points, left to right
     number      number[v] = point v's number, in the order made (from 1)
     edgeRow     edgeRow[e] = the row edge e is made in (0 = foundation)
     faceRow     faceRow[f] = the row of hole f
   ===================================================================== */

const MOST_TRAVEL = 2;          // slip stitch along at most this many chains to the next hole
const MARGIN = 6;               // how much bigger the piece for the levels is, in units
const TIP = [0.0123, 1];        // "up", tipped very slightly

// The rows of the net of "tiles", the piece; "bigger" is the tiles of
// the bigger piece, for the levels.
function workNet(net, bigger) {
  const levels = holeLevels(net, bigger);
  const foundation = foundationPath(net);
  const made = new Uint8Array(net.edges.length);
  const number = new Int32Array(net.points.length);
  const edgeRow = new Int32Array(net.edges.length).fill(-1);
  const faceRow = new Int32Array(net.faces.length).fill(-1);
  const madeAt = net.points.map(function () { return []; });   // the made chains at each point
  let count = 0;
  const giveNumber = function (v) { if (number[v] === 0) number[v] = ++count; };
  const make = function (e, row) {
    made[e] = 1;
    edgeRow[e] = row;
    madeAt[net.edges[e].a].push(e);
    madeAt[net.edges[e].b].push(e);
  };

  foundation.forEach(giveNumber);
  for (let t = 0; t + 1 < foundation.length; t++) make(edgeBetween(net, foundation[t], foundation[t + 1]), 0);

  const rows = [];
  let hook = foundation[foundation.length - 1];
  let direction = -1;                       // row 1 goes back along the foundation, right to left
  for (const level of Array.from(new Set(levels)).sort(function (x, y) { return x - y; })) {
    const row = { direction: direction, steps: [] }, rowNumber = rows.length + 1;
    const holes = [];
    levels.forEach(function (l, f) { if (l === level) holes.push(f); });
    holes.sort(function (f, g) { return direction * (net.faces[f].middle[0] - net.faces[g].middle[0]); });
    for (const f of holes) {
      const walk = faceWalk(net, net.faces[f], made, number, hook, direction);
      faceRow[f] = rowNumber;
      if (walk.length === 0) continue;      // its chains were all made already
      const start = walk[0].from;
      if (number[start] === 0) {
        giveNumber(start);
        row.steps.push({ kind: "start", to: start });
      } else if (start !== hook) {
        const path = madePath(net, madeAt, hook, start);
        row.steps.push(path === null ? { kind: "join", to: start } : { kind: "travel", edges: path, to: start });
      }
      for (const { edge, to } of walk) {
        if (made[edge]) { row.steps.push({ kind: "slip", edge: edge, to: to }); continue; }
        const isNew = number[to] === 0;
        giveNumber(to);
        make(edge, rowNumber);
        row.steps.push({ kind: "chain", edge: edge, to: to, isNew: isNew });
      }
      hook = walk[walk.length - 1].to;
    }
    rows.push(row);
    direction = -direction;
  }
  return { rows: rows, foundation: foundation, number: number, edgeRow: edgeRow, faceRow: faceRow };
}

// The level of each hole of the net, worked out on the bigger piece.
function holeLevels(net, bigger) {
  const big = netOf(bigger);
  const across = edgeFaces(big);
  const order = big.faces.map(function (f, k) { return k; })
    .sort(function (f, g) { return tipped(big.faces[f].middle) - tipped(big.faces[g].middle); });
  const level = new Int32Array(big.faces.length);
  for (const f of order) {
    let most = -1;
    bottomSides(big, big.faces[f]).forEach(function (isBottom, e) {
      if (!isBottom) return;
      for (const g of across[big.faces[f].edges[e]]) if (g !== f) most = Math.max(most, level[g]);
    });
    level[f] = most + 1;
  }
  const levelAt = new Map();
  big.faces.forEach(function (face, f) { levelAt.set(middleKey(face.middle), level[f]); });
  return net.faces.map(function (face) { return levelAt.get(middleKey(face.middle)); });
}

// How high a point is, "up" tipped by TIP.
function tipped(p) { return p[0] * TIP[0] + p[1] * TIP[1]; }

function middleKey(p) { return Math.round(p[0] * 1e6) + "," + Math.round(p[1] * 1e6); }

// For each edge, the holes it is a side of (one or two).
function edgeFaces(net) {
  const across = net.edges.map(function () { return []; });
  net.faces.forEach(function (face, f) { for (const e of face.edges) across[e].push(f); });
  return across;
}

// For each side of a hole, is it a bottom side? (Its outward
// direction points down. netOf puts the corners counterclockwise, so a
// side from p to q has outward direction (q - p) turned clockwise.)
function bottomSides(net, face) {
  const n = face.vertices.length;
  return face.vertices.map(function (v, e) {
    const p = net.points[v], q = net.points[face.vertices[(e + 1) % n]];
    return tipped([q[1] - p[1], p[0] - q[0]]) < 0;
  });
}

// The walk around a hole: [{ edge, from, to }], from the end of its
// longest stretch of made chains, around the rest of the hole, to the
// other end. It starts at the end where the hook is, if it is at one,
// else the end that comes first going "direction". A hole with no
// chains made is walked all around, from a point already made if it has
// one (the hook, if it is on the hole).
function faceWalk(net, face, made, number, hook, direction) {
  const n = face.vertices.length;
  const isMade = face.edges.map(function (e) { return made[e] === 1; });
  const [first, length] = longestRun(isMade);
  if (length === 0) {
    const onHole = face.vertices.indexOf(hook);
    const start = onHole >= 0 ? onHole : Math.max(0, face.vertices.findIndex(function (v) { return number[v] > 0; }));
    return aroundFrom(face, start, n, 1);
  }
  const a = first, b = (first + length) % n;   // the stretch goes from corner a to corner b (counterclockwise)
  const pa = net.points[face.vertices[a]], pb = net.points[face.vertices[b]];
  const fromB = face.vertices[b] === hook ||
                (face.vertices[a] !== hook && direction * (pb[0] - pa[0]) < 0);
  return fromB ? aroundFrom(face, b, n - length, 1) : aroundFrom(face, a, n - length, -1);
}

// "steps" sides of a hole, from corner k, going counterclockwise (way 1)
// or clockwise (way -1).
function aroundFrom(face, k, steps, way) {
  const n = face.vertices.length, walk = [];
  for (let s = 0; s < steps; s++) {
    const here = (k + way * s + 2 * n) % n, next = (here + way + n) % n;
    walk.push({ edge: face.edges[way > 0 ? here : next], from: face.vertices[here], to: face.vertices[next] });
  }
  return walk;
}

// The longest run of trues in a list whose ends join up: [where it
// starts, how long]; [0, 0] if none.
function longestRun(list) {
  const n = list.length;
  if (list.every(Boolean)) return [0, n];
  let best = [0, 0];
  for (let s = 0; s < n; s++) {
    if (!list[s] || list[(s - 1 + n) % n]) continue;   // runs start after a false
    let length = 0;
    while (list[(s + length) % n]) length++;
    if (length > best[1]) best = [s, length];
  }
  return best;
}

// The shortest way from point v to point w along made chains, as a list
// of edges, if it is at most MOST_TRAVEL long; else null. (A
// breadth-first search, out to MOST_TRAVEL steps.)
function madePath(net, madeAt, v, w) {
  const from = new Map([[v, null]]);
  let ring = [v];
  for (let step = 0; step < MOST_TRAVEL && !from.has(w); step++) {
    const next = [];
    for (const u of ring) {
      for (const e of madeAt[u]) {
        const x = otherEnd(net, e, u);
        if (!from.has(x)) { from.set(x, e); next.push(x); }
      }
    }
    ring = next;
  }
  if (!from.has(w)) return null;
  const path = [];
  for (let x = w; x !== v; x = otherEnd(net, from.get(x), x)) path.unshift(from.get(x));
  return path;
}

// The edge between points v and w (-1 if none).
function edgeBetween(net, v, w) {
  const e = net.edgeIds.get(Math.min(v, w) + "-" + Math.max(v, w));
  return e === undefined ? -1 : e;
}


/* =====================================================================
   5. LITTLE GEOMETRY HELPERS
   ---------------------------------------------------------------------
   Every tile is a convex polygon (a regular one, or a Laves tile), and
   the piece is a box, so "do they overlap?" is answered by the
   separating axis test: two convex shapes don't overlap exactly when
   some line (an axis of the box, or a side's direction of the polygon)
   has their shadows on it apart (S. Gottschalk, M. C. Lin and D.
   Manocha, "OBBTree: a hierarchical structure for rapid interference
   detection", SIGGRAPH 1996, Sec. 4). Touching only along an edge
   doesn't count (1e-9).
   ===================================================================== */

function plusPoint(p, q) { return [p[0] + q[0], p[1] + q[1]]; }

// A function that turns a point around (0, 0) by "angle" degrees,
// counterclockwise.
function turner(angle) {
  const c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180);
  return function (p) { return [c * p[0] - s * p[1], s * p[0] + c * p[1]]; };
}

// Are all the corners in the box?
function insideBox(corners, box) {
  return corners.every(function ([x, y]) {
    return x >= box.left - 1e-9 && x <= box.right + 1e-9 && y >= box.bottom - 1e-9 && y <= box.top + 1e-9;
  });
}

// Does the convex polygon overlap the box (more than along an edge)?
function overlapsBox(corners, box) {
  const boxCorners = [[box.left, box.bottom], [box.right, box.bottom], [box.right, box.top], [box.left, box.top]];
  const axes = [[1, 0], [0, 1]];
  corners.forEach(function (c, e) {
    const d = corners[(e + 1) % corners.length];
    axes.push([c[1] - d[1], d[0] - c[0]]);   // a side's direction, turned a quarter turn
  });
  return axes.every(function (axis) {
    const [lo1, hi1] = shadow(corners, axis), [lo2, hi2] = shadow(boxCorners, axis);
    return lo1 < hi2 - 1e-9 && lo2 < hi1 - 1e-9;
  });
}

// The shadow of some points on a line through 0 in direction "axis":
// [smallest, largest] of their dot products with it.
function shadow(points, axis) {
  const values = points.map(function (p) { return p[0] * axis[0] + p[1] * axis[1]; });
  return [Math.min(...values), Math.max(...values)];
}
