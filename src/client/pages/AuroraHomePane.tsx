import { logoGlyphs, logoViewBox } from '../logoData'
import { route, translate, values } from '../document-helpers.tsx';
import MirrorLinks from '../components/MirrorLinks.tsx';
import ProxySettings from '../components/ProxySettings.tsx';

/* The Aurora home screen, shown inside the browsing page as its "Home" tab:
 * the name, a big clock and date, weather chip, the search bar with string
 * lights, shortcut tiles, a wallpaper (the themed aurora by default), a starfield
 * and snow, the Ctrl K launcher, the quick toggles panel, plus the Connection
 * drawer. Colors come from the Aurora themes (including the Christmas family),
 * so every theme works with every wallpaper.
 *
 * The search form keeps the classes common.js looks for (.pr-go2,
 * .search-engine-list, .au-ac for suggestions). common.js wires the form by its
 * id (au-home-form) and hands what you type to the page, which opens it as a tab
 * (see views/assets/js/aurora-frame.js). The look lives in
 * views/assets/css/aurora.css and the behavior in views/assets/js/aurora.js.
 */
export default function AuroraHomePane() {
	return (
		<>
			<div id="au-home" class="au-on">
				<div id="auh-wall" aria-hidden="true">
					<div class="auh-wl auh-wl-a"></div>
					<div class="auh-wl auh-wl-b"></div>
				</div>
				<div id="auh-shade" aria-hidden="true"></div>
				<canvas id="au-sky" aria-hidden="true"></canvas>
				<div class="au-aurora" aria-hidden="true">
					<i></i>
					<i></i>
					<i></i>
				</div>
				<div id="au-main">
					<div class="au-brand">
						<h1 class="au-name" aria-label="Aurora">
							<span class="au-halo" aria-hidden="true">
								<svg viewBox={logoViewBox}>
									<path d={logoGlyphs.join(' ')} />
								</svg>
							</span>
							<span class="au-fill" aria-hidden="true"></span>
							<svg
								class="au-ink"
								viewBox={logoViewBox}
								aria-hidden="true"
								fill="none"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								{logoGlyphs.map((d, i) => (
									<>
										<path class="au-pen" pathLength="1" d={d} style={`--i:${i}`} />
										<path class="au-nibtip" pathLength="1" d={d} style={`--i:${i}`} />
									</>
								))}
							</svg>
						</h1>
						<span class="au-hat" aria-hidden="true"></span>
					</div>
					<div class="au-weather" id="au-weather"></div>

					<div class="au-searchwrap">
						<div class="au-lights au-ltop"></div>
						<div id="au-home-form" class="pr-form">
							<div class="au-bar">
								<select
									class="search-engine-list"
									aria-label={translate(
										'settings.browsing.searchEngine'
									)}
								>
									{[
									values.labels.DuckDuckGo,
									values.labels.Google,
									values.labels.Bing,
									values.labels.Brave,
									values.labels.Startpage,
									values.labels.Yahoo,
									values.labels.Ecosia,
									values.labels.Qwant,
									values.labels.Yandex,
									values.labels.Mojeek,
									values.labels.Perplexity,
									values.labels.YouTube,
									values.labels.Wikipedia,
								].map((engine) => (
										<option
											value={engine}
											selected={engine === values.defaultSearch}
										>
											{engine}
										</option>
									))}
								</select>
								<div class="au-sbox">
									<input
										type="text"
										spellcheck="false"
										autocomplete="off"
										placeholder={translate(
											'scramjet.searchPlaceholder'
										)}
										id="au-search-input"
									/>
									<ul class="au-ac"></ul>
								</div>
								<button
									type="button"
									class="au-go pr-go2"
									aria-label={translate('scramjet.search')}
								>
									<svg viewBox="0 0 24 24" aria-hidden="true">
										<path d="M5 12h14M13 6l6 6-6 6" />
									</svg>
								</button>
							</div>
						</div>
						<div class="au-lights au-lbot"></div>
					</div>

					<div class="au-tiles" id="au-tiles"></div>
					<div class="au-tip" id="au-tip"></div>
					<div class="auh-clock" aria-label="Current time">
						<div class="auh-time">
							<span class="auh-hm">
								<span id="auh-hh">12</span>
								<span class="auh-co">:</span>
								<span id="auh-mm">00</span>
								<span class="auh-co auh-co2">:</span>
								<span id="auh-ss">00</span>
							</span>
							<span class="auh-ap" id="auh-ap">PM</span>
						</div>
						<div class="auh-dateb">
							<span class="auh-mo" id="auh-mo"></span>
							<span class="auh-dy" id="auh-dy"></span>
							<span class="auh-wd" id="auh-wd"></span>
						</div>
					</div>
				</div>
				<nav class="au-foot" aria-label="Aurora links" hidden>
					<a href={route('/apps')} target="_blank" rel="noopener">{translate('header.apps.label')}</a>
					<a href={route('/overview')} target="_blank" rel="noopener">
						{translate('header.overview.label')}
					</a>
					<a href={route('/questions')} target="_blank" rel="noopener">{translate('header.faq.label')}</a>
					<a href={route('/documentation')} target="_blank" rel="noopener">
						{translate('header.docs.label')}
					</a>
					<a href={route('/credits')} target="_blank" rel="noopener">{translate('header.credits.label')}</a>
					<button type="button" id="au-mirror-btn">
						{translate('mirrors.toggle')}
					</button>
					<button type="button" id="au-conn-btn">
						Connection
					</button>
					<button type="button" id="au-settings-btn">
						Settings
					</button>
					<button type="button" id="auh-launch-btn">
						Launcher
					</button>
					<button type="button" id="auh-quick-btn">
						Quick toggles
					</button>
					<span class="au-foot-break" aria-hidden="true"></span>
					<button type="button" id="au-manga-btn" class="au-foot-manga">
						Aurora Manga
					</button>
				</nav>
				<button type="button" id="auh-hint" class="auh-hint">
					<span class="auh-hint-d">
						press <kbd class="auh-kk">Ctrl</kbd> <kbd>K</kbd> to open the launcher
					</span>
					<span class="auh-hint-m">
						tap here or the star to open the launcher
					</span>
				</button>

				<aside
					id="auh-quick"
					class="auh-pop auh-quick"
					aria-label="Quick toggles"
				>
					<div class="auh-qh">
						<span>Quick toggles</span>
						<small id="auh-qsum"></small>
					</div>
					<div id="auh-qlist"></div>
					<div class="auh-qbtns">
						<button type="button" class="auh-btn" id="auh-qconn">
							Connection
						</button>
						<button type="button" class="auh-btn" id="auh-qset">
							Settings
						</button>
					</div>
				</aside>
				<input type="file" id="auh-upfile" accept="image/*,video/*,.gif,.webp,.avif,.apng,.png,.jpg,.jpeg,.bmp,.svg,.mp4,.m4v,.webm,.mov,.ogv" hidden />
				<div class="auh-toast" id="auh-toast" role="status" aria-live="polite"></div>
			</div>

			<div
				id="auh-launcher"
				class="auh-pop auh-launcher"
				role="dialog"
				aria-label="Launcher"
			>
				<div class="auh-lrows" id="auh-lrows" role="listbox"></div>
				<label class="auh-lsearch">
					<svg class="auh-ic" viewBox="0 0 24 24" aria-hidden="true">
						<circle cx="11" cy="11" r="6.5" />
						<path d="M16 16l4.5 4.5" />
					</svg>
					<input
						id="auh-linput"
						type="text"
						autocomplete="off"
						spellcheck="false"
						placeholder={'Search, open a shortcut, or type ">" for commands'}
						aria-label="Launcher input"
					/>
					<button
						type="button"
						class="auh-lx"
						id="auh-lclear"
						aria-label="Clear"
						hidden
					>
						&times;
					</button>
				</label>
			</div>

			<div id="au-scrim"></div>
			<aside id="au-drawer" aria-label="Connection settings">
				<button
					type="button"
					class="au-close"
					id="au-close"
					aria-label="Close"
				>
					&times;
				</button>
				<h2>Connection</h2>
				<ProxySettings />
			</aside>
			<div class="au-mirror">
				<MirrorLinks />
			</div>
		</>
	);
}
