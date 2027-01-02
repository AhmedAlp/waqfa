// Windows only: prints which programs make sound, once a second for the given number of seconds. 'node scripts/sound-check.js 5'
const audio = require('../src/audio'), end = Date.now() + (+process.argv[2] || 5) * 1000;
const look = () => { const t = Date.now(), pids = audio.loud(); console.log(JSON.stringify({ pids, ms: Date.now() - t })); if (Date.now() < end) setTimeout(look, 1000); };
look();
