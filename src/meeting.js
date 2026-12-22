'use strict';
// Windows records which apps are using the microphone or camera: a stop time of 0 means "in use now".
const { execFile } = require('child_process');
const ROOT = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\';
const inUse = (text) => /LastUsedTimeStop\s+REG_QWORD\s+0x0\s*$/m.test(text);
const read = (device) => new Promise((done) => execFile('reg', ['query', ROOT + device, '/s', '/v', 'LastUsedTimeStop'], { windowsHide: true, timeout: 5000 }, (_, out) => done(inUse(out || ''))));
const busy = async () => process.platform === 'win32' && (await Promise.all([read('microphone'), read('webcam')])).some(Boolean);
module.exports = { busy, inUse };
