import { route, translate, values } from '../document-helpers.tsx';
import { settingKey } from '../../obfuscation/settings.ts';
import AuIcon from './AuIcon.tsx';
import FingerprintSettings from './FingerprintSettings.tsx';
import {
	SettingToggle,
	TransportSelect,
	VersionSelect,
} from './SettingsControls.tsx';

/* Sidebar sections of the Settings window (pane ids match data-pane below). */
const sections = [
	['appearance', 'Appearance', 'palette'],
	['search', 'Search', 'search'],
	['language', 'Language', 'globe'],
	['proxy', 'Proxy', 'network'],
	['cloaking', 'Cloaking', 'eyeoff'],
	['privacy', 'Privacy', 'shield'],
	['data', 'Data', 'database'],
	['about', 'About', 'info'],
] as const;

/* Accent colors: [name, color]. They recolor buttons and highlights. */
const accents = [
	['Cloud', '#e5e7eb'],
	['Strawberry', '#fb7185'],
	['Tangerine', '#fdba74'],
	['Banana', '#fde047'],
	['Lime', '#bef264'],
	['Mint', '#6ee7b7'],
	['Blueberry', '#93c5fd'],
	['Grape', '#c4b5fd'],
	['Plum', '#e9a8ff'],
	['Bubblegum', '#f9a8d4'],
	['Raspberry', '#f43f5e'],
	['Slate', '#cbd5e1'],
] as const;

/* Themes: [id, name, swatch]. Palettes live in views/assets/css/aurora-theme.css. */
const themes = [
	['aurora', 'Aurora', '#4ade80'],
	['midnight', 'Midnight', '#60a5fa'],
	['darker', 'Darker', '#f472b6'],
	['forest', 'Forest', '#a3e635'],
	['sunset', 'Sunset', '#fb923c'],
	['nord', 'Nord', '#88c0d0'],
	['mono', 'Mono', '#e5e5e5'],
	['light', 'Light', '#0d9488'],
	['christmas', 'Christmas', '#e11d48'],
	['candycane', 'Candy Cane', '#fb3f62'],
	['winter', 'Winter', '#bae6fd'],
	['mistletoe', 'Mistletoe', '#facc15'],
] as const;

/* Icon tint modes: [id, name, hint]. id '' means off. Logic in views/assets/js/aurora-theme.js. */
const tintModes = [
	['', 'Off', 'Original icons'],
	['duo', 'Duotone', 'Keeps detail, accent colors'],
	['flat', 'Flat', 'One-color silhouette'],
] as const;

