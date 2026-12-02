/* ======================================================================
   KinWeave \u2014 part 6: profile navigation
   ====================================================================== */

window.KW = window.KW || {};

(function (KW) {
'use strict';

var $ = KW.$;
var hist = [];
var lock = false;
var last = null;

function narrow() { return window.matchMedia('(max-width:1100px)').matches; }

function openSheet() {
  $('#sidebar').classList.remove('open');
  $('#detailPanel').classList.add('open');
  $('#drawerScrim').hidden = false;
}

function closeSheet() {
  $('#detailPanel').classList.remove('open');
  $('#sidebar').classList.remove('open');
  $('#drawerScrim').hidden = true;
}

function orderedIds() {
  return KW.state.people.slice()
    .filter(function (p) { return KW.matchesSearch(p); })
    .sort(function (a, b) { return a.name.localeCompare(b.name); })
    .map(function (p) { return p.id; });
}

function step(delta) {
  var ids = orderedIds();
  if (!ids.length) return;
  var i = ids.indexOf(KW.selectedId);
  i = (i < 0) ? 0 : (i + delta + ids.length) % ids.length;
  KW.selectPerson(ids[i]);
}

function goBack() {
  if (!hist.length) return;
  lock = true;
  KW.selectPerson(hist.pop());
}

function track() {
  if (KW.selectedId && KW.selectedId !== last) {
    if (last && !lock) {
      hist.push(last);
      if (hist.length > 40) hist.shift();
    }
    last = KW.selectedId;
  }
  lock = false;
}

function decorate() {
  var body = $('#detailBody');
  if (!body || body.hidden) return;
  if (body.querySelector('.d-nav')) return;

  var p = KW.person(KW.selectedId);
  if (!p) return;

  track();

  var ids = orderedIds();
  var i = ids.indexOf(p.id);
  var pos = (i >= 0) ? (i + 1) + ' / ' + ids.length : '';

  var nav = document.createElement('div');
  nav.className = 'd-nav';
  nav.innerHTML =
    '<button data-nav="back"' + (hist.length ? '' : ' disabled') +
      '>\u2039 Back</button>' +
    '<button data-nav="prev" title="Previous person">\u2039</button>' +
    '<button data-nav="next" title="Next person">\u203a</button>' +
    '<span class="pos">' + pos + '</span>';

  body.insertBefore(nav, body.firstChild);

  nav.querySelectorAll('[data-nav]').forEach(function (b) {
    b.onclick = function () {
      var k = b.dataset.nav;
      if (k === 'back') goBack();
      else if (k === 'prev') step(-1);
      else step(1);
    };
  });
}

var body = $('#detailBody');
if (body) {
  new MutationObserver(function () { decorate(); })
    .observe(body, { childList:true });
  decorate();
}

var origSelect = KW.selectPerson;
KW.selectPerson = function (id) {
  origSelect(id);
  decorate();
  if (narrow()) openSheet();
};

var grip = $('#sheetGrip');
if (grip) {
  var y0 = null;
  grip.addEventListener('pointerdown', function (e) {
    y0 = e.clientY;
    try { grip.setPointerCapture(e.pointerId); } catch (x) {}
  });
  grip.addEventListener('pointerup', function (e) {
    if (y0 === null) return;
    var dy = e.clientY - y0;
    y0 = null;
    if (dy > 40 || Math.abs(dy) < 6) closeSheet();
  });
}

var panel = $('#detailPanel');
if (panel) {
  var sx = null, sy = null;
  panel.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { sx = null; return; }
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  }, { passive:true });
  panel.addEventListener('touchend', function (e) {
    if (sx === null || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - sx;
    var dy = e.changedTouches[0].clientY - sy;
    sx = null;
    if (dx > 70 && Math.abs(dy) < 50) closeSheet();
  }, { passive:true });
}

document.addEventListener('keydown', function (e) {
  if (!$('#photoModal').hidden || !$('#cropModal').hidden) return;
  if ($('#detailBody').hidden) return;
  var t = (document.activeElement || {}).tagName;
  if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
  if (e.key === '[') step(-1);
  if (e.key === ']') step(1);
});

KW.openDetailSheet = openSheet;
KW.closeDetailSheet = closeSheet;
KW.stepPerson = step;
KW.booted = true;

})(window.KW);
