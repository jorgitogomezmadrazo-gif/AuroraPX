/* The Games page (aurora://games): a searchable grid of game covers with a
 * source picker and favorites. It lives inside the browsing page like the Home
 * tab. Behavior: views/assets/js/aurora-games.js, look: aurora-games.css. */
import { route } from '../document-helpers.tsx';

export default function AuroraGamesPane() {
	return (
		<div id="au-games" aria-label="Games" data-endpoint={route('/api/games')}>
			<div class="ag-view" id="ag-view">
				<div class="ag-top">
					<div class="ag-tabs">
						<button type="button" id="ag-all" class="ag-chip ag-on">All</button>
						<button type="button" id="ag-favs" class="ag-chip" title="Favorites" aria-label="Favorites">
							<i class="far fa-heart" aria-hidden="true"></i>
						</button>
					</div>
					<select id="ag-source" class="ag-select" aria-label="Game source"></select>
					<div class="ag-search">
						<i class="fas fa-search" aria-hidden="true"></i>
						<input id="ag-search" type="text" placeholder="Search games..." spellcheck="false" autocomplete="off" />
					</div>
				</div>
				<div class="ag-status" id="ag-status">Loading games…</div>
				<div class="ag-grid" id="ag-grid"></div>
				<div id="ag-more"></div>
			</div>
			<div class="ag-player" id="ag-player" hidden>
				<div class="ag-pbar">
					<button type="button" id="ag-back" title="Back to games" aria-label="Back to games">
						<i class="fas fa-arrow-left" aria-hidden="true"></i>
					</button>
					<span id="ag-title" class="ag-ptitle"></span>
					<button type="button" id="ag-full" title="Fullscreen" aria-label="Fullscreen">
						<i class="fas fa-expand" aria-hidden="true"></i>
					</button>
				</div>
				<iframe id="ag-frame" allow="fullscreen; autoplay; gamepad; clipboard-write"></iframe>
			</div>
		</div>
	);
}
