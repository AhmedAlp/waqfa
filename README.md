# Waqfa
A Windows tray app that locks the PC at prayer times and for walk breaks.

- `npm install`, then `npm start` runs it. `npm test` runs the rule tests.
- `scripts/e2e.js` drives the real app with a moved clock.
- `npx electron-builder --win --x64` builds the Windows zip. For an installer, run `npx electron-builder --win nsis` on Windows.
- `src/core` holds the rules with no Electron in them, `src/main.js` the windows and tray, `src/ui` the screens.
- Data lives in `%APPDATA%\waqfa\waqfa.json`. Deleting it resets the app, including the password.

Sources: prayer times from `adhan` (MIT). Quran text and Saheeh International translation, unaltered, from `quran-json`. Amiri Quran font (OFL).
