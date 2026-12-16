/* The Account page (aurora://account): your profile card, appearance and
 * account settings. Opened from the Account button under the dock.
 * Behavior: views/assets/js/aurora-acct.js, look: views/assets/css/aurora-acct.css.
 * It talks to the same /api/accounts server as the chat. */
import { accountsEndpoint } from '../document-helpers.tsx';

export default function AuroraAccountPane() {
	return (
		<div id="au-acct" aria-label="Account" data-endpoint={accountsEndpoint()}>
			<div class="aa-wrap" id="aa-root"></div>
		</div>
	);
}
