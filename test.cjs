const fs = require('node:fs');
const {
  join,
  dirname
} = require('node:path');
const {
  chromium
} = require('playwright');
const assert = require('node:assert/strict');
const {
  pathToFileURL
} = require('node:url');
function place(text, format = 'raw', id = 0) {
  const b = Buffer.from.bind(Buffer);
  const int = n => {
    const v = Buffer.alloc(4);
    v.writeUInt32LE(n);
    return v;
  };
  const str = s => Buffer.concat([int(b(s).length), b(s)]);
  function chunk(kind, ...parts) {
    const raw = Buffer.concat(parts);
    let packed = raw;
    if (format === 'zstd') packed = require('node:zlib').zstdCompressSync(raw);
    if (format === 'lz4') packed = Buffer.concat([raw.length < 15 ? b([raw.length << 4]) : b([240, raw.length - 15]), raw]);
    return Buffer.concat([b(kind), int(format === 'raw' ? 0 : packed.length), int(raw.length), int(0), packed]);
  }
  return Buffer.concat([b('3c726f626c6f782189ff0d0a1a0a0000', 'hex'), int(1), int(1), Buffer.alloc(8), chunk('INST', int(0), str('Script'), b([0]), int(1), b([0, 0, 0, id * 2])), chunk('PROP', int(0), str('Name'), b([1]), str('Gate')), chunk('PROP', int(0), str('Source'), b([1]), str(text)), chunk('PRNT', b([0]), int(1), b([0, 0, 0, id * 2, 0, 0, 0, 1])), chunk('END\0', b('</roblox>'))]);
}
async function test() {
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'ui-test-'));
  function write(name, text) {
    const p = join(dir, name);
    fs.mkdirSync(dirname(p), {
      recursive: true
    });
    fs.writeFileSync(p, text);
    return p;
  }
  const browser = await chromium.launch({
    executablePath: chromium.executablePath(),
    args: ['--disable-background-networking']
  });
  let child;
  try {
    child = require('node:child_process').spawn(process.env.TEST_EXE || process.execPath, process.env.TEST_EXE ? ['--quiet'] : ['server.mjs','--quiet'], {
      cwd: process.env.TEST_EXE ? dir : __dirname,
      env: { SystemRoot: process.env.SystemRoot, LOCALAPPDATA: process.env.LOCALAPPDATA,
        ProgramFiles: process.env.ProgramFiles, TEMP: dir, TMP: dir,
        PATH: process.env.SystemRoot + '\\System32' },
      stdio: ['ignore', 'pipe', 'inherit']
    });
    const [text] = await require('node:events').once(child.stdout, 'data');
    const url = text.toString().split(' ')[1].split('\n')[0];
    assert.equal((await fetch(url + 'run', {
      method: 'POST'
    })).status, 403);
    const page = await browser.newPage({
      viewport: {
        width: 1140,
        height: 850
      }
    });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    assert.equal(await (await fetch(url+'license')).text(),fs.readFileSync(join(__dirname,'LICENSE'),'utf8'));
    const licence = await fetch(url+'licences');
    assert.equal(await licence.text(),fs.readFileSync(join(__dirname,'RUNTIME-LICENSE.txt'),'utf8'));
    if (process.argv[2]) await page.screenshot({
      path: process.argv[2],
      fullPage: true
    });
    const choose = (id, path) => page.setInputFiles('#' + id, path);
    const result = () => page.innerText('#result');
    async function run() {
      await page.click('#run');
      await page.waitForFunction(() => !document.querySelector('#run').disabled);
      assert.equal(await page.innerText('#status'), 'Done');
    }
    async function download() {
      const event = page.waitForEvent('download');
      await page.locator('#result a').first().click();
      return fs.readFileSync(await (await event).path());
    }
    for (const format of ['raw', 'lz4', 'zstd']) {
      const path = write('sample.rbxl', place('print("Hello")', format));
      await choose('place', path);
      await run();
      await page.locator('summary').first().click();
      await page.locator('details[open] pre').waitFor();
      assert.ok((await result()).includes('print("Hello")'));
    }
    await choose('place', write('broken.rbxl', 'invalid'));
    await page.click('#run');
    await page.getByText(/Pick a binary/).waitFor();
    await page.setViewportSize({
      width: 380,
      height: 800
    });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    const stopped = require('node:events').once(child, 'exit');
    await page.click('#quit');
    await page.getByText('Closed. You can close this tab now.').waitFor();
    assert.equal((await stopped)[0],0);
    console.log('Passed');
  } finally {
    child?.kill();
    await browser.close();
    fs.rmSync(dir, {
      recursive: true,
      force: true
    });
  }
}
test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
