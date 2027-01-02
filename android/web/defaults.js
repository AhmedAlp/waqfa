'use strict';
// What is different on a phone when the app is new. Everything else is as on the PC (src/core/defaults.js).
module.exports = {
  phoneLock: false, countdown: false, adhanLoud: false, adhanFile: 'adhan-ozcan.mp3', adhanFajr: '', adhanName: '', adhanFajrName: '',
  adhanOn: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true }, adhkarRemind: true, quranRemind: true,
  usageWarn: true, usageNudge: 30, usageTotal: 0, usageLimits: {},
  remindEvery: 120, breakEnabled: false, eyes: false, water: false, stretch: false, wall: false, blur: false, fixedLocks: [],
};
