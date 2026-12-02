/* ======================================================================
   KinWeave \u2014 part 5: photo cropper
   ====================================================================== */

window.KW = window.KW || {};

(function (KW) {
'use strict';

var $ = KW.$;
var WORK_PX = 1600;
var OUT_PX  = 720;

function imageFromUrl(url) {
  return new Promise(function (res) {
    var im = new Image();
    im.onload = function () { res(im); };
    im.onerror = function () { res(null); };
    im.src = url;
  });
}

function shrink(img, maxPx, q) {
  var m = Math.max(img.width, img.height);
  if (m <= maxPx) return null;
  var k = maxPx / m;
  var cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k);
  cv.height = Math.round(img.height * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', q || 0.86);
}

function fileToImage(file) {
  return new Promise(function (res) {
    var fr = new FileReader();
    fr.onload = function () {
      imageFromUrl(fr.result).then(function (im) {
        if (!im) return res(null);
        var s = shrink(im, WORK_PX, 0.92);
        if (!s) return res(im);
        imageFromUrl(s).then(res);
      });
    };
    fr.onerror = function () { res(null); };
    fr.readAsDataURL(file);
  });
}

function wholeImageUrl(img) {
  var s = shrink(img, OUT_PX, 0.82);
  if (s) return s;
  var cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  cv.getContext('2d').drawImage(img, 0, 0);
  return cv.toDataURL('image/jpeg', 0.82);
}

var ASPECTS = [
  { k:'1:1', v:1 }, { k:'4:5', v:0.8 }, { k:'3:4', v:0.75 },
  { k:'4:3', v:4/3 }, { k:'3:2', v:1.5 }, { k:'16:9', v:16/9 },
  { k:'Full', v:0 }
];

var C = {
  img:null, scale:1, base:1, tx:0, ty:0, rot:0,
  aspectKey:'1:1', view:{ w:280, h:280 }, dpr:1, done:null, open:false
};

function effDims() {
  var r = ((C.rot % 360) + 360) % 360;
  if (r === 90 || r === 270) return { w:C.img.height, h:C.img.width };
  return { w:C.img.width, h:C.img.height };
}

function targetAspect() {
  for (var i = 0; i < ASPECTS.length; i++) {
    if (ASPECTS[i].k === C.aspectKey) {
      if (ASPECTS[i].v) return ASPECTS[i].v;
      var e = effDims();
      return e.w / e.h;
    }
  }
  return 1;
}

function coverScale() {
  var e = effDims();
  return Math.max(C.view.w / e.w, C.view.h / e.h);
}

function clampPan() {
  var e = effDims();
  var mx = Math.max(0, e.w * C.scale / 2 - C.view.w / 2);
  var my = Math.max(0, e.h * C.scale / 2 - C.view.h / 2);
  C.tx = Math.max(-mx, Math.min(mx, C.tx));
  C.ty = Math.max(-my, Math.min(my, C.ty));
}

function layout() {
  var st = $('#cropStage');
  var aw = (st.clientWidth || 320) - 24;
  var ah = (st.clientHeight || 320) - 24;
  if (aw < 80) aw = 280;
  if (ah < 80) ah = 280;

  var ar = targetAspect();
  var w = aw, h = w / ar;
  if (h > ah) { h = ah; w = h * ar; }

  C.view.w = Math.max(60, Math.round(w));
  C.view.h = Math.max(60, Math.round(h));

  var cv = $('#cropCanvas');
  C.dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.style.width = C.view.w + 'px';
  cv.style.height = C.view.h + 'px';
  cv.width = Math.round(C.view.w * C.dpr);
  cv.height = Math.round(C.view.h * C.dpr);
}

function resetView() {
  C.base = coverScale();
  C.scale = C.base;
  C.tx = 0;
  C.ty = 0;
  $('#cropZoom').value = 100;
  clampPan();
}

function draw() {
  if (!C.img) return;
  var cv = $('#cropCanvas');
  var x = cv.getContext('2d');

  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, cv.width, cv.height);
  x.fillStyle = '#07090d';
  x.fillRect(0, 0, cv.width, cv.height);

  x.save();
  x.scale(C.dpr, C.dpr);
  x.translate(C.view.w / 2 + C.tx, C.view.h / 2 + C.ty);
  x.rotate(C.rot * Math.PI / 180);
  x.scale(C.scale, C.scale);
  x.drawImage(C.img, -C.img.width / 2, -C.img.height / 2);
  x.restore();

  x.save();
  x.scale(C.dpr, C.dpr);
  x.strokeStyle = 'rgba(255,255,255,.22)';
  x.lineWidth = 1;
  x.beginPath();
  for (var i = 1; i < 3; i++) {
    var gx = Math.round(C.view.w * i / 3) + 0.5;
    var gy = Math.round(C.view.h * i / 3) + 0.5;
    x.moveTo(gx, 0); x.lineTo(gx, C.view.h);
    x.moveTo(0, gy); x.lineTo(C.view.w, gy);
  }
  x.stroke();
  x.restore();
}

function setScale(s, fx, fy) {
  s = Math.max(C.base, Math.min(C.base * 6, s));
  if (fx === undefined) { fx = 0; fy = 0; }
  var k = s / C.scale;
  C.tx = fx - (fx - C.tx) * k;
  C.ty = fy - (fy - C.ty) * k;
  C.scale = s;
  clampPan();
  draw();
  $('#cropZoom').value = Math.round(C.scale / C.base * 100);
}

function renderAspects() {
  var box = $('#cropAspects');
  box.innerHTML = ASPECTS.map(function (a) {
    return '<button class="ar-btn' + (C.aspectKey === a.k ? ' on' : '') +
      '" data-ar="' + a.k + '">' + a.k + '</button>';
  }).join('');
  box.querySelectorAll('.ar-btn').forEach(function (b) {
    b.onclick = function () {
      C.aspectKey = b.dataset.ar;
      layout(); resetView(); draw(); renderAspects();
    };
  });
}

function renderOutput() {
  var longView = Math.max(C.view.w, C.view.h);
  var natural = longView / C.scale;
  var target = Math.min(OUT_PX, Math.max(320, natural));
  var k = target / longView;

  var ow = Math.max(1, Math.round(C.view.w * k));
  var oh = Math.max(1, Math.round(C.view.h * k));

  var cv = document.createElement('canvas');
  cv.width = ow;
  cv.height = oh;
  var x = cv.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, ow, oh);
  x.translate(ow / 2 + C.tx * k, oh / 2 + C.ty * k);
  x.rotate(C.rot * Math.PI / 180);
  x.scale(C.scale * k, C.scale * k);
  x.drawImage(C.img, -C.img.width / 2, -C.img.height / 2);

  return cv.toDataURL('image/jpeg', 0.82);
}

