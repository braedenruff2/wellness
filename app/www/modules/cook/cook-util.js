/* Cooking helpers with no Cooking state: shrink a photo for Claude, copy text to the clipboard.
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

  root.CookUtil = { compressImage: compressImage, copyToClipboard: copyToClipboard };
})(typeof window !== 'undefined' ? window : this);
