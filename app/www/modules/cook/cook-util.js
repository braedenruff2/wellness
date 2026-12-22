/* Cooking helpers with no Cooking state: shrink a photo for Claude (and a chat-bubble preview), copy text to the clipboard.
   Moved out of cook.js for code health (704); loaded before cook.js in index.html. */
(function (root) {
  'use strict';

  function compressImage(file) {
    return new Promise(function (res, rej) {
      if (!file) return rej(new Error('No photo selected.'));
      var reader = new FileReader();
      reader.onerror = function () { rej(new Error('Could not read that photo.')); };
      reader.onload = function () {
        var dataUrl = String(reader.result || '');
        if (!/^data:image\//i.test(dataUrl)) return rej(new Error('Please choose a photo (JPEG, PNG, or WebP).'));
        var img = new Image();
        img.onerror = function () {
          // fallback: send raw base64 if small enough (e.g. test fixtures)
          var b64 = dataUrl.split(',')[1] || '';
          if (b64.length > 0 && b64.length < 350000) res(b64);
          else rej(new Error('Could not decode that photo.'));
        };
        img.onload = function () {
          try {
            var maxDim = 800, w = img.naturalWidth || img.width || 640, h = img.naturalHeight || img.height || 480;
            if (w > maxDim || h > maxDim) {
              if (w >= h) { h = Math.max(1, Math.round(h * maxDim / w)); w = maxDim; }
              else { w = Math.max(1, Math.round(w * maxDim / h)); h = maxDim; }
            }
            var c = document.createElement('canvas'); c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            var out = c.toDataURL('image/jpeg', 0.72);
            res(out.split(',')[1] || '');
          } catch (e) { rej(new Error('Could not resize that photo.')); }
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }
  // 899: a small preview of a photo for his chat bubble (data: URL, ~240 px); null when the browser can't draw it
  function thumbFromB64(b64, maxDim) {
    return new Promise(function (res) {
      if (typeof b64 !== 'string' || !b64) return res(null);
      var img = new Image(), md = maxDim || 240;
      img.onerror = function () { res(null); };
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (!w || !h) return res(null);
          var k = Math.min(1, md / Math.max(w, h));
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          var out = c.toDataURL('image/jpeg', 0.6);
          res(/^data:image\/jpeg;base64,/.test(out) && out.length <= 30000 ? out : null);
        } catch (e) { res(null); }
      };
      img.src = 'data:image/jpeg;base64,' + b64;
    });
  }
  function copyToClipboard(txt, okMsg, badMsg) {
    if (!txt) return;
    var p = navigator.clipboard && typeof navigator.clipboard.writeText === 'function'
      ? Promise.resolve().then(function () { return navigator.clipboard.writeText(txt); })
      : new Promise(function (resolve, reject) {
          try {
            var ta = document.createElement('textarea');
            ta.value = txt; ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
            document.body.appendChild(ta); ta.select();
            var ok = document.execCommand && document.execCommand('copy');
            document.body.removeChild(ta);
            if (ok) resolve(); else reject(new Error('copy failed'));
          } catch (err) { reject(err); }
        });
    p.then(function () { root.WL.toast(okMsg); }, function () { root.WL.toast(badMsg); });
  }

  root.CookUtil = { compressImage: compressImage, thumbFromB64: thumbFromB64, copyToClipboard: copyToClipboard };
})(typeof window !== 'undefined' ? window : this);
