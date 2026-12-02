/* ======================================================================
   KinWeave \u2014 part 4 of 4
   Panels, modals, album, photo viewer, import, event wiring, boot.
   ====================================================================== */

window.KW = window.KW || {};

(function (KW) {
'use strict';

var $ = KW.$;
var $$ = KW.$$;
var esc = KW.esc;

/* ======================================================================
   Top level render
   ====================================================================== */

function renderAll() {
  KW.reindex();
  renderWorldSelect();
  renderPeopleList();
  renderDetail();
  KW.renderFamilySelects();
  KW.renderTypeFilters();
  if (KW.currentView === 'tree') KW.renderTree();
  if (KW.currentView === 'web') KW.renderWeb();
  if (KW.currentView === 'album') renderAlbum();
  if (KW.currentView === 'directory') renderDirectory();
}

function persistAndRender() { KW.save(); renderAll(); }

function renderWorldSelect() {
  var el = $('#worldSel');
  if (!el) return;
  el.innerHTML = KW.meta.worlds.map(function (w) {
    return '<option value="' + w.id + '">' + esc(w.name) + '</option>';
  }).join('');
  el.value = KW.meta.current;
}

/* ======================================================================
   People list and selection
   ====================================================================== */

function renderPeopleList() {
  var ul = $('#peopleList');
  if (!ul) return;

  $('#peopleCount').textContent = KW.state.people.length;

  var sorted = KW.state.people.slice().sort(function (a, b) {
    return a.name.localeCompare(b.name);
  });

  ul.innerHTML = sorted.map(function (p) {
    var cls = (p.id === KW.selectedId ? 'sel ' : '') +
              (KW.matchesSearch(p) ? '' : 'dim');
    var sub = p.nickname || KW.lifespan(p) || p.occupation || '';
    return '<li class="' + cls + '" data-id="' + p.id + '">' +
      KW.avatarHtml(p, 'avatar') +
      '<span style="min-width:0"><span class="pl-name">' + esc(p.name) + '</span>' +
      (sub ? '<br><span class="pl-sub">' + esc(sub) + '</span>' : '') +
      '</span></li>';
  }).join('');

  $$('#peopleList li').forEach(function (li) {
    li.addEventListener('click', function () { selectPerson(li.dataset.id); });
    li.addEventListener('dblclick', function () { openPersonModal(li.dataset.id); });
  });
}

function selectPerson(id) {
  KW.selectedId = id;
  renderPeopleList();
  renderDetail();

  if (KW.currentView === 'tree') {
    if ($('#treeFocusLine').checked) KW.renderTree();
    else markSelection('#treeSvg');
  }
  if (KW.currentView === 'web') KW.renderWeb();
}

function markSelection(sel) {
  var svg = $(sel);
  if (!svg) return;
  svg.querySelectorAll('.node').forEach(function (n) {
    if (n.dataset.id === KW.selectedId) n.classList.add('sel');
    else n.classList.remove('sel');
  });
}

/* ======================================================================
   Detail panel
   ====================================================================== */

function renderDetail() {
  var empty = $('#detailEmpty'), body = $('#detailBody');
  if (!empty || !body) return;

  var p = KW.person(KW.selectedId);
  if (!p) {
    empty.hidden = false;
    body.hidden = true;
    body.innerHTML = '';
    return;
  }
  empty.hidden = true;
  body.hidden = false;

  var html = '<div class="d-head">' + KW.avatarHtml(p, 'avatar') +
    '<div><h3>' + esc(p.name) + '</h3>' +
    (p.nickname ? '<div class="sub">' + esc(p.nickname) + '</div>' : '') +
    (KW.lifespan(p) ? '<div class="sub">' + esc(KW.lifespan(p)) + '</div>' : '') +
    '</div></div>';

  html += '<div class="d-actions">' +
    '<button class="btn tiny" id="dEdit">Edit</button>' +
    '<button class="btn tiny" id="dLink">Add link</button>' +
    '<button class="btn tiny" id="dFocus">Focus family</button>' +
    '<button class="btn tiny danger ghost" id="dDel">Delete</button></div>';

  var facts = [];
  if (p.gender && p.gender !== 'unspecified') facts.push(['Gender', p.gender]);
  if (p.occupation) facts.push(['Role', p.occupation]);
  if (p.birth) facts.push(['Born', p.birth]);
  if (p.death) facts.push(['Died', p.death]);

  if (facts.length) {
    html += '<div class="d-section"><h4>Details</h4><dl class="d-facts">' +
      facts.map(function (f) {
        return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>';
      }).join('') + '</dl></div>';
  }

  if (p.bio) {
    html += '<div class="d-section"><h4>Notes</h4><div class="d-bio">' +
      esc(p.bio) + '</div></div>';
  }

  var mine = KW.linksOf(p.id);
  if (mine.length) {
    html += '<div class="d-section"><h4>Relationships (' + mine.length + ')</h4>';
    Object.keys(KW.LINK_TYPES).forEach(function (type) {
      var t = KW.LINK_TYPES[type];
      var rows = mine.filter(function (l) { return l.type === type; });
      if (!rows.length) return;

      html += '<div class="rel-group"><div class="rel-label">' +
        '<span class="dot" style="background:' + t.color + '"></span>' +
        esc(t.label) + '</div>';

      rows.forEach(function (l) {
        var otherId = l.from === p.id ? l.to : l.from;
        var role = '';
        if (t.directed) {
          role = l.from === p.id
            ? ' (' + t.toLabel.toLowerCase() + ')'
            : ' (' + t.fromLabel.toLowerCase() + ')';
        }
        html += '<div class="rel-item"><span>' +
          '<span class="nm" data-goto="' + otherId + '">' +
          esc(KW.nameOf(otherId)) + '</span>' +
          '<span class="note">' + esc(role) +
          (l.note ? ' \u2014 ' + esc(l.note) : '') + '</span></span>' +
          '<button class="x" data-unlink="' + l.id + '">&times;</button></div>';
      });
      html += '</div>';
    });
    html += '</div>';
  }

  var mp = KW.photosOf(p.id);
  html += '<div class="d-section"><h4>Photos (' + mp.length + ')</h4>';
  if (mp.length) {
    html += '<div class="d-photos">' + mp.map(function (ph) {
      return '<img src="' + ph.src + '" data-photo="' + ph.id + '" alt="">';
    }).join('') + '</div>';
  } else {
    html += '<p class="muted small">Not in any photo yet. Add them from the ' +
            'Album tab or from Edit.</p>';
  }
  html += '</div>';

  body.innerHTML = html;

  $('#dEdit').onclick = function () { openPersonModal(p.id); };
  $('#dLink').onclick = function () { openLinkModal(p.id); };
  $('#dFocus').onclick = function () { KW.focusFamilyOf(p.id); };
  $('#dDel').onclick = function () {
    if (confirm('Delete ' + p.name + ' and all their relationships?\n\n' +
                'Photos stay in the album.')) {
      KW.removePerson(p.id);
      persistAndRender();
      KW.toast('Deleted.');
    }
  };

  body.querySelectorAll('[data-goto]').forEach(function (el) {
    el.onclick = function () { selectPerson(el.dataset.goto); };
  });
  body.querySelectorAll('[data-unlink]').forEach(function (el) {
    el.onclick = function () { KW.removeLink(el.dataset.unlink); persistAndRender(); };
  });
  body.querySelectorAll('[data-photo]').forEach(function (el) {
    el.onclick = function () {
      openPhoto(el.dataset.photo, mp.map(function (x) { return x.id; }));
    };
  });
}

/* ======================================================================
   Album
   ====================================================================== */

function renderAlbum() {
  var grid = $('#albumGrid');
  if (!grid) return;

  var untaggedOnly = $('#albumUntagged').checked;

  var tagged = 0;
  KW.state.photos.forEach(function (x) { if (x.tags.length) tagged++; });

  $('#albumStats').textContent =
    KW.state.photos.length + ' photo' + (KW.state.photos.length === 1 ? '' : 's') +
    ' \u00b7 ' + tagged + ' tagged \u00b7 ' +
    (KW.state.photos.length - tagged) + ' untagged';

  var list = KW.state.photos.filter(function (x) {
    if (untaggedOnly && x.tags.length) return false;
    return KW.photoMatches(x);
  });

  if (!KW.state.photos.length) {
    grid.innerHTML = '<div class="album-empty"><p><strong>The album is empty.</strong></p>' +
      '<p>Use <em>+ Add photos</em> above. Upload a group shot once, then tag ' +
      'everyone in it \u2014 it will appear on each of their profiles without ' +
      'being stored more than once.</p></div>';
    return;
  }

  if (!list.length) {
    grid.innerHTML = '<div class="album-empty"><p>No photos match.</p></div>';
    return;
  }

  var ids = list.map(function (x) { return x.id; });

  grid.innerHTML = list.map(function (ph) {
    var names = ph.tags.map(KW.nameOf);
    var shown = names.slice(0, 3).join(', ') +
      (names.length > 3 ? ' +' + (names.length - 3) : '');
    return '<div class="acard" data-id="' + ph.id + '">' +
      '<div class="acard-img"><img src="' + ph.src + '" alt="">' +
      '<span class="acard-badge' + (ph.tags.length ? '' : ' none') + '">' +
      (ph.tags.length ? ph.tags.length + ' tagged' : 'untagged') + '</span></div>' +
      '<div class="acard-body"><strong>' +
      esc(ph.title || 'Untitled') + '</strong><span>' +
      esc(shown || 'Nobody tagged yet') + '</span></div></div>';
  }).join('');

  grid.querySelectorAll('.acard').forEach(function (c) {
    c.onclick = function () { openPhoto(c.dataset.id, ids); };
  });
}

/* ======================================================================
   Photo viewer
   ====================================================================== */

function openPhoto(id, list) {
  KW.pvList = (list && list.length)
    ? list.slice()
    : KW.state.photos.map(function (x) { return x.id; });
  KW.pvIdx = Math.max(0, KW.pvList.indexOf(id));
  renderPhotoView();
  $('#photoModal').hidden = false;
}

function renderPhotoView() {
  if (!KW.pvList.length) { $('#photoModal').hidden = true; return; }

  KW.pvIdx = (KW.pvIdx + KW.pvList.length) % KW.pvList.length;
  var ph = KW.photo(KW.pvList[KW.pvIdx]);
  if (!ph) { $('#photoModal').hidden = true; return; }

  $('#pvImg').src = ph.src;
  $('#pvCount').textContent = (KW.pvIdx + 1) + ' / ' + KW.pvList.length;
  $('#pvHead').textContent = ph.title || 'Photo';
  $('#pvTitle').value = ph.title || '';
  $('#pvNote').value = ph.note || '';
  $('#pvPrev').hidden = KW.pvList.length < 2;
  $('#pvNext').hidden = KW.pvList.length < 2;

  var box = $('#pvPeople');
  if (!ph.tags.length) {
    box.innerHTML = '<p class="pv-none">Nobody tagged yet. Use the dropdown below ' +
      'to add everyone who appears in this picture.</p>';
  } else {
    box.innerHTML = ph.tags.map(function (pid) {
      var p = KW.person(pid);
      if (!p) return '';
      var first = KW.photosOf(pid)[0] || {};
      var isAv = (p.avatar === ph.id) || (!p.avatar && first.id === ph.id);
      return '<div class="tag-row">' + KW.avatarHtml(p, 'avatar') +
        '<span class="nm" data-goto="' + pid + '">' + esc(p.name) +
        (p.nickname ? '<span class="sub">' + esc(p.nickname) + '</span>' : '') +
        '</span>' +
        '<button class="star' + (isAv ? ' on' : '') + '" data-av="' + pid +
        '" title="Use as their portrait">' + (isAv ? '\u2605' : '\u2606') + '</button>' +
        '<button class="x" data-untag="' + pid + '" title="Remove tag">&times;</button>' +
        '</div>';
    }).join('');
  }

  var sel = $('#pvAdd');
  var avail = KW.state.people.filter(function (p) {
    return ph.tags.indexOf(p.id) === -1;
  }).sort(function (a, b) { return a.name.localeCompare(b.name); });

  sel.innerHTML = '<option value="">\u2014 choose a person \u2014</option>' +
    avail.map(function (p) {
      return '<option value="' + p.id + '">' + esc(p.name) + '</option>';
    }).join('');

  box.querySelectorAll('[data-goto]').forEach(function (el) {
    el.onclick = function () {
      selectPerson(el.dataset.goto);
      $('#photoModal').hidden = true;
      var d = $('#detailPanel');
      if (window.matchMedia('(max-width:1100px)').matches) d.classList.add('open');
      $('#drawerScrim').hidden = !d.classList.contains('open');
    };
  });

  box.querySelectorAll('[data-av]').forEach(function (el) {
    el.onclick = function () {
      var p = KW.person(el.dataset.av);
      if (!p) return;
      p.avatar = (p.avatar === ph.id) ? null : ph.id;
      KW.save();
      renderPhotoView();
      renderPeopleList();
      renderDetail();
    };
  });

  box.querySelectorAll('[data-untag]').forEach(function (el) {
    el.onclick = function () {
      KW.untagPhoto(ph.id, el.dataset.untag);
      KW.save();
      renderPhotoView();
      renderPeopleList();
      renderDetail();
      if (KW.currentView === 'album') renderAlbum();
    };
  });
}

/* ======================================================================
   Photo picker
   ====================================================================== */

function openPicker(personId) {
  KW.pickFor = personId;
  var p = KW.person(personId);
  $('#pickTitle').textContent = 'Photos of ' + (p ? p.name : 'this person');
  renderPicker();
  $('#pickModal').hidden = false;
}

function renderPicker() {
  var grid = $('#pickGrid');
  if (!KW.state.photos.length) {
    grid.innerHTML = '<p class="muted small" style="padding:8px">' +
      'The album is empty. Upload something first.</p>';
    return;
  }

  grid.innerHTML = KW.state.photos.map(function (ph) {
    var on = ph.tags.indexOf(KW.pickFor) !== -1;
    return '<div class="pick-item' + (on ? ' on' : '') + '" data-id="' + ph.id + '">' +
      '<img src="' + ph.src + '" alt="">' +
      (on ? '<span class="mk">\u2713</span>' : '') + '</div>';
  }).join('');

  grid.querySelectorAll('.pick-item').forEach(function (it) {
    it.onclick = function () {
      var ph = KW.photo(it.dataset.id);
      if (!ph) return;
      if (ph.tags.indexOf(KW.pickFor) !== -1) KW.untagPhoto(ph.id, KW.pickFor);
      else KW.tagPhoto(ph.id, KW.pickFor);
      KW.save();
      renderPicker();
      renderPhotoStrip();
      renderPeopleList();
      renderDetail();
    };
  });
}

/* ======================================================================
   Save file manager
   ====================================================================== */

function openSaves() {
  renderSaves();
  $('#savesModal').hidden = false;
}

function renderSaves() {
  var box = $('#savesList');
  if (!box) return;

  var rows = KW.meta.worlds.slice().sort(function (a, b) {
    return (b.updated || 0) - (a.updated || 0);
  });

  box.innerHTML = rows.map(function (w) {
    var cur = w.id === KW.meta.current;
    return '<div class="save-row' + (cur ? ' cur' : '') + '">' +
      '<div class="save-top"><strong>' + esc(w.name) + '</strong>' +
      (cur ? '<span class="save-pill">open</span>' : '') + '</div>' +
      '<div class="save-meta">' + (w.n || 0) + ' people \u00b7 ' +
      (w.l || 0) + ' links \u00b7 ' + (w.ph || 0) + ' photos \u00b7 ' +
      KW.fmtDate(w.updated) + '</div>' +
      '<div class="save-acts">' +
      (cur ? '' : '<button class="btn tiny primary" data-open="' + w.id + '">Open</button>') +
      '<button class="btn tiny" data-ren="' + w.id + '">Rename</button>' +
      '<button class="btn tiny" data-dup="' + w.id + '">Duplicate</button>' +
      '<button class="btn tiny" data-exp="' + w.id + '">Export</button>' +
      '<button class="btn tiny danger ghost" data-del="' + w.id + '">Delete</button>' +
      '</div></div>';
  }).join('');

  box.querySelectorAll('[data-open]').forEach(function (b) {
    b.onclick = function () { KW.switchWorld(b.dataset.open); renderSaves(); };
  });

  box.querySelectorAll('[data-ren]').forEach(function (b) {
    b.onclick = function () {
      var w = KW.worldMeta(b.dataset.ren);
      if (!w) return;
      var n = prompt('Name for this save file:', w.name);
      if (n === null) return;
      w.name = n.trim() || w.name;
      var d = KW.readWorld(w.id);
      if (d) { d.name = w.name; KW.writeWorld(w.id, d); }
      KW.writeMeta();
      renderSaves();
      renderWorldSelect();
    };
  });

  box.querySelectorAll('[data-dup]').forEach(function (b) {
    b.onclick = function () {
      var w = KW.worldMeta(b.dataset.dup);
      if (!w) return;
      if (w.id === KW.meta.current) KW.save();
      var d = KW.readWorld(w.id);
      if (!d) { KW.toast('Could not read that save.'); return; }
      var id = KW.createWorld(w.name + ' (copy)', d);
      if (id) { renderSaves(); renderWorldSelect(); KW.toast('Duplicated.'); }
    };
  });

  box.querySelectorAll('[data-exp]').forEach(function (b) {
    b.onclick = function () { KW.exportWorld(b.dataset.exp); };
  });

  box.querySelectorAll('[data-del]').forEach(function (b) {
    b.onclick = function () {
      var w = KW.worldMeta(b.dataset.del);
      if (!w) return;
      if (!confirm('Delete the save file \u201c' + w.name + '\u201d?\n\n' +
                   (w.n || 0) + ' people and ' + (w.ph || 0) +
                   ' photos will be gone for good.')) return;
      KW.deleteWorld(w.id);
      renderSaves();
      renderAll();
      KW.toast('Save file deleted.');
    };
  });

  var used = KW.storageBytes();
  var pct = Math.min(100, Math.round(used / KW.STORAGE_BUDGET * 100));
  var bar = $('#storeBar');
  bar.className = 'bar' + (pct > 90 ? ' full' : (pct > 70 ? ' warn' : ''));
  bar.firstChild.style.width = pct + '%';

  $('#storageInfo').textContent =
    KW.fmtBytes(used) + ' used of roughly ' + KW.fmtBytes(KW.STORAGE_BUDGET) +
    ' (' + pct + '%). Photos are the bulk of this. ' +
    (pct > 70 ? 'Export a backup soon and trim some photos.'
              : 'Export backups now and then \u2014 browser storage can be cleared.');
}

/* ======================================================================
   Directory
   ====================================================================== */

function renderDirectory() {
  var tb = $('#dirBody');
  if (!tb) return;

  var rows = KW.state.people.slice().sort(function (a, b) {
    var k = KW.dirSort.key, av, bv;
    if (k === 'links') {
      av = KW.linksOf(a.id).length;
      bv = KW.linksOf(b.id).length;
    } else if (k === 'photos') {
      av = KW.photosOf(a.id).length;
      bv = KW.photosOf(b.id).length;
    } else {
      av = String(a[k] || '').toLowerCase();
      bv = String(b[k] || '').toLowerCase();
    }
    if (av < bv) return -KW.dirSort.dir;
    if (av > bv) return KW.dirSort.dir;
    return 0;
  });

  tb.innerHTML = rows.map(function (p) {
    return '<tr data-id="' + p.id + '" style="' +
      (KW.matchesSearch(p) ? '' : 'opacity:.3') + '">' +
      '<td>' + esc(p.name) +
      (p.nickname ? ' <span class="muted small">&ldquo;' + esc(p.nickname) +
        '&rdquo;</span>' : '') + '</td>' +
      '<td class="muted">' +
      esc(p.gender === 'unspecified' ? '\u2014' : p.gender) + '</td>' +
      '<td class="muted">' + esc(p.birth || '\u2014') + '</td>' +
      '<td class="muted">' + esc(p.death || '\u2014') + '</td>' +
      '<td class="muted">' + esc(p.occupation || '\u2014') + '</td>' +
      '<td>' + KW.linksOf(p.id).length + '</td>' +
      '<td>' + KW.photosOf(p.id).length + '</td>' +
      '<td><button class="btn tiny" data-edit="' + p.id + '">Edit</button></td></tr>';
  }).join('');

  tb.querySelectorAll('tr').forEach(function (tr) {
    tr.onclick = function () { selectPerson(tr.dataset.id); };
  });
  tb.querySelectorAll('[data-edit]').forEach(function (b) {
    b.onclick = function (e) { e.stopPropagation(); openPersonModal(b.dataset.edit); };
  });
}

/* ======================================================================
   Person and relationship modals
   ====================================================================== */

function openPersonModal(id) {
  KW.editingId = id || null;
  KW.editingIsNew = !id;

  var p = id ? KW.person(id) : null;
  $('#personModalTitle').textContent = p ? 'Edit person' : 'Add person';
  $('#pName').value = p ? p.name : '';
  $('#pNick').value = p ? (p.nickname || '') : '';
  $('#pGender').value = p ? (p.gender || 'unspecified') : 'unspecified';
  $('#pOccupation').value = p ? (p.occupation || '') : '';
  $('#pBirth').value = p ? (p.birth || '') : '';
  $('#pDeath').value = p ? (p.death || '') : '';
  $('#pBio').value = p ? (p.bio || '') : '';
  $('#btnDeletePerson').hidden = !p;

  renderPhotoStrip();
  $('#personModal').hidden = false;
}

function renderPhotoStrip() {
  var strip = $('#photoStrip');
  var hint = $('#photoHint');
  var up = $('#lblUpload');
  var link = $('#btnLinkExisting');
  if (!strip) return;

  if (KW.editingIsNew || !KW.editingId) {
    up.style.display = 'none';
    link.style.display = 'none';
    hint.textContent = 'Save this person first, then you can add or tag photos.';
    strip.innerHTML = '';
    return;
  }

  up.style.display = '';
  link.style.display = '';
  hint.textContent = 'Photo changes apply immediately. \u2606 sets the portrait, ' +
                     '\u00d7 removes the tag (the photo stays in the album).';

  var p = KW.person(KW.editingId);
  var mine = KW.photosOf(KW.editingId);

  if (!mine.length) {
    strip.innerHTML = '<span class="muted small">Not in any photo yet.</span>';
    return;
  }

  var avId = (KW.avatarPhoto(p) || {}).id;

  strip.innerHTML = mine.map(function (ph) {
    return '<div class="ps-item' + (ph.id === avId ? ' is-avatar' : '') + '">' +
      '<img src="' + ph.src + '" data-open="' + ph.id + '" alt="">' +
      '<button class="star" data-av="' + ph.id + '" title="Use as portrait">' +
      (ph.id === avId ? '\u2605' : '\u2606') + '</button>' +
      '<button class="x" data-untag="' + ph.id + '" title="Remove tag">&times;</button>' +
      '</div>';
  }).join('');

  strip.querySelectorAll('[data-open]').forEach(function (im) {
    im.onclick = function () {
      openPhoto(im.dataset.open, mine.map(function (x) { return x.id; }));
    };
  });
  strip.querySelectorAll('[data-av]').forEach(function (b) {
    b.onclick = function () {
      p.avatar = (p.avatar === b.dataset.av) ? null : b.dataset.av;
      KW.save();
      renderPhotoStrip();
      renderPeopleList();
      renderDetail();
    };
  });
  strip.querySelectorAll('[data-untag]').forEach(function (b) {
    b.onclick = function () {
      KW.untagPhoto(b.dataset.untag, KW.editingId);
      KW.save();
      renderPhotoStrip();
      renderPeopleList();
      renderDetail();
      if (KW.currentView === 'album') renderAlbum();
    };
  });
}

function openLinkModal(preselectFrom) {
  if (KW.state.people.length < 2) {
    KW.toast('Add at least two people first.');
    return;
  }

  $('#lType').innerHTML = Object.keys(KW.LINK_TYPES).map(function (k) {
    return '<option value="' + k + '">' + esc(KW.LINK_TYPES[k].label) + '</option>';
  }).join('');

  var opts = KW.state.people.slice().sort(function (a, b) {
    return a.name.localeCompare(b.name);
  }).map(function (p) {
    return '<option value="' + p.id + '">' + esc(p.name) + '</option>';
  }).join('');

  $('#lFrom').innerHTML = opts;
  $('#lTo').innerHTML = opts;
  if (preselectFrom) $('#lFrom').value = preselectFrom;

  var others = KW.state.people.filter(function (p) {
    return p.id !== $('#lFrom').value;
  });
  if (others.length) $('#lTo').value = others[0].id;
  $('#lNote').value = '';

  syncLinkLabels();
  $('#linkModal').hidden = false;
}

function syncLinkLabels() {
  var t = KW.LINK_TYPES[$('#lType').value];
  $('#lFromLabel').textContent = t.fromLabel;
  $('#lToLabel').textContent = t.toLabel;
  $('#lHint').textContent = t.hint || '';
}

/* ======================================================================
   Import
   ====================================================================== */

function decodeText(u8) {
  var enc = 'utf-8';
  if (u8.length > 1 && u8[0] === 0xFF && u8[1] === 0xFE) enc = 'utf-16le';
  else if (u8.length > 1 && u8[0] === 0xFE && u8[1] === 0xFF) enc = 'utf-16be';
  try { return new TextDecoder(enc).decode(u8); }
  catch (e) {
    var s = '';
    for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return s;
  }
}

function gedTree(text) {
  var lines = text.replace(/\r\n?/g, '\n').split('\n');
  var root = { tag: 'ROOT', value: '', children: [] };
  var stack = [root];

  for (var i = 0; i < lines.length; i++) {
    var raw = lines[i];
    if (!raw || !raw.trim()) continue;
    var m = raw.match(/^\s*(\d+)\s+(?:@([^@]*)@\s+)?([A-Za-z0-9_]+)(?:\s?(.*))?$/);
    if (!m) continue;

    var lvl = parseInt(m[1], 10);
    var tag = m[3].toUpperCase();
    var val = (m[4] === undefined ? '' : m[4]).replace(/\s+$/, '');

    if (stack.length > lvl + 1) stack.length = lvl + 1;
    var parent = stack[lvl];
    if (!parent) continue;

    if (tag === 'CONT') { parent.value += '\n' + val; continue; }
    if (tag === 'CONC') { parent.value += val; continue; }

    var node = { id: m[2] || null, tag: tag, value: val, children: [] };
    parent.children.push(node);
    stack[lvl + 1] = node;
  }
  return root;
}

function gedChild(n, tag) {
  for (var i = 0; i < n.children.length; i++) {
    if (n.children[i].tag === tag) return n.children[i];
  }
  return null;
}
function gedVal(n, tag) { var c = gedChild(n, tag); return c ? c.value : ''; }
function gedDate(n, tag) {
  var c = gedChild(n, tag);
  if (!c) return '';
  var d = gedChild(c, 'DATE');
  return d ? d.value : '';
}

var ROLE_WORDS = /\b(Knight Captain|Knight|Captain|Queen|King|Prince|Princess|Musketeer|Priestess|Priest|Acolyte|Generalist|Blacksmith|Merchant|Scribe|Weaver|Herbalist|Guard|Noble|Association Representative|Association Manager|Association Supervisor|Representative|Manager|Supervisor|Apprentice[a-z ]*|Dragoon[a-z ]*)\b/i;

function splitProfile(raw) {
  var out = { role: '', nick: '', rest: [] };
  raw.forEach(function (line) {
    var m = /^Profile:\s*(.*)$/i.exec(line);
    if (!m) { out.rest.push(line); return; }
    var parts = m[1].split(',').map(function (s) { return s.trim(); })
      .filter(function (s) { return s; });
    var traits = [];
    parts.forEach(function (s) {
      if (!out.role && ROLE_WORDS.test(s)) out.role = s;
      else traits.push(s);
    });
    if (traits.length) out.nick = traits.join(', ');
  });
  return out;
}

function parseGedcom(text) {
  var root = gedTree(text);
  var people = [], links = [], n = 0;
  function tid(prefix) { return prefix + (++n); }
  var idMap = {};

  root.children.forEach(function (rec) {
    if (rec.tag !== 'INDI') return;

    var nameNode = gedChild(rec, 'NAME');
    var name = '';
    if (nameNode) {
      var giv = gedVal(nameNode, 'GIVN');
      var sur = gedVal(nameNode, 'SURN');
      if (giv || sur) name = (giv + ' ' + sur).trim();
      else name = nameNode.value;
    }
    name = String(name).replace(/\//g, ' ').replace(/\s+/g, ' ').trim();

    var notesRaw = [];
    rec.children.forEach(function (c) {
      if (c.tag === 'NOTE' && c.value) notesRaw.push(c.value);
    });

    var sex = gedVal(rec, 'SEX').toUpperCase().charAt(0);
    if (!name) {
      name = sex === 'F' ? 'Unknown Mother'
           : sex === 'M' ? 'Unknown Father' : 'Unnamed';
    }
    var gender = sex === 'F' ? 'female' : (sex === 'M' ? 'male' : 'unspecified');
    var prof = splitProfile(notesRaw);

    var p = {
      id: tid('t'),
      name: name,
      nickname: gedVal(rec, 'NICK') ||
                (nameNode ? gedVal(nameNode, 'NICK') : '') || prof.nick,
      gender: gender,
      occupation: gedVal(rec, 'OCCU') || gedVal(rec, 'TITL') || prof.role,
      birth: gedDate(rec, 'BIRT') || gedDate(rec, 'CHR'),
      death: gedDate(rec, 'DEAT') || gedDate(rec, 'BURI'),
      bio: prof.rest.join('\n\n'),
      avatar: null
    };

    if (rec.id) idMap[rec.id] = p.id;
    people.push(p);
  });

  root.children.forEach(function (rec) {
    if (rec.tag !== 'FAM') return;

    var husbands = [], wives = [], kids = [];
    rec.children.forEach(function (c) {
      var ref = String(c.value || '').replace(/@/g, '').trim();
      var mapped = idMap[ref];
      if (!mapped) return;
      if (c.tag === 'HUSB') husbands.push(mapped);
      else if (c.tag === 'WIFE') wives.push(mapped);
      else if (c.tag === 'CHIL') {
        var pedi = (gedVal(c, 'PEDI') || '').toLowerCase();
        kids.push({ id: mapped, adopted: /adopt|foster|god/.test(pedi) });
      }
    });

    var marr = gedDate(rec, 'MARR');
    var parents = husbands.concat(wives);

    husbands.forEach(function (h) {
      wives.forEach(function (w) {
        links.push({ id: tid('tl'), type: 'spouse', from: h, to: w,
                     note: marr ? 'm. ' + marr : '' });
      });
    });

    parents.forEach(function (par) {
      kids.forEach(function (kid) {
        links.push({
          id: tid('tl'),
          type: kid.adopted ? 'guardian' : 'parent',
          from: par, to: kid.id,
          note: kid.adopted ? 'Adoptive parent' : ''
        });
      });
    });
  });

  if (!people.length) return null;
  return { people: people, links: links, photos: [], kind: 'GEDCOM' };
}

function datasetFromText(text) {
  var t = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!t) return null;

  if (t.charAt(0) === '{') {
    try {
      var d = JSON.parse(t);
      if (d && d.people instanceof Array) {
        return {
          people: d.people.slice(),
          links: (d.links instanceof Array) ? d.links.slice() : [],
          photos: (d.photos instanceof Array) ? d.photos.slice() : [],
          name: d.name || '',
          kind: 'KinWeave JSON'
        };
      }
    } catch (e) {}
    return null;
  }

  if (/(^|\n)\s*0\s+HEAD/.test(t) || /\n\s*0\s+@[^@]+@\s+INDI/.test(t)) {
    return parseGedcom(t);
  }
  return null;
}

function zipOpen(buf) {
  var dv = new DataView(buf), u8 = new Uint8Array(buf);
  var eocd = -1;
  var floor = Math.max(0, u8.length - 66000);

  for (var i = u8.length - 22; i >= floor; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('No ZIP directory found in this file.');

  var count = dv.getUint16(eocd + 10, true);
  var cdOff = dv.getUint32(eocd + 16, true);
  var entries = [], p = cdOff;

  for (var k = 0; k < count; k++) {
    if (p + 46 > u8.length) break;
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    var method = dv.getUint16(p + 10, true);
    var csize  = dv.getUint32(p + 20, true);
    var usize  = dv.getUint32(p + 24, true);
    var nlen   = dv.getUint16(p + 28, true);
    var elen   = dv.getUint16(p + 30, true);
    var clen   = dv.getUint16(p + 32, true);
    var lho    = dv.getUint32(p + 42, true);
    var name   = decodeText(u8.subarray(p + 46, p + 46 + nlen));
    entries.push({ name: name, method: method, csize: csize, usize: usize, lho: lho });
    p += 46 + nlen + elen + clen;
  }
  return { dv: dv, u8: u8, entries: entries };
}

function zipRead(z, e) {
  if (z.dv.getUint32(e.lho, true) !== 0x04034b50) {
    return Promise.reject(new Error('Bad entry header for ' + e.name));
  }
  var nlen = z.dv.getUint16(e.lho + 26, true);
  var elen = z.dv.getUint16(e.lho + 28, true);
  var start = e.lho + 30 + nlen + elen;
  var data = z.u8.subarray(start, start + e.csize);

  if (e.method === 0) return Promise.resolve(data);

  if (e.method === 8) {
    if (typeof DecompressionStream === 'undefined') {
      return Promise.reject(new Error('NO_INFLATE'));
    }
    var stream = new Blob([data]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (ab) {
      return new Uint8Array(ab);
    });
  }
  return Promise.reject(new Error('Unsupported compression method ' + e.method));
}

function entryRank(name) {
  var l = name.toLowerCase();
  if (/\.(ged|gedcom)$/.test(l)) return 0;
  if (/\.json$/.test(l)) return 1;
  if (/\.(xml|txt|dat|csv)$/.test(l)) return 2;
  if (/\.(jpe?g|png|gif|webp|heic|bmp|tiff?|mp4|mov|m4a|mp3|pdf|ttf|otf)$/.test(l)) return 9;
  return 3;
}

function importFromZip(buf) {
  var z;
  try { z = zipOpen(buf); }
  catch (e) { return Promise.reject(e); }

  var files = z.entries.filter(function (e) {
    return e.name.slice(-1) !== '/' && e.csize > 0;
  });
  if (!files.length) return Promise.reject(new Error('The archive is empty.'));

  var candidates = files.filter(function (e) { return entryRank(e.name) < 9; })
    .sort(function (a, b) {
      return entryRank(a.name) - entryRank(b.name) || b.usize - a.usize;
    });

  var biggestText = null, inflateBlocked = false;

  function step(i) {
    if (i >= candidates.length) {
      var listing = files.map(function (e) {
        return '  ' + e.name + '   (' + e.usize + ' bytes, method ' + e.method + ')';
      }).join('\n');
      var extra = '';
      if (inflateBlocked) {
        extra = '\n\nThis browser cannot decompress ZIP entries.\n' +
                'Unzip the file on a computer and import the .ged from inside it.';
      } else if (biggestText) {
        extra = '\n\nStart of the largest text file inside:\n' +
                biggestText.slice(0, 400);
      }
      return Promise.reject(new Error(
        'Opened the archive but found nothing I can read.\n\n' +
        'Files inside (' + files.length + '):\n' + listing + extra));
    }

    var e = candidates[i];
    return zipRead(z, e).then(function (bytes) {
      var text = decodeText(bytes);
      if (!biggestText || text.length > biggestText.length) biggestText = text;
      var ds = datasetFromText(text);
      if (ds) { ds.kind += ' (from ' + e.name + ')'; return ds; }
      return step(i + 1);
    }).catch(function (err) {
      if (err && err.message === 'NO_INFLATE') inflateBlocked = true;
      return step(i + 1);
    });
  }
  return step(0);
}

function mergeDataset(ds) {
  var map = {};

  ds.people.forEach(function (p) {
    var nid = KW.uid('p');
    map[p.id] = nid;
    KW.state.people.push({
      id: nid,
      name: String(p.name || 'Unnamed'),
      nickname: p.nickname || '',
      gender: p.gender || 'unspecified',
      occupation: p.occupation || '',
      birth: p.birth || '',
      death: p.death || '',
      bio: p.bio || '',
      avatar: null
    });
  });

  var dropped = 0;
  ds.links.forEach(function (l) {
    if (!map[l.from] || !map[l.to] || !KW.LINK_TYPES[l.type]) { dropped++; return; }
    KW.state.links.push({
      id: KW.uid('l'), type: l.type,
      from: map[l.from], to: map[l.to], note: l.note || ''
    });
  });

  KW.reindex();

  var phMap = {};
  (ds.photos || []).forEach(function (x) {
    if (!x || !x.src) return;
    var ph = KW.addPhoto(x.src);
    ph.title = ph.title || x.title || '';
    ph.note = ph.note || x.note || '';
    phMap[x.id] = ph.id;
    (x.tags || []).forEach(function (t) {
      if (map[t]) KW.tagPhoto(ph.id, map[t]);
    });
  });

  ds.people.forEach(function (p) {
    if (p.avatar && phMap[p.avatar]) {
      var np = KW.person(map[p.id]);
      if (np) np.avatar = phMap[p.avatar];
    }
  });

  KW.reindex();
  return dropped;
}

function applyImport(ds, suggestedName) {
  var asNew = true;
  if (KW.state.people.length) {
    asNew = confirm(
      'Found ' + ds.people.length + ' people in ' + ds.kind + '.\n\n' +
      'OK  =  put them in a NEW save file\n' +
      'Cancel  =  merge into \u201c' + KW.currentWorldName() + '\u201d');
  }

  if (asNew) {
    var name = (ds.name || suggestedName || 'Imported').slice(0, 40);
    KW.save();
    var id = KW.createWorld(name, {
      people: ds.people, links: ds.links, photos: ds.photos || []
    });
    if (!id) { KW.toast('Could not create the save file.'); return; }
    KW.meta.current = id;
    KW.writeMeta();
    KW.loadCurrent();
  } else {
    mergeDataset(ds);
  }

  var groups = KW.computeGroups();
  var note = '';
  if (groups.length > 1) {
    KW.familyFilter = groups[0].root;
    note = ' Found ' + groups.length + ' separate families \u2014 showing \u201c' +
           groups[0].label + '\u201d first.';
  }

  KW.save();
  renderAll();
  KW.toast('Imported ' + ds.people.length + ' people.' + note);
}

function handleImportFile(file, forceNew) {
  if (!file) return;
  KW.toast('Reading ' + file.name + '\u2026');
  var base = file.name.replace(/\.[^.]+$/, '');

  file.arrayBuffer().then(function (buf) {
    var u8 = new Uint8Array(buf);
    var isZip = u8.length > 3 && u8[0] === 0x50 && u8[1] === 0x4B &&
                (u8[2] === 0x03 || u8[2] === 0x05 || u8[2] === 0x07);
    if (isZip) return importFromZip(buf);

    var ds = datasetFromText(decodeText(u8));
    if (ds) return ds;

    var head = decodeText(u8.subarray(0, 400));
    throw new Error(
      'Could not recognise "' + file.name + '".\n\n' +
      'It is not a ZIP container, and the contents do not look like\n' +
      'KinWeave JSON or GEDCOM.\n\nFirst bytes as text:\n' + head);
  }).then(function (ds) {
    if (!ds) return;

    if (forceNew) {
      KW.save();
      var id = KW.createWorld((ds.name || base).slice(0, 40), {
        people: ds.people, links: ds.links, photos: ds.photos || []
      });
      if (!id) { KW.toast('Could not create the save file.'); return; }
      KW.meta.current = id;
      KW.writeMeta();
      KW.loadCurrent();

      var groups = KW.computeGroups();
      if (groups.length > 1) KW.familyFilter = groups[0].root;

      KW.save();
      renderAll();
      renderSaves();
      KW.toast('Created \u201c' + KW.currentWorldName() + '\u201d with ' +
               ds.people.length + ' people.');
      return;
    }

    applyImport(ds, base);
  }).catch(function (err) {
    KW.report('Import failed \u2014 ' + file.name,
              String((err && err.message) || err));
    KW.toast('Import failed. See the details panel.');
  });
}

/* ======================================================================
   Event wiring
   ====================================================================== */

function wire() {
  $$('#viewTabs .tab').forEach(function (tab) {
    tab.onclick = function () {
      $$('#viewTabs .tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      KW.currentView = tab.dataset.view;
      $$('.view').forEach(function (v) { v.hidden = true; });
      $('#view-' + KW.currentView).hidden = false;
      renderAll();
    };
  });

  $('#worldSel').onchange = function () { KW.switchWorld($('#worldSel').value); };

  $('#btnManageSaves').onclick = function () {
    $('#dataMenu').hidden = true;
    openSaves();
  };

  $('#btnNewWorld').onclick = function () {
    var n = prompt('Name the new save file:', 'New family');
    if (n === null) return;
    KW.save();
    var id = KW.createWorld(n.trim() || 'New family',
      { people: [], links: [], photos: [] });
    if (!id) return;
    KW.meta.current = id;
    KW.writeMeta();
    KW.loadCurrent();
    renderAll();
    renderSaves();
    KW.toast('Created \u201c' + KW.currentWorldName() + '\u201d.');
  };

  $('#newWorldFile').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    handleImportFile(f, true);
  });

  $('#btnAddPerson').onclick = function () { openPersonModal(null); };
  $('#btnAddLink').onclick = function () { openLinkModal(KW.selectedId); };
  $('#btnReheat').onclick = function () { KW.webNodes = []; KW.renderWeb(); };
  $('#lType').onchange = syncLinkLabels;
  $('#btnFocusFamily').onclick = function () { KW.focusFamilyOf(KW.selectedId); };

  ['#treeFamily', '#webFamily'].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    el.onchange = function () {
      KW.familyFilter = el.value;
      KW.webNodes = [];
      renderAll();
    };
  });

  $('#searchBox').addEventListener('input', function (e) {
    KW.searchTerm = e.target.value.trim().toLowerCase();
    renderAll();
  });

  ['treeShowSpouse', 'treeShowInMarried', 'treeShowSibling',
   'treeShowDates', 'treeFocusLine'].forEach(function (id) {
    $('#' + id).addEventListener('change', KW.renderTree);
  });

  $('#albumUntagged').addEventListener('change', renderAlbum);

  $('#albumFiles').addEventListener('change', function (e) {
    var files = e.target.files;
    KW.ingestFiles(files, null).then(function (n) {
      e.target.value = '';
      KW.save();
      renderAlbum();
      if (n) KW.toast(n + ' photo' + (n === 1 ? '' : 's') +
        ' added. Open one to tag the people in it.');
    });
  });

  $('#pPhotosNew').addEventListener('change', function (e) {
    var files = e.target.files;
    var who = KW.editingId;
    KW.ingestFiles(files, who).then(function (n) {
      e.target.value = '';
      KW.save();
      renderPhotoStrip();
      renderPeopleList();
      renderDetail();
      if (n) KW.toast(n + ' photo' + (n === 1 ? '' : 's') + ' added and tagged.');
    });
  });

  $('#btnLinkExisting').onclick = function () {
    if (!KW.editingId) return;
    openPicker(KW.editingId);
  };

  $('#pvAdd').onchange = function () {
    var pid = $('#pvAdd').value;
    if (!pid) return;
    var ph = KW.photo(KW.pvList[KW.pvIdx]);
    if (!ph) return;
    KW.tagPhoto(ph.id, pid);
    KW.save();
    renderPhotoView();
    renderPeopleList();
    renderDetail();
    if (KW.currentView === 'album') renderAlbum();
  };

  $('#pvTitle').addEventListener('input', function () {
    var ph = KW.photo(KW.pvList[KW.pvIdx]);
    if (!ph) return;
    ph.title = $('#pvTitle').value;
    $('#pvHead').textContent = ph.title || 'Photo';
  });

  $('#pvNote').addEventListener('input', function () {
    var ph = KW.photo(KW.pvList[KW.pvIdx]);
    if (ph) ph.note = $('#pvNote').value;
  });

  ['#pvTitle', '#pvNote'].forEach(function (s) {
    $(s).addEventListener('change', function () {
      KW.save();
      if (KW.currentView === 'album') renderAlbum();
    });
  });

  $('#pvPrev').onclick = function () { KW.pvIdx--; renderPhotoView(); };
  $('#pvNext').onclick = function () { KW.pvIdx++; renderPhotoView(); };

  $('#btnPhotoDelete').onclick = function () {
    var ph = KW.photo(KW.pvList[KW.pvIdx]);
    if (!ph) return;
    if (!confirm('Delete this photo from the album?\n\n' +
                 'It will disappear from all ' + ph.tags.length +
                 ' tagged ' + (ph.tags.length === 1 ? 'person' : 'people') + '.')) return;
    KW.deletePhoto(ph.id);
    KW.pvList = KW.pvList.filter(function (x) { return x !== ph.id; });
    KW.save();
    if (!KW.pvList.length) $('#photoModal').hidden = true;
    else renderPhotoView();
    renderPeopleList();
    renderDetail();
    if (KW.currentView === 'album') renderAlbum();
    KW.toast('Photo deleted.');
  };

  $$('[data-close]').forEach(function (b) {
    b.onclick = function () { $('#' + b.dataset.close).hidden = true; };
  });

  $$('.modal-backdrop').forEach(function (bd) {
    bd.addEventListener('click', function (e) {
      if (e.target === bd) bd.hidden = true;
    });
  });

  $$('.dir-table th[data-sort]').forEach(function (th) {
    th.onclick = function () {
      var k = th.dataset.sort;
      KW.dirSort.dir = (KW.dirSort.key === k) ? -KW.dirSort.dir : 1;
      KW.dirSort.key = k;
      renderDirectory();
    };
  });

  $$('[data-zoom]').forEach(function (b) {
    b.onclick = function () {
      var svg = b.dataset.zoom === 'tree' ? $('#treeSvg') : $('#webSvg');
      if (b.dataset.dir === 'in') KW.zoomSvg(svg, 0.8);
      else if (b.dataset.dir === 'out') KW.zoomSvg(svg, 1.25);
      else if (b.dataset.zoom === 'tree') KW.renderTree();
      else { KW.webNodes = []; KW.renderWeb(); }
    };
  });

  $('#btnSavePerson').onclick = function () {
    var name = $('#pName').value.trim();
    if (!name) { KW.toast('A name is required.'); return; }

    var data = {
      name: name,
      nickname: $('#pNick').value.trim(),
      gender: $('#pGender').value,
      occupation: $('#pOccupation').value.trim(),
      birth: $('#pBirth').value.trim(),
      death: $('#pDeath').value.trim(),
      bio: $('#pBio').value.trim()
    };

    if (KW.editingId && !KW.editingIsNew) {
      var p = KW.person(KW.editingId);
      for (var k in data) p[k] = data[k];
      KW.selectedId = KW.editingId;
    } else {
      data.id = KW.uid('p');
      data.avatar = null;
      KW.state.people.push(data);
      KW.selectedId = data.id;
      KW.editingId = data.id;
      KW.editingIsNew = false;
      KW.reindex();
    }

    $('#personModal').hidden = true;
    persistAndRender();
    KW.toast('Saved.');
  };

  $('#btnDeletePerson').onclick = function () {
    if (!KW.editingId || KW.editingIsNew) return;
    if (!confirm('Delete this person and all their relationships?')) return;
    KW.removePerson(KW.editingId);
    $('#personModal').hidden = true;
    persistAndRender();
    KW.toast('Deleted.');
  };

  $('#btnSaveLink').onclick = function () {
    var from = $('#lFrom').value, to = $('#lTo').value;
    if (from === to) { KW.toast('Pick two different people.'); return; }
    if (KW.addLink($('#lType').value, from, to, $('#lNote').value.trim())) {
      $('#linkModal').hidden = true;
      persistAndRender();
      KW.toast('Relationship added.');
    }
  };

  $('#btnMenu').onclick = function (e) {
    e.stopPropagation();
    $('#dataMenu').hidden = !$('#dataMenu').hidden;
  };
  document.addEventListener('click', function () { $('#dataMenu').hidden = true; });
  $('#dataMenu').addEventListener('click', function (e) { e.stopPropagation(); });

  $('#btnExport').onclick = function () {
    $('#dataMenu').hidden = true;
    KW.exportWorld(KW.meta.current);
  };

  $('#btnImport').onclick = function () {
    $('#importFile').click();
    $('#dataMenu').hidden = true;
  };

  $('#importFile').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    handleImportFile(f, false);
  });

  $('#btnClear').onclick = function () {
    if (!confirm('Empty the save file \u201c' + KW.currentWorldName() +
                 '\u201d?\n\nPeople, relationships and photos in it will be deleted.')) return;
    KW.state = { people: [], links: [], photos: [], seq: 1 };
    KW.selectedId = null;
    KW.webNodes = [];
    KW.familyFilter = 'all';
    KW.reindex();
    persistAndRender();
    KW.toast('Save file emptied.');
  };

  $('#btnSample').onclick = function () {
    if (KW.state.people.length &&
        !confirm('Replace the contents of \u201c' + KW.currentWorldName() +
                 '\u201d with the sample set?')) return;
    var s = KW.sampleData();
    KW.state = { people: s.people, links: s.links, photos: [], seq: s.seq };
    KW.selectedId = null;
    KW.webNodes = [];
    KW.familyFilter = 'all';
    KW.reindex();
    persistAndRender();
    KW.toast('Sample data loaded.');
  };

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      $$('.modal-backdrop').forEach(function (m) { m.hidden = true; });
      $('#dataMenu').hidden = true;
    }
    if (!$('#photoModal').hidden) {
      var tag = (document.activeElement || {}).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') { KW.pvIdx--; renderPhotoView(); }
      if (e.key === 'ArrowRight') { KW.pvIdx++; renderPhotoView(); }
    }
  });

  window.addEventListener('beforeunload', function () { KW.save(); });
}

