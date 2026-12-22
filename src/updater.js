'use strict';
// Finds new versions on GitHub, downloads them in the background and installs them when it suits the person.
const { app } = require('electron');
const state = { status: 'idle', version: '' }; // idle, checking, latest, downloading, ready, failed, off
let updater, changed = () => {};
const set = (status, version = '') => { Object.assign(state, { status, version }); changed(); };

function start(onChange) {
  changed = onChange;
  if (!app.isPackaged || process.platform !== 'win32') return void (state.status = 'off');
  updater = require('electron-updater').autoUpdater;
  updater.logger = null;
  updater.on('checking-for-update', () => set('checking'));
  updater.on('update-not-available', () => set('latest'));
  updater.on('update-available', (i) => set('downloading', i.version));
  updater.on('update-downloaded', (i) => set('ready', i.version));
  updater.on('error', () => { if (state.status !== 'ready') set('failed'); });
  setTimeout(check, 15000); setInterval(check, 6 * 3600000);
}
function check() { if (updater && !['checking', 'downloading', 'ready'].includes(state.status)) updater.checkForUpdates().catch(() => {}); }
function install() { if (state.status !== 'ready') return false; setImmediate(() => updater.quitAndInstall(true, true)); return true; }
module.exports = { state, start, check, install };
