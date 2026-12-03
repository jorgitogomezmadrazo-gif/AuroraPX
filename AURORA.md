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
Names come from daknux's zones.json; game pages and covers come from the gn-math `html` and `covers` repos. The real file names are looked up through jsDelivr's file list, because zones.json uses older names (e.g. `0-fa.html`) than the repo (`0-fix2.html`). Two dropdown options: "gn-math (all html games)" and "daknux zones.json". See `aurora-games.js`.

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
