<img src="brand/waqfa-icon.png" width="96" alt="Waqfa logo">

# Waqfa
A Windows tray app that locks the PC at prayer times and for walk breaks, in Arabic, English and Turkish. "Waqfa" (وقفة) means a pause.

- `npm install`, then `npm start` runs it. `npm test` runs the rule tests.
- `scripts/e2e.js` drives the real app with a moved clock. `scripts/update-test.js` (Windows) checks that an old version updates itself.
- `src/core` holds the rules with no Electron in them, `src/main.js` the windows and tray, `src/updater.js` the updates, `src/ui` the screens. `src/ui/scenes.js` draws the moving backgrounds and depends on nothing but `sky.js`.
- `src/ui/photos` holds the desktop photos, from Unsplash. Photographers and links are in `src/ui/photos/credits.json`. `src/wallpaper.js` puts them behind the desktop icons with electron-as-wallpaper (MIT).
- `scripts/e2e-more.js` does the same for the Quran and focus pages, and with `fast` or `care` as the second argument for fasting, Friday, the week and backups. `src/core/quran.js` keeps the reading place and goal, `src/core/focus.js` fits work between the prayers.
- `scripts/e2e-quran.js` drives the mushaf. `src/ui/quran.js` and `mushaf.css` draw it, `src/core/mushaf.js` finds verses, `src/mushaf.js` gets fonts, recitations and tafsir.
- `scripts/logo.js` draws the logo files in `brand`.
- Data lives in `%APPDATA%\waqfa\waqfa.json`. Deleting it resets the app, including the password.

## Sound and notifications
`src/ui/art.js` paints the page of the mushaf, and `src/ui/pcm.js` joins the recited verses into one lossless stream: spliced MP3 files leave a short hole at every join. `src/ui/pick.js` is the window where the reciter and the tafsir are chosen; the reciters are in `src/content/reciters.json`, from the Islamic Network or, those with a `folder`, from everyayah.com. Those with a `read` come from mp3quran.net, where a file holds a whole surah: `src/core/surahs.js` finds the bytes of one verse in it.

