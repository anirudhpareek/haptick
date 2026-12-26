const { webkit, chromium, devices } = require(process.env.PW);
const assert = require('node:assert/strict');
(async () => {
  const browser = await (process.env.CHROME ? chromium : webkit).launch();
  try {
    const ctx = await browser.newContext({
      ...devices['iPhone 13'],
      viewport: { width: 375, height: 667 },
    });
    const p = await ctx.newPage(),
      errors = [];
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => errors.push(e.message));
    if (process.env.CHROME)
      await p.addInitScript(() => {
        window.pulses = [];
        navigator.vibrate = (ms) => {
          window.pulses.push(ms);
          return true;
        };
      });
    const response = await p.goto(process.argv[2], { timeout: 30000 });
    console.log(response.status(), p.url(), await p.title(), errors);
    assert.equal(response.status(), 200);
    assert.equal(response.request().redirectedFrom(), null);
    assert.equal(await p.title(), 'Tap Lab · Haptick');
    await p.screenshot({ path: '/private/tmp/haptick-blind.png' });
    console.log(await p.innerText('#route'));
    for (let i = 0; i < 12; i++) {
      if (i === 6) {
        await p.tap('#listen');
        await p.tap('#go');
      }
      assert.equal(await p.locator('.votes button:disabled').count(), 3);
      if (!process.env.CHROME)
        assert.equal(await p.locator('input[switch]').count(), 2);
      await p.tap('#A');
      await p.tap('#A');
      assert.equal(await p.locator('.votes button:disabled').count(), 3);
      await p.tap('#B');
      await p.tap('.votes button:nth-child(2)');
    }
    console.log(await p.innerText('#screen'));
    assert.equal(await p.locator('.row').count(), 4);
    if (process.env.CHROME)
      assert.equal(await p.evaluate(() => window.pulses.length), 36);
    await p.tap('#again');
    assert.equal(await p.innerText('#status'), 'TAP A AND B');
    assert.deepEqual(errors, []);
    console.log('12 rounds passed');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
