/* 899: Cooking chat: send a photo with a message (his note): "📷 Add a photo" by the chat box, a preview with Remove
   until it's sent, a photo on its own is fine, the photo goes with that message to the PC link or the cloud queue
   (imageBase64), his bubble shows the preview, and the photo itself leaves storage once Claude answers. */
'use strict';
const assert = require('assert');
const W = require('../../../tests/lib/web.cjs');
const A = require('../../../tests/lib/a11y.cjs');

// a real 24x16 PNG (red), so the page can draw it, shrink it and make the preview
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABgAAAAQCAIAAACDRijCAAAAGklEQVR4nGM4Y6xEFcQwatCoQaMGjRpEGQIAKZKxkKF5PHcAAAAASUVORK5CYII=', 'base64');

const FAKE = `
  (function () {
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
    var d = window.__drive = { configured: true, content: ls('test.drive.content') || '', writes: 0 };
    var pc = window.__pc = { asks: [], jobs: {} };
    window.FCAndroid = {
      pcStatus: function () { return '{"paired":true,"host":"192.168.1.20","name":"PC"}'; },
      pcRequest: function (id, op, a, b) {
        Promise.resolve().then(function () {
          if (ls('test.pc.down') === '1') return window.FCPcDone(id, false, "couldn't reach the PC at 192.168.1.20. Is the PC link running there, and the phone on the same Wi-Fi?");
          if (op === 'post' && a === '/v1/ask') {
            var body = JSON.parse(b), job = 'j' + pc.asks.length; pc.asks.push(body);
            var inp = body.input, last = inp.messages[inp.messages.length - 1];
            pc.jobs[job] = /garble/.test(last.text) ? { nope: 1 } : { reply: 'I see it: ' + (inp.imageBase64 ? 'a photo' : 'no photo') + '.', chips: ['Thanks'] };
            return window.FCPcDone(id, true, JSON.stringify({ job: job }));
          }
          if (op === 'get' && /^\\/v1\\/job/.test(a)) return window.FCPcDone(id, true, JSON.stringify({ state: 'done', answer: pc.jobs[a.split('id=')[1]] }));
          if ((op === 'get' || op === 'getAll') && a === '/v1/answers') return window.FCPcDone(id, true, op === 'getAll' ? '[{"answers":{}}]' : '{"answers":{}}');
          window.FCPcDone(id, true, '{}');
        });
      },
      syncStatus: function () { return JSON.stringify({ configured: d.configured, name: 'wellness-sync.json', lastSync: 0, error: '', busy: false }); },
      syncRead: function (id) { Promise.resolve().then(function () { window.FCSyncDone(id, true, d.content); }); },
      syncWrite: function (id, text) { d.writes++; Promise.resolve().then(function () { d.content = text; ls('test.drive.content', text); window.FCSyncDone(id, true, ''); }); }
    };
  })();
`;

