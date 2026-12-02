/* ======================================================================
   KinWeave \u2014 part 7: private vs shared photos

   private  \u2014 belongs to one person, shows only on their profile
   shared   \u2014 belongs to the family album, can be tagged freely
   ====================================================================== */

window.KW = window.KW || {};

(function (KW) {
'use strict';

var $ = KW.$;
var esc = KW.esc;

/* ---------------------------------------------------------- migration */

function classify() {
  var changed = false;
  KW.state.photos.forEach(function (ph) {
    if (ph.scope === 'private' || ph.scope === 'shared') return;
    if (ph.tags.length === 1) {
      ph.scope = 'private';
      ph.owner = ph.tags[0];
    } else {
      ph.scope = 'shared';
      ph.owner = null;
    }
    changed = true;
  });
  if (changed) KW.save();
}

function isPrivate(ph) { return ph && ph.scope === 'private'; }

function sharedPhotos() {
  return KW.state.photos.filter(function (p) { return !isPrivate(p); });
}

function privateCount() {
  return KW.state.photos.filter(isPrivate).length;
}

/* ----------------------------------------------------------- uploads */

var baseIngest = KW.ingestFiles;

KW.ingestFiles = function (files, tagId) {
  var before = {};
  KW.state.photos.forEach(function (p) { before[p.id] = 1; });

  return baseIngest(files, tagId).then(function (n) {
    KW.state.photos.forEach(function (ph) {
      if (before[ph.id]) return;
      if (tagId) { ph.scope = 'private'; ph.owner = tagId; }
      else { ph.scope = 'shared'; ph.owner = null; }
    });
    KW.save();
    return n;
  });
};

/* tagging a second person promotes a private photo */
var baseTag = KW.tagPhoto;

KW.tagPhoto = function (photoId, personId) {
  var ph = KW.photo(photoId);
  var wasPrivate = isPrivate(ph);
  baseTag(photoId, personId);
  ph = KW.photo(photoId);
  if (!ph) return;
  if (wasPrivate && ph.tags.length > 1) {
    ph.scope = 'shared';
    ph.owner = null;
    KW.toast('More than one person tagged \u2014 moved to the family album.');
  }
};

/* ------------------------------------------------------------- album */

var baseAlbum = KW.renderAlbum;

KW.renderAlbum = function () {
  var all = KW.state.photos;
  var hidden = privateCount();
  KW.state.photos = sharedPhotos();
  try { baseAlbum(); } finally { KW.state.photos = all; }

  var stats = $('#albumStats');
  if (stats && hidden) {
    stats.textContent += ' \u00b7 ' + hidden + ' private (on profiles only)';
  }

  var grid = $('#albumGrid');
  if (grid && !sharedPhotos().length && hidden) {
    grid.innerHTML = '<div class="album-empty"><p><strong>' +
      'No shared photos yet.</strong></p><p>' + hidden + ' private photo' +
      (hidden === 1 ? ' is' : 's are') + ' filed under individual people. ' +
      'Use <em>+ Add photos</em> here for pictures of several people at once.</p></div>';
  }
};

/* ------------------------------------------------------- photo viewer */

var baseView = KW.renderPhotoView;

KW.renderPhotoView = function () {
  baseView();
  if ($('#photoModal').hidden) return;

  var ph = KW.photo(KW.pvList[KW.pvIdx]);
  if (!ph) return;

  var side = $('#pvPeople');
  if (!side) return;

  var old = document.getElementById('pvScope');
  if (old) old.remove();

  var priv = isPrivate(ph);
  var canPrivate = ph.tags.length === 1;

  var row = document.createElement('div');
  row.id = 'pvScope';
  row.className = 'scope-row';
  row.innerHTML = '<span class="muted small">Scope</span>' +
    '<button class="sc' + (priv ? ' on' : '') + '" data-sc="private"' +
      (canPrivate ? '' : ' disabled title="Tag exactly one person first"') +
      '>Private</button>' +
    '<button class="sc' + (priv ? '' : ' on') + '" data-sc="shared">Shared</button>';

  side.parentNode.insertBefore(row, side);

  row.querySelectorAll('[data-sc]').forEach(function (b) {
    b.onclick = function () {
      if (b.disabled) return;
      if (b.dataset.sc === 'private') {
        if (ph.tags.length !== 1) {
          KW.toast('A private photo can only have one person tagged.');
          return;
        }
        ph.scope = 'private';
        ph.owner = ph.tags[0];
        KW.toast('Moved to ' + KW.nameOf(ph.owner) + "'s profile only.");
      } else {
        ph.scope = 'shared';
        ph.owner = null;
        KW.toast('Moved to the family album.');
      }
      KW.save();
      KW.renderPhotoView();
      if (KW.currentView === 'album') KW.renderAlbum();
    };
  });
};

/* ------------------------------------------------------------ picker */

var basePicker = KW.renderPicker;

if (basePicker) {
  KW.renderPicker = function () {
    var all = KW.state.photos;
    KW.state.photos = all.filter(function (p) {
      return !isPrivate(p) || p.owner === KW.pickFor;
    });
    try { basePicker(); } finally { KW.state.photos = all; }
  };
}

/* -------------------------------------------------------------- boot */

KW.isPrivatePhoto = isPrivate;
KW.sharedPhotos = sharedPhotos;

classify();

var baseLoad = KW.loadCurrent;
KW.loadCurrent = function () { baseLoad(); classify(); };

KW.renderAll();

})(window.KW);
