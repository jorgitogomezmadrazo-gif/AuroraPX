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
import { LoaderPlacements } from '../components/Placements.tsx';
import AuroraHomePane from './AuroraHomePane.tsx';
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
				<div class="au-tabs-sep"></div>
				<button
					type="button"
					id="new-tab"
					title={translate('frame.newTab')}
					aria-label={translate('frame.newTab')}
				>
					<i class="fas fa-plus" aria-hidden="true"></i>
					<span class="au-nt-label">{translate('frame.newTab')}</span>
				</button>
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
				<div class="au-tabs-sep au-sep-sc"></div>
				<div class="au-tabs-sc" id="au-tabs-sc"></div>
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
				<button
					type="button"
					id="au-open-win"
					class="au-hide-narrow"
					title="Open in a new window"
					aria-label="Open in a new window"
				>
					<i class="fas fa-external-link-alt"></i>
				</button>
				<div class="search-box">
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
				</div>
				<button type="button" id="omnibar-toggle" title="Hide Bar">
					<i class="fas fa-chevron-up"></i>
				</button>
			</div>
			<Keywords />
			<AuroraHomePane />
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
		</>
	);
}
