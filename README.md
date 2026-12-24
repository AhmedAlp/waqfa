<img src="brand/waqfa-icon.png" width="96" alt="Waqfa logo">

# Waqfa
A Windows tray app that locks the PC at prayer times and for walk breaks, in Arabic, English and Turkish. "Waqfa" (وقفة) means a pause.

- `npm install`, then `npm start` runs it. `npm test` runs the rule tests.
- `scripts/e2e.js` drives the real app with a moved clock. `scripts/update-test.js` (Windows) checks that an old version updates itself.
- `src/core` holds the rules with no Electron in them, `src/main.js` the windows and tray, `src/updater.js` the updates, `src/ui` the screens. `src/ui/scenes.js` draws the moving backgrounds and depends on nothing but `sky.js`.
- `src/ui/photos` holds the desktop photos, from Unsplash. Photographers and links are in `src/ui/photos/credits.json`. `src/wallpaper.js` puts them behind the desktop icons with electron-as-wallpaper (MIT).
- `scripts/e2e-more.js` does the same for the Quran and focus pages, and with `fast` or `care` as the second argument for fasting, Friday, the week and backups. `src/core/quran.js` keeps the reading place and goal, `src/core/focus.js` fits work between the prayers.
- `scripts/logo.js` draws the logo files in `brand`.
- Data lives in `%APPDATA%\waqfa\waqfa.json`. Deleting it resets the app, including the password.

## Sound and notifications
`src/main.js` shows every notification as one card (daytime reminders are dhikr only, and every card sounds with a recited dhikr, from `reminders.json` and al-Banna's collection), `src/ui/card.html`. In a call or meeting (`src/meeting.js`) it comes without sound. While a full-screen app is in front only the sound comes, and what was missed is shown afterwards. Every lock waits for that app to close; a prayer is announced at its time and every 15 minutes after it. A window over that app, or a free monitor, still gets the card (`choose` in `src/fullscreen.js`). Ctrl+Alt+Shift+M, the tray, the card and the app's top bar mute everything.

## Prayer records
A prayer is `prayed` (with `place`: `mosque` or `home`), `madeup` or `missed`. `src/core/stats.js` counts them for the Statistics page and the widgets. `src/core/days.js` finds the next Islamic day and the Sunnah fasts.

## Make-up prayers, fasts, Ramadan and Friday
`src/core/owed.js` counts prayers and fasts to make up and says whether today is a day of fasting. `src/core/moments.js` gives the messages of the day: suhoor, a Sunnah fast tomorrow, Al-Kahf on Friday. While fasting, walks come half as often and the Maghrib lock leaves time for iftar. On Fridays the lock comes `fridayTravel` minutes before the adhan. The iftar dua is Abu Dawud 2357, from sunnah.com.

## Weeks and backups
`stats.week` counts a week from Monday for the week view and the Monday card. Screen time is `log[day].active`, in milliseconds. `src/core/backup.js` writes the records and settings to a file without the password and checks everything it reads back. Before a restore the old file is kept as `waqfa.json.before-restore`.

## Release a version
Raise the version in `package.json`, push `main`, then publish a GitHub release with the tag `vX.Y.Z`. GitHub builds the installer and adds it to that release, and installed apps pick it up by themselves. This needs the releases to be public.

Sources: prayer times from `adhan` (MIT). Short Quran passages with the Saheeh International and Diyanet translations, unaltered, from `quran-json` (CC BY-SA 4.0). The reading page uses the Tanzil Uthmani text (tanzil.net, unaltered) with Madinah mushaf pages, through alquran.cloud, and the same two translations from `quran-json`; `scripts/make-quran.py` builds and checks them. The morning and evening adhkar are Al-Ma'thurat by Hassan al-Banna: the text comes from `ammarlow/almathurat` (MIT) and its Quran passages from the Tanzil Project (tanzil.net), in the order, counts and short version of the book as printed on albanna.life and ikhwan.wiki (`scripts/make-mathurat.py`). After-prayer adhkar and their English from `YousefAsalya/Islamic-Pro-azkar-API` (MIT), checked against `asellam/HisnElMuslim` (MIT) by `scripts/make-adhkar.py`. The short daytime dhikr come from the same two sources (`scripts/make-reminders.py`), with Turkish written for this app. Bells and nature sounds are made by `src/ui/sound.js`.

Recitations are not in this repository or in the installer. `src/voices.js` downloads each one once to the user's PC from the addresses in `src/content/voices.json` and plays it only if its checksum matches the file that was reviewed. Dhikr only, no Quran verses: Hamad Al-Duraihem's reading of Hisn al-Muslim (hisnmuslim.com), through `rn0x/Adhkar-json`. The recordings belong to their readers and publishers. Amiri Quran and Readex Pro fonts (OFL).
