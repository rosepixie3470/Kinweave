/* ======================================================================
   KinWeave \u2014 part 2 of 4
   Relationship queries, mutations, family grouping, lineage focus.
   ====================================================================== */

window.KW = window.KW || {};

(function (KW) {
'use strict';

/* ---------------------------------------------------------------- search */

function matchesSearch(p) {
  if (!KW.searchTerm) return true;
  return [p.name, p.nickname, p.occupation, p.bio].join(' ')
    .toLowerCase().indexOf(KW.searchTerm) !== -1;
}

function photoMatches(ph) {
  if (!KW.searchTerm) return true;
  var names = ph.tags.map(KW.nameOf).join(' ');
  return (ph.title + ' ' + ph.note + ' ' + names)
    .toLowerCase().indexOf(KW.searchTerm) !== -1;
}

/* ----------------------------------------------------------- link lookups */

function linksOf(id) {
  return KW.state.links.filter(function (l) {
    return l.from === id || l.to === id;
  });
}

function parentsOf(id) {
  return KW.state.links.filter(function (l) {
    return l.type === 'parent' && l.to === id;
  }).map(function (l) { return l.from; });
}

function childrenOf(id) {
  return KW.state.links.filter(function (l) {
    return l.type === 'parent' && l.from === id;
  }).map(function (l) { return l.to; });
}

function partnersOf(id) {
  var out = [];
  KW.state.links.forEach(function (l) {
    if (l.type !== 'spouse') return;
    if (l.from === id) out.push(l.to);
    else if (l.to === id) out.push(l.from);
  });
  return out;
}

function activeLinks() {
  return KW.state.links.filter(function (l) { return KW.typeEnabled[l.type]; });
}

/* --------------------------------------------------------------- mutation */

function createsCycle(parentId, childId) {
  var seen = {}, stack = [parentId];
  while (stack.length) {
    var cur = stack.pop();
    if (cur === childId) return true;
    if (seen[cur]) continue;
    seen[cur] = 1;
    parentsOf(cur).forEach(function (p) { stack.push(p); });
  }
  return false;
}

function addLink(type, from, to, note) {
  if (!type || !from || !to || from === to) return false;

  var dup = KW.state.links.some(function (l) {
    return l.type === type && (
      (l.from === from && l.to === to) ||
      (!KW.LINK_TYPES[type].directed && l.from === to && l.to === from));
  });
  if (dup) { KW.toast('That relationship already exists.'); return false; }

  if (type === 'parent' && createsCycle(from, to)) {
    KW.toast('That would create a loop in the tree.');
    return false;
  }

  KW.state.links.push({
    id: KW.uid('l'), type: type, from: from, to: to, note: note || ''
  });
  return true;
}

function removeLink(id) {
  KW.state.links = KW.state.links.filter(function (l) { return l.id !== id; });
}

function removePerson(id) {
  KW.state.people = KW.state.people.filter(function (p) { return p.id !== id; });
  KW.state.links = KW.state.links.filter(function (l) {
    return l.from !== id && l.to !== id;
  });
  KW.state.photos.forEach(function (x) {
    x.tags = x.tags.filter(function (t) { return t !== id; });
  });
  if (KW.selectedId === id) KW.selectedId = null;
  KW.reindex();
}

/* ------------------------------------------------------------ family sets */

function computeGroups() {
  var uf = {};
  KW.state.people.forEach(function (p) { uf[p.id] = p.id; });

  function find(x) { while (uf[x] !== x) { uf[x] = uf[uf[x]]; x = uf[x]; } return x; }
  function uni(a, b) { a = find(a); b = find(b); if (a !== b) uf[a] = b; }

  KW.state.links.forEach(function (l) {
    if (!KW.FAMILY_LINKS[l.type]) return;
    if (uf[l.from] === undefined || uf[l.to] === undefined) return;
    uni(l.from, l.to);
  });

  var buckets = {};
  KW.state.people.forEach(function (p) {
    var r = find(p.id);
    if (!buckets[r]) buckets[r] = [];
    buckets[r].push(p.id);
  });

  var out = Object.keys(buckets).map(function (r) {
    return { root: r, ids: buckets[r], label: groupLabel(buckets[r]) };
  });

  out.sort(function (a, b) {
    return (b.ids.length - a.ids.length) || a.label.localeCompare(b.label);
  });
  return out;
}

function groupLabel(ids) {
  var counts = {};
  ids.forEach(function (id) {
    var p = KW.person(id);
    if (!p) return;
    var parts = String(p.name).trim().split(/\s+/);
    if (parts.length > 1) {
      var s = parts[parts.length - 1];
      counts[s] = (counts[s] || 0) + 1;
    }
  });

  var best = null, bn = 1;
  Object.keys(counts).forEach(function (s) {
    if (counts[s] > bn) { bn = counts[s]; best = s; }
  });
  if (best) return best;

  var top = null, tn = -1;
  ids.forEach(function (id) {
    var n = linksOf(id).length;
    if (n > tn) { tn = n; top = id; }
  });
  return top ? KW.nameOf(top) : 'Family';
}

function groupOfPerson(groups, id) {
  for (var i = 0; i < groups.length; i++) {
    if (groups[i].ids.indexOf(id) !== -1) return groups[i];
  }
  return null;
}

function renderFamilySelects() {
  var groups = computeGroups();

  if (KW.familyFilter !== 'all') {
    var ok = groups.some(function (g) { return g.root === KW.familyFilter; });
    if (!ok) KW.familyFilter = 'all';
  }

  var html = '<option value="all">All families (' + groups.length + ')</option>' +
    groups.map(function (g) {
      return '<option value="' + g.root + '">' + KW.esc(g.label) +
        ' \u00b7 ' + g.ids.length + '</option>';
    }).join('');

  ['#treeFamily', '#webFamily'].forEach(function (sel) {
    var el = KW.$(sel);
    if (!el) return;
    el.innerHTML = html;
    el.value = KW.familyFilter;
  });

  return groups;
}

function visiblePeople() {
  if (KW.familyFilter === 'all') return KW.state.people;

  var groups = computeGroups(), g = null;
  for (var i = 0; i < groups.length; i++) {
    if (groups[i].root === KW.familyFilter) { g = groups[i]; break; }
  }
  if (!g) return KW.state.people;

  var set = {};
  g.ids.forEach(function (x) { set[x] = 1; });
  return KW.state.people.filter(function (p) { return set[p.id]; });
}

function focusFamilyOf(id) {
  if (!id) { KW.toast('Select someone first.'); return; }
  var g = groupOfPerson(computeGroups(), id);
  if (!g) { KW.toast('Could not find that family.'); return; }
  KW.familyFilter = g.root;
  KW.webNodes = [];
  KW.renderAll();
  KW.toast('Showing the ' + g.label + ' family (' + g.ids.length + ' people).');
}

/* ---------------------------------------------------------------- lineage */

function lineageSet(id) {
  if (!id) return null;
  var keep = {};

  function up(x) {
    if (keep[x]) return;
    keep[x] = 1;
    partnersOf(x).forEach(function (s) { keep[s] = 1; });
    parentsOf(x).forEach(up);
  }
  function down(x) {
    if (keep[x] === 2) return;
    keep[x] = 2;
    partnersOf(x).forEach(function (s) { if (!keep[s]) keep[s] = 1; });
    childrenOf(x).forEach(down);
  }

  up(id);
  down(id);
  keep[id] = 2;
  return keep;
}

/* ----------------------------------------------------------------- export */

KW.matchesSearch = matchesSearch;
KW.photoMatches = photoMatches;
KW.linksOf = linksOf;
KW.parentsOf = parentsOf;
KW.childrenOf = childrenOf;
KW.partnersOf = partnersOf;
KW.activeLinks = activeLinks;
KW.createsCycle = createsCycle;
KW.addLink = addLink;
KW.removeLink = removeLink;
KW.removePerson = removePerson;
KW.computeGroups = computeGroups;
KW.groupLabel = groupLabel;
KW.groupOfPerson = groupOfPerson;
KW.renderFamilySelects = renderFamilySelects;
KW.visiblePeople = visiblePeople;
KW.focusFamilyOf = focusFamilyOf;
KW.lineageSet = lineageSet;

})(window.KW);