(async () => {
  const t = await W.open({ time: new Date(2026, 11, 22, 10, 0) });
  const { page, base } = t;
  await page.addInitScript(FAKE);
  await page.goto(base + '#home');
  const chat = () => page.evaluate(() => (JSON.parse(localStorage.getItem('wl.cook.v1')).planner || {}).chat || []);
  const pick = () => page.setInputFiles('#ck-chat-photo-in', { name: 'dish.png', mimeType: 'image/png', buffer: PNG });
  const chatAsks = () => page.evaluate(() => window.__pc.asks.filter((a) => a.task === 'cook-chat'));

  await t.step('a photo and a message go to the PC together; the bubble shows the preview; the photo leaves storage after the reply', async () => {
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-form');
    assert.strictEqual(await page.textContent('#ck-chat-photo-lbl'), '📷 Add a photo');
    assert.strictEqual(await page.getAttribute('#ck-chat-photo-in', 'accept'), 'image/*');
    await pick();
    await page.waitForSelector('#ck-chat-pic img');
    assert.ok(/^data:image\/jpeg;base64,/.test(await page.getAttribute('#ck-chat-pic img', 'src')));
    assert.strictEqual(await page.textContent('#ck-chat-photo-lbl'), '📷 Change photo');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-chat-in', 'then the box, to say what it is');
    // Remove takes it away; nothing was saved
    await page.click('#ck-chat-photo-rm');
    assert.strictEqual(await page.$('#ck-chat-pic'), null);
    assert.deepStrictEqual(await chat(), []);
    await pick();
    await page.waitForSelector('#ck-chat-pic img');
    await page.fill('#ck-chat-in', 'What can I make with this?');
    await page.click('#ck-chat-send');
    await page.waitForFunction(() => /I see it: a photo/.test((document.querySelector('#ck-chat') || {}).textContent || ''));
    const asks = await chatAsks();
    assert.strictEqual(asks.length, 1);
    const inp = asks[0].input;
    assert.ok(typeof inp.imageBase64 === 'string' && /^\/9j\//.test(inp.imageBase64), 'a JPEG goes with it');
    assert.ok(inp.messages[0].photo === true && /What can I make/.test(inp.messages[0].text) && inp.photoAt === inp.messages[0].at);
    assert.ok(!JSON.stringify(inp.messages).includes('base64'), 'the chat itself carries only a flag');
    assert.strictEqual(await page.$('#ck-chat-pic'), null, 'the preview above Send has gone with the message');
    assert.ok(/^data:image\/jpeg;base64,/.test(await page.getAttribute('.ck-me img.ck-msg-img', 'src')));
    assert.strictEqual(await page.getAttribute('.ck-me img.ck-msg-img', 'alt'), 'Your photo');
    const c = await chat();
    assert.ok(typeof c[0].photo === 'string' && c[0].img === undefined, 'answered: preview kept, photo gone');
  });

  await t.step('a photo on its own; a garbled reply keeps the photo for Ask again', async () => {
    await pick();
    await page.waitForSelector('#ck-chat-pic img');
    await page.click('#ck-chat-send'); // no text
    await page.waitForFunction(() => document.querySelectorAll('#ck-chat .ck-claude').length === 2);
    const asks = await chatAsks(), last = asks[asks.length - 1].input;
    assert.ok(last.imageBase64 && last.messages[last.messages.length - 1].photo === true);
    assert.strictEqual((await chat()).filter((m) => m.img).length, 0);
    const lastMine = await page.$$eval('#ck-chat .ck-me', (els) => els[els.length - 1].textContent);
    assert.ok(!/📷 Photo/.test(lastMine) && /You:/.test(lastMine), lastMine);
    assert.strictEqual(await page.$$eval('#ck-chat .ck-me', (els) => els[els.length - 1].querySelectorAll('img.ck-msg-img').length), 1);
    // nothing to send: no text and no photo
    const n = asks.length;
    await page.fill('#ck-chat-in', '   ');
    await page.click('#ck-chat-send');
    await page.waitForTimeout(200);
    assert.strictEqual((await chatAsks()).length, n);
    // garbled: the photo stays and "Ask again" sends it again
    await pick();
    await page.waitForSelector('#ck-chat-pic img');
    await page.fill('#ck-chat-in', 'garble this one');
    await page.click('#ck-chat-send');
    await page.waitForSelector('#ck-chat-again');
    assert.strictEqual((await chat()).filter((m) => m.img).length, 1, 'kept after a garbled reply');
    await page.click('#ck-chat-again');
    await page.waitForFunction((k) => window.__pc.asks.filter((a) => a.task === 'cook-chat').length === k + 2, n);
    const again = (await chatAsks()).pop().input;
    assert.ok(again.imageBase64 && again.messages.some((m) => m.photo && /garble this one/.test(m.text)), 'Ask again sends the photo again');
  });

  await t.step('PC not answering: the photo goes to the cloud queue, and a second message still carries it', async () => {
    await page.click('#ck-chat-clear');
    await page.evaluate(() => localStorage.setItem('test.pc.down', '1'));
    await pick();
    await page.waitForSelector('#ck-chat-pic img');
    await page.fill('#ck-chat-in', 'Is this still good?');
    await page.click('#ck-chat-send');
    await page.waitForFunction(() => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'cook-chat'));
    await page.fill('#ck-chat-in', 'It was in the fridge since Saturday');
    await page.click('#ck-chat-send');
    await page.waitForFunction(() => { const r = (JSON.parse(window.__drive.content || '{}').requests || []).filter((x) => x.task === 'cook-chat'); return r.length === 1 && r[0].input.messages.length === 2; });
    const req = (await page.evaluate(() => JSON.parse(window.__drive.content).requests)).find((r) => r.task === 'cook-chat');
    assert.ok(req.input.imageBase64 && req.input.messages[0].photo === true && !req.input.messages[1].photo);
    assert.strictEqual((await chat()).filter((m) => m.img).length, 1, 'kept until the cloud answers');
    await page.evaluate((id) => {
      const f = JSON.parse(window.__drive.content);
      f.answers = { [id]: { task: 'cook-chat', answer: { reply: 'Cooked rice: best used within a day; this one is past it.' } } };
      window.__drive.content = JSON.stringify(f); return WL.driveSync.sync();
    }, req.id);
    await page.waitForFunction(() => /past it/.test(document.querySelector('#ck-chat').textContent));
    assert.strictEqual((await chat()).filter((m) => m.img).length, 0, 'the cloud answered: the photo is gone, the preview stays');
    assert.strictEqual((await chat()).filter((m) => typeof m.photo === 'string').length, 1);
    await page.evaluate(() => localStorage.removeItem('test.pc.down'));
  });

  await t.step('320 px at 1.3x in light, dark and night: nothing overflows, the photo button and Remove are big enough', async () => {
    await pick();
    await page.waitForSelector('#ck-chat-pic img');
    for (const theme of ['light', 'dark', 'night']) {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.evaluate((th) => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: 1.3 })); WL.applyLook(); }, theme);
      await page.waitForSelector('#ck-chat-pic img');
      const r = { over: await A.overflow(page), small: await A.smallTargets(page, '#ck-chat-photo-lbl, #ck-chat-photo-rm, #ck-chat-send', { hidden: 'none', round: false }) };
      assert.deepStrictEqual(r, { over: 0, small: [] }, theme);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    assert.deepStrictEqual(t.errors, []);
  });

  await t.close('cooking chat photos');
})().catch((e) => { console.error(e); process.exit(1); });
