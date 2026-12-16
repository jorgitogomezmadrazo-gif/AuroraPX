import { route } from '../document-helpers.tsx';

/* The Aurora Manga page (aurora://manga): a dark reader with a search bar,
 * carousels (Reading History, Followed Titles, Latest), a series page with a
 * chapter list, and a scrolling reader that remembers the chapter and page you
 * stopped at. The data comes from the manga API in src/server/manga (MangaDex
 * and MangaPill). Behavior: views/assets/js/aurora-manga.js, look:
 * views/assets/css/aurora-manga.css. Progress is saved in this browser only. */
export default function AuroraMangaPane() {
	return (
		<div id="au-manga" aria-label="Aurora Manga" data-endpoint={route('/api/manga')}>
			<div class="am-scroll" id="am-scroll">
				<header class="am-top">
					<button type="button" class="am-logo" id="am-logo" aria-label="Aurora Manga home">
						<svg viewBox="0 0 32 32" aria-hidden="true">
							<defs>
								<linearGradient id="am-g" x1="0" y1="0" x2="1" y2="1">
									<stop offset="0" stop-color="#5cffc4" />
									<stop offset="1" stop-color="#4d8dff" />
								</linearGradient>
							</defs>
							<path d="M4 25c2-10 6-17 12-19 6 2 10 9 12 19-4-4-8-5-12-5s-8 1-12 5z" fill="url(#am-g)" />
							<circle cx="16" cy="12" r="2.4" fill="#06100d" />
						</svg>
						<span>
							Aurora <b>Manga</b>
						</span>
					</button>
					<div class="am-search">
						<i class="fas fa-search" aria-hidden="true"></i>
						<input id="am-q" type="text" placeholder="Search manga" spellcheck="false" autocomplete="off" />
						<select id="am-src" aria-label="Source">
							<option value="mangadex">MangaDex</option>
							<option value="pill">MangaPill</option>
						</select>
					</div>
					<div class="am-actions">
						<button type="button" id="am-hist" class="am-round" title="Reading history" aria-label="Reading history">
							<i class="fas fa-history" aria-hidden="true"></i>
						</button>
						<button type="button" id="am-fol" class="am-round" title="Followed titles" aria-label="Followed titles">
							<i class="far fa-bookmark" aria-hidden="true"></i>
						</button>
					</div>
				</header>
				<main id="am-main"></main>
			</div>
			<div class="am-reader" id="am-reader" hidden>
				<div class="am-rbar">
					<button type="button" id="am-rback" class="am-round" title="Back" aria-label="Back">
						<i class="fas fa-arrow-left" aria-hidden="true"></i>
					</button>
					<span id="am-rtitle" class="am-rtitle"></span>
					<span id="am-rpage" class="am-rpage"></span>
					<button type="button" id="am-rfit" class="am-fit" title="Change page size" aria-label="Change page size">Fit width</button>
					<button type="button" id="am-rprev" class="am-round" title="Previous chapter" aria-label="Previous chapter">
						<i class="fas fa-chevron-left" aria-hidden="true"></i>
					</button>
					<button type="button" id="am-rnext" class="am-round" title="Next chapter" aria-label="Next chapter">
						<i class="fas fa-chevron-right" aria-hidden="true"></i>
					</button>
				</div>
				<div class="am-pages" id="am-pages"></div>
			</div>
		</div>
	);
}
