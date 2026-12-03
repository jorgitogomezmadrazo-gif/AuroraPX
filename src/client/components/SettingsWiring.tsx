/* Makes the Settings window work: sidebar sections, search, accent colors, themes and icon tint.
 *
 * Why this is its own inline script and not part of views/assets/js/aurora-theme.js:
 * the production build renames CSS classes and element ids and rewrites scripts, and the old wiring
 * found its buttons by class name at page load. When any of that did not line up, the buttons
 * looked fine and highlighted on hover but did nothing.
 *
 * This script cannot be broken that way:
 *  - it is rendered straight into the page, right after the Settings window, so it is never renamed
 *    or moved by the build and runs before anything else can interfere;
 *  - it listens once on the document and finds buttons by their data-* attributes (data-theme,
 *    data-accent, data-tint, data-pane), which the build never renames; no class or id names;
 *  - it shows the selected state with data-on / data-wired attributes (rules in aurora-theme.css),
 *    not with class names.
 * The settings themselves still live in localStorage under au-theme, au-accent and au-tint.
 * If aurora-theme.js has loaded, its window.auTheme paints the page; otherwise this script paints it.
 */
const script = `(function () {
	var d = document, root = d.documentElement;
	var win = d.querySelector('[data-au-win]');
	if (!win || win.getAttribute('data-wired') === '1') return;
	win.setAttribute('data-wired', '1');

	var THEMES = ['aurora', 'midnight', 'darker', 'forest', 'sunset', 'nord', 'mono', 'light', 'christmas', 'candycane', 'winter', 'mistletoe'];
	var MODES = ['duo', 'flat'];
	var ls = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
	var put = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
	var all = function (sel, from) { return Array.prototype.slice.call((from || d).querySelectorAll(sel)); };
	var on = function (el, flag) { if (flag) el.setAttribute('data-on', '1'); else el.removeAttribute('data-on'); };
	var log = function (e) { if (window.console) console.error('[aurora] settings:', e); };

	/* ---------- current choices (localStorage is the source of truth) ---------- */
	var theme = function () { var t = ls('au-theme'); return THEMES.indexOf(t) < 0 ? 'aurora' : t; };
	var accent = function () { var a = ls('au-accent'); return /^#[0-9a-f]{6}$/i.test(a || '') ? a : null; };
	var tint = function () { var t = ls('au-tint'); return MODES.indexOf(t) < 0 ? null : t; };

	/* ---------- painting the page (used only when aurora-theme.js did not load) ---------- */
	var ink = function (hex) {
		var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
		return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.58 ? '#101418' : '#ffffff';
	};
	var NS = 'http://www.w3.org/2000/svg';
	var filters = function () {
		if (!d.body) return;
		var v = (getComputedStyle(root).getPropertyValue('--au-accent') || '').trim();
		if (!/^#[0-9a-f]{6}$/i.test(v)) v = '#4ade80';
		var n = parseInt(v.slice(1), 16), a = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
		var f = function (x) { return +x.toFixed(4); };
		var shade = a.map(function (c) { return c * 0.2; });
		var light = a.map(function (c) { return c + (1 - c) * 0.3; });
		var duo = [0, 1, 2].map(function (i) {
			var k = light[i] - shade[i];
			return [f(k * 0.2126), f(k * 0.7152), f(k * 0.0722), 0, f(shade[i])].join(' ');
		}).concat('0 0 0 1 0').join('  ');
		var flat = [0, 1, 2].map(function (i) { return '0 0 0 0 ' + f(a[i]); }).concat('0 0 0 1 0').join('  ');
		var svg = d.getElementById('au-tint-svg');
		if (!svg) {
			svg = d.createElementNS(NS, 'svg');
			svg.id = 'au-tint-svg';
			svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
			svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
			[['au-tint-duo', 'duo'], ['au-tint-flat', 'flat']].forEach(function (x) {
				var fl = d.createElementNS(NS, 'filter');
				fl.id = x[0]; fl.setAttribute('color-interpolation-filters', 'sRGB');
				var m = d.createElementNS(NS, 'feColorMatrix');
				m.setAttribute('type', 'matrix'); m.setAttribute('data-mode', x[1]);
				fl.appendChild(m); svg.appendChild(fl);
			});
			d.body.appendChild(svg);
		}
		svg.querySelector('[data-mode="duo"]').setAttribute('values', duo);
		svg.querySelector('[data-mode="flat"]').setAttribute('values', flat);
	};
	var paint = function () {
		var t = theme(), a = accent(), m = tint();
		root.setAttribute('data-au-theme', t);
		root.classList.toggle('light', t === 'light');
		if (a) {
			root.setAttribute('data-au-accent', a);
			root.style.setProperty('--au-accent', a);
			root.style.setProperty('--au-accent-ink', ink(a));
		} else {
			root.removeAttribute('data-au-accent');
			root.style.removeProperty('--au-accent');
			root.style.removeProperty('--au-accent-ink');
		}
		if (m) root.setAttribute('data-au-tint', m); else root.removeAttribute('data-au-tint');
		filters();
	};

	/* ---------- the window: mark the selected buttons ---------- */
	var names = {};
	all('button[data-theme]', win).forEach(function (b) { names[b.getAttribute('data-theme')] = (b.textContent || '').trim(); });
	var sync = function () {
		var t = theme(), a = accent(), m = tint();
		all('button[data-theme]', win).forEach(function (b) { on(b, b.getAttribute('data-theme') === t); });
		all('button[data-accent]', win).forEach(function (b) { on(b, !!a && b.getAttribute('data-accent').toLowerCase() === a.toLowerCase()); });
		all('button[data-tint]', win).forEach(function (b) { on(b, (b.getAttribute('data-tint') || '') === (m || '')); });
		all('[data-au-cur]', win).forEach(function (el) { el.textContent = names[t] || t; });
		all('[data-au-reset]', win).forEach(function (el) { el.hidden = !a; });
	};
	var apply = function () {
		/* aurora-theme.js knows the exact class names of the older stylesheets, so let it paint when it can */
		try { if (window.auTheme && window.auTheme.repaint) window.auTheme.repaint(); else paint(); } catch (e) { log(e); try { paint(); } catch (e2) {} }
		sync();
	};

	var setTheme = function (id) {
		if (THEMES.indexOf(id) < 0) return;
		put('au-theme', id === 'aurora' ? null : id);
		put('au-accent', null);   /* picking a theme shows its own exact colors */
		apply();
	};
	var setAccent = function (hex) {
		if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
		put('au-accent', hex); apply();
	};
	var setTint = function (mode) {
		put('au-tint', MODES.indexOf(mode) < 0 ? null : mode); apply();
	};

	/* ---------- sidebar sections ---------- */
	var navButtons = function () { return all('[data-au-nav] button[data-pane]', win); };
	var panes = function () { return all('section[data-pane]', win); };
	var main = win.querySelector('[data-au-main]') || (win.querySelector('section[data-pane]') || {}).parentNode;
	var current = null;
	var showPane = function (id) {
		current = id;
		navButtons().forEach(function (n) { var a = n.getAttribute('data-pane') === id; on(n, a); n.setAttribute('aria-selected', a ? 'true' : 'false'); });
		panes().forEach(function (p) { on(p, p.getAttribute('data-pane') === id); });
		if (main) main.scrollTop = 0;
		try { sessionStorage.setItem('au-set-pane', id); } catch (e) {}
	};

	/* ---------- search ---------- */
	var squash = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' '); };
	var search = function (text) {
		var q = squash(text).trim();
		win.setAttribute('data-searching', q ? '1' : '0');
		var any = false;
		panes().forEach(function (p) {
			var hits = 0;
			all('[data-search]', p).forEach(function (c) {
				var hay = squash(' ' + c.getAttribute('data-search') + ' ' + c.textContent);
				var ok = !q || hay.indexOf(' ' + q) >= 0;
				if (ok) { c.removeAttribute('data-hide'); hits++; } else c.setAttribute('data-hide', '1');
			});
			if (q && !hits) p.setAttribute('data-empty', '1'); else p.removeAttribute('data-empty');
			if (hits) any = true;
		});
		win.setAttribute('data-none', q && !any ? '1' : '0');
		if (!q && current) showPane(current);
	};

	/* ---------- one listener for everything, found by data-* attributes ---------- */
	d.addEventListener('click', function (e) {
		try {
			var t = e.target;
			if (!t || !t.closest) return;
			var b = t.closest('button');
			if (!b || !win.contains(b)) return;
			/* the page keeps this window open while something inside it has focus */
			if (b.focus) b.focus();
			if (b.hasAttribute('data-theme')) setTheme(b.getAttribute('data-theme'));
			else if (b.hasAttribute('data-accent')) setAccent(b.getAttribute('data-accent'));
			else if (b.hasAttribute('data-tint')) setTint(b.getAttribute('data-tint'));
			else if (b.hasAttribute('data-au-reset')) { put('au-accent', null); apply(); }
			else if (b.hasAttribute('data-pane') && b.closest('[data-au-nav]')) showPane(b.getAttribute('data-pane'));
			/* a button that hides itself (Reset accent) would drop focus and the page would close the window */
			var a = d.activeElement;
			if (!a || a === d.body || !win.contains(a)) {
				var keep = win.closest('[tabindex]');
				if (keep && keep.focus) keep.focus();
			}
		} catch (err) { log(err); }
	}, true);
	d.addEventListener('input', function (e) {
		try {
			var t = e.target;
			if (t && t.hasAttribute && t.hasAttribute('data-au-search') && win.contains(t)) search(t.value);
		} catch (err) { log(err); }
	}, true);

	/* ---------- first paint of the window ---------- */
	var first = navButtons()[0];
	var saved = null;
	try { saved = sessionStorage.getItem('au-set-pane'); } catch (e) {}
	var ids = navButtons().map(function (n) { return n.getAttribute('data-pane'); });
	showPane(ids.indexOf(saved) >= 0 ? saved : (first ? first.getAttribute('data-pane') : 'appearance'));
	apply();
	if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { try { filters(); sync(); } catch (e) { log(e); } });
})();`;

export default function SettingsWiring() {
	return <script innerHTML={script} />;
}
