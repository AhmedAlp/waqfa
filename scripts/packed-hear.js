'use strict';
// The packed app has all that the recitation test needs: its process starts and its engine opens. Arguments: the program, and a folder with the two models.
const { _electron } = require('playwright-core'), fs = require('fs'), os = require('os'), path = require('path'), [exe, models] = process.argv.slice(2), files = require('../src/content/hear.json').files.map((f) => path.resolve(models, f.name));
(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-')), app = await _electron.launch({ executablePath: path.resolve(exe), args: ['--no-sandbox', `--user-data-dir=${home}`] });
  const said = await app.evaluate(({ app, utilityProcess }, files) => new Promise((done) => { const c = utilityProcess.fork(`${app.getAppPath()}/src/hear/worker.mjs`, files); c.on('message', (m) => done(m)); c.on('exit', (code) => done({ type: 'exit', v: code })); setTimeout(() => done({ type: 'late' }), 60000); }), files);
  console.log('the packed engine:', said); await app.evaluate(({ app }) => app.exit(0)).catch(() => {}); if (said.type !== 'ready') process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
