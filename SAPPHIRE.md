# Sapphire (Chrome extensions)

Sapphire (https://github.com/x8rr/sapphire) is connected.

- `views/assets/js/sapphire-lib.mjs`: Sapphire + jszip bundled into one file (built with esbuild from the Sapphire source; it uses Aurora's own `$scramjetController.ManagedPlugin`). It is loaded on demand by `aurora-extensions.js`.
- `aurora-extensions.js`: starts Sapphire after Scramjet is ready, gives it access to the tabs (`window.$auTabs`, defined in `frame.js`), and powers the extensions page, toolbar icons (arrow after 4) and popups.
- `register-sw.js`: every tab frame gets Sapphire's plugin (`createFrame(element, onUrl, tabId)`).
- `frame.js`: tabs have ids, tab events are sent to the engine, and extension pages show as `chrome-extension://...` in the address bar.

Install extensions with **Load .crx / .zip** on `aurora://extensions`. The Featured "Add" buttons are disabled: installing straight from the Chrome Web Store is not built.

To update Sapphire later: rebuild the bundle from a newer Sapphire source with esbuild and replace `sapphire-lib.mjs`.
- Fixed: the engine now receives Scramjet's ManagedPlugin class directly (it is not on window).