export default function Settings() {
	return (
		<div class="settings-content au-set" data-au-win="1">
			<aside class="au-set-side">
				<p class="au-set-title">{translate('settings.title')}</p>
				<input
					type="text"
					class="au-set-search"
					data-au-search="1"
					placeholder="Search settings"
					aria-label="Search settings"
					spellcheck="false"
					autocomplete="off"
				/>
				<nav
					class="au-set-nav"
					role="tablist"
					aria-label="Settings sections"
					data-au-nav="1"
				>
					{sections.map(([id, label, icon]) => (
						<button type="button" role="tab" data-pane={id}>
							<AuIcon name={icon} />
							{label}
						</button>
					))}
				</nav>
			</aside>

			<div class="au-set-main" data-au-main="1">
				<button
					type="button"
					class="close-settings-btn"
					aria-label={translate('settings.close')}
				>
					×
				</button>
				<p class="au-set-empty">No settings match your search.</p>

				{/* ---------------- Appearance ---------------- */}
				<section class="au-pane" data-pane="appearance">
					<h2 class="au-pane-title">Appearance</h2>
					<section
						class="settings-card"
						data-search="accent color buttons highlights"
					>
						<div>
							<h3 class="au-sub-h">Accent</h3>
							<p class="au-sub-p">
								The color of buttons and highlights on the{' '}
								<b id="au-accent-cur" data-au-cur="1">Aurora</b> theme. Picking a
								theme clears it and shows that theme's own colors.
							</p>
						</div>
						<div class="au-accents">
							{accents.map(([name, color]) => (
								<button
									type="button"
									class="au-accent"
									data-accent={color}
									style={`--chip:${color}`}
								>
									{name}
								</button>
							))}
						</div>
						<div>
							<button
								type="button"
								class="au-reset"
								id="au-accent-reset"
								data-au-reset="1"
								hidden
							>
								Reset accent
							</button>
						</div>
					</section>
					<section
						class="settings-card"
						data-search="theme christmas winter candy cane mistletoe dark light nord midnight"
					>
						<div>
							<h3 class="au-sub-h">Theme</h3>
							<p class="au-sub-p">
								Changes the whole look: home, tab panel, bar and
								settings.
							</p>
						</div>
						<div class="au-themes">
							{themes.map(([id, name, swatch]) => (
								<button
									type="button"
									class="au-theme"
									data-theme={id}
									style={`--sw:${swatch}`}
								>
									<span class="au-sw"></span>
									{name}
								</button>
							))}
						</div>
					</section>
					<section
						class="settings-card"
						data-search="icon tint favicon color accent duotone flat themed icons"
					>
						<div>
							<h3 class="au-sub-h">Icon tint</h3>
							<p class="au-sub-p">
								Recolors site icons in the tab panel, home shortcuts
								and audio chip to match your theme and accent. It
								updates the moment you change either.
							</p>
						</div>
						<div class="au-tints">
							{tintModes.map(([id, name, hint]) => (
								<button type="button" class="au-tintopt" data-tint={id}>
									<span class="au-tp" aria-hidden="true">
										<svg viewBox="0 0 24 24">
											<rect width="24" height="24" rx="6" fill="#1d4ed8" />
											<circle cx="9" cy="9" r="5" fill="#f43f5e" />
											<path d="M10 20 17 7l5 13z" fill="#facc15" />
										</svg>
										<svg viewBox="0 0 24 24">
											<circle cx="12" cy="12" r="10" fill="#22c55e" />
											<path d="M7 12l3.5 3.5L17 8" stroke="#fff" stroke-width="3" fill="none" />
										</svg>
									</span>
									{name}
									<small>{hint}</small>
								</button>
							))}
						</div>
					</section>
				</section>

				{/* ---------------- Search ---------------- */}
				<section class="au-pane" data-pane="search">
					<h2 class="au-pane-title">Search</h2>
					<section class="settings-card" data-search="search engine">
						<div class="setting-field">
							<label for="settings-search-engine">
								{translate('settings.browsing.searchEngine')}
							</label>
							<select
								id="settings-search-engine"
								name="search-engine"
								class="search-engine-list"
								aria-label={translate(
									'settings.browsing.searchEngine'
								)}
							>
								{[
									values.labels.Startpage,
									values.labels.DuckDuckGo,
									values.labels.Bing,
									values.labels.Brave,
								].map((engine) => (
									<option
										value={engine}
										selected={engine === values.defaultSearch}
									>
										{engine}
									</option>
								))}
							</select>
						</div>
					</section>
					<section class="settings-card" data-search="autocomplete suggestions">
						<SettingToggle
							label={translate('settings.browsing.autocomplete')}
							description={translate(
								'settings.browsing.autocompleteDescription'
							)}
							class="useac"
							checked
						/>
					</section>
				</section>

				{/* ---------------- Language ---------------- */}
				<section class="au-pane" data-pane="language">
					<h2 class="au-pane-title">Language</h2>
					<section class="settings-card" data-search="language">
						<h3 class="cseltitle">
							{translate('settings.language.title')}
						</h3>
						<p class="setting-description">
							{translate('settings.language.description')}
						</p>
						<div class="setting-field">
							<select
								id="settings-language"
								class="language-list"
								aria-label={translate('settings.language.title')}
							>
								<option value="auto" selected>
									{translate('settings.language.automatic')}
								</option>
								{values.locales.map(({ code, name }) => (
									<option value={code}>{name}</option>
								))}
							</select>
						</div>
					</section>
				</section>

				{/* ---------------- Proxy ---------------- */}
				<section class="au-pane" data-pane="proxy">
					<h2 class="au-pane-title">Proxy</h2>
					<section
						class="settings-card"
						data-search="transport libcurl epoxy proxy version scramjet region server"
					>
						<TransportSelect
							id="settings-transport"
							containerId="transport-setting"
						/>
						<VersionSelect
							id="settings-version"
							containerId="version-setting"
						/>
						<div class="setting-field">
							<label for="settings-region">
								{translate('settings.advanced.region')}
							</label>
							<select id="settings-region" class="region-list">
								<option value="off">
									{translate('settings.advanced.regions.default')}
								</option>
								{/* Option values are the per-build region
								    tokens; the client appends the chosen
								    token to the Wisp URL. */}
								<option value={settingKey('eu')}>
									{translate('settings.advanced.regions.sweden')}
								</option>
								<option value={settingKey('jp')}>
									{translate('settings.advanced.regions.japan')}
								</option>
								{values.patreon && (
									<option value={settingKey('patreon')}>
										Patreon
									</option>
								)}
							</select>
						</div>
					</section>
					<section
						class="settings-card"
						data-search="tor site fixes fingerprint server restart"
					>
						<SettingToggle
							label={translate('settings.advanced.tor')}
							description={translate(
								'settings.advanced.torDescription'
							)}
							class="useonion"
						/>
						<SettingToggle
							label={translate('proxySettings.experimentalSiteFixes')}
							description={translate(
								'proxySettings.experimentalSiteFixesDescription'
							)}
							class="experimental-site-fixes"
						/>
						<SettingToggle
							label={translate('proxySettings.randomizeFingerprint')}
							description={translate(
								'proxySettings.randomizeFingerprintDescription'
							)}
							class="randomize-fingerprint"
						/>
						<SettingToggle
							label={translate('settings.browsing.serverRestart')}
							description={translate(
								'settings.browsing.serverRestartDescription'
							)}
							class="server-restart"
							checked
						/>
					</section>
					<div data-search="fingerprint user agent browser identity">
						<FingerprintSettings />
					</div>
				</section>

				{/* ---------------- Cloaking ---------------- */}
				<section class="au-pane" data-pane="cloaking">
					<h2 class="au-pane-title">Cloaking</h2>
					<section
						class="settings-card"
						data-search="tab cloak title icon favicon preset"
					>
						<h3 class="cseltitle">{translate('settings.tab.title')}</h3>
						<p class="setting-description">
							{translate('settings.tab.description')}
						</p>
						<div class="setting-field">
							<label for="icon-list">
								{translate('settings.tab.iconPreset')}
							</label>
							<select id="icon-list">
								<option value="" selected>
									{translate('settings.tab.selectPreset')}
								</option>
								<option value={values.labels.Google}>
									{values.labels.Google}
								</option>
								<option value={values.labels.Bing}>
									{values.labels.Bing}
								</option>
								<option
									value={`${values.labels.Google} Drive`}
								>{`${values.labels.Google} Drive`}</option>
								<option value="Gmail">Gmail</option>
							</select>
						</div>
						<label class="setting-label" for="settings-tab-title">
							{translate('settings.tab.tabTitle')}
						</label>
						<form id="titleform" class="cloakform">
							<input
								id="settings-tab-title"
								type="text"
								placeholder={translate(
									'settings.tab.tabTitlePlaceholder'
								)}
								spellcheck="false"
							/>
							<input
								type="submit"
								value={translate('settings.tab.apply')}
							/>
						</form>
						<label class="setting-label" for="settings-tab-icon">
							{translate('settings.tab.iconUrl')}
						</label>
						<form id="iconform" class="cloakform">
							<input
								id="settings-tab-icon"
								type="text"
								placeholder="https://example.com/favicon.ico"
								spellcheck="false"
							/>
							<input
								type="submit"
								value={translate('settings.tab.apply')}
							/>
						</form>
						<a class="settings-help-link" href={route('/questions')}>
							{translate('settings.tab.findIcon')}
						</a>
					</section>
					<section class="settings-card" data-search="window cloak about:blank blob">
						<div class="setting-field">
							<label for="settings-window">
								{translate('settings.advanced.window')}
							</label>
							<select id="settings-window" class="cloak-type-list">
								<option value={values.cloakTypes.none} selected>
									{translate('settings.advanced.windowDefault')}
								</option>
								<option value={values.cloakTypes.blank}>
									about:blank
								</option>
								<option value={values.cloakTypes.blob}>blob</option>
							</select>
						</div>
					</section>
				</section>

				{/* ---------------- Privacy ---------------- */}
				<section class="au-pane" data-pane="privacy">
					<h2 class="au-pane-title">Privacy</h2>
					<section
						class="settings-card"
						data-search="privacy ads popups history leaks webrtc search navigation"
					>
						<SettingToggle
							label={translate('settings.privacy.hideAds')}
							description={translate(
								'settings.privacy.hideAdsDescription'
							)}
							class="hideads"
							checked
						/>
						{!values.patreon && (
							<SettingToggle
								label={translate('settings.privacy.blockPopups')}
								description={translate(
									'settings.privacy.blockPopupsDescription'
								)}
								class="block-popups"
							/>
						)}
						<SettingToggle
							label={translate('settings.privacy.hideHistory')}
							description={translate(
								'settings.privacy.hideHistoryDescription'
							)}
							class="history-toggle"
						/>
						<SettingToggle
							label={translate('settings.privacy.preventLeaks')}
							description={translate(
								'settings.privacy.preventLeaksDescription'
							)}
							class="sandbox"
						/>
						<SettingToggle
							label={translate('settings.privacy.blockWebrtc')}
							description={translate(
								'settings.privacy.blockWebrtcDescription'
							)}
							class="block-webrtc"
						/>
						<SettingToggle
							label={translate('proxySettings.searchNavFix')}
							description={translate(
								'proxySettings.searchNavFixDescription'
							)}
							class="search-nav-fix"
						/>
					</section>
				</section>

				{/* ---------------- Data ---------------- */}
				<section class="au-pane" data-pane="data">
					<h2 class="au-pane-title">Data</h2>
					<section class="settings-card" data-search="clear site data cookies storage">
						<label class="setting-row">
							<span class="setting-copy">
								<span class="setting-label">
									{translate('settings.privacy.clearData')}
								</span>
								<span class="setting-description">
									{translate('settings.privacy.clearDataDescription')}
								</span>
							</span>
							<input
								type="button"
								id="clear-site-data"
								class="clear-data-button"
								value={translate('settings.privacy.clearDataButton')}
								data-confirm={translate(
									'settings.privacy.clearDataConfirm'
								)}
							/>
						</label>
					</section>
				</section>

				{/* ---------------- About ---------------- */}
				<section class="au-pane" data-pane="about">
					<h2 class="au-pane-title">About</h2>
					<section class="settings-card" data-search="about credits faq docs documentation overview">
						<div class="au-about-links">
							<a href={route('/credits')}>
								{translate('header.credits.label')}
							</a>
							<a href={route('/questions')}>
								{translate('header.faq.label')}
							</a>
							<a href={route('/documentation')}>
								{translate('header.docs.label')}
							</a>
							<a href={route('/overview')}>
								{translate('header.overview.label')}
							</a>
						</div>
					</section>
				</section>
			</div>
		</div>
	);
}
