import {
	Inline,
	Keywords,
	route,
	translate,
	values,
} from '../document-helpers.tsx';
import {
	PageDescription,
	PageScripts,
	RegisterServiceWorkerScript,
	ScramjetScripts,
	TooltipScripts,
} from '../components/HeadScripts.tsx';
import HeadContent from '../components/HeadContent.tsx';
import ProxyPreloads from '../components/ProxyPreloads.tsx';
import AntiExfil from '../components/AntiExfil.tsx';
import MirrorLinks from '../components/MirrorLinks.tsx';
import ProxySettings from '../components/ProxySettings.tsx';
import Settings from '../components/Settings.tsx';

/* Aurora home screen: a tab sidebar, the Aurora name, clock, weather chip,
 * a search bar with string lights, shortcut tiles, a starfield and snow.
 *
 * The search form keeps the ids and classes that common.js, csel.js and link.js
 * look for (#pr-sj, #search-input, #autocomplete, .pr-go2, .search-engine-list,
 * #settings-panel, #csel), so it launches sites exactly like the Browse page.
 * The look lives in views/assets/css/aurora.css and the behavior in
 * views/assets/js/aurora.js.
 */
function Icon(props: { d: string; extra?: string }) {
	return (
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d={props.d} />
			{props.extra && <path d={props.extra} />}
		</svg>
	);
}

function SideLink(props: {
	href: string;
	label: string;
	d: string;
	extra?: string;
}) {
	return (
		<a class="au-item" href={props.href}>
			<Icon d={props.d} extra={props.extra} />
			<span class="au-lbl">{props.label}</span>
		</a>
	);
}

export default function AuroraHome() {
	return (
		<>
			<Keywords />
			<AntiExfil />
			<div id="au-root">
				<canvas id="au-sky" aria-hidden="true"></canvas>
				<div class="au-aurora" aria-hidden="true">
					<i></i>
					<i></i>
					<i></i>
				</div>
				<div class="au-shell">
					<aside id="au-side" aria-label="Aurora">
						<div class="au-top">
							<button
								type="button"
								class="au-ico"
								id="au-toggle"
								aria-label="Toggle sidebar"
							>
								<Icon d="M4 6h16M4 12h16M4 18h16" />
							</button>
							<button
								type="button"
								class="au-ico"
								id="au-reload"
								aria-label="Reload"
							>
								<Icon d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
							</button>
						</div>
						<button
							type="button"
							class="au-newtab"
							id="au-new"
							title="Focus the search bar"
						>
							<Icon d="M12 5v14M5 12h14" />
							<span class="au-lbl">New Tab</span>
						</button>
						<div class="au-tab">
							<Icon d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />
							<span class="au-lbl">Home</span>
						</div>
						<div class="au-grow"></div>
						<nav class="au-links">
							<SideLink
								href={route('/browsing')}
								label={translate('header.browse.label')}
								d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"
							/>
							<SideLink
								href={route('/apps')}
								label={translate('header.apps.label')}
								d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"
							/>
							<SideLink
								href={route('/overview')}
								label={translate('header.overview.label')}
								d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8v.1"
							/>
							<SideLink
								href={route('/questions')}
								label={translate('header.faq.label')}
								d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5M12 16.5v.1"
							/>
							<SideLink
								href={route('/documentation')}
								label={translate('header.docs.label')}
								d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"
							/>
							<SideLink
								href={route('/credits')}
								label={translate('header.credits.label')}
								d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.3 6.8 19.1l1-5.8L3.5 9.2l5.9-.8z"
							/>
							<button type="button" class="au-item" id="au-mirror-btn">
								<Icon d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-2" />
								<span class="au-lbl">{translate('mirrors.toggle')}</span>
							</button>
							<button type="button" class="au-item" id="au-conn-btn">
								<Icon d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.1" />
								<span class="au-lbl">Connection</span>
							</button>
							<button type="button" class="au-item" id="au-settings-btn">
								<Icon d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
								<span class="au-lbl">Settings</span>
							</button>
						</nav>
					</aside>

					<main id="au-main">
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
							<div id="pr-sj" class="pr-form">
								<div class="au-bar">
									<select
										id="search-engine"
										name="search-engine"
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
												selected={
													engine ===
													values.defaultSearch
												}
											>
												{engine}
											</option>
										))}
									</select>
									<div class="search-box">
										<input
											type="text"
											spellcheck="false"
											autocomplete="off"
											placeholder={translate(
												'scramjet.searchPlaceholder'
											)}
											id="search-input"
										/>
										<ul id="autocomplete"></ul>
									</div>
									<button
										type="button"
										class="au-go pr-go2 link-button"
										id="search-btn"
										aria-label={translate(
											'scramjet.search'
										)}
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
					</main>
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

				{/* InvisiProxy's own settings modal. csel.js needs #csel inside
				    a .dropdown-settings next to a button.link-button, and the
				    modal opens while that button has focus. The sidebar's
				    Settings button focuses it (see aurora.js). */}
				<div id="au-cfg" class="dropdown-parent au-smenu">
					<button
						type="button"
						class="link-button settings-toggle au-sr"
						aria-label={translate('header.settingsMenu')}
					></button>
					<section
						class="dropdown-settings"
						tabindex="0"
						aria-label={translate('header.settingsMenu')}
					>
						<div id="csel">
							<Settings />
						</div>
					</section>
				</div>
				<MirrorLinks />
			</div>
			<Keywords />
		</>
	);
}

export function Head() {
	return (
		<>
			<title>Aurora</title>
			<PageDescription />
			<ProxyPreloads />
			<HeadContent />
			<Inline>
				<link
					rel="stylesheet"
					href={route('assets/css/aurora.css', 'inline')}
				/>
			</Inline>
			<ScramjetScripts />
			<RegisterServiceWorkerScript />
			<TooltipScripts />
			<PageScripts />
			<Inline>
				<script
					src={route('assets/js/aurora.js', 'inline')}
					defer={true}
					innerHTML=""
				/>
			</Inline>
		</>
	);
}
