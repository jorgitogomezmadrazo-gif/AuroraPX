# Aurora home screen for InvisiProxy LTS v8

This is stock InvisiProxy LTS 8.4.2 (AGPL-3.0, https://github.com/InvisiProxy/InvisiProxyLTS)
with the Aurora home screen added. Everything Aurora lives in four places:

- `src/client/pages/AuroraHome.tsx`: the page (sidebar, search bar, tiles, settings hooks).
- `views/assets/css/aurora.css`: the look, scoped to `#au-root`.
- `views/assets/js/aurora.js`: clock, weather chip, shortcut tiles, string lights, starfield and snow.
- `src/client/pages.ts`: Aurora is now the page at `/`. The stock overview page moved to `/overview`.

Other changes from stock:
- `src/server/handler.ts`: the root now serves Aurora instead of the Browse page.
- `.dockerignore` no longer excludes `vendor/`. The Scramjet v3 build is in there and the site build needs it.

Browsing page (when you are on a website):
- `src/client/pages/ProxyFrame.tsx`, `views/assets/css/aurora-frame.css`, `views/assets/js/aurora-frame.js`, `views/assets/css/omnibox.css`.
- Tab panel on the left: a row with the panel button and back / forward / reload, a wide "+ New Tab" button, a Home row (goes to the Aurora home page), every open site as a tab with its own close (x) (the open tab is a mint pill), and shortcut icons pinned at the bottom.
- Navigation bar across the top of the site: panel button, home, back, forward, reload, close tab, open in a new window, and a rounded address bar with the bookmark star, then bookmarks, settings and hide-bar.
- The panel button hides the panel. On wide screens it collapses to an icon rail; on phones the panel slides over the page and the round tabs button at the bottom-left brings it back.
- Closing a tab folds its row away and blurs the page out; the next tab sharpens in.
- The shortcut icons share their list with the Aurora home page (the + adds one, saved in this browser).
- `views/assets/js/frame.js`: listens for an `au-open` event so a shortcut can open a site in a new tab.
- `views/assets/css/tab-frames.css`: site frames now fill their container instead of the whole window.

What carried over from the old Aurora:
- Search and tiles launch sites through InvisiProxy's own `common.js`, exactly like the Browse page.
- "Settings" opens InvisiProxy's full settings modal. "Connection" opens a drawer with the quick proxy settings (transport, proxy version, region, Wisp server). "Mirrors" opens the mirror-link dispenser.
- The sidebar links to Browse, Apps, Overview, FAQ, Docs and Credits. The old YouTube preset page no longer exists in v8.
- The weather chip calls ipwho.is and open-meteo.com from the visitor's browser. Set `SHOW_WEATHER = false` at the top of `views/assets/js/aurora.js` to turn it off.
- To remove the Santa hat, delete the `<svg class="au-hat">` block in `AuroraHome.tsx`.

Run it:
1. `pnpm install` (Node 26, see `engines` in package.json)
2. `pnpm start`

Deploy on Fly: `fly launch` (keep the Dockerfile, internal port 8080), `fly scale memory 1024`, `fly deploy`.
The Dockerfile uses `node:26-alpine` and downloads the finalwisp Wisp server (x86_64 only).

## Single-page shell (latest)

Browsing and the Aurora home screen are now ONE page (`/`, built from `ProxyFrame.tsx`).
- The Aurora home screen (`AuroraHomePane.tsx`, `aurora.css`, `aurora.js`) is the **Home** tab in the left tab panel.
- Searching or clicking a shortcut opens the site as a new tab on the same page (event `au-open`, handled in `frame.js`).
- Closing a tab (or pressing **+ New Tab** / the home button) returns to Home. Logic is in `aurora-frame.js`; the bar tucks away on Home (`aurora-frame.css`).
- The stock InvisiProxy home page lives at `/overview`.

## Cat (loading screen + home button)
`src/client/components/Cat.tsx`: the loading screen is an animated cat (looks around, blinks, falls asleep, wakes). The home buttons show a sleeping cat that wakes (awake icon) the moment you press it, then takes you to Home. Styles: bottom of `aurora-frame.css`; wake logic: `aurora-frame.js`.
- Cat loader is light: opacity/step animations only, paused while the loader is hidden.

## Lock, split view, no-lag panel
- Address bar has a lock (green = https, red = not secure): `#au-lock`, set in `frame.js` (`syncLock`).
- Split view: button next to the bookmarks; press it, click a second tab, both show side by side (`applySplit` in `frame.js`, picking UI in `aurora-frame.js`, layout in `tab-frames.css`).
- Hiding the tab panel no longer animates the page size (that made the proxied page re-layout every frame and lag).

## Audio pill
Next to the split button: shows the tab that is playing sound (its favicon + title) with a mute/unmute button, even when you are on another tab. Logic: `pollAudio` in `frame.js` (checks `<audio>`/`<video>` in each tab once a second). Sites that make sound only through Web Audio (some games) are not detected.

- Home screen made lighter: no blur filters (aurora uses masks), sky capped at ~30 fps, lights/sky only rebuilt when the pane size changes (not on every Home click).

## New panel layout, Games, Movies
- Tab panel: shortcut icons on top, TABS + "New Tab +", the Home row and open tabs, and a 5x2 button grid at the bottom ("Expand" shows the second row).
- `aurora://games`: a games page (`AuroraGamesPane.tsx`, `aurora-games.js`, `aurora-games.css`). Game lists are `zones.json` files; add or change sources in the `SOURCES` list at the top of `aurora-games.js`.
- `aurora://movies`: opens https://shuttletv.pk as a normal proxied tab, shown as `aurora://movies` in the address bar (`frame.js`, `shown()`).
- You can also type `aurora://games`, `aurora://movies` or `aurora://home` in the address bar (`common.js`).

## Games sources (fixed)
Names, pages and covers now come from one list, so they always match. "gn-math (all html games)" uses `gn-math/assets` zones.json, which is numbered to match the gn-math `html` and `covers` repos. "daknux zones.json" uses daknux's list, whose ids are different numbers, so each game is matched to a gn-math page by name (games with no name match are left out rather than shown with the wrong page). See `aurora-games.js`.

## Extensions UI
`aurora://extensions`, toolbar icons (arrow after 4), and the panel's puzzle button are built. The engine (Sapphire) is NOT connected yet; see `SAPPHIRE.md`.

## Extensions (Sapphire connected)
See `SAPPHIRE.md`. The extensions UI uses Aurora's mint/green theme.

## Settings window, themes and accents
- `src/client/components/Settings.tsx`: Settings now has a sidebar (Appearance, Search, Language, Proxy, Cloaking, Privacy, Data, About) and a search box. Every control keeps its old id/class, so `csel.js` works unchanged. The old Theme dropdown (dark/light/nord) is replaced by Appearance.
- Appearance: **Accent** (Cloud, Strawberry, Tangerine, Banana, Lime, Mint, Blueberry, Grape, Plum, Bubblegum, Raspberry, Slate) recolors buttons and highlights on the current theme. **Theme** picks a full palette and clears the accent, so the theme shows its own exact colors.
- Themes: Aurora (default), Midnight, Darker, Forest, Sunset, Nord, Mono, Light, Christmas, Candy Cane, Winter, Mistletoe.
- `views/assets/css/aurora-theme.css`: palettes (`html[data-au-theme]`), accent rules (`html[data-au-accent]`), and the settings layout. To add a theme: add a block there and one entry in the `themes` list in `Settings.tsx` (plus its id in `THEMES` in `aurora-theme.js`).
- `views/assets/js/aurora-theme.js`: runs in the head so the saved theme/accent never flash. Saved in localStorage (`au-theme`, `au-accent`).
- `ProxyFrame.tsx` loads the new CSS and JS.

## Icons
`src/client/components/AuIcon.tsx` holds the line icons (games, movies, sliders, puzzle, cube, music, chat, monitor, link, cpu, plus the Settings sidebar ones) as inline SVG, so they do not depend on the icon font. They use `currentColor`; the color is `--au-icon` (white, dark in the Light theme) in `aurora-theme.css`. To add one, add its paths to the `icons` map and use `<AuIcon name="..." />`.

## Settings buttons and extension popups (fix 6)
- Settings buttons (sections, search, accent, theme, icon tint, Reset accent) are now wired by an inline script rendered right after the window: `src/client/components/SettingsWiring.tsx`. It finds buttons by `data-*` attributes and marks the selected one with `data-on` (CSS at the end of `aurora-theme.css`), so the build renaming classes and ids cannot break it. `aurora-theme.js` still paints the saved theme early and skips its old wiring when the inline script has already run.
- uBlock Origin Lite / extension popups failed with "n.createFrame is not a function": the build renames some proxy controller members (createFrame, cookieJar) in scripts it processes, but `sapphire-lib.mjs` is copied untouched. `aurora-extensions.js` now hands the engine a small wrapper (`bridgeController`) that answers the plain names.

## Games fix (fixed22)
- gn-math's `zones.json` currently has a typo upstream (game 909 is missing its closing brace). One bad entry used to break the whole list, and daknux too, because daknux reads the gn-math list to find each game's page. `parseZones` in `aurora-games.js` now repairs or skips only the broken entry.
- Games now show right away: the list is fetched in the background when the page opens, saved in this browser (`au-games-list-v2:*`) and shown from that copy next time while it refreshes quietly. The slow repo file listings are no longer waited for; `play()` looks up the real file name only if a page was renamed.
- daknux list now uses `@main` (the repo has no `latest` tag).

## Games look (fixed23)
- Covers are bigger rounded tiles (150px+), the name always shows bottom-left, and the favorite star is a chip in the top-right corner (pink when on). The Favorites tab uses a star too. Saved favorites carry over.
- Playing a game: it fills the whole page, with a small floating bar at the top center: Back, title, star (favorite), reload, fullscreen. Built in `aurora-games.js` (`.ag-pill`), styled in `aurora-games.css`. No rebuild needed.

## Outline icons for every site (fixed24)
- Outline mode (Settings > Appearance > Icon tint) used to change only the ~700 sites with a hand-made icon in `aurora-theme.js` (`OL`). Every other site kept its normal favicon, box and all.
- Now those sites get an outline icon too (`olGenUri` in `aurora-theme.js`): the favicon is read, its background is removed (a solid box color, or the transparent area) and the glyph is drawn flat in the outline color, with no box behind it. If the favicon can't be read, or is just a plain block, a thin outlined first letter is used.
- Works for shortcut tiles, tab icons and the audio chip, and follows the accent color.

## Liquid Glass (fixed25)
- Theme **Liquid Glass** (Settings > Appearance > Theme) plus Icon tint **Liquid glass**. Picking the theme turns the glass icons on; leaving it turns them off (the icon option can also be used with any theme).
- **Liquid glass strength**: Light / Medium / Extra (Settings > Appearance), saved as `au-glass`, applied as `html[data-au-glass]`. Only changes the `--gl-*` variables at the bottom of `aurora-theme.css`.
- Palette = the Accent colors: with an accent, the background blobs, panel tint and every glass icon tile are built from it (each site gets a slightly different shade). With no accent the theme uses its own blue/violet/pink mix.
- Glass icons reuse the outline icons (hand-made, or generated from the favicon with the background removed) as a white glyph on a glass tile. Code: `glassBase`/`glassTile`/`outlineSync` in `aurora-theme.js`.
- Settings buttons are in `Settings.tsx` and `SettingsWiring.tsx`, so this one needs the normal build (`pnpm start`).

## Liquid Glass motion (fixed26)
- Settings > Appearance > Liquid glass strength > **Glass animations** On/Off (`au-glassfx`, `html[data-au-fx]`). Also off automatically for `prefers-reduced-motion`.
- Light: springy hover/press. Medium: + cursor light, pop-up/panel/drawer springs, tab pulse, slow drifting glow, icon sheen. Extra: faster glow drift + on Chromium a bend-what-is-behind filter (`#au-gl-refract`, SVG injected by `aurora-theme.js`; other browsers keep the blur).
- CSS is the "Liquid Glass motion" block at the end of `aurora-theme.css`; the cursor light script is the last block of `aurora-theme.js`. Settings buttons are in `Settings.tsx` / `SettingsWiring.tsx` (needs the normal build).

## Liquid Glass slide (fixed27)
- With the Liquid Glass theme on, Glass animations On and strength Medium or Extra, the tab panel highlight is one glass pill (`#au-gl-slide`) that slides with a jelly squash between Home, the dock buttons (Games, Manga...) and the open tabs. It is placed from the real element boxes, so it follows scrolling, new tabs and closing tabs.
- Code: last block of `aurora-theme.js` (`Liquid glass slide`) and the end of `aurora-theme.css`. When it is off or fails, the normal per-entry highlight comes back. No rebuild needed for this change.

## Liquid Glass, reference-clip pass (fixed28)
- Clear edge look (Medium/Extra): thin bright rim with a faint cool/warm fringe on tiles, search bar, cards, pop-ups, drawer and the sliding pill.
- Droplet slide: the tab pill is positioned with top/bottom/left/right and the edge that leads the move races ahead while the other trails (classes `au-down` / `au-up`), plus the small jelly squash.
- Glass bead toggles for Settings (`.switch`) and Home settings (`.auh-sw`); the bead widens while pressed.
- Menus (`.auh-pop`) scale up from the button that opened them (transform-origin set by the last block of `aurora-theme.js`).
- All in `aurora-theme.css` / `aurora-theme.js`; no rebuild needed for this pass.

## Games: gn-math and daknux replaced with PS5-Net2's (fixed29)
- "gn-math" now uses PS5-Net2's html game catalog (`vendor/ps5/`, 849 games with covers), served by this server at `/api/games/ps5/catalog` and `/api/games/ps5/cover/<id>.webp`. Pages still load from the gn-math/html repo.
- "daknux" now works like PS5-Net2's json tab: daknux's zones.json read live, pages from daknux/html, covers from daknux/covers (no more name-matching against gn-math). `daknux/html` and `daknux/covers` were added to the server's allowed repos.
- Selenite and Polar are unchanged. Saved game lists use a new key (`au-games-list-v3:*`).

## More game sources (fixed30)
Added under "More sources" in the Games page: **Chicken Kings Vault** (WanoCapy/ChickenKingsVault, list read from its `games.js`) and four gmshelf lists: **ckv**, **ugs**, **truffled**, **seraph** (each repo's `<name>.json`). They all run through this server's `/api/games/play/...` route (so each game's own files load), and covers fall back to `covers/<game>.<ext>` or a letter tile when a list has none. The five repos were added to `ALLOWED` in `src/server/games/index.ts` (or set `GAME_REPOS`). Some Chicken Kings Vault pages are wrappers around other sites, so those need that site to be reachable.

## Music page (fixed31)
The Music button in the dock now opens `aurora://music` (a built-in page, like Games) instead of Spotify. It is a cherri-style player: Browse, Search, Your Library (liked songs and your own playlists), album and artist pages, a bottom player bar, and a full-screen Now Playing view with a blurred cover, synced lyrics (lrclib.net), a 10-band equalizer and a queue. Colors follow the selected Aurora theme. Presence shows "Listening to <song>".
- Page: `views/assets/js/aurora-music.js`, `views/assets/css/aurora-music.css`, `src/client/pages/AuroraMusicPane.tsx`.
- Relay: `src/server/music/index.ts` (served at `/api/music`) forwards to the music server and fetches lyrics. Set `MUSIC_URL` (default `http://127.0.0.1:2010`).
- Music server: `music-server/` is a copy of github.com/x8rr/music (Bun). `docker compose up` starts it next to Aurora and points `MUSIC_URL` at it. To run it by hand: `cd music-server && bun install && bun run index.ts` (copy `.env.example` to `.env` first). Check its README for the services it needs.
- **Nothing to set up on Fly.io / Docker:** the Dockerfile installs Bun, yt-dlp and ffmpeg and Aurora starts `music-server/` itself on port 2010 (and restarts it if it stops). Give the machine 1 GB of memory (see `fly.toml.example`). `YTM_BASE` defaults to `https://music.youtube.com`; change it with `fly secrets set YTM_BASE=...`. Check it at `<your site>/<music api path>/status` or just open the Music page. To use a music server somewhere else instead, set `MUSIC_URL` (then Aurora does not start its own); `MUSIC_AUTOSTART=0` turns the built-in start off.
- If the server is down the page shows "Could not load this" and songs skip with a message.

## Liquid Glass fixes, glass shortcuts and the Music island (fixed32)
- **Settings jumped up when picking Liquid Glass:** the settings buttons called `focus()` (which scrolls) and the window is `overflow: hidden`, so focusing a button near the bottom of the theme list slid the whole window under its header. Now `focus({ preventScroll: true })`, the window uses `overflow: clip` and is reset to the top after each click. The "pop open" animation that replayed whenever Liquid Glass was picked while Settings was open is gone too.
- **Glass shortcut rectangles:** the tab-panel shortcuts (`.au-sc`) are now see-through glass slabs (curved gloss, bright rim, cool/warm edge fringe, spring hover). The glass site icons inside them are more transparent with a rim and an accent glow. The icon see-through level is `--gl-itp` (Light 78%, Medium 60%, Extra 44%).
- **Audio chip and Music page in Liquid Glass:** the audio chip is a glass capsule that glows with the accent while playing; the Music page's bar, sidebar, menus and cards are glass.
- **Dynamic Island for Music:** while a song is loaded and you are on another page, a small pill (cover + moving waveform) sits at the top. It swells open when a song starts or when you tap it (cover, title, progress, previous/play/next, open Music) and shrinks back after a few seconds, or when you tap elsewhere or press Esc. It is black on normal themes and glass on Liquid Glass. Code: end of `aurora-music.js` and `aurora-music.css`.

## fixed33
Fixed the Music page showing "Could not load this (HTTP 404)": the relay added `/api/music` a second time to every request, so no request matched. `src/server/music/index.ts` now accepts both forms. The music server's Dockerfile now installs yt-dlp and ffmpeg.

## fixed34
The Music page showed "HTTP 502" because no music server was running on your Fly app. Aurora now starts the bundled music server itself (`src/server/music/supervisor.ts`), the Dockerfile installs what it needs (Bun, yt-dlp, ffmpeg, the server's packages), and the page shows the real reason when something is wrong instead of a code. You must redeploy (`fly deploy`) for it to take effect; also raise memory to 1 GB.

## fixed36: Custom cursors (Settings > Appearance > Cursor)
Five animated cursor sets (Just Monika, Monika, Sayori, Natsuki, Yuri) with a live "Try it" pad. Needs the normal build (new Settings card, page script, 61 small images).
- Pictures: `views/assets/img/cursors/cur-<set>-<state>.webp`, each a transparent animated .webp (96 x 96, 12 frames), cut out of the cursor sheets. States: default, help, progress, wait, crosshair, text, notallowed, pointer, move and the four resizes (nwse, ns, ew, nesw; Just Monika has no resize pictures, so those use its move picture). File names must stay unique across `views/assets`, because the build renames files by basename.
- List + hotspots: `src/client/cursors.ts` (hotspot = where the pointer tip is, as a fraction of the picture). `Settings.tsx` uses it for the previews and `ProxyFrame.tsx` hands it to the script through `<meta name="au-cursor" data-sets=...>`.
- Logic: `views/assets/js/aurora-cursor.js`. The cursor is a fixed `<img>` that follows the mouse (CSS cursors cannot animate), and it switches picture by the page's own `cursor` style: hand over links, text cursor over text and inputs, busy/help/not-allowed/move/resize where a site asks for them. `cursor:none` on a page hides it.
- Safe by design: the real cursor is hidden only after the arrow picture has loaded, so a broken image keeps your normal cursor. Over proxied sites it hooks same-origin iframes like Monika does. Touch devices are skipped.
- Settings buttons: `data-cursor`, `data-cursor-size` in `Settings.tsx`, wired in `SettingsWiring.tsx`; saved as `au-cursor` (set id, nothing = normal) and `au-cursor-size` (s/l, medium is the default).
- To add a set: put its `cur-<id>-<state>.webp` files in `views/assets/img/cursors/` and add it to `cursors.ts`.

## fixed39: Music UI, toolbar island, Monika Follower removed
- Music page restyled (Cherri look). Its classes are now `cm-*`; they used to be `am-*`, the same prefix as `aurora-manga.css`, whose rules overrode the music layout.
- The now-playing island is the toolbar pill (`#au-audio`, logic in `frame.js`). It shows Aurora music and site audio. `aurora-music.js` feeds it through `window.__auMusic` and the `au-music-state` / `au-music-tick` events. The old floating island is gone.
- The Monika Follower (script, sprite, Settings card and wiring) was removed. The Monika cursor sets are unchanged.

## fixed40
- Music: songs are now prepared ahead of time. The player calls the new `/api/music/warm` endpoint when you hover/press a song and for the next 2 songs in the queue, so the YouTube match + download is usually finished before you press play.
- Music server keeps resolved songs for 2 hours (was 5 minutes) and re-checks the file still exists.
- A failed song is retried once automatically before an error is shown, and at most 1 song is auto-skipped (was 2), so one bad load no longer produces a chain of error toasts.

## fixed41
- Home page: the footer text row (Apps, Overview, FAQ, Docs, Credits, Mirrors, Connection, Settings, Launcher, Quick toggles, Aurora Manga) is hidden. The buttons still exist behind the scenes, so the Ctrl K launcher and Settings keep working.

## fixed42
- Loading screen: removed the animated cat and the spinner, and the 0.3 s fade in/out, so the screen shows just the "Loading" text and disappears the moment the site is ready.

## fixed43
- Music page: fixed the broken cards (huge covers, unclamped titles, text running together). Cause: the build renames CSS class names, but the music script writes some class names in pieces ('cm-card' + extra), which the build can't follow, so those elements lost their styles on the live site. `cm-` classes/ids are now excluded from renaming (src/obfuscation/classes.ts). Rebuild with the normal build command.
- Music colours now come from the active Aurora theme and accent (green by default) instead of the pink Cherri colours; the layout is still the Cherri one.

## fixed44
- Tabs panel, Achroma style: the Home row now has an x and can be closed. With site tabs open it folds away and you land on the open site; with nothing else open a fresh Home takes its place. Press Home, the toolbar home button or New Tab to bring it back. Tab rows are soft pills, the open one is white.
- Loading screen, Achroma style: dark screen with a soft glow at the bottom, a thin ring spinner with "Connecting...", a progress line along the top, and the page sharpens in from a blur when it is ready.

## fixed45
- Tabs panel: "Collapse" now hides every action button (Games, Roblox, Music, Movies, ...) so the panel is just your tabs; "Expand" shows all of them. This also works in the narrow icon rail, which now keeps a small arrow to expand or collapse. The choice is remembered. Buttons are hidden by default until you press Expand.

## fixed46
- Home: the Santa hat on the Aurora name is now your hat artwork (embedded in aurora.css as `.au-hat`).
- Home: the Christmas lights are your animated light strand (background removed so it sits on the dark page, glow kept). Pieces of it run along the top and bottom of the search bar, a wire wraps around the bar, and a soft red/orange/green/blue glow fades around it. Built in aurora.js (`lights`) + aurora.css (`.au-lights`, `.au-searchwrap::before/::after`). Reduced-motion users get no glow animation.

## fixed47
- Music: the album covers in the bottom player bar and the queue/list rows now carry their size inline (42 px), so a huge cover can no longer push the player off the screen even if a style rule is missing. (The root cause is fixed in fixed43: rebuild to apply it.)
- Toolbar music pill: Cherri-style equalizer bars move behind the pill while a song plays. The pill accent now follows the Aurora accent (green).

## fixed48
- **Login card**: the games page also defined `.ag-card`/`.ag-pill`, which forced the sign-in card wide and square so the email pill overlapped the clock. The sign-in classes/ids are now `ax-*` (AuroraAccountGate.tsx, aurora-accounts.js/css). Card is a narrow centered dark card (340px) over a blurred, colorful backdrop.
- **Liquid Glass lift**: `backdrop-filter` on `.omnibar`/`#au-tabs` made them the containing block for the fixed Settings window and island, shoving them up. The blur now sits on a `::before` underlay.
- **Clear glass icon tiles**: iOS-style see-through tiles with white glyphs, bright rim and top shine instead of colored fills.
- **Island open flash**: card now starts at the pill's exact corner radius (no 999px clamp) and fades in, so no square frame.

## fixed49
- **Star logo**: the cat/leaf on the Home buttons is now your Aurora star (`views/assets/img/aurora-star.png`, transparent). A new star button at the top of the tab panel opens the launcher.
- **Launcher everywhere**: the launcher moved out of the Home page, so Ctrl K and the star work on any tab. All action buttons (Web, Games, Roblox, Music, Movies, Manga, Chat, AI, Cloud gaming, Extensions, Mirror links) are in the launcher; the dock is hidden in the tab panel (kept in the page so the launcher can press the same buttons).
- **Ivy-style rail**: the collapsed tab panel shows the device name running down the side (iPhone, Android model, Windows 11 PC, Mac, Chromebook...) and a stacked clock; open panel shows them as a small row.
- **Settings in Ivy style**: sidebar rows are cards with an icon tile, title and hint; larger section titles; header with icon.
- Font change (Google Sans) skipped on request.

## fixed50
- **Wallpapers replaced** with your images: Northern Lights, Snowfall (animated), Ember Dunes, Glacier (animated). Files in `views/assets/img/wall/` (animated WebP made from your GIFs, upscaled with Lanczos + light sharpening; small `-t.jpg` thumbnails for the picker). The old painted-canvas wallpapers were removed.
- **Uploads**: any image type (PNG, JPG, GIF, WebP, AVIF, APNG, BMP, SVG). Moving images (GIF, animated WebP/APNG) are kept untouched so they keep playing; still images are resized to what this device's screen needs (max 3840px, never upscaled) and saved as high-quality WebP. Stored in IndexedDB instead of localStorage (no more 5 MB limit; 40 MB file cap). Backgrounds always `cover` the screen on any device.

## fixed51
- **Toolbar Back/Forward arrows were blank**: the two buttons use `fa-chevron-left/right`, which the trimmed icon CSS (`partials/icons.css`) never defined. Added them (plus fa-angle-double-down, expand, heart, history, layer-group, music, search, upload, which other panes use and were also undefined).

## fixed52
- **New loading screen**: the smoky animated GIF (as `views/assets/img/loader-bg.webp`) is the backdrop; the ring spinner is replaced by a slow, morphing glass-dark blob with a rim and glow that drift through every RGB color, with the Aurora star in the middle. Markup in ProxyFrame.tsx (`.au-ld-bg`, `.au-ld-orb`), styles in aurora-frame.css. Reduced-motion users get it even slower.

## fixed53
- **Preset wallpapers now load**: the stylesheet pointed at `../img/wall/...`, but the build only rewrites absolute `/assets/...` urls in CSS, so the images 404'd in the built site (thumbnails were blank squares). They (and the loading-screen backdrop) now use `url("/assets/img/...")` like the rest of the CSS.
- **"Theme" label showed `_0xed25...`**: the build swaps any quoted `'Theme'` (a settings key) in site scripts for a random token. `aurora.js` now builds the word (`'Th' + 'eme'`). Avoid plain literals of the words in `src/obfuscation/settings.ts` (`settingKeys`, `storageKeyParts`) when they are display text.
- **Lighter UI**: animated wallpapers re-encoded smaller (Snowfall 960x480, 1 MB; Glacier 960x540, 1.8 MB); a wallpaper is only held in memory while Home is showing (CSS `:has(#au-home.au-on)`), the live aurora behind a wallpaper is not painted, glass blur is cheaper on touch screens, and the loading blob no longer animates a blurred filter.
- **Music load speed**:
  - The song warm-up (`/api/music/warm`) was blocked by the relay's allow-list in `src/server/music/index.ts`, so it never ran. Now allowed.
  - The top 2 search results are warmed automatically (phones have no hover); next 2 in the queue were already warmed.
  - The relay waited only 20 s for a cold song; yt-dlp may take up to 45 s, so it now waits 50 s (this was a source of "errors for no reason").
  - yt-dlp runs with `--socket-timeout 10 --retries 2 --extractor-retries 1 --concurrent-fragments 4 --no-playlist`, so a stalled connection no longer holds a download slot.
  - A song still has to be matched and downloaded the first time it is played; warmed/replayed songs start at once. Redeploy (`fly deploy`) for the music server changes.

## fixed54
- Whole site now uses **Plus Jakarta Sans** (variable 200–800, normal + italic; latin, latin-ext, vietnamese, cyrillic-ext).
- Font files are bundled in `vendor/fonts/plus-jakarta-sans/` (from the supplied zip), so **no `pnpm install` is needed**. `src/obfuscation/fonts.ts` reads `vendor/...` paths directly, registers the family in the cipher (so SSR text is not scrambled), preloads it, and adds a cipher name to older saved obfuscation state that lacks it.
- Every `font-family` stack in `views/assets/css/**`, the 404 / Scramjet error pages and the account "Rounded" font option now start with "Plus Jakarta Sans"; Rethink Sans / Figtree stay as fallbacks. Added a metric-matched fallback face. Bebas clock and code fonts untouched.

## fixed55
- Music: songs now fail over between download servers instead of erroring. `music-server/lib/ytm.ts` tries, in order, `YTM_INVIDIOUS_INSTANCE`, the direct YouTube clients, then the public servers in `music-server/config/music-sources.json` (`invidiousInstances`, or `YTM_FALLBACK_INSTANCES`). A server that fails twice is skipped for 3 minutes. Each attempt has its own short timeout inside a 46 s total budget. A YouTube block no longer parks the whole source when fallback servers exist.
- Player (`aurora-music.js`): on an error, or if nothing plays after 25 s, it asks the server to start on a different server (`stream?...&alt=N`, up to 3 times) before skipping the song.

## fixed56
- Lyrics: lrc.red added as a second source in `src/server/music/index.ts`. When LRCLIB has no timed lyrics, it searches `lrc.red/search.json?q=artist title`, accepts only a hit whose title matches, artist matches and length is within 5 s, reads `lrc.red/s/<ISRC>.lrc` and strips the inline word timestamps so the player gets normal line-timed lyrics. Spicy Lyrics is not added (no documented public API).

## fixed57
- Mobile: the centred "tap here or the star to open the launcher" button is now shown on the Home screen on phones/tablets (it was hidden under 700px). Desktop keeps "press Ctrl K".
- Wallpaper white-screen guard (`aurora.js`): the image is decoded before it is shown (a broken or huge file falls back to the theme background with a message); a crash marker is stored while a wallpaper is being applied and, if the page died (white screen) before it cleared, the wallpaper is reset to the theme on the next load so it can't crash-loop; only one decoded wallpaper layer is kept in memory after the crossfade; animated uploads whose decoded size would be too big for the device (about 160 MB phones / 450 MB desktop) are turned into a still picture.

## fixed58
- **Developer tools**: new "Developer tools" entry in the launcher (`views/assets/js/aurora-devtools.js`). It opens Eruda (Console, Elements, Network, Resources, Sources, Info) inside the website of the active tab; choosing it again closes it. Eruda is loaded from `cdn.jsdelivr.net/npm/eruda` the first time (NOT an npm dependency, because the Dockerfile uses `--frozen-lockfile`).
- **White screen**: the live Aurora background is only hidden once the wallpaper picture has really loaded (`data-wall-ok`); a missing/broken wallpaper file now falls back to the normal background instead of a white page; dark base colour behind wallpapers. The Aurora star image is now inlined (`src/client/starData.ts`) so the tab rail and loading screen no longer depend on a separate image file (the screenshot showed it as a broken image).
- **Cursor**: position updates are batched to one per frame, the picture size is cached (no forced layout on every move), and the "what is under the mouse" lookup is cached per element.
- **Music UI**: removed the 80 px full-screen blur and the backdrop blurs, smaller shadows, `content-visibility` on cards and rows, animations paused when the Music page is hidden.

## fixed59
- **Video wallpapers**: the wallpaper upload now takes MP4 / WebM / MOV / OGV (up to 150 MB). The video is stored in IndexedDB, plays muted, looping and inline behind Home, and pauses while a site is open or the tab is hidden. A small picture of it is shown in the wallpaper list. If the browser can't play the file, a message says to use MP4 (H.264) or WebM.
- **GIFs staying still**: the "too heavy" limit added in fixed57 was too strict (a normal phone-size GIF went over it and was frozen into a still). Limits raised to about 300 MB (phones) and 800 MB (desktop) of decoded size, and the message now suggests an MP4/WebM for big GIFs.

## fixed60
- **Tab switching / panel toggle lag**: every `:root:has(#au-tabs.au-collapsed)`, `:root:has(#au-home.au-on)`, `:root:has(#au-tabs.au-open)`, `:root:has(.omnibar-hidden)` and my `:not(:has(#au-music.au-on))` selectors (which made the browser re-check the whole page on each class change) were replaced by plain root classes (`au-rc`, `au-hn`, `au-ro`, `au-oh`, `au-mo`) set by `aurora-frame.js` (one rAF-coalesced observer) and `frame.js`.
- The sites' top edge is now `--au-fbar`, which does not follow Home, so going Home <-> a site no longer resizes every open site.
- `activate()` in `frame.js`: only the visual switch runs immediately; strip scroll, bookmark star, lock icon, split state and the session save run once on the next frame, so fast tab switching does the extra work once instead of per click.

## fixed61
- New themes: Sakura, Mocha, RGB Gamer, Teto Red, Glacier Frost, Snowman (light), Kitagawa (light, warm cream + pink). Midnight already existed and is unchanged.
- 12 new matching accents (Sakura, Rose Gold, Mocha, Cream, Teto Red, Kitagawa Pink, Carrot, Frost, Glacier, Neon Magenta/Cyan/Green).
- `data-au-tone="light|dark"` on `<html>` now drives light-specific styling (was `data-au-theme="light"` only); launcher "Light / dark" uses it too.
- Files: aurora-theme.css, aurora.css, aurora-theme.js, aurora.js, Settings.tsx, SettingsWiring.tsx.

## fixed62
- Launcher: removed the footer-link rows (garbled "Opens in a new tab" entries).
- Phone: "tap here or the star to open the launcher" pill moved to bottom centre, smaller.
- Settings: removed the ✓ marks on selected accents/themes/tint options (ring/border highlight stays).

## fixed63
- Removed the standalone "Light" theme. New Dark / Light / Auto mode (Settings > Appearance > Mode, launcher "Light / dark"), saved as `au-mode`; `data-au-tone` on `<html>` = resolved mode. An old saved "Light" theme migrates to Aurora + Light mode.
- Every theme has its own light palette (`html[data-au-theme=X][data-au-tone="light"]`), including Christmas family and Liquid Glass. Snowman and Kitagawa gained dark palettes (their old palettes are now their light mode).

## fixed64
- Home wordmark is now "Aurora" in Climate Crisis (2010 master, outlined into `src/client/logoData.ts`; OFL license in `vendor/fonts/climate-crisis/`). It is inline SVG + CSS, no font file or cipher involved.
- Startup animation (home page load): a pen draws each letter outline (glowing nib, theme colors), the theme gradient wipes in behind it, then the Santa hat drops onto the A and settles. Timings share `--t0` in `aurora.css` (`au-draw`, `au-wipe`, `au-hatfall`). `prefers-reduced-motion` shows the finished logo.
- Hat placement is in percentages of the wordmark, so it stays on the A at any size. Light mode darkens the fill.

## fixed65
- Liquid Glass is no longer a theme. It is a Style (Settings > Appearance > Style: Standard / Liquid Glass, saved as `au-style`, `data-au-style="glass"` on `<html>`) that works with every theme, Dark/Light/Auto mode and accent. Glass now only changes the surfaces; background colors, text and accent come from the chosen theme, and the glass backdrop blobs use the theme's colors.
- Old saved "glass" theme migrates to Midnight + Liquid Glass. Launcher has a "Liquid Glass" on/off command and the glass entry is gone from the theme list.
- Turning the style on also turns on the glass icon tint (turning it off turns it off, as before).

## fixed66
- New Settings tab "Widgets & Clock" (`data-pane="widgets"`): live preview; clock font strip (Modern, System, Italic, Serif, Mono, Airy, Outline, Double, Neon, Melt = Climate Crisis in 4 stages); Thickness and Size sliders; color swatches (Auto, theme gradient, rainbow, 9 solid colors, custom picker); show/hide clock, 12/24-hour, seconds, AM/PM, date, position (bottom right/left, top, center; left/center/right on phones); home widget toggles (weather, shortcuts, tips, launcher hint); reset button.
- Stored in localStorage `au-wd` (only non-default values). Logic: `window.auWidgets` at the end of `aurora-theme.js` (sets html attributes `data-cf`, `data-wd-*`, `data-cfm` and vars `--cf-w/--cf-size/--cf-color`); CSS at the end of `aurora.css` and `aurora-theme.css`; clock tick in `aurora.js` follows 12/24h and seconds. Melt font files: `views/assets/misc/ClimateCrisis-*.woff2`.
- Logo nib class renamed `au-nibtip` (it clashed with the home tip line's `au-tip`, which is hidden on short screens).

## fixed67
- Home widgets can now be dragged and resized: Settings > Widgets & Clock > Layout > "Edit layout on the home page". Drag the clock or weather pill; pull the accent dot to resize. Done / Reset bar at the bottom, Esc exits. Layout is saved in `au-wd` (cx, cy, wx, wy, ws). Clock resize shares the Size slider (0.5x-2x). Position buttons reset the clock offset.
- Clock motion: None / Breathe / Pop / Roll / Glitch / Melting (Climate Crisis stages), plus an automatic fade+blur when the font, motion or color changes. Digits pop/roll when they change. Disabled under reduced-motion.
- `au-go-home` event (aurora-frame.js) so Settings can jump to Home; aurora.js tick uses `auWidgets.txt`.
- Not run against the real build; checked only in test pages.

## fixed68
- Clock fonts Stencil (horizontal cut through the digits) and Dots (dot-matrix), and an Assemble motion: digits form out of dots each time they change. Done with CSS masks; `--dr`/`--gp` registered in aurora-theme.js so they animate. Reduced-motion disables the animation.
- Not run against the real build; checked only in test pages.

## fixed69
- New clock font "Draw" (Widgets & Clock > Font): monoline round-capped digits drawn as SVG strokes that grow out of dots (like the Samsung lock-screen editor). Redraws whenever a digit changes and when the font is selected; uses the theme accent gradient (rainbow / solid colours follow the Colour setting). Digit paths in aurora-theme.js (`PEN`), CSS `.au-pd` / `cf-draw` in aurora.css. Reduced-motion shows the finished digits.
- Not run against the real build; checked only in test pages.

## fixed70
- Floating windows (Samsung pop-up view style). Open from the new omnibar button, the launcher command "Floating window", or the `au-fw-pick` event. The picker takes an address/search, any open tab ("pop out") or a quick site.
- Window: drag the top handle, tap it for the buttons (more, minimise, open in full, close), pull any corner to resize (size remembered in `au-fw`). "More" row: reload, back, see-through (100/85/65%).
- Minimise turns the window into a draggable bubble (snaps to a side; tap to restore; drag onto the Close pill to close). Several windows can be open, clicking one raises it.
- How it works: frame.js has `setFloat`, `$auTabs.openFloat/floatTab/frameEl/isFloat`; a floating tab keeps its frame in place and gets class `au-fwf`; activating the tab (or "Open in full") docks it. While a window exists `html.au-fwon` lifts `#tab-frames` above Home; `html.au-vs` (set in setView) hides the full-size tab when Home/other views are shown. Window drawing is in the new `views/assets/js/aurora-float.js` (registered in ProxyFrame.tsx), styles at the end of aurora-frame.css.
- Not run against the real build; checked in test pages with fake tabs only.

## fixed71
- Settings > Search: new "Floating windows" switch (`data-fwtog`, localStorage `au-fw-on`, default on). Off hides the omnibar button (`html[data-au-fw="0"]`), removes the launcher command and blocks the picker; windows already open stay until closed. Logic at the end of aurora-float.js.
- Not run against the real build; checked in a test page.

## fixed72
- **Floating windows fixed.** Cause: the tab frames live in a closed shadow root inside `#tab-frames` (frame.js `closedRoot`), so (1) the window parts I appended to `#tab-frames` were never drawn, (2) my frame styles in aurora-frame.css could not reach the frames, and (3) the click-through rule on `#tab-frames` was inherited by the frames, so the site stopped taking clicks. Now: the frame styles are in `views/assets/css/tab-frames.css` (inside the shadow root; also `.proxy-tab { pointer-events: auto }`), the title strip/buttons/bubble are drawn in a body-level `#au-fw-layer` laid over the frame area, and the host gets class `au-fwhide` (hides the full-size tabs while Home/other pages show) / `html.au-fwon` (lifts the frame layer above Home). frame.js `setFloat` now checks that a window was really drawn (`auFloat.has`) and otherwise opens the tab normally, so a failure can no longer leave a hidden or stuck frame.
- Class names starting `au-fw` and `au-eng` are no longer renamed by the build (`src/obfuscation/classes.ts`, same as `cm-`), because aurora-float.js / aurora-engine.js build class names in pieces and share names with the shadow stylesheet.
- Overlapping windows: a window's title strip is always drawn above other windows' pages (frames and strips live in different layers).
- **Search engine picker** (`views/assets/js/aurora-engine.js`, styles at the end of aurora-theme.css): the Home search bar chip and Settings > Search open a list with each engine's icon, a radio dot for the active one, "(Default)" tag, scrollbar, and an "Active: ..." line in Settings. The real `<select class="search-engine-list">` stays hidden in the page as the source of truth, so storage/wiring is unchanged. Icons come from icons.duckduckgo.com (same source as the home tiles) with a letter badge as fallback.
- New engines: Yahoo, Ecosia, Qwant, Yandex, Mojeek, Perplexity, YouTube, Wikipedia (labels in `src/build/values.ts`, URLs in common.js `searchEngines`, lists in Settings.tsx / AuroraHomePane.tsx / Scramjet.tsx). Suggestions for the new engines fall back to the default engine's suggestions.
- Not run against the real build; checked in test pages (a test page with a closed shadow root like the real one for the windows).

## fixed73
- Hold-to-float: with Settings > Search > "Floating windows" ON, press and hold a site tab in the tab panel for about 0.65 s. The page blurs, a ghost window outline follows the pointer with the site's icon, and a Cancel pill sits at the bottom. Let go to open the tab as a floating window where the ghost is; let go on Cancel, press Esc, or release without moving to cancel. A phone's tab drawer slides away when the drag starts (`au-close-panel` event in aurora-frame.js). The switch turns this and the other entry points on/off. Code: end of aurora-float.js ("hold a site tab"), styles `.au-fw-drag/.au-fw-ghost/.au-fw-cancel/.au-fw-puck` in aurora-frame.css. New windows use the dropped rectangle (`pend` in aurora-float.js).
- Not run against the real build; checked in a test page with mouse input (touch not tested).

## fixed74
- Floating windows switch fully off: hold-to-float, the button, the launcher command and the picker all do nothing, and `$auTabs.openFloat/floatTab` refuse. Turning it off while windows are open sends them back to ordinary tabs (`$auTabs.unfloat`, no tab switch). Turning it on restores everything.
- Not run against the real build.

## fixed75
- **Float playing videos** (Settings > Search, new switch under Floating windows, on by default, key `au-fw-auto`). Aurora checks the tab in front once a second for a playing video (same-origin frames, including frames inside the page; background muted loops and tiny videos are ignored). When you switch to another tab, or leave the site for Home/Games/etc. within ~3.5 s of a video playing, that tab becomes a floating window and keeps playing (the tab is not reloaded). Needs the Floating windows switch on; off means it does nothing.
- Limits: videos inside cross-origin iframes, canvas players and DRM players can't be seen.

## fixed76
- Home search engine chip: removed the dark square behind it. The chip now has its own plain fill (no transitions, no backdrop filter, no browser button styling), and the small search bar no longer gets the Liquid Glass "bend" (refraction) filter, which is the most likely cause of the dark block on phones/desktop-site view. Tiles and the weather pill keep it.
- Engine menu is now solid (it was see-through in Liquid Glass, so tiles showed behind the names), with a light-mode version.
- The github.io links page from fixed75 is removed (GitHub Pages cannot run Aurora).

## fixed77
- Settings > Widgets & Clock > Font: the little "12" samples for Stencil, Dots and Draw looked exactly like Modern (the looks only applied to the real clock). Stencil and Dots samples now get their mask, and the Draw sample is drawn with the same pen strokes as the clock (`penChips()` in aurora-theme.js, `.au-wfont[data-cf=...]` rules in aurora.css).
- Checked all 13 fonts on the Home clock in the test page; each renders its own look there.

## fixed78
- **Disguise site.** New `views/assets/js/aurora-disguise.js` (inlined before paint from ProxyFrame.tsx). Until you search "Aurora" in its search bar, a made-up cancer-care charity site ("Northfield Cancer Care Network", invented; no donation or sign-in forms) covers the whole page. Other searches show a few plain information pages. Searching "Aurora" plays the demo video (`views/assets/misc/aurora-demo.mp4`, built from the floating-window, stencil/dots and hold-to-float demo clips; replace the file to change it) with Enter / Skip / "Don't show this again", then opens Home (`au-go-home`).
- While hidden: tab title and icon are swapped to the site's, the page underneath is `inert`, keys don't reach Aurora, playing audio/video is paused. Unlocked state lasts for the tab session (reloads stay unlocked; closing the tab hides Aurora again).
- Settings > Search: "Disguise site" switch (key `au-dsg`, default on), "Play the demo video" switch (`au-dsg-vid`), "Hide now" button. Launcher command "Hide Aurora".
- `au-dsg` prefix is excluded from class renaming in `src/obfuscation/classes.ts`. The video URL is passed from TSX (`#au-dsg-data data-demo`) so build path aliasing applies.
- This hides Aurora from a glance at the screen. It does not hide traffic from network filters.
