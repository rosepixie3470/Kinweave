/* ======================================================================
   KinWeave \u2014 part 3 of 4
   Tree layout and rendering, relationship web, pan / zoom.
   ====================================================================== */

window.KW = window.KW || {};

(function (KW) {
'use strict';

var NODE_W = KW.NODE_W;
var NODE_H = KW.NODE_H;
var GEN_GAP = KW.GEN_GAP;
var UNIT_GAP = KW.UNIT_GAP;
var SPOUSE_GAP = KW.SPOUSE_GAP;
var GROUP_GAP = KW.GROUP_GAP;

/* ------------------------------------------------------------- portrait */

function avatarHtml(p, cls) {
  var url = KW.avatarUrl(p);
  if (url) {
    return '<span class="' + cls + '"><img src="' + url + '" alt=""></span>';
  }
  return '<span class="' + cls + '" style="background:' +
    (KW.GENDER_COLOR[p.gender] || KW.GENDER_COLOR.unspecified) + '">' +
    KW.esc(KW.initials(p.name)) + '</span>';
}

/* ---------------------------------------------------------------- depths */

function computeDepths() {
  var depth = {}, visiting = {};

  function d(id) {
    if (depth[id] !== undefined) return depth[id];
    if (visiting[id]) return 0;
    visiting[id] = true;
    var ps = KW.parentsOf(id), v = 0;
    if (ps.length) v = Math.max.apply(null, ps.map(d)) + 1;
    visiting[id] = false;
    depth[id] = v;
    return v;
  }

  KW.state.people.forEach(function (p) { d(p.id); });

  /* partners share a row */
  for (var pass = 0; pass < 8; pass++) {
    var moved = false;
    KW.state.links.forEach(function (l) {
      if (l.type !== 'spouse') return;
      if (depth[l.from] === undefined || depth[l.to] === undefined) return;
      var m = Math.max(depth[l.from], depth[l.to]);
      if (depth[l.from] !== m) { depth[l.from] = m; moved = true; }
      if (depth[l.to] !== m) { depth[l.to] = m; moved = true; }
    });
    if (!moved) break;
  }

  return depth;
}

function orderSpouseChain(mem) {
  if (mem.length < 2) return mem.slice();

  var adj = {};
  mem.forEach(function (m) { adj[m] = []; });
  KW.state.links.forEach(function (l) {
    if (l.type !== 'spouse') return;
    if (adj[l.from] && adj[l.to]) {
      adj[l.from].push(l.to);
      adj[l.to].push(l.from);
    }
  });

  var start = mem[0];
  for (var i = 0; i < mem.length; i++) {
    if (adj[mem[i]].length === 1) { start = mem[i]; break; }
  }

  var out = [], seen = {}, stack = [start];
  while (stack.length) {
    var c = stack.pop();
    if (seen[c]) continue;
    seen[c] = 1;
    out.push(c);
    adj[c].forEach(function (n) { if (!seen[n]) stack.push(n); });
  }
  mem.forEach(function (m) { if (!seen[m]) out.push(m); });
  return out;
}

function memberX(u, idx) {
  return u.x + idx * (NODE_W + SPOUSE_GAP) + NODE_W / 2;
}

/* ---------------------------------------------------------- tree layout */

function layoutGroup(ids, depth) {
  var inG = {};
  ids.forEach(function (i) { inG[i] = 1; });

  var minD = Infinity;
  ids.forEach(function (i) { minD = Math.min(minD, depth[i] || 0); });
  if (!isFinite(minD)) minD = 0;

  /* spouse chains collapse into one layout unit */
  var uf = {};
  ids.forEach(function (i) { uf[i] = i; });
  function find(x) { while (uf[x] !== x) { uf[x] = uf[uf[x]]; x = uf[x]; } return x; }
  function uni(a, b) { a = find(a); b = find(b); if (a !== b) uf[a] = b; }

  KW.state.links.forEach(function (l) {
    if (l.type !== 'spouse') return;
    if (inG[l.from] && inG[l.to]) uni(l.from, l.to);
  });

  var byRoot = {};
  ids.forEach(function (i) {
    var r = find(i);
    if (!byRoot[r]) byRoot[r] = [];
    byRoot[r].push(i);
  });

  var units = [], unitOf = {};
  Object.keys(byRoot).forEach(function (r) {
    var mem = orderSpouseChain(byRoot[r]);
    var d = 0;
    mem.forEach(function (i) { d = Math.max(d, depth[i] || 0); });
    var u = {
      id: 'u' + r, members: mem, depth: d - minD,
      width: mem.length * NODE_W + (mem.length - 1) * SPOUSE_GAP,
      x: 0, y: 0, children: [], parentUnit: null, anchorIdx: 0, cands: {}
    };
    units.push(u);
    mem.forEach(function (i) { unitOf[i] = u; });
  });

  /* candidate parent units */
  units.forEach(function (u) {
    u.members.forEach(function (m) {
      KW.parentsOf(m).forEach(function (x) {
        if (!inG[x]) return;
        var pu = unitOf[x];
        if (!pu || pu === u || pu.depth >= u.depth) return;
        if (!u.cands[pu.id]) u.cands[pu.id] = { unit: pu, via: {} };
        u.cands[pu.id].via[m] = 1;
      });
    });
  });

  var order = units.slice().sort(function (a, b) {
    return (a.depth - b.depth) || a.id.localeCompare(b.id);
  });

  order.forEach(function (u) {
    var keys = Object.keys(u.cands);
    if (!keys.length) return;
    keys.sort();

    var best = null, bestScore = null;
    keys.forEach(function (k) {
      var c = u.cands[k];
      var score = [c.unit.children.length, Object.keys(c.via).length, -c.unit.depth];
      if (!best) { best = c; bestScore = score; return; }
      for (var i = 0; i < score.length; i++) {
        if (score[i] !== bestScore[i]) {
          if (score[i] > bestScore[i]) { best = c; bestScore = score; }
          return;
        }
      }
    });

    u.parentUnit = best.unit;
    var viaIds = Object.keys(best.via);
    var ai = u.members.indexOf(viaIds[0]);
    u.anchorIdx = ai < 0 ? 0 : ai;
    best.unit.children.push(u);
  });

  /* siblings in birth order */
  units.forEach(function (u) {
    u.children.sort(function (a, b) {
      var pa = KW.person(a.members[a.anchorIdx]) || KW.person(a.members[0]);
      var pb = KW.person(b.members[b.anchorIdx]) || KW.person(b.members[0]);
      var ya = pa ? KW.yearOf(pa.birth) : null;
      var yb = pb ? KW.yearOf(pb.birth) : null;
      if (ya !== null && yb !== null && ya !== yb) return ya - yb;
      if (ya !== null && yb === null) return -1;
      if (ya === null && yb !== null) return 1;
      return String(pa ? pa.name : '').localeCompare(String(pb ? pb.name : ''));
    });
  });

  function translate(u, dx) {
    u.x += dx;
    for (var i = 0; i < u.children.length; i++) translate(u.children[i], dx);
  }

  function shiftContour(c, dx) {
    var L = {}, R = {};
    Object.keys(c.L).forEach(function (d) { L[d] = c.L[d] + dx; });
    Object.keys(c.R).forEach(function (d) { R[d] = c.R[d] + dx; });
    return { L: L, R: R };
  }

  function mergeContour(acc, c) {
    Object.keys(c.L).forEach(function (d) {
      acc.L[d] = (acc.L[d] === undefined) ? c.L[d] : Math.min(acc.L[d], c.L[d]);
    });
    Object.keys(c.R).forEach(function (d) {
      acc.R[d] = (acc.R[d] === undefined) ? c.R[d] : Math.max(acc.R[d], c.R[d]);
    });
  }

  function packAfter(acc, c, gap) {
    var need = -Infinity;
    Object.keys(c.L).forEach(function (d) {
      if (acc.R[d] !== undefined) need = Math.max(need, acc.R[d] + gap - c.L[d]);
    });
    if (!isFinite(need)) {
      var maxR = -Infinity, minL = Infinity;
      Object.keys(acc.R).forEach(function (d) { maxR = Math.max(maxR, acc.R[d]); });
      Object.keys(c.L).forEach(function (d) { minL = Math.min(minL, c.L[d]); });
      if (!isFinite(maxR)) maxR = 0;
      if (!isFinite(minL)) minL = 0;
      need = maxR + gap - minL;
    }
    return need;
  }

  function layoutSub(u) {
    if (!u.children.length) {
      u.x = 0;
      var L0 = {}, R0 = {};
      L0[u.depth] = 0;
      R0[u.depth] = u.width;
      return { L: L0, R: R0 };
    }

    var acc = null;
    for (var i = 0; i < u.children.length; i++) {
      var c = u.children[i];
      var cc = layoutSub(c);
      if (!acc) {
        acc = cc;
      } else {
        var dx = packAfter(acc, cc, UNIT_GAP);
        if (dx !== 0) { translate(c, dx); cc = shiftContour(cc, dx); }
        mergeContour(acc, cc);
      }
    }

    var pts = u.children.map(function (c) { return memberX(c, c.anchorIdx); });
    var centre = (Math.min.apply(null, pts) + Math.max.apply(null, pts)) / 2;
    u.x = centre - u.width / 2;

    if (u.x < 0) {
      var push = -u.x;
      for (var j = 0; j < u.children.length; j++) translate(u.children[j], push);
      acc = shiftContour(acc, push);
      u.x = 0;
    }

    acc.L[u.depth] = u.x;
    acc.R[u.depth] = u.x + u.width;
    return acc;
  }

  function subtreeSize(u) {
    var n = u.members.length;
    u.children.forEach(function (c) { n += subtreeSize(c); });
    return n;
  }

  var roots = units.filter(function (u) { return !u.parentUnit; });
  roots.forEach(function (u) { u._size = subtreeSize(u); });
  roots.sort(function (a, b) {
    var ac = a.children.length ? 0 : 1, bc = b.children.length ? 0 : 1;
    if (ac !== bc) return ac - bc;
    if (a._size !== b._size) return b._size - a._size;
    return a.depth - b.depth;
  });

  var total = null;
  roots.forEach(function (r) {
    var rc = layoutSub(r);
    if (!total) {
      total = rc;
    } else {
      var dx = packAfter(total, rc, UNIT_GAP * 2);
      if (dx !== 0) { translate(r, dx); rc = shiftContour(rc, dx); }
      mergeContour(total, rc);
    }
  });

  var minX = Infinity, maxX = -Infinity, maxD = 0;
  units.forEach(function (u) {
    minX = Math.min(minX, u.x);
    maxX = Math.max(maxX, u.x + u.width);
    maxD = Math.max(maxD, u.depth);
  });
  if (!isFinite(minX)) { minX = 0; maxX = 0; }
  units.forEach(function (u) { u.x -= minX; });

  var pos = {};
  units.forEach(function (u) {
    u.y = u.depth * (NODE_H + GEN_GAP);
    u.members.forEach(function (m, i) {
      pos[m] = { x: memberX(u, i), y: u.y + NODE_H / 2, unit: u, idx: i };
    });
  });

  return {
    units: units,
    pos: pos,
    width: Math.max(NODE_W, maxX - minX),
    height: (maxD + 1) * (NODE_H + GEN_GAP)
  };
}

/* ---------------------------------------------------------- tree render */

function renderTree() {
  var svg = KW.$('#treeSvg');
  if (!svg) return;

  if (!KW.state.people.length) {
    svg.innerHTML = '';
    KW.$('#treeEmpty').hidden = false;
    KW.$('#treeEmpty').textContent =
      'This save file is empty. Add a person, or import a file.';
    return;
  }

  var groups = KW.computeGroups();
  var shown = groups;
  if (KW.familyFilter !== 'all') {
    var only = groups.filter(function (g) { return g.root === KW.familyFilter; });
    if (only.length) shown = only;
  }

  var hasParent = KW.state.links.some(function (l) { return l.type === 'parent'; });
  KW.$('#treeEmpty').hidden = hasParent;
  if (!hasParent) KW.$('#treeEmpty').textContent = 'No parent \u2192 child links yet.';

  var showSpouse    = KW.$('#treeShowSpouse').checked;
  var showInMarried = KW.$('#treeShowInMarried').checked;
  var showSibling   = KW.$('#treeShowSibling').checked;
  var showDates     = KW.$('#treeShowDates').checked;
  var focusLine     = KW.$('#treeFocusLine').checked;
  var showBands     = shown.length > 1;

  var keep = focusLine ? KW.lineageSet(KW.selectedId) : null;
  function liveNode(id) { return !keep || keep[id]; }
  function liveEdge(a, b) { return !keep || (keep[a] && keep[b]); }

  var depth = computeDepths();
  var pos = {}, bands = [], offsetX = 0, maxY = 0;

  shown.forEach(function (g) {
    var lay = layoutGroup(g.ids, depth);
    lay.units.forEach(function (u) { u.x += offsetX; });
    Object.keys(lay.pos).forEach(function (id) {
      var q = lay.pos[id];
      pos[id] = { x: q.x + offsetX, y: q.y, unit: q.unit, idx: q.idx };
    });
    bands.push({ label: g.label, n: g.ids.length, x0: offsetX, x1: offsetX + lay.width });
    offsetX += lay.width + GROUP_GAP;
    maxY = Math.max(maxY, lay.height);
  });

  var totalW = Math.max(NODE_W, offsetX - GROUP_GAP);
  var edges = '';

  if (showBands) {
    bands.forEach(function (b, i) {
      var cx = (b.x0 + b.x1) / 2;
      edges += '<text class="band-label" x="' + cx + '" y="-30" text-anchor="middle">' +
        KW.esc(b.label) + ' \u00b7 ' + b.n + '</text>';
      if (i > 0) {
        var dx = b.x0 - GROUP_GAP / 2;
        edges += '<path d="M' + dx + ' -48 V' + maxY +
          '" stroke="#28303d" stroke-width="1.5" stroke-dasharray="7 9" fill="none"/>';
      }
    });
  }

  /* descent buses, keyed by parent unit */
  var buses = {}, busOrder = [];
  KW.state.links.forEach(function (l) {
    if (l.type !== 'parent') return;
    var a = pos[l.from], b = pos[l.to];
    if (!a || !b) return;
    var key = a.unit.id;
    if (!buses[key]) {
      buses[key] = { unit: a.unit, kids: {}, from: {} };
      busOrder.push(key);
    }
    buses[key].kids[l.to] = b;
    if (!buses[key].from[l.to]) buses[key].from[l.to] = [];
    buses[key].from[l.to].push(l.from);
  });

  var primaryLane = 0;

  busOrder.forEach(function (key) {
    var g = buses[key], u = g.unit;
    var kidIds = Object.keys(g.kids);
    if (!kidIds.length) return;

    var primary = [], secondary = [];
    kidIds.forEach(function (id) {
      var ku = g.kids[id].unit;
      if (ku && ku.parentUnit === u) primary.push(id);
      else secondary.push(id);
    });

    var startX = u.x + u.width / 2;
    var startY = u.y + NODE_H;

    if (primary.length) {
      var vis = primary.filter(function (id) {
        return g.from[id].some(function (f) { return liveEdge(f, id); });
      });

      if (vis.length) {
        var tops = vis.map(function (id) { return g.kids[id].y - NODE_H / 2; });
        var childTop = Math.min.apply(null, tops);
        if (childTop <= startY + 20) childTop = startY + GEN_GAP;

        var lane = 0.40 + 0.10 * (primaryLane % 3);
        primaryLane++;
        var busY = startY + (childTop - startY) * lane;

        var xs = vis.map(function (id) { return g.kids[id].x; });
        var minx = Math.min.apply(null, xs.concat([startX]));
        var maxx = Math.max.apply(null, xs.concat([startX]));

        var d = 'M' + startX + ' ' + startY + ' V' + busY;
        if (maxx - minx > 0.5) d += ' M' + minx + ' ' + busY + ' H' + maxx;
        vis.forEach(function (id) {
          var c = g.kids[id];
          d += ' M' + c.x + ' ' + busY + ' V' + (c.y - NODE_H / 2);
        });

        edges += '<path class="edge" d="' + d + '" stroke="' +
          KW.LINK_TYPES.parent.color + '" stroke-width="1.8" opacity=".92"/>';
      }
    }

    if (showInMarried && secondary.length) {
      secondary.forEach(function (id, si) {
        if (!g.from[id].some(function (f) { return liveEdge(f, id); })) return;
        var c = g.kids[id];
        var topY = c.y - NODE_H / 2;
        var laneY = topY - 18 - 10 * (si % 3);
        if (laneY <= startY + 14) laneY = startY + 22;
        var d2 = 'M' + startX + ' ' + startY + ' V' + laneY + ' H' + c.x + ' V' + topY;
        edges += '<path class="edge" d="' + d2 + '" stroke="' + KW.IN_MARRIED_COLOR +
          '" stroke-width="1.4" stroke-dasharray="6 5" opacity=".72"><title>' +
          KW.esc(KW.nameOf(id)) + ' \u2014 child of ' +
          KW.esc(u.members.map(KW.nameOf).join(' &amp; ')) + '</title></path>';
      });
    }
  });

  if (showSpouse) {
    KW.state.links.forEach(function (l) {
      if (l.type !== 'spouse') return;
      var a = pos[l.from], b = pos[l.to];
      if (!a || !b || !liveEdge(l.from, l.to)) return;

      var adjacent = (a.unit === b.unit) && Math.abs(a.idx - b.idx) === 1;
      if (adjacent) {
        var left  = a.x < b.x ? a : b;
        var right = a.x < b.x ? b : a;
        edges += '<path class="edge" d="M' + (left.x + NODE_W / 2 - 2) + ' ' + left.y +
          ' H' + (right.x - NODE_W / 2 + 2) + '" stroke="' + KW.LINK_TYPES.spouse.color +
          '" stroke-width="3.4"/>';
      } else {
        var midY = Math.min(a.y, b.y) - NODE_H / 2 - 16;
        edges += '<path class="edge" d="M' + a.x + ' ' + (a.y - NODE_H / 2) +
          ' V' + midY + ' H' + b.x + ' V' + (b.y - NODE_H / 2) +
          '" stroke="' + KW.LINK_TYPES.spouse.color +
          '" stroke-width="1.6" stroke-dasharray="5 4" opacity=".8"/>';
      }
    });
  }

  if (showSibling) {
    KW.state.links.forEach(function (l) {
      if (l.type !== 'sibling') return;
      var a = pos[l.from], b = pos[l.to];
      if (!a || !b || !liveEdge(l.from, l.to)) return;
      var y = Math.max(a.y, b.y) + NODE_H / 2 + 12;
      edges += '<path class="edge" d="M' + a.x + ' ' + (a.y + NODE_H / 2) +
        ' V' + y + ' H' + b.x + ' V' + (b.y + NODE_H / 2) +
        '" stroke="' + KW.LINK_TYPES.sibling.color +
        '" stroke-width="1.4" stroke-dasharray="3 4" opacity=".75"/>';
    });
  }

  /* legend */
  var lx = 0, ly = maxY + 26;
  edges += '<path d="M' + lx + ' ' + ly + ' h26" stroke="' + KW.LINK_TYPES.parent.color +
    '" stroke-width="1.8" fill="none"/>' +
    '<text class="legend" x="' + (lx + 32) + '" y="' + (ly + 4) + '">descent</text>' +
    '<path d="M' + (lx + 112) + ' ' + ly + ' h26" stroke="' + KW.IN_MARRIED_COLOR +
    '" stroke-width="1.4" stroke-dasharray="6 5" fill="none"/>' +
    '<text class="legend" x="' + (lx + 144) + '" y="' + (ly + 4) + '">married in</text>' +
    '<path d="M' + (lx + 244) + ' ' + ly + ' h26" stroke="' + KW.LINK_TYPES.spouse.color +
    '" stroke-width="3.4" fill="none"/>' +
    '<text class="legend" x="' + (lx + 276) + '" y="' + (ly + 4) + '">partners</text>';

  /* nodes */
  var nodes = '';
  KW.state.people.forEach(function (p) {
    var pt = pos[p.id];
    if (!pt) return;

    var col = KW.GENDER_COLOR[p.gender] || KW.GENDER_COLOR.unspecified;
    var cls = 'node';
    if (!KW.matchesSearch(p)) cls += ' dim';
    if (!liveNode(p.id)) cls += ' faded';
    if (p.id === KW.selectedId) cls += ' sel';

    var x = pt.x - NODE_W / 2, y = pt.y - NODE_H / 2;
    var url = KW.avatarUrl(p);
    var clip = 'clip' + p.id;

    nodes += '<g class="' + cls + '" data-id="' + p.id + '">' +
      '<rect x="' + x + '" y="' + y + '" width="' + NODE_W + '" height="' + NODE_H +
      '" rx="9" fill="#1c2330" stroke="' + col + '" stroke-width="1.4"/>' +
      '<rect x="' + x + '" y="' + y + '" width="4" height="' + NODE_H +
      '" rx="2" fill="' + col + '"/>';

    if (url) {
      nodes += '<defs><clipPath id="' + clip + '"><circle cx="' + (x + 26) +
        '" cy="' + (y + NODE_H / 2) + '" r="15"/></clipPath></defs>' +
        '<image href="' + url + '" x="' + (x + 11) + '" y="' + (y + NODE_H / 2 - 15) +
        '" width="30" height="30" clip-path="url(#' + clip +
        ')" preserveAspectRatio="xMidYMid slice"/>';
    } else {
      nodes += '<circle cx="' + (x + 26) + '" cy="' + (y + NODE_H / 2) +
        '" r="15" fill="' + col + '" opacity=".25"/>' +
        '<text x="' + (x + 26) + '" y="' + (y + NODE_H / 2 + 4) +
        '" text-anchor="middle" style="font-size:11px;font-weight:700;fill:' +
        col + '">' + KW.esc(KW.initials(p.name)) + '</text>';
    }

    var sub = showDates ? KW.lifespan(p) : (p.occupation || p.nickname || '');
    var label = p.name.length > 17 ? p.name.slice(0, 16) + '\u2026' : p.name;
    if (sub.length > 20) sub = sub.slice(0, 19) + '\u2026';

    nodes += '<text x="' + (x + 48) + '" y="' + (y + (sub ? 23 : 31)) + '">' +
      KW.esc(label) + '</text>';
    if (sub) {
      nodes += '<text class="meta" x="' + (x + 48) + '" y="' + (y + 38) + '">' +
        KW.esc(sub) + '</text>';
    }

    nodes += '<title>' + KW.esc(p.name) +
      (p.occupation ? ' \u2014 ' + KW.esc(p.occupation) : '') +
      (KW.lifespan(p) ? '\n' + KW.esc(KW.lifespan(p)) : '') + '</title></g>';
  });

  var padTop = showBands ? 76 : 48;
  svg.setAttribute('viewBox',
    '-60 ' + (-padTop) + ' ' + (totalW + 120) + ' ' + (maxY + padTop + 70));
  svg.innerHTML = edges + nodes;

  svg.querySelectorAll('.node').forEach(function (n) {
    n.addEventListener('click', function (e) {
      e.stopPropagation();
      KW.selectPerson(n.dataset.id);
    });
    n.addEventListener('dblclick', function (e) {
      e.stopPropagation();
      KW.openPersonModal(n.dataset.id);
    });
  });

  attachPanZoom(svg);
}

/* ----------------------------------------------------------- web render */

function renderWeb() {
  var svg = KW.$('#webSvg');
  if (!svg) return;

  KW.webPeople = KW.visiblePeople();
  if (!KW.webPeople.length) { svg.innerHTML = ''; return; }

  var W = 900, H = 620;
  var prev = {};
  KW.webNodes.forEach(function (n) { prev[n.id] = n; });

  KW.webNodes = KW.webPeople.map(function (p, i) {
    var old = prev[p.id];
    var ang = (i / KW.webPeople.length) * Math.PI * 2;
    return {
      id: p.id,
      x: old ? old.x : W / 2 + Math.cos(ang) * 200,
      y: old ? old.y : H / 2 + Math.sin(ang) * 200,
      vx: 0, vy: 0, fixed: false
    };
  });

  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  simulate(W, H, 320);
  drawWeb(svg, W, H);
  attachPanZoom(svg);
}

function simulate(W, H, steps) {
  var nodes = KW.webNodes;
  var idx = {};
  nodes.forEach(function (n, i) { idx[n.id] = i; });

  var ls = KW.activeLinks().filter(function (l) {
    return idx[l.from] !== undefined && idx[l.to] !== undefined;
  });
  var n = nodes.length;

  for (var t = 0; t < steps; t++) {
    var cool = 1 - t / steps;

    for (var i = 0; i < n; i++) {
      for (var j = i + 1; j < n; j++) {
        var a = nodes[i], b = nodes[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < 1) { d2 = 1; dx = Math.random() - 0.5; dy = Math.random() - 0.5; }
        var d = Math.sqrt(d2);
        var f = 5200 / d2;
        var fx = (dx / d) * f, fy = (dy / d) * f;
        a.vx -= fx; a.vy -= fy;
        b.vx += fx; b.vy += fy;
      }
    }

    ls.forEach(function (l) {
      var a = nodes[idx[l.from]], b = nodes[idx[l.to]];
      var dx = b.x - a.x, dy = b.y - a.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var rest = KW.LINK_TYPES[l.type].cat === 'family' ? 110 : 165;
      var f = (d - rest) * 0.045;
      var fx = (dx / d) * f, fy = (dy / d) * f;
      a.vx += fx; a.vy += fy;
      b.vx -= fx; b.vy -= fy;
    });

    nodes.forEach(function (p) {
      if (p.fixed) { p.vx = 0; p.vy = 0; return; }
      p.vx += (W / 2 - p.x) * 0.0018;
      p.vy += (H / 2 - p.y) * 0.0018;
      p.vx *= 0.82 * cool + 0.1;
      p.vy *= 0.82 * cool + 0.1;
      p.x += Math.max(-24, Math.min(24, p.vx));
      p.y += Math.max(-24, Math.min(24, p.vy));
      p.x = Math.max(40, Math.min(W - 40, p.x));
      p.y = Math.max(40, Math.min(H - 40, p.y));
    });
  }
}

function drawWeb(svg) {
  var byId = {};
  KW.webNodes.forEach(function (n) { byId[n.id] = n; });

  var defs = '<defs>';
  Object.keys(KW.LINK_TYPES).forEach(function (k) {
    defs += '<marker id="arw-' + k + '" viewBox="0 0 10 10" refX="20" refY="5" ' +
      'markerWidth="5" markerHeight="5" orient="auto-start-reverse">' +
      '<path d="M0 0 L10 5 L0 10 z" fill="' + KW.LINK_TYPES[k].color + '"/></marker>';
  });
  defs += '</defs>';

  var edges = '';
  KW.activeLinks().forEach(function (l) {
    var a = byId[l.from], b = byId[l.to];
    if (!a || !b) return;
    var t = KW.LINK_TYPES[l.type];
    var touches = KW.selectedId && (l.from === KW.selectedId || l.to === KW.selectedId);
    var dim = (KW.selectedId && !touches) ? ' dim' : '';
    var dash = (l.type === 'enemy' || l.type === 'rival') ? ' stroke-dasharray="6 4"' : '';

    edges += '<path class="edge' + dim + '" d="M' + a.x + ' ' + a.y +
      ' L' + b.x + ' ' + b.y + '" stroke="' + t.color +
      '" stroke-width="' + (touches ? 2.6 : 1.5) + '"' + dash +
      (t.directed ? ' marker-end="url(#arw-' + l.type + ')"' : '') + '>' +
      '<title>' + KW.esc(KW.nameOf(l.from)) + ' \u2014 ' + KW.esc(t.label) + ' \u2014 ' +
      KW.esc(KW.nameOf(l.to)) + (l.note ? ' (' + KW.esc(l.note) + ')' : '') +
      '</title></path>';
  });

  var nodes = '';
  KW.webPeople.forEach(function (p) {
    var nd = byId[p.id];
    if (!nd) return;

    var col = KW.GENDER_COLOR[p.gender] || KW.GENDER_COLOR.unspecified;
    var deg = KW.linksOf(p.id).filter(function (l) {
      return KW.typeEnabled[l.type];
    }).length;
    var r = 15 + Math.min(10, deg * 1.6);
    var cls = 'node' + (KW.matchesSearch(p) ? '' : ' dim') +
              (p.id === KW.selectedId ? ' sel' : '');
    var url = KW.avatarUrl(p);
    var clip = 'wclip' + p.id;

    nodes += '<g class="' + cls + '" data-id="' + p.id + '">';

    if (url) {
      nodes += '<defs><clipPath id="' + clip + '"><circle cx="' + nd.x +
        '" cy="' + nd.y + '" r="' + r + '"/></clipPath></defs>' +
        '<image href="' + url + '" x="' + (nd.x - r) + '" y="' + (nd.y - r) +
        '" width="' + (r * 2) + '" height="' + (r * 2) +
        '" clip-path="url(#' + clip + ')" preserveAspectRatio="xMidYMid slice"/>' +
        '<circle cx="' + nd.x + '" cy="' + nd.y + '" r="' + r +
        '" fill="none" stroke="' + col + '" stroke-width="2"/>';
    } else {
      nodes += '<circle cx="' + nd.x + '" cy="' + nd.y + '" r="' + r +
        '" fill="#1c2330" stroke="' + col + '" stroke-width="2"/>' +
        '<text x="' + nd.x + '" y="' + (nd.y + 4) +
        '" text-anchor="middle" style="font-size:11px;font-weight:700;fill:' +
        col + '">' + KW.esc(KW.initials(p.name)) + '</text>';
    }

    nodes += '<text x="' + nd.x + '" y="' + (nd.y + r + 14) +
      '" text-anchor="middle">' + KW.esc(p.name) + '</text>' +
      '<title>' + KW.esc(p.name) + ' \u2014 ' + deg + ' link' +
      (deg === 1 ? '' : 's') + '</title></g>';
  });

  svg.innerHTML = defs + edges + nodes;

  svg.querySelectorAll('.node').forEach(function (g) {
    g.addEventListener('click', function (e) {
      e.stopPropagation();
      KW.selectPerson(g.dataset.id);
    });
    g.addEventListener('dblclick', function (e) {
      e.stopPropagation();
      KW.openPersonModal(g.dataset.id);
    });
  });
}

function renderTypeFilters() {
  var box = KW.$('#typeFilters');
  if (!box) return;

  box.innerHTML = Object.keys(KW.LINK_TYPES).map(function (k) {
    var t = KW.LINK_TYPES[k];
    var count = KW.state.links.filter(function (l) { return l.type === k; }).length;
    return '<button class="tf ' + (KW.typeEnabled[k] ? 'on' : 'off') +
      '" data-type="' + k + '"><span class="dot" style="background:' +
      t.color + '"></span>' + KW.esc(t.short) + ' (' + count + ')</button>';
  }).join('');

  box.querySelectorAll('.tf').forEach(function (b) {
    b.onclick = function () {
      KW.typeEnabled[b.dataset.type] = !KW.typeEnabled[b.dataset.type];
      renderTypeFilters();
      renderWeb();
    };
  });
}

/* -------------------------------------------------------- pan and zoom */

function attachPanZoom(svg) {
  if (svg.dataset.pz) return;
  svg.dataset.pz = '1';

  var panning = false, start = null, vb0 = null;

  svg.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('.node')) return;
    panning = true;
    svg.classList.add('dragging');
    start = { x: e.clientX, y: e.clientY };
    vb0 = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  });

  svg.addEventListener('pointermove', function (e) {
    if (!panning || !vb0) return;
    var r = svg.getBoundingClientRect();
    var dx = (e.clientX - start.x) / r.width * vb0[2];
    var dy = (e.clientY - start.y) / r.height * vb0[3];
    svg.setAttribute('viewBox',
      (vb0[0] - dx) + ' ' + (vb0[1] - dy) + ' ' + vb0[2] + ' ' + vb0[3]);
  });

  function stop() { panning = false; svg.classList.remove('dragging'); }
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointerleave', stop);
  svg.addEventListener('pointercancel', stop);

  svg.addEventListener('wheel', function (e) {
    e.preventDefault();
    zoomSvg(svg, e.deltaY > 0 ? 1.12 : 0.89, e.clientX, e.clientY);
  }, { passive: false });

  var d0 = 0, pvb = null;
  function dist(t) {
    return Math.sqrt(
      Math.pow(t[0].clientX - t[1].clientX, 2) +
      Math.pow(t[0].clientY - t[1].clientY, 2));
  }

  svg.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 2) return;
    d0 = dist(e.touches);
    pvb = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  }, { passive: true });

  svg.addEventListener('touchmove', function (e) {
    if (e.touches.length !== 2 || !pvb || !d0) return;
    e.preventDefault();
    var k = d0 / dist(e.touches);
    var r = svg.getBoundingClientRect();
    var cx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    var cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    var px = (cx - r.left) / r.width, py = (cy - r.top) / r.height;
    var nw = Math.max(80, Math.min(60000, pvb[2] * k));
    var nh = Math.max(80, Math.min(60000, pvb[3] * k));
    svg.setAttribute('viewBox',
      (pvb[0] + (pvb[2] - nw) * px) + ' ' +
      (pvb[1] + (pvb[3] - nh) * py) + ' ' + nw + ' ' + nh);
  }, { passive: false });

  svg.addEventListener('touchend', function (e) {
    if (e.touches.length < 2) { d0 = 0; pvb = null; }
  }, { passive: true });
}

function zoomSvg(svg, k, cx, cy) {
  var vb = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  var r = svg.getBoundingClientRect();
  var px = cx === undefined ? 0.5 : (cx - r.left) / r.width;
  var py = cy === undefined ? 0.5 : (cy - r.top) / r.height;
  var nw = vb[2] * k, nh = vb[3] * k;
  svg.setAttribute('viewBox',
    (vb[0] + (vb[2] - nw) * px) + ' ' + (vb[1] + (vb[3] - nh) * py) +
    ' ' + nw + ' ' + nh);
}

/* ---------------------------------------------------------------- export */

KW.computeDepths = computeDepths;
KW.layoutGroup = layoutGroup;
KW.renderTree = renderTree;
KW.renderWeb = renderWeb;
KW.renderTypeFilters = renderTypeFilters;
KW.attachPanZoom = attachPanZoom;
KW.zoomSvg = zoomSvg;
KW.avatarHtml = avatarHtml;

})(window.KW);
