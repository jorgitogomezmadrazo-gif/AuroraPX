import { auroraStar } from '../starData.ts';
/* The Aurora cat: an animated one for the loading screen, and a sleeping /
 * awake pair for the home button (the cat wakes up when you press it).
 * Styles are in views/assets/css/aurora-frame.css (.cat-*). */

const EAR_L = 'M20 2C14 14 12 34 16 52L42 46C38 32 32 14 20 2Z';
const EAR_R = 'M100 2C106 14 108 34 104 52L78 46C82 32 88 14 100 2Z';

/* Loading screen: looks around, blinks, dozes off with z z z, wakes up again. */
export function CatLoader() {
	return (
		<svg class="cat-loader" viewBox="0 0 120 96" aria-hidden="true">
			<path d={EAR_L} fill="#fff" />
			<path d={EAR_R} fill="#fff" />
			<ellipse cx="60" cy="64" rx="46" ry="26" fill="#000" />
			<g class="cat-l-awake">
				<g>
					<ellipse cx="39" cy="60" rx="12" ry="13" fill="#fff" />
					<ellipse cx="81" cy="60" rx="12" ry="13" fill="#fff" />
					<g class="cat-l-pup">
						<ellipse cx="39" cy="60" rx="2.6" ry="6.5" fill="#000" />
						<ellipse cx="81" cy="60" rx="2.6" ry="6.5" fill="#000" />
					</g>
				</g>
				<g class="cat-l-lids">
					<ellipse cx="39" cy="60" rx="13" ry="14" fill="#000" />
					<ellipse cx="81" cy="60" rx="13" ry="14" fill="#000" />
				</g>
				<path d="M57 74h6l-3 3.5z" fill="#fff" />
			</g>
			<g class="cat-l-sleep">
				<path
					d="M27 62q12 9 24 0M69 62q12 9 24 0"
					fill="none"
					stroke="#fff"
					stroke-width="2.4"
					stroke-linecap="round"
				/>
				<path d="M57 74h6l-3 3.5z" fill="#fff" />
				<g fill="#9aa3ad" font-family="system-ui,sans-serif" font-weight="700">
					<text class="cat-z cat-z1" x="110" y="30" font-size="13">z</text>
					<text class="cat-z cat-z2" x="118" y="18" font-size="10">z</text>
					<text class="cat-z cat-z3" x="125" y="8" font-size="8">z</text>
				</g>
			</g>
		</svg>
	);
}

/* Home button icon: asleep by default; `au-woke` on the parent shows it awake. */
/* The Aurora star: the logo for the Home button and the rail. */
export function CatButton() {
	return (
		<span class="cat-btn au-star" aria-hidden="true">
			<img src={auroraStar} alt="" width="22" height="22" draggable={false} />
		</span>
	);
}
