/* The Music page (aurora://music): browse, search, albums, artists, a library, lyrics and an equalizer,
 * built on the x8rr/music server. Behavior: views/assets/js/aurora-music.js, look: aurora-music.css. */
import { route } from '../document-helpers.tsx';

export default function AuroraMusicPane() {
	return (
		<div id="au-music" aria-label="Music" data-endpoint={route('/api/music')}></div>
	);
}
