'use strict';
const assert = require('assert');

const DEFAULT_CONTRAST_SELS = [
  'p', '.meta', '.no', '.ok', 'b', 'a', 'button', 'summary', '.wk4-rest', '.trow .tl',
  '.wl-reply-badge', '.ck-heat-k', '.ck-heat-h', '.ck-heat-out', '.ck-heat-none', '.ck-msg',
  'input[type="search"]', 'input[type="text"]', 'input[type="date"]', 'input[type="time"]',
  'textarea', 'select', 'label'
];

// Shared color/luminance helpers injected into page.evaluate as source strings.
const BROWSER_COLOR_HELPERS = `
  function rgb(s) { return (s.match(/[\\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number); }
  function parseRgba(c) {
    var m = c && c.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
    if (!m) return null;
    return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  }
  function blend(fg, bg) {
    var a = fg[3];
    return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
  }
  function lum(c) {
    c = c.slice(0, 3).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function ratio(a, b) {
    var la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  function bg(e) {
    while (e) {
      var b = getComputedStyle(e).backgroundColor;
      if (b && !/rgba\\(0, 0, 0, 0\\)|transparent/.test(b)) return rgb(b);
      e = e.parentElement;
    }
    return [255, 255, 255];
  }
  function bgOf(el) {
    var c = parseRgba(getComputedStyle(el).backgroundColor);
    if (c && c[3] >= 0.99) return c;
    var cur = el.parentElement;
    var layers = c && c[3] > 0 ? [c] : [];
    while (cur) {
      var pc = parseRgba(getComputedStyle(cur).backgroundColor);
      if (pc && pc[3] > 0) {
        layers.push(pc);
        if (pc[3] >= 0.99) break;
      }
      cur = cur.parentElement;
    }
    var out = [255, 255, 255];
    for (var i = layers.length - 1; i >= 0; i--) out = blend(layers[i], out);
    return out;
  }
`;

function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

function smallTargets(page, sel, opts = {}) {
  const min = opts.min == null ? 44 : opts.min;
  const hidden = opts.hidden || 'offsetParent';
  const ignore = opts.ignore || '';
  const maxLen = opts.maxLen || 30;
  const requirePositive = !!opts.requirePositive;
  const labelFallback = opts.labelFallback !== false;
  const round = opts.round !== false;
  const idFirst = !!opts.idFirst;
  const maxRight = opts.maxRight;
  const clipped = !!opts.clipped;
  return page.$$eval(sel, (els, cfg) => els.filter((e) => {
    if (cfg.ignore && e.matches(cfg.ignore)) return false;
    if (cfg.hidden === 'offsetParent') return e.offsetParent !== null;
    if (cfg.hidden === 'rect') {
      const r = e.getBoundingClientRect();
      return !(r.width === 0 && r.height === 0);
    }
    if (cfg.hidden === 'positiveHeight') return e.getBoundingClientRect().height > 0;
    return true;
  }).map((e) => {
    const r = e.getBoundingClientRect();
    const label = cfg.idFirst
      ? (e.id || e.textContent || '')
      : cfg.labelFallback
        ? (e.textContent || e.getAttribute('aria-label') || e.placeholder || e.id || '')
        : (e.textContent || e.getAttribute('aria-label') || e.id || '');
    const out = {
      t: label.trim().slice(0, cfg.maxLen),
      w: cfg.round ? Math.round(r.width) : r.width,
      h: cfg.round ? Math.round(r.height) : r.height
    };
    if (cfg.maxRight !== undefined) out.right = cfg.round ? Math.round(r.right) : r.right;
    if (cfg.clipped) out.clipped = e.scrollWidth > e.clientWidth + 1;
    return out;
  }).filter((x) => {
    if (cfg.requirePositive && !(x.h > 0)) return false;
    if (x.h < cfg.min || x.w < cfg.min) return true;
    if (cfg.maxRight !== undefined && x.right > window.innerWidth + cfg.maxRight) return true;
    if (cfg.clipped && x.clipped) return true;
    return false;
  }), { min, hidden, ignore, maxLen, requirePositive, labelFallback, round, idFirst, maxRight, clipped });
}

