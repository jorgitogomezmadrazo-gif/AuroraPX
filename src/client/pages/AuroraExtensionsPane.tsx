/* The Extensions page (aurora://extensions). Behavior: aurora-extensions.js.
 * The extension engine (Sapphire) plugs in through window.$auExt.backend. */
import { route } from '../document-helpers.tsx';

export default function AuroraExtensionsPane() {
	return (
		<div
			id="au-ext"
			aria-label="Extensions"
			data-lib={route('/assets/js/sapphire-lib.mjs')}
		>
			<div class="ae-wrap">
				<h1 class="ae-title">
					Extensions <span class="ae-badge">Experimental</span>
				</h1>
				<p class="ae-sub">
					Install Chrome extensions into Aurora. Sapphire supports a subset of the
					extension APIs, so not every extension will work perfectly.
				</p>
				<div class="ae-note" id="ae-note" hidden></div>
				<h2 class="ae-h">Featured</h2>
				<div class="ae-grid" id="ae-featured"></div>
				<div class="ae-row">
					<h2 class="ae-h">
						Installed <span class="ae-count" id="ae-count">0</span>
					</h2>
					<button type="button" id="ae-load" class="ae-btn">
						<i class="fas fa-upload" aria-hidden="true"></i> Load .crx / .zip
					</button>
					<input type="file" id="ae-file" accept=".crx,.zip" hidden />
				</div>
				<div class="ae-grid" id="ae-installed"></div>
			</div>
		</div>
	);
}