/* ---------------------------------------------------------- drawers */

function wireDrawers() {
  var sidebar = $('#sidebar');
  var detail = $('#detailPanel');
  var scrim = $('#drawerScrim');

  function anyOpen() {
    return sidebar.classList.contains('open') || detail.classList.contains('open');
  }
  function syncScrim() { scrim.hidden = !anyOpen(); }

  function open(el) {
    if (el === sidebar) detail.classList.remove('open');
    if (el === detail) sidebar.classList.remove('open');
    el.classList.add('open');
    syncScrim();
  }
  function closeAll() {
    sidebar.classList.remove('open');
    detail.classList.remove('open');
    syncScrim();
  }

  $('#btnDrawerPeople').onclick = function () {
    if (sidebar.classList.contains('open')) closeAll();
    else open(sidebar);
  };
  $('#btnDrawerDetail').onclick = function () {
    if (detail.classList.contains('open')) closeAll();
    else open(detail);
  };
  $$('[data-drawer-close]').forEach(function (b) {
    b.onclick = function () { closeAll(); };
  });
  scrim.onclick = closeAll;

  var narrow = window.matchMedia('(max-width:760px)');
  document.addEventListener('click', function (e) {
    if (!narrow.matches) return;
    if (e.target.closest && e.target.closest('#peopleList li')) {
      setTimeout(function () { open(detail); }, 120);
    }
  }, true);

  ['#btnAddPerson', '#btnAddLink'].forEach(function (sel) {
    var b = $(sel);
    if (b) b.addEventListener('click', closeAll);
  });
}