function contrast(page, root = '#view', opts = {}) {
  const selectors = opts.selectors || DEFAULT_CONTRAST_SELS;
  const leafOnly = !!opts.leafOnly;
  const includeInputs = opts.includeInputs !== false;
  const slice = opts.slice || 25;
  const blendAlpha = !!opts.blend;
  const sels = selectors.map((s) => (root ? root + ' ' : '') + s).join(', ');
  return page.evaluate(({ sels, leafOnly, includeInputs, slice, blendAlpha, helpers }) => {
    const fn = new Function(helpers + ' return { rgb, parseRgba, blend, ratio, bg, bgOf };')();
    return Array.from(document.querySelectorAll(sels)).filter((e) => {
      if (e.offsetParent === null) return false;
      if (leafOnly && e.children.length) return false;
      if (includeInputs && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT')) return true;
      return !!e.textContent.trim();
    }).map((e) => {
      const cs = getComputedStyle(e);
      let r;
      if (blendAlpha) {
        const fg = fn.parseRgba(cs.color);
        const bgc = fn.bgOf(e);
        r = fg ? fn.ratio(fn.blend(fg, bgc), bgc) : 21;
      } else {
        r = fn.ratio(fn.rgb(cs.color), fn.bg(e));
      }
      return {
        t: (e.textContent || e.id || e.placeholder || '').trim().slice(0, slice),
        r: +r.toFixed(2)
      };
    });
  }, { sels, leafOnly, includeInputs, slice, blendAlpha, helpers: BROWSER_COLOR_HELPERS });
}

function svgContrast(page, sel) {
  return page.evaluate(({ s, helpers }) => {
    const fn = new Function(helpers + ' return { rgb, ratio, bg };')();
    return Array.from(document.querySelectorAll(s)).filter((e) => e.textContent.trim()).map((e) => {
      const r = fn.ratio(fn.rgb(getComputedStyle(e).fill), fn.bg(e.closest('svg').parentElement));
      return { t: e.textContent.trim().slice(0, 20), r: +r.toFixed(2) };
    });
  }, { s: sel, helpers: BROWSER_COLOR_HELPERS });
}

async function auditContainers(page, theme, ts, selectors) {
  await page.evaluate(([th, size]) => {
    localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: size, since: '2026-10-01T12:00:00.000Z' }));
  }, [theme, ts]);
  await page.reload();
  await page.waitForSelector(selectors[0]);
  const res = await page.evaluate(({ sels, helpers }) => {
    const fn = new Function(helpers + ' return { parseRgba, blend, ratio, bgOf };')();
    const minRatio = document.documentElement.dataset.theme === 'night' ? 3 : 4.5;
    const small = [];
    const badContrast = [];
    const missing = [];
    sels.forEach((s) => {
      const root = document.querySelector(s);
      if (!root) { missing.push(s); return; }
      root.querySelectorAll('button, a, input').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        if (r.height < 43.5 || r.width < 43.5) small.push(s + ' ' + el.textContent.trim() + '=' + Math.round(r.width) + 'x' + Math.round(r.height));
      });
      [root].concat(Array.from(root.querySelectorAll('*'))).forEach((el) => {
        const hasDirectText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!hasDirectText) return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        const fg = fn.parseRgba(getComputedStyle(el).color);
        const bgc = fn.bgOf(el);
        const cr = fg ? fn.ratio(fn.blend(fg, bgc), bgc) : 21;
        if (cr < minRatio) badContrast.push(s + ' "' + el.textContent.trim().slice(0, 30) + '":' + cr.toFixed(2));
      });
    });
    const ov = document.documentElement.scrollWidth - window.innerWidth;
    return { missing, small, badContrast, ov };
  }, { sels: selectors, helpers: BROWSER_COLOR_HELPERS });
  assert.deepStrictEqual(res.missing, [], theme + ' missing selectors');
  assert.strictEqual(res.ov, 0, theme + ' overflow: ' + res.ov);
  assert.deepStrictEqual(res.small, [], theme + ' small targets');
  assert.deepStrictEqual(res.badContrast, [], theme + ' bad contrast');
  return res;
}

module.exports = {
  DEFAULT_CONTRAST_SELS,
  overflow,
  smallTargets,
  contrast,
  svgContrast,
  auditContainers
};
