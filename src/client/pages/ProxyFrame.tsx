import type { JSX, ParentProps } from 'solid-js';
import { Inline, Keywords, route, translate } from '../document-helpers.tsx';
import {
	ScramjetScripts,
	PageScripts,
	PageDescription,
} from '../components/HeadScripts.tsx';
import HeadContent from '../components/HeadContent.tsx';
import ProxyPreloads from '../components/ProxyPreloads.tsx';
import AntiExfil from '../components/AntiExfil.tsx';
import Settings from '../components/Settings.tsx';
import SettingsWiring from '../components/SettingsWiring.tsx';
import AuIcon from '../components/AuIcon.tsx';
import { LoaderPlacements } from '../components/Placements.tsx';
import AuroraHomePane from './AuroraHomePane.tsx';
import AuroraGamesPane from './AuroraGamesPane.tsx';
import AuroraExtensionsPane from './AuroraExtensionsPane.tsx';
import { CatButton, CatLoader } from '../components/Cat.tsx';

function FrameMenu(
	props: ParentProps<{
		buttonId: string;
		menuId: string;
		title: string;
		button: JSX.Element;
	}>
) {
	return (
		<div class="dropdown-parent" title={props.title}>
			<button
				type="button"
				class="link-button"
				id={props.buttonId}
				aria-label={props.title}
			>
				{props.button}
			</button>
			<section
				class="dropdown-settings"
				id={props.menuId}
				tabindex="0"
				aria-label={props.title}
			>
				<div class="settings-content frame-menu">
					<div class="settings-header">
						<p class="cseltitle-main">{props.title}</p>
						<button
							type="button"
							class="close-settings-btn"
							aria-label={translate('frame.closeMenu')}
						>
							×
						</button>
					</div>
					{props.children}
				</div>
			</section>
		</div>
	);
}

