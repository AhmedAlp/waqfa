<img src="brand/waqfa-icon.png" width="96" alt="Waqfa logo">

# Waqfa
A Windows tray app that locks the PC at prayer times and for walk breaks, in Arabic, English and Turkish. "Waqfa" (وقفة) means a pause.

- `npm install`, then `npm start` runs it. `npm test` runs the rule tests.
- `scripts/e2e.js` drives the real app with a moved clock. `scripts/update-test.js` (Windows) checks that an old version updates itself.
- `src/core` holds the rules with no Electron in them, `src/main.js` the windows and tray, `src/updater.js` the updates, `src/ui` the screens. `src/ui/scenes.js` draws the moving backgrounds and depends on nothing but `sky.js`.
- `src/world` holds the 3D places, drawn with three.js (MIT). After changing them run `node scripts/build-world.js`, then `node scripts/make-thumbs.js`. `src/wallpaper.js` puts them behind the desktop icons with electron-as-wallpaper (MIT).
- `scripts/logo.js` draws the logo files in `brand`.
- Data lives in `%APPDATA%\waqfa\waqfa.json`. Deleting it resets the app, including the password.

## Release a version
Raise the version in `package.json`, push `main`, then publish a GitHub release with the tag `vX.Y.Z`. GitHub builds the installer and adds it to that release, and installed apps pick it up by themselves. This needs the releases to be public.

Sources: prayer times from `adhan` (MIT). Quran text, Saheeh International and Diyanet translations, unaltered, from `quran-json`. Adhkar and their English from `YousefAsalya/Islamic-Pro-azkar-API` (MIT), checked against `asellam/HisnElMuslim` (MIT) by `scripts/make-adhkar.py`. The short daytime dhikr come from the same two sources (`scripts/make-reminders.py`), with Turkish written for this app. All sounds are made by `src/ui/sound.js`. Amiri Quran and Readex Pro fonts (OFL).
