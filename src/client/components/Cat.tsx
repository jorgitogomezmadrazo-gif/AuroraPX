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
export function CatButton() {
	return (
		<span class="cat-btn" aria-hidden="true">
			<svg class="cat-b-sleep" viewBox="0 0 24 24" width="22" height="22">
				<path d="M5.5 4l3.2 3.6M18.5 4l-3.2 3.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none" />
				<path d="M4.5 4.2C3.6 8 3.8 11 5 13.5M19.5 4.2C20.4 8 20.2 11 19 13.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none" />
				<ellipse cx="12" cy="14.5" rx="8" ry="6" fill="none" stroke="currentColor" stroke-width="1.6" />
				<path d="M7.5 14q2 1.8 4 0M12.5 14q2 1.8 4 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none" />
			</svg>
			<svg class="cat-b-awake" viewBox="0 0 24 24" width="22" height="22">
				<path d="M4 2.5l4.2 4.6L5 14zM20 2.5l-4.2 4.6L19 14z" fill="currentColor" />
				<ellipse cx="12" cy="14.5" rx="8" ry="6.2" fill="none" stroke="currentColor" stroke-width="1.6" />
				<circle cx="8.6" cy="14" r="2.2" fill="currentColor" />
				<circle cx="15.4" cy="14" r="2.2" fill="currentColor" />
				<path d="M11 17.4h2l-1 1.1z" fill="currentColor" />
			</svg>
		</span>
	);
}