`src/main.js` shows every notification as one card (daytime reminders are dhikr only, and every card sounds with a recited dhikr, from `reminders.json` and al-Banna's collection), `src/ui/card.html`. In a call or meeting (`src/meeting.js`) it comes without sound. While a full-screen app is in front only the sound comes, and what was missed is shown afterwards. Every lock waits for that app to close; a prayer is announced at its time and every 15 minutes after it. A window over that app, or a free monitor, still gets the card (`choose` in `src/fullscreen.js`). Ctrl+Alt+Shift+M, the tray, the card and the app's top bar mute everything.

## Prayer records
A prayer is `prayed` (with `place`: `mosque` or `home`), `madeup` or `missed`. `src/core/stats.js` counts them for the Statistics page and the widgets. `src/core/days.js` finds the next Islamic day and the Sunnah fasts.

## The mushaf
`src/content/mushaf.json` says which glyph stands where on the 604 pages of the Madinah mushaf (1441 AH). Verses are numbered from 0 to 6235. `scripts/make-mushaf.py` builds it and stops if a word, pause sign or verse end differs from a second source. `quran-search.json` has the same words in everyday spelling, one for one, so a found word can be marked on the page.

The page fonts are not in this repository or in the installer. The app downloads each one once from the `quran-qcf4` package on jsDelivr, shows it only if its checksum matches `mushaf-fonts.json`, and keeps it in `%APPDATA%\waqfa\mushaf`. The colours of tajweed come from a second set, one font for each page: the Complex's own colour fonts in the npm package `@tlawat/mushaf-fonts-qpc-v4-tajweed`, checked against `tajweed.json`, which `scripts/make-tajweed.py` builds by comparing every glyph with the plain fonts. They are free to use but not for sale. Only the set in use is downloaded. The app picks the colours (`RULES` in `src/ui/quran.js`); a few rules are coloured at first. `src/core/palette.js` writes them into the copy of the font in memory, because replacing two or more colours through CSS crashes the window on Windows; the downloaded file and its glyphs stay as they are. Without them the text view stands in. Recitations (16 readers, verse by verse, cdn.islamic.network) and tafsir (api.alquran.cloud) are also downloaded when first used. At most 700 MB of recitations are kept. Bookmarks and notes are in `data.quran.marks` and `data.quran.notes`.

Verses are recited from one stream (`Play` in `src/ui/quran.js`): each recording is joined to the one before it without the silence at its edges, so a page or a surah sounds like one recording. The painted border, the panels and the signs in the edge are drawn in the same file.

## Make-up prayers, fasts, Ramadan and Friday
`src/core/owed.js` counts prayers and fasts to make up and says whether today is a day of fasting. `src/core/moments.js` gives the messages of the day: suhoor, a Sunnah fast tomorrow, Al-Kahf on Friday. While fasting, walks come half as often and the Maghrib lock leaves time for iftar. On Fridays the lock comes `fridayTravel` minutes before the adhan. The iftar dua is Abu Dawud 2357, from sunnah.com.

## Blocking adult sites
Settings, "Adult sites". It is off until the person turns it on, and works for the whole PC, also while the app is closed.
- **The hosts file** (`src/core/shield.js` says what goes in it, between two marked lines): every name of `src/content/adult.gz` leads nowhere, and Google, YouTube, Bing and DuckDuckGo lead to their own strict addresses. This covers every browser. A VPN or a proxy gets around it.
- **The browsers' rules** in the registry: the 990 busiest sites with every address under them, the endings .xxx, .porn, .adult and .sex, and the strict search filters, for Chrome, Edge, Brave, Vivaldi and Firefox (Firefox has no rule for the filters, so there the hosts file does it). The browsers then say they are managed by an organisation. Rules that were there before are kept.

`src/shield-admin.js` is the only part that runs as administrator: the app starts itself with `--shield=on,...` or `--shield=off` and Windows asks the person. Switching off takes the password, a wait (`WAIT` at the top of `src/core/shield.js`) and a second click. Uninstalling takes the blocking out (`build/installer.nsh`); a backup does not carry it. The app looks every ten minutes whether something removed it.

`scripts/make-adult.py` builds the list from StevenBlack/hosts (MIT), with ordinary sites that were in it left out by hand. `scripts/e2e-shield.js` tries it with real browsers and **changes the PC it runs on** when that is Windows.

### Waqfa's page in place of "blocked by your organization"
The browser draws that page itself and no rule can change it. The extension below can: when a page has failed (`webNavigation.onErrorOccurred`) and its name is on Waqfa's list, it opens `closed.html` in the tab. The list, the photo and the fonts are copied into the extension's folder by `src/blur.js`. This works without the blur. It does not cover Firefox, or private windows unless the extension is allowed there; the site stays blocked there all the same.

## Blurring sexual pictures
Settings, "Blur images", off by default. `src/extension` is a browser extension for Chrome, Edge and Brave; `src/blur.js` copies it to `%APPDATA%\waqfa\browser-extension`, where the person adds it once with "Load unpacked". Chrome takes extensions by itself only from its Web Store, so that step goes away once it is published there.
- The app writes the choices to `state.json` in that folder and the extension reads it once a minute. While it is off, no script is in any page and no model is in memory. While it is on, the extension reports how much it checked to a port on 127.0.0.1.
- `page.js` picks what is on the screen and larger than 90 pixels, and one frame of a playing video every two seconds. `model.js` runs MobileNet v2 from `nsfwjs` 4.4.0 (MIT) with TensorFlow.js 4.22 (Apache 2.0) on one processor thread, and closes itself after a minute without work. No picture leaves the PC. A picture from another site is fetched a second time, usually small, because a page may not read it.
- `level.js` holds the three levels. Wrong on 708 everyday photos of COCO val2017: 1, 3 and 15 in 100. How many sexual pictures it misses was not measured here; the makers of the model say about 90% of pictures are judged right.
- Not covered: Firefox, pictures drawn on a canvas or inside closed shadow roots, and small thumbnails.
- When a file in `src/extension` changes, raise the version in its `manifest.json`, or installed copies are not replaced.

## Weeks and backups
`stats.week` counts a week from Monday for the week view and the Monday card. Screen time is `log[day].active`, in milliseconds. `src/core/backup.js` writes the records and settings to a file without the password and checks everything it reads back. Before a restore the old file is kept as `waqfa.json.before-restore`.

## The Android app
`android/` holds it. It shows the same pages as the PC in a WebView and has its own native side (Java, no libraries) for what must work while no page is open: alarms, the adhan, notifications, the lock and the widget.
- `npm ci`, then `node scripts/make-android.js` makes its pages in `android/build-web`, and `gradle -p android assembleDebug` the app. Run the first again after every change in `src` or `android/web`.
- `android/web/bridge.js` does there what `src/main.js` does on the PC: it answers `waqfa.home(...)` and `waqfa.lock(...)` with the same rules from `src/core`. `phone.js` and `phone.css` replace the pages made for a wide window. **A new `waqfa.home` call in `src/ui` needs an answer in `bridge.js` too.**
- `plan.js` works out the prayers and messages of the next 60 days, and `Alarms.java` asks Android to wake the app for them, so the calls come without the internet and with the app closed.
- `src/core/todo.js` holds the to-do list and finds a time between the prayers for each task.
- Records stay in the app's own folder on the phone and are left out of Android's cloud backup. Location is asked once, rounded to about a kilometre.
- The adhans in `android/web/adhans.json` come from Islamic Network and are downloaded once, not kept here. None of them is a Fajr adhan; a person can choose a file of their own.
- `scripts/e2e-phone.js` walks through the pages in a browser. `scripts/e2e-android.js` drives the real app on an emulator and **moves the clock of the device**.
- Phone time: `Usage.java` and `Tally.java` count each day from Android's own notes (usage access) and keep the sums in `usage.json`, about 400 days; `src/core/usage.js` adds them up for the page. `Watch.java` looks every 15 seconds while the screen is on and says so when an app takes long. `Sites.java` is an accessibility service that gets events from the browsers in `res/xml/sites.xml` only and reads only the address bar, cut before a `?`. None of it leaves the phone, and it is not in the backup file (a limit set for an app is a setting, and settings are). The page can have a password of its own (`usageAuth`): `bridge.js` gives no answer about phone time until it is typed, and shuts it again when the page or the app is left. Google Play Protect may block installing this app from outside the Play Store because of the accessibility service.
- The app updates itself: `Updates.java` reads `android.json` in the release `android` on GitHub twice a day over Wi-Fi, downloads the new version, checks its SHA-256 and installs it while the app is not used and no prayer is near. Android asks the person once to let Waqfa install apps; from Android 12 on later versions need no question, before that Android asks each time. Nothing about the person is sent.
- To release: raise both `versionCode` and `versionName` in `android/app/build.gradle` and push `main`. Once the tests pass, `scripts/release-android.sh` signs and publishes it. It needs the repository secrets `WAQFA_KEYSTORE_B64` (the key file in base64) and `WAQFA_KEYPASS`, and publishes nothing without them.
- A release is signed with the key named in `WAQFA_KEYSTORE` and `WAQFA_KEYPASS`. The key is not in this repository. Without the same key an installed app cannot be updated. Never mark an Android release as the latest one: the PC app looks there for its own updates.

## Release a version
Raise the version in `package.json`, push `main`, then publish a GitHub release with the tag `vX.Y.Z`. GitHub builds the installer and adds it to that release, and installed apps pick it up by themselves. This needs the releases to be public.

Sources: prayer times from `adhan` (MIT). Short Quran passages with the Saheeh International and Diyanet translations, unaltered, from `quran-json` (CC BY-SA 4.0). The reading page uses the Tanzil Uthmani text (tanzil.net, unaltered) on the pages of the 1441 AH Madinah mushaf, through alquran.cloud, and the same two translations from `quran-json`; `scripts/make-quran.py` builds and checks them. The morning and evening adhkar are Al-Ma'thurat by Hassan al-Banna: the text comes from `ammarlow/almathurat` (MIT) and its Quran passages from the Tanzil Project (tanzil.net), in the order, counts and short version of the book as printed on albanna.life and ikhwan.wiki (`scripts/make-mathurat.py`). After-prayer adhkar and their English from `YousefAsalya/Islamic-Pro-azkar-API` (MIT), checked against `asellam/HisnElMuslim` (MIT) by `scripts/make-adhkar.py`. The short daytime dhikr come from the same two sources (`scripts/make-reminders.py`), with Turkish written for this app. Bells and nature sounds are made by `src/ui/sound.js`.

The mushaf pages: calligraphy by Uthman Taha, King Fahd Glorious Quran Printing Complex, in the QCF4 font version by Ahmad ElGharib. Page data from `quran-qcf4` (MIT, its fonts are not), checked against `@quran.ws/text` (CC BY 4.0, changed: pause signs left out), which also gives the search spelling. Juz and hizb places from alquran.cloud.

The recitation test listens on the person's PC with Tilawa v6 (`@tilawa/core`, code and models MIT, tilawa.dev) and ONNX Runtime Web (MIT). It compares with the Quran text of the Tanzil Project (CC BY 3.0, tanzil.net, unaltered). The model (26 MB) is downloaded on first use from the address in `src/content/hear.json` and used only if its checksum matches. No sound is kept or sent, and the app does not use the parts of the package that report usage. The model says which sound is heard in each moment; what that means is worked out in `src/hear`, which needs no Electron. `follow.js` lays the sounds over the text, keeps several readings side by side (as it stands, taken up again, words left out, something else) and settles a word only when all likely readings agree, so never before it was said. `place.js` finds the place of a recitation in the whole Quran, `marks.js` keeps the marks, and `engine.mjs` joins them: before a word is called wrong, the last seconds are heard a second time. A click on a verse moves the test there (`Test.jump`), and nothing in between counts. After a mistake nothing is heard until the reciter has said the right word (`places` in `engine.mjs` finds the words in the recording, `src/ui/test.js` cuts them out and plays them a little faster). `scripts/e2e-recite.js` tests it with a reciter's recordings in place of the microphone.

Sayyid Qutb's tafsir, "In the Shade of the Quran", is not in this repository or in the installer. Its rights belong to its author and publishers. When a person opens it for a verse, the app reads that verse's page on quran-tafsir.net (`src/core/qutb.js`) and keeps it on that PC.

Recitations are not in this repository or in the installer. `src/voices.js` downloads each one once to the user's PC from the addresses in `src/content/voices.json` and plays it only if its checksum matches the file that was reviewed. Dhikr only, no Quran verses: Hamad Al-Duraihem's reading of Hisn al-Muslim (hisnmuslim.com), through `rn0x/Adhkar-json`. The recordings belong to their readers and publishers. Amiri Quran and Readex Pro fonts (OFL).