export default function ProxyFrame() {
	return (
		<>
			<Keywords />
			<AntiExfil />
			<div class="loader loader-active">
				<CatLoader />
				<p
					class="loader-text"
					data-restarting={translate('frame.restarting')}
				>
					{translate('frame.loading')}
				</p>
				<div class="loader-w"></div>
				<button
					type="button"
					class="loader-dismiss"
					title={translate('frame.continueOffline')}
					aria-label={translate('frame.continueOffline')}
				>
					{translate('frame.continueOffline')}
				</button>
				<LoaderPlacements />
			</div>
			{/* Aurora tabs panel: a navigation row, a wide New Tab button, a Home
			    row that returns to the Aurora home page, every open site as a tab
			    with its own close button, and shortcut icons at the bottom.
			    frame.js finds #tab-list and #new-tab by id, so it works the same
			    wherever they sit. */}
			<aside id="au-tabs" aria-label={translate('frame.tabs')}>
				<div class="au-tabs-nav">
					<button
						type="button"
						id="au-panel-toggle2"
						class="au-pt"
						title="Hide tab panel"
						aria-label="Hide tab panel"
					>
						<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
							<rect
								x="3.5"
								y="4.5"
								width="17"
								height="15"
								rx="2.5"
								fill="none"
								stroke="currentColor"
								stroke-width="1.8"
							/>
							<path d="M9.5 4.5v15" stroke="currentColor" stroke-width="1.8" />
						</svg>
					</button>
					<span class="au-grow"></span>
					<button type="button" id="au-nav-back" title="Back" aria-label="Back">
						<i class="fas fa-arrow-left" aria-hidden="true"></i>
					</button>
					<button
						type="button"
						id="au-nav-forward"
						title="Forward"
						aria-label="Forward"
					>
						<i class="fas fa-arrow-right" aria-hidden="true"></i>
					</button>
					<button
						type="button"
						id="au-nav-reload"
						title="Refresh"
						aria-label="Refresh"
					>
						<i class="fas fa-redo-alt" aria-hidden="true"></i>
					</button>
				</div>
				<div class="au-tabs-sc" id="au-tabs-sc"></div>
				<div class="au-tabs-sep"></div>
				<div class="au-tabs-head">
					<span class="au-tabs-title">TABS</span>
					<button
						type="button"
						id="new-tab"
						title={translate('frame.newTab')}
						aria-label={translate('frame.newTab')}
					>
						<span class="au-nt-label">{translate('frame.newTab')}</span>
						<i class="fas fa-plus" aria-hidden="true"></i>
					</button>
				</div>
				<button
					type="button"
					id="au-home-tab"
					class="au-tabs-link au-active"
					title="Home"
				>
					<CatButton />
					<span>Home</span>
				</button>
				<div
					id="tab-list"
					role="tablist"
					aria-label={translate('frame.tabs')}
					data-untitled={translate('frame.newTab')}
					data-close={translate('frame.closeTab')}
				></div>
				<div class="au-dock-head">
					<span class="au-dock-line"></span>
					<button type="button" id="au-dock-toggle" class="au-dock-toggle">
						<span class="au-dock-label">Expand</span>
						<i class="fas fa-angle-double-down" aria-hidden="true"></i>
					</button>
				</div>
				<div class="au-dock" id="au-dock">
					<button type="button" data-go="view:games" title="Games" aria-label="Games"><AuIcon name="games" /></button>
					<button type="button" data-go="url:https://www.roblox.com" title="Roblox" aria-label="Roblox"><AuIcon name="cube" /></button>
					<button type="button" data-go="url:https://open.spotify.com" title="Music" aria-label="Music"><AuIcon name="music" /></button>
					<button type="button" data-go="view:movies" title="Movies" aria-label="Movies"><AuIcon name="movies" /></button>
					<button type="button" data-go="view:extensions" class="au-dock-ext" title="Extensions" aria-label="Extensions"><AuIcon name="puzzle" /></button>
					<button type="button" data-go="url:https://discord.com/app" class="au-dock-more" title="Chat" aria-label="Chat"><AuIcon name="chat" /></button>
					<button type="button" data-go="url:https://play.geforcenow.com" class="au-dock-more" title="Cloud gaming" aria-label="Cloud gaming"><AuIcon name="monitor" /></button>
					<button type="button" data-go="mirrors" class="au-dock-more" title="Mirror links" aria-label="Mirror links"><AuIcon name="link" /></button>
					<button type="button" data-go="url:https://chatgpt.com" class="au-dock-more" title="AI" aria-label="AI"><AuIcon name="cpu" /></button>
					<button type="button" data-go="settings" class="au-dock-more" title="Settings" aria-label="Settings"><AuIcon name="sliders" /></button>
				</div>
			</aside>
			<button
				type="button"
				id="au-tabs-fab"
				title="Show tab panel"
				aria-label="Show tab panel"
			>
				<i class="fas fa-layer-group" aria-hidden="true"></i>
				<span id="au-tabs-count">1</span>
			</button>
			<div id="au-tabs-scrim"></div>
			<div class="omnibar" id="pr-sj">
				<button
					type="button"
					id="au-panel-toggle"
					title="Hide tab panel"
					aria-label="Hide tab panel"
					aria-pressed="false"
				>
					<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
						<rect
							x="3.5"
							y="4.5"
							width="17"
							height="15"
							rx="2.5"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
						/>
						<path d="M9.5 4.5v15" stroke="currentColor" stroke-width="1.8" />
					</svg>
				</button>
				<button
					type="button"
					id="au-tb-home"
					class="au-tb-home"
					title="Home"
					aria-label="Home"
				>
					<CatButton />
				</button>
				<button type="button" id="omnibar-back" title="Back">
					<i class="fas fa-chevron-left"></i>
				</button>
				<button type="button" id="omnibar-forward" title="Forward">
					<i class="fas fa-chevron-right"></i>
				</button>
				<button type="button" id="omnibar-reload" title="Refresh">
					<i class="fas fa-redo-alt"></i>
				</button>
				<button
					type="button"
					id="au-close-tab"
					class="au-hide-narrow"
					title="Close this tab"
					aria-label="Close this tab"
				>
					<i class="fas fa-times"></i>
				</button>
				<div class="search-box">
					<span id="au-lock" class="au-lock" hidden>
						<svg class="au-lock-on" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
							<rect x="5" y="11" width="14" height="9.5" rx="2" fill="none" stroke="currentColor" stroke-width="2" />
							<path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
						</svg>
						<svg class="au-lock-off" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
							<rect x="5" y="11" width="14" height="9.5" rx="2" fill="none" stroke="currentColor" stroke-width="2" />
							<path d="M8 11V8a4 4 0 0 1 7.6-1.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
						</svg>
					</span>
					<input
						class="glowbutton"
						id="search-input"
						type="text"
						placeholder={translate('frame.searchPlaceholder')}
						spellcheck="false"
						autocomplete="off"
					/>
					<button
						type="button"
						id="bookmark-toggle"
						title={translate('frame.addBookmark')}
						aria-label={translate('frame.addBookmark')}
						aria-pressed="false"
						data-add={translate('frame.addBookmark')}
						data-remove={translate('frame.removeBookmark')}
					>
						<i class="far fa-star" aria-hidden="true"></i>
					</button>
					<ul id="autocomplete"></ul>
				</div>
				<FrameMenu
					buttonId="bookmarks-button"
					menuId="bookmarks-menu"
					title={translate('frame.bookmarks')}
					button={<i class="fas fa-bookmark" aria-hidden="true"></i>}
				>
					<ul
						id="bookmarks-list"
						class="frame-menu-list"
						data-remove={translate('frame.removeBookmark')}
					></ul>
					<p id="bookmarks-empty" class="setting-description">
						{translate('frame.noBookmarks')}
					</p>
				</FrameMenu>
				<div id="au-audio" class="au-audio">
					<button
						type="button"
						id="au-audio-main"
						class="au-audio-main"
						title="Nothing playing"
					>
						<span id="au-audio-ico" class="au-audio-ico">
							<i class="fas fa-music" aria-hidden="true"></i>
						</span>
						<span id="au-audio-text" class="au-audio-text">Nothing playing</span>
					</button>
					<button
						type="button"
						id="au-audio-mute"
						class="au-audio-mute"
						title="Mute"
						aria-label="Mute"
						disabled
					>
						<i class="fas fa-volume-up" aria-hidden="true"></i>
					</button>
				</div>
				<div id="au-ext-bar" class="au-ext-bar" hidden>
					<span id="au-ext-icons" class="au-ext-icons"></span>
					<button type="button" id="au-ext-more" class="au-ext-more" title="More extensions" aria-label="More extensions" hidden>
						<i class="fas fa-chevron-down" aria-hidden="true"></i>
					</button>
					<div id="au-ext-menu" class="au-ext-menu" hidden></div>
				</div>
				<button
					type="button"
					id="au-split"
					title="Split view"
					aria-label="Split view"
					aria-pressed="false"
				>
					<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
						<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8" />
						<path d="M12 4.5v15" stroke="currentColor" stroke-width="1.8" />
					</svg>
				</button>
				<div title="Settings" class="dropdown-parent">
					<button
						class="link-button"
						type="button"
						tabindex="0"
						aria-label="Settings"
					>
						<i class="fas fa-cog pulse" aria-hidden="true"></i>
					</button>
					<section
						class="dropdown-settings"
						tabindex="0"
						aria-label="Settings menu"
					>
						<div id="csel">
							<Settings />
						</div>
					</section>
					{/* Right after the window, so the buttons exist when it runs. */}
					<SettingsWiring />
				</div>
				<button type="button" id="omnibar-toggle" title="Hide Bar">
					<i class="fas fa-chevron-up"></i>
				</button>
			</div>
			<Keywords />
			<div id="au-split-hint" hidden>Click a tab to split · Esc to cancel</div>
			<AuroraHomePane />
			<AuroraGamesPane />
			<AuroraExtensionsPane />
			<div id="tab-frames">
				<iframe
					title={translate('frame.newTab')}
					id="frame"
					class="proxy-tab active-tab"
					allow="fullscreen"
					autofocus={true}
				></iframe>
			</div>
			<Keywords />
		</>
	);
}