function finish(r) {
  var fn = C.done;
  C.done = null;
  C.open = false;
  $('#cropModal').hidden = true;
  if (fn) fn(r || { cancel:true });
}

function cropOne(img, label, allowSkipAll) {
  return new Promise(function (resolve) {
    C.img = img;
    C.rot = 0;
    C.aspectKey = '1:1';
    C.done = resolve;
    C.open = true;
    $('#cropCount').textContent = label || '';
    $('#cropSkipAll').hidden = !allowSkipAll;
    $('#cropModal').hidden = false;
    renderAspects();
    layout(); resetView(); draw();
    requestAnimationFrame(function () { layout(); resetView(); draw(); });
  });
}

function wireCropper() {
  var cv = $('#cropCanvas');
  if (!cv) return;

  function local(e) {
    var r = cv.getBoundingClientRect();
    return { x:e.clientX - r.left - C.view.w / 2,
             y:e.clientY - r.top - C.view.h / 2 };
  }

  var P = {};

  cv.addEventListener('pointerdown', function (e) {
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    P[e.pointerId] = local(e);
    cv.classList.add('drag');
  });

  cv.addEventListener('pointermove', function (e) {
    if (!P[e.pointerId]) return;
    var now = local(e);
    var keys = Object.keys(P);
    if (keys.length === 1) {
      C.tx += now.x - P[e.pointerId].x;
      C.ty += now.y - P[e.pointerId].y;
      P[e.pointerId] = now;
      clampPan(); draw();
      return;
    }
    var a = keys[0], b = keys[1];
    var pA = P[a], pB = P[b];
    var d0 = Math.sqrt(Math.pow(pA.x - pB.x, 2) + Math.pow(pA.y - pB.y, 2)) || 1;
    P[e.pointerId] = now;
    var cA = P[a], cB = P[b];
    var d1 = Math.sqrt(Math.pow(cA.x - cB.x, 2) + Math.pow(cA.y - cB.y, 2)) || 1;
    setScale(C.scale * (d1 / d0), (cA.x + cB.x) / 2, (cA.y + cB.y) / 2);
  });

  function rel(e) {
    delete P[e.pointerId];
    if (!Object.keys(P).length) cv.classList.remove('drag');
  }
  cv.addEventListener('pointerup', rel);
  cv.addEventListener('pointercancel', rel);
  cv.addEventListener('pointerleave', rel);

  cv.addEventListener('wheel', function (e) {
    e.preventDefault();
    var p = local(e);
    setScale(C.scale * (e.deltaY > 0 ? 0.9 : 1.11), p.x, p.y);
  }, { passive:false });

  $('#cropZoom').addEventListener('input', function () {
    setScale(C.base * (parseFloat($('#cropZoom').value) || 100) / 100);
  });

  $('#cropRotate').onclick = function () {
    C.rot = (C.rot + 90) % 360;
    layout(); resetView(); draw();
  };
  $('#cropReset').onclick = function () {
    C.rot = 0;
    layout(); resetView(); draw();
  };
  $('#cropApply').onclick = function () { finish({ src:renderOutput() }); };
  $('#cropSkip').onclick = function () { finish({ src:wholeImageUrl(C.img) }); };
  $('#cropSkipAll').onclick = function () {
    finish({ src:wholeImageUrl(C.img), all:true });
  };
  $('#cropCancel').onclick = function () { finish({ cancel:true }); };

  window.addEventListener('resize', function () {
    if (!C.open) return;
    layout(); clampPan(); draw();
  });
}

