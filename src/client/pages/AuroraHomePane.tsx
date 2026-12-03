import { route, translate, values } from '../document-helpers.tsx';
import MirrorLinks from '../components/MirrorLinks.tsx';
import ProxySettings from '../components/ProxySettings.tsx';

/* The Aurora home screen, shown inside the browsing page as its "Home" tab:
 * the name, clock, weather chip, the search bar with string lights, shortcut
 * tiles, a starfield and snow, plus the Connection drawer.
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
				<canvas id="au-sky" aria-hidden="true"></canvas>
				<div class="au-aurora" aria-hidden="true">
					<i></i>
					<i></i>
					<i></i>
				</div>
				<div id="au-main">
					<div class="au-brand">
						<svg class="au-hat" viewBox="0 0 64 64" aria-hidden="true">
							<path
								d="M8 46c4-18 16-34 34-36 4-.4 7 2 7 6 0 3-1 5-3 7 4 5 7 12 8 20z"
								fill="#d6283b"
							/>
							<path
								d="M6 44c10-3 36-3 50 2l1 8c-17-5-35-5-52-1z"
								fill="#fff"
							/>
							<circle cx="49" cy="14" r="6" fill="#fff" />
						</svg>
						<h1 class="au-name">Aurora</h1>
					</div>
					<div class="au-sub" id="au-clock"></div>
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
										values.labels.Startpage,
										values.labels.Brave,
										values.labels.Google,
										values.labels.Bing,
										values.labels.DuckDuckGo,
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
				</div>
				<nav class="au-foot" aria-label="Aurora links">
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
				</nav>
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