/* ---------------------------------------------------- install prompt */

var deferredPrompt = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredPrompt = e;
  var b = $('#btnInstall');
  if (b) b.hidden = false;
});

/* ---------------------------------------------------------- exports */

KW.renderAll = renderAll;
KW.persistAndRender = persistAndRender;
KW.renderPeopleList = renderPeopleList;
KW.renderDetail = renderDetail;
KW.renderAlbum = renderAlbum;
KW.renderDirectory = renderDirectory;
KW.renderSaves = renderSaves;
KW.renderPhotoStrip = renderPhotoStrip;
KW.selectPerson = selectPerson;
KW.markSelection = markSelection;
KW.openPersonModal = openPersonModal;
KW.openLinkModal = openLinkModal;
KW.openPhoto = openPhoto;
KW.renderPhotoView = renderPhotoView;
KW.openPicker = openPicker;
KW.openSaves = openSaves;
KW.handleImportFile = handleImportFile;

/* ------------------------------------------------------------- boot */

wire();
wireDrawers();

var btnInstall = $('#btnInstall');
if (btnInstall) {
  btnInstall.onclick = function () {
    $('#dataMenu').hidden = true;
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt = null;
    btnInstall.hidden = true;
  };
}

KW.bootStorage();
renderAll();
KW.save();

KW.booted = true;

})(window.KW);
