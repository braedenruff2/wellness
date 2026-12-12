/* Calendar-date helpers shared by the shell and every part (local time, 'YYYY-MM-DD'). Loaded first in index.html;
   the cores also require() it in Node tests. */
(function (root) {
  'use strict';
  /* A Date's local calendar date (today when left out). */
  function iso(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, x = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (x < 10 ? '0' : '') + x;
  }
  /* 'YYYY-MM-DD' plus n calendar days (whole days, so DST changes don't matter). */
  function addDays(s, n) { var p = String(s).split('-'); return iso(new Date(+p[0], +p[1] - 1, +p[2] + n)); }
  /* True when s is a real calendar date 'YYYY-MM-DD' (rejects e.g. '2026-02-30', '2026-99-99'). */
  function isDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return false;
    var p = s.split('-'), y = +p[0], mo = +p[1] - 1, d = +p[2], dt = new Date(y, mo, d);
    return dt.getFullYear() === y && dt.getMonth() === mo && dt.getDate() === d;
  }
  /* 736: whole calendar days from the newest of these dates that is before today to today; null when there's none.
     Each item is a 'YYYY-MM-DD' or anything new Date() takes (an ISO time counts on its local day). Shared by the
     "back after a break" rules (Tagalog 723). */
  function daysSince(dates, now) {
    var t = iso(now || new Date()), last = '';
    (dates || []).forEach(function (x) {
      var d = isDate(x) ? x : (function () { var v = new Date(x); return x != null && x !== '' && !isNaN(v.getTime()) ? iso(v) : ''; })();
      if (d && d < t && d > last) last = d;
    });
    if (!last) return null;
    var a = last.split('-'), b = t.split('-');
    return Math.round((Date.UTC(+b[0], +b[1] - 1, +b[2]) - Date.UTC(+a[0], +a[1] - 1, +a[2])) / 864e5);
  }
  var api = { iso: iso, addDays: addDays, isDate: isDate, daysSince: daysSince };
  root.WLDates = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
