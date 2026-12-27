'use strict';
// Windows records which apps are using the microphone or camera: a stop time of 0 means "in use now".
// That covers Meet, Zoom, Teams, Discord and any other app. A meeting that someone only listens to is found by its window title.
const { execFile } = require('child_process');
const ROOT = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\', real = process.platform === 'win32';
// The app's own microphone, open for a recitation, is not a call. Windows names a program by its path, with # for each backslash.
const inUse = (text, own = '') => text.split(/^(?=HKEY_)/m).some((x) => /LastUsedTimeStop\s+REG_QWORD\s+0x0\s*$/m.test(x) && !(own && x.split('\n')[0].trim().toLowerCase().endsWith(`\\${own.replaceAll('\\', '#').toLowerCase()}`)));
const read = (device) => new Promise((done) => execFile('reg', ['query', ROOT + device, '/s', '/v', 'LastUsedTimeStop'], { windowsHide: true, timeout: 5000 }, (_, out) => done(inUse(out || '', process.execPath))));
const busy = async () => real && (await Promise.all([read('microphone'), read('webcam')])).some(Boolean);
// Titles while in a meeting: "Meet – abc-defg-hij - Google Chrome", "Zoom Meeting", "Weekly | Microsoft Teams meeting".
const isMeeting = (title) => /^(\(\d+\) )?Meet\s[–—-]\s/.test(title) || /^Zoom (Meeting|Webinar)\b/i.test(title) || /\bTeams meeting\b/i.test(title) || /^Meeting (with|in|compact)\b.*Teams/i.test(title);
async function open() { if (!real) return false; try { return (await require('electron').desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 } })).some((s) => isMeeting(s.name)); } catch { return false; } }
module.exports = { busy, inUse, open, isMeeting };