/* every upload now goes through the cropper */
KW.ingestFiles = function (files, tagId) {
  files = Array.prototype.slice.call(files || []);
  if (!files.length) return Promise.resolve(0);

  var added = 0, skipAll = false, cancelled = false;
  var chain = Promise.resolve();

  files.forEach(function (f, i) {
    chain = chain.then(function () {
      if (cancelled) return;
      return fileToImage(f).then(function (img) {
        if (!img) return;

        function store(src) {
          if (!src) return;
          var ph = KW.addPhoto(src);
          if (tagId) KW.tagPhoto(ph.id, tagId);
          added++;
        }

        if (skipAll) { store(wholeImageUrl(img)); return; }

        var label = files.length > 1
          ? 'Photo ' + (i + 1) + ' of ' + files.length : '';

        return cropOne(img, label, files.length > 1).then(function (r) {
          if (!r || r.cancel) { cancelled = true; return; }
          if (r.all) skipAll = true;
          store(r.src);
        });
      });
    });
  });

  return chain.then(function () { return added; });
};

function wireRecrop() {
  var b = $('#btnPhotoCrop');
  if (!b) return;
  b.onclick = function () {
    var ph = KW.photo(KW.pvList[KW.pvIdx]);
    if (!ph) return;
    imageFromUrl(ph.src).then(function (img) {
      if (!img) { KW.toast('Could not read that photo.'); return null; }
      return cropOne(img, 'Re-crop', false);
    }).then(function (r) {
      if (!r || r.cancel || !r.src) return;
      ph.src = r.src;
      KW.save();
      KW.renderPhotoView();
      KW.renderPeopleList();
      KW.renderDetail();
      if (KW.currentView === 'album') KW.renderAlbum();
      KW.toast('Photo updated.');
    });
  };
}

KW.cropOne = cropOne;
KW.imageFromUrl = imageFromUrl;

wireCropper();
wireRecrop();

})(window.KW);
