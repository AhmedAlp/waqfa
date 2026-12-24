'use strict';
module.exports = {
  language: '', // '' follows Windows
  city: 'Istanbul', lat: 41.0082, lon: 28.9784, method: 'Turkey', hanafiAsr: false,
  offsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
  lockPrayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  warnMinutes: 10, prayMinutes: 10, fridayPrayer: true, fridayMinutes: 45, fridayTravel: 15,
  snoozeMinutes: 5, maxSnoozes: 2, passwordDelaySeconds: 10,
  breakEnabled: true, breakEvery: 90, breakMinutes: 10,
  fixedLocks: [], // { time: '15:00', label: 'Walk', minutes: 10 }
  adhkarAfter: true, waitForCalls: true,
  dhikr: true, remindEvery: 60, remindSound: true, remindVoice: true, muted: false, volume: 70, // reminders in the corner, counted in active minutes
  scene: 'auto', sceneSound: false, // the background, and whether the lock screen plays its sound
  wall: false, wallScene: 'auto', wallMotion: true, wallSound: false, wallPlay: 'voice', wallGap: 5, wallWords: true, wallPanel: true, wallMonth: true, wallAzkar: true, wallDays: true, wallClock: false, wallOwn: '', // the Windows desktop
  calmMinutes: 2, // recited azkar over a quiet sound when a lock opens, 0 is off
  quranEvery: 1, // pages of the Quran after each prayer, 0 is off
  focusMinutes: 50,
  ramadanMode: true, fastRemind: true, kahf: true,
  eyes: true, water: true, stretch: true, careEvery: 30, // small cards between walks, in turn
  blur: false, blurLevel: 'normal', blurHide: false, blurCover: true, blurVideo: true, blurSkip: '', // sexual pictures in the browser, through src/extension
  weekly: true,
  hijriOffset: 0, sound: true, soundFile: '', startWithWindows: true,
};