export function Head() {
	return (
		<>
			<title>{translate('frame.title')}</title>
			<PageDescription />
			<ProxyPreloads />
			<HeadContent />
			<Inline>
				<link
					rel="stylesheet"
					href={route('assets/css/aurora.css', 'inline')}
				/>
			</Inline>
			<Inline>
				<link
					rel="stylesheet"
					href={route('assets/css/aurora-frame.css', 'inline')}
				/>
			</Inline>
			<Inline>
				<link
					rel="stylesheet"
					href={route('assets/css/aurora-games.css', 'inline')}
				/>
			</Inline>
			<Inline>
				<link
					rel="stylesheet"
					href={route('assets/css/aurora-extensions.css', 'inline')}
				/>
			</Inline>
			<Inline>
				<link
					rel="stylesheet"
					href={route('assets/css/aurora-theme.css', 'inline')}
				/>
			</Inline>
			{/* Runs before the page paints so the saved theme and accent never flash. */}
			<Inline>
				<script
					src={route('assets/js/aurora-theme.js', 'inline')}
					innerHTML=""
				/>
			</Inline>
			<ScramjetScripts />
			<PageScripts registerServiceWorker />
			<Inline>
				<script
					src={route('assets/js/frame.js', 'inline')}
					defer={true}
					innerHTML=""
				/>
			</Inline>
			<Inline>
				<script
					src={route('assets/js/aurora-frame.js', 'inline')}
					defer={true}
					innerHTML=""
				/>
			</Inline>
			<Inline>
				<script
					src={route('assets/js/aurora.js', 'inline')}
					defer={true}
					innerHTML=""
				/>
			</Inline>
			<Inline>
				<script
					src={route('assets/js/aurora-games.js', 'inline')}
					defer={true}
					innerHTML=""
				/>
			</Inline>
			<Inline>
				<script
					src={route('assets/js/aurora-extensions.js', 'inline')}
					defer={true}
					innerHTML=""
				/>
			</Inline>
		</>
	);
}
