import { route, translate, values } from '../document-helpers.tsx';
import { cursorPath, cursorSets } from '../cursors.ts';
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
	['appearance', 'Appearance', 'palette', 'Themes, colors, cursor'],
	['widgets', 'Widgets & Clock', 'clock', 'Clock style, colors, home widgets'],
	['search', 'Search', 'search', 'Engine and suggestions'],
	['language', 'Language', 'globe', 'Site language'],
	['proxy', 'Proxy', 'network', 'Transport and version'],
	['cloaking', 'Cloaking', 'eyeoff', 'Tab title, icon, panic key'],
	['privacy', 'Privacy', 'shield', 'Ads, WebRTC, fingerprint'],
	['data', 'Data', 'database', 'Backup and reset'],
	['about', 'About', 'info', 'Your device and Aurora'],
] as const;

/* Clock font styles for the Widgets & Clock tab: [id, name]. The look of each one is in aurora-theme.css ([data-cf]). */
const clockFonts = [
	['jakarta', 'Modern'],
	['system', 'System'],
	['italic', 'Italic'],
	['serif', 'Serif'],
	['mono', 'Mono'],
	['airy', 'Airy'],
	['outline', 'Outline'],
	['double', 'Double'],
	['neon', 'Neon'],
	['melt', 'Melt'],
	['stencil', 'Stencil'],
	['dots', 'Dots'],
	['pen', 'Draw'],
] as const;

/* Clock colors: [value, name, swatch background]. */
const clockColors = [
	['default', 'Auto', 'conic-gradient(#fff 0 50%, #1b2230 0)'],
	['grad', 'Theme gradient', 'var(--grad)'],
	['rainbow', 'Rainbow', 'linear-gradient(90deg,#ff5d73,#ffb36b,#ffe66b,#6bffa8,#6bd5ff,#a98bff,#ff6bd5)'],
	['#ffffff', 'White', '#ffffff'],
	['#101418', 'Black', '#101418'],
	['#ff6b81', 'Coral', '#ff6b81'],
	['#ffb36b', 'Amber', '#ffb36b'],
	['#ffe66b', 'Lemon', '#ffe66b'],
	['#6bffa8', 'Mint', '#6bffa8'],
	['#6bd5ff', 'Sky', '#6bd5ff'],
	['#a98bff', 'Violet', '#a98bff'],
	['#ff8ad8', 'Pink', '#ff8ad8'],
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
	['Sakura', '#ffb3cf'],
	['Rose Gold', '#e8a598'],
	['Mocha', '#d4a373'],
	['Cream', '#f3dcc0'],
	['Teto Red', '#ff2a4a'],
	['Kitagawa Pink', '#ff7eb6'],
	['Carrot', '#ff8a1f'],
	['Frost', '#a5e8ff'],
	['Glacier', '#5cc8ff'],
	['Neon Magenta', '#ff2bd6'],
	['Neon Cyan', '#19e6ff'],
	['Neon Green', '#39ff6a'],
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
	['sakura', 'Sakura', '#ffb3cf'],
	['mocha', 'Mocha', '#d4a373'],
	['rgb', 'RGB Gamer', '#ff2bd6'],
	['teto', 'Teto Red', '#ff2a4a'],
	['glacier', 'Glacier Frost', '#7fdcff'],
	['snowman', 'Snowman', '#ff8a1f'],
	['kitagawa', 'Kitagawa', '#ff7eb6'],
	['christmas', 'Christmas', '#e11d48'],
	['candycane', 'Candy Cane', '#fb3f62'],
	['winter', 'Winter', '#bae6fd'],
	['mistletoe', 'Mistletoe', '#facc15'],
] as const;

/* Icon tint modes: [id, name, hint]. id '' means off. Logic in views/assets/js/aurora-theme.js. */
const tintModes = [
	['', 'Off', 'Original icons'],
	['duo', 'Duotone', 'Keeps detail, accent colors'],
	['outline', 'Outline', 'Thin line icons on a tile'],
	['glass', 'Liquid glass', 'Glass tiles in your palette'],
] as const;

/* Liquid glass strength: [id, name, hint]. Variables live in views/assets/css/aurora-theme.css. */
const glassModes = [
	['light', 'Light', 'Subtle, mostly solid'],
	['medium', 'Medium', 'Balanced glass'],
	['extra', 'Extra', 'Very clear and glossy'],
] as const;

/* Custom cursors: sets and their animated pictures come from ../cursors.ts, logic in views/assets/js/aurora-cursor.js,
   saved as au-cursor (set id) / au-cursor-size. */
/* Try-it pad: [label, CSS cursor]. Each zone really has that cursor, so hovering it plays that picture. */
const cursorZones = [
	['Arrow', 'default'],
	['Link', 'pointer'],
	['Text', 'text'],
	['Busy', 'wait'],
	['Working', 'progress'],
	['Help', 'help'],
	['Blocked', 'not-allowed'],
	['Aim', 'crosshair'],
	['Move', 'move'],
	['Resize', 'ew-resize'],
] as const;
const cursorSizes = [
	['s', 'Small', 'Subtle'],
	['m', 'Medium', 'Default size'],
	['l', 'Large', 'Easy to see'],
] as const;

/* Liquid glass animations: [id, name, hint] */
const fxModes = [
	['on', 'On', 'Springs, light and pop-ups'],
	['off', 'Off', 'Still glass, no motion'],
] as const;

export default function Settings() {
	return (
		<div class="settings-content au-set" data-au-win="1">
			<aside class="au-set-side">
				<div class="au-set-head">
					<span class="au-set-logo">
						<AuIcon name="sliders" />
					</span>
					<p class="au-set-title">{translate('settings.title')}</p>
				</div>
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
					{sections.map(([id, label, icon, sub]) => (
						<button type="button" role="tab" data-pane={id}>
							<span class="au-nav-ic">
								<AuIcon name={icon} />
							</span>
							<span class="au-nav-tx">
								<b>{label}</b>
								<small>{sub}</small>
							</span>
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
						data-search="mode dark light auto system day night brightness"
					>
						<div>
							<h3 class="au-sub-h">Mode</h3>
							<p class="au-sub-p">
								Dark or light. Every theme has its own colors for
								each, and Auto follows your device.
							</p>
						</div>
						<div class="au-tints">
							{[
								['dark', 'Dark', 'Easy on the eyes at night'],
								['light', 'Light', 'Bright and clean'],
								['auto', 'Auto', 'Matches your device'],
							].map(([id, name, hint]) => (
								<button type="button" class="au-tintopt" data-mode={id}>
									{name}
									<small>{hint}</small>
								</button>
							))}
						</div>
					</section>
					<section
						class="settings-card"
						data-search="style liquid glass frosted transparent blur apple standard"
					>
						<div>
							<h3 class="au-sub-h">Style</h3>
							<p class="au-sub-p">
								Liquid Glass turns panels into frosted glass. It
								works with every theme, mode and accent, so pick
								your colors below and they carry over.
							</p>
						</div>
						<div class="au-tints">
							{[
								['', 'Standard', 'Solid, clean panels'],
								['glass', 'Liquid Glass', 'Frosted, see-through panels'],
							].map(([id, name, hint]) => (
								<button type="button" class="au-tintopt" data-style={id}>
									{name}
									<small>{hint}</small>
								</button>
							))}
						</div>
					</section>
					<section
						class="settings-card"
						data-search="theme sakura mocha rgb gamer teto red glacier frost snowman kitagawa cream pink christmas winter candy cane mistletoe dark light nord midnight liquid glass apple"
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
						data-search="icon tint favicon color accent duotone outline line themed icons liquid glass"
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
										{id === 'glass' ? (
											<>
												<svg viewBox="0 0 24 24">
													<defs>
														<linearGradient id="au-gp1" x1="0" y1="0" x2="1" y2="1">
															<stop offset="0" stop-color="#7dd3fc" />
															<stop offset="1" stop-color="#6366f1" />
														</linearGradient>
													</defs>
													<rect x="1" y="1" width="22" height="22" rx="6" fill="url(#au-gp1)" />
													<rect x="1.5" y="1.5" width="21" height="10" rx="5" fill="#fff" opacity="0.3" />
													<path d="M10 8l6 4l-6 4z" fill="#fff" />
												</svg>
												<svg viewBox="0 0 24 24">
													<defs>
														<linearGradient id="au-gp2" x1="0" y1="0" x2="1" y2="1">
															<stop offset="0" stop-color="#f9a8d4" />
															<stop offset="1" stop-color="#a855f7" />
														</linearGradient>
													</defs>
													<rect x="1" y="1" width="22" height="22" rx="6" fill="url(#au-gp2)" />
													<rect x="1.5" y="1.5" width="21" height="10" rx="5" fill="#fff" opacity="0.3" />
													<path d="M7 12.5l3.5 3.5L17 9" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round" />
												</svg>
											</>
										) : id === 'outline' ? (
											<>
												<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
													<path d="M2 8a4 4 0 0 1 4 -4h12a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-12a4 4 0 0 1 -4 -4v-8z" />
													<path d="M10 9l5 3l-5 3z" />
												</svg>
												<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
													<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" />
													<path d="M8 11.973c2.5 -1.473 5.5 -.973 7.5 .527" />
													<path d="M9 15c1.5 -1 4 -1 5 .5" />
													<path d="M7 9c2 -1 6 -2 10 .5" />
												</svg>
											</>
										) : (
											<>
												<svg viewBox="0 0 24 24">
													<rect width="24" height="24" rx="6" fill="#1d4ed8" />
													<circle cx="9" cy="9" r="5" fill="#f43f5e" />
													<path d="M10 20 17 7l5 13z" fill="#facc15" />
												</svg>
												<svg viewBox="0 0 24 24">
													<circle cx="12" cy="12" r="10" fill="#22c55e" />
													<path d="M7 12l3.5 3.5L17 8" stroke="#fff" stroke-width="3" fill="none" />
												</svg>
											</>
										)}
									</span>
									{name}
									<small>{hint}</small>
								</button>
							))}
						</div>
					</section>
					<section
						class="settings-card"
						data-search="liquid glass strength light medium extra blur transparent glossy apple"
					>
						<div>
							<h3 class="au-sub-h">Liquid glass strength</h3>
							<p class="au-sub-p">
								How strong the glass looks. Light is subtle and
								mostly solid, Medium is balanced, Extra is very
								clear and glossy. It applies to the Liquid Glass
								theme and the glass icons. Pick a color under
								Accent to change the glass palette.
							</p>
						</div>
						<div class="au-tints">
							{glassModes.map(([id, name, hint]) => (
								<button type="button" class="au-tintopt" data-glass={id}>
									{name}
									<small>{hint}</small>
								</button>
							))}
						</div>
						<div>
							<h3 class="au-sub-h">Glass animations</h3>
							<p class="au-sub-p">
								Springy presses, a light that follows your cursor,
								panels that pop open and a slowly drifting glow.
								Light keeps only the springs, Medium adds the
								cursor light and pop-ups, Extra adds everything
								(and on Chrome, bends what is behind the glass).
								Turn off if it feels slow. It also turns itself off
								when your device asks for reduced motion.
							</p>
						</div>
						<div class="au-tints">
							{fxModes.map(([id, name, hint]) => (
								<button type="button" class="au-tintopt" data-fx={id}>
									{name}
									<small>{hint}</small>
								</button>
							))}
						</div>
					</section>
					<section
						class="settings-card"
						data-search="cursor mouse pointer custom animated monika sayori natsuki yuri ddlc doki doki"
					>
						<div>
							<h3 class="au-sub-h">Cursor</h3>
							<p class="au-sub-p">
								Swap your mouse pointer for a character. The cursors are
								animated and change with what you point at: a hand over
								links, a text cursor over text, a busy one while
								something loads and more. If a picture can't load you
								keep your normal cursor.
							</p>
						</div>
						<div class="au-tints">
							<button type="button" class="au-tintopt" data-cursor="">
								<span data-cur-box="1" aria-hidden="true">
									<svg viewBox="0 0 24 24" data-cur-arrow="1">
										<path d="M4 2l15 9.5l-6.4 1.3l3.6 6.9l-2.8 1.4l-3.6-6.9L5 18z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round" />
									</svg>
								</span>
								Default
								<small>Your normal cursor</small>
							</button>
							{cursorSets.map((set) => (
								<button type="button" class="au-tintopt" data-cursor={set.id}>
									<span data-cur-box="1" aria-hidden="true">
										<img
											data-cur-prev={set.id}
											src={route(cursorPath(set.states.default[0]))}
											alt=""
											draggable={false}
										/>
									</span>
									{set.name}
									<small>Animated</small>
								</button>
							))}
						</div>
						<div>
							<h3 class="au-sub-h">Cursor size</h3>
						</div>
						<div class="au-tints">
							{cursorSizes.map(([id, name, hint]) => (
								<button type="button" class="au-tintopt" data-cursor-size={id}>
									{name}
									<small>{hint}</small>
								</button>
							))}
						</div>
						<div>
							<h3 class="au-sub-h">Try it</h3>
							<p class="au-sub-p">
								Move over each box to see that cursor move.
							</p>
						</div>
						<div class="au-cur-pad" data-cur-pad="1">
							{cursorZones.map(([label, cursor]) => (
								<div data-cur-zone={cursor} style={`cursor:${cursor}`}>
									{label}
								</div>
							))}
						</div>
					</section>
				</section>

				{/* ---------------- Search ---------------- */}
				{/* ---------------- Widgets & Clock ---------------- */}
				<section class="au-pane" data-pane="widgets">
					<h2 class="au-pane-title">Widgets &amp; Clock</h2>

					<section
						class="settings-card au-wcard"
						data-search="clock font style color thickness weight size time preview"
					>
						<div class="au-wprev" aria-hidden="true">
							<div class="au-wpw">
								<div class="au-wpt">
									<span class="au-wph">12</span>
									<span class="au-wpc">:</span>
									<span class="au-wpm">15</span>
									<span class="au-wps"></span>
									<span class="au-wpa">PM</span>
								</div>
								<div class="au-wpd">Sunday, December 13</div>
							</div>
						</div>

						<div>
							<h3 class="au-sub-h">Font</h3>
							<div class="au-wfonts" role="listbox" aria-label="Clock font">
								{clockFonts.map(([id, name]) => (
									<button
										type="button"
										class="au-wfont"
										data-wk="font"
										data-wv={id}
										data-cf={id}
										aria-label={name}
										title={name}
									>
										<span class="au-wfn">12</span>
										<small>{name}</small>
									</button>
								))}
							</div>
						</div>

						<div class="au-wrow">
							<label class="au-wlab" for="au-wt">
								<span>Thickness</span>
								<small>Thin to bold (Melt: how far it has melted)</small>
							</label>
							<input
								type="range"
								id="au-wt"
								class="au-wrange"
								data-wk="wt"
								min="0"
								max="100"
								step="1"
							/>
						</div>
						<div class="au-wrow">
							<label class="au-wlab" for="au-wsz">
								<span>Size</span>
								<small>Small to large</small>
							</label>
							<input
								type="range"
								id="au-wsz"
								class="au-wrange"
								data-wk="size"
								min="0"
								max="100"
								step="1"
							/>
						</div>

						<div>
							<h3 class="au-sub-h">Motion</h3>
							<p class="au-sub-p">How the digits move. Pop and Roll play when a number changes.</p>
							<div class="au-wopts au-wopts-l">
								{[
									['none', 'None'],
									['breathe', 'Breathe'],
									['pop', 'Pop'],
									['roll', 'Roll'],
									['glitch', 'Glitch'],
									['melt', 'Melting'],
								['assemble', 'Assemble'],
								].map(([v, n]) => (
									<button type="button" class="au-tintopt au-wopt" data-wk="anim" data-wv={v}>
										{n}
									</button>
								))}
							</div>
						</div>

						<div>
							<h3 class="au-sub-h">Color</h3>
							<div class="au-wcolors">
								{clockColors.map(([value, name, bg]) => (
									<button
										type="button"
										class="au-wsw"
										data-wk="color"
										data-wv={value}
										aria-label={name}
										title={name}
										style={`--sw:${bg}`}
									></button>
								))}
								<label class="au-wsw au-wsw-pick" title="Pick any color">
									<input type="color" data-wk="color" aria-label="Custom color" />
								</label>
							</div>
						</div>
					</section>

					<section
						class="settings-card"
						data-search="clock show hide time format 24 hour 12 hour seconds am pm date position left right top center"
					>
						<div>
							<h3 class="au-sub-h">Clock</h3>
							<p class="au-sub-p">What the clock on the home page shows and where it sits.</p>
						</div>
						{[
							['Show clock', 'clock', [['1', 'On'], ['0', 'Off']]],
							['Time format', 'fmt', [['12', '12-hour'], ['24', '24-hour']]],
							['Seconds', 'secs', [['0', 'Off'], ['1', 'On']]],
							['AM / PM', 'ap', [['1', 'Show'], ['0', 'Hide']]],
							['Date', 'date', [['1', 'Show'], ['0', 'Hide']]],
							[
								'Position',
								'pos',
								[
									['br', 'Bottom right'],
									['bl', 'Bottom left'],
									['tc', 'Top'],
									['c', 'Center'],
								],
							],
						].map(([label, key, opts]) => (
							<div class="au-wrow au-wrow-opts">
								<span class="au-wlab">
									<span>{label}</span>
								</span>
								<div class="au-wopts">
									{(opts as string[][]).map(([v, n]) => (
										<button type="button" class="au-tintopt au-wopt" data-wk={key} data-wv={v}>
											{n}
										</button>
									))}
								</div>
							</div>
						))}
					</section>

					<section
						class="settings-card"
						data-search="layout drag move resize size edit widgets clock weather position"
					>
						<div>
							<h3 class="au-sub-h">Layout</h3>
							<p class="au-sub-p">
								Drag the clock and the weather pill anywhere on the home
								page and pull the corner dot to resize them.
							</p>
						</div>
						<div class="au-wopts au-wopts-l">
							<button type="button" class="au-tintopt au-wopt" data-wd-edit="1">
								Edit layout on the home page
							</button>
							<button type="button" class="au-tintopt au-wopt" data-wd-resetlay="1">
								Reset layout
							</button>
						</div>
					</section>

					<section
						class="settings-card"
						data-search="widgets weather shortcuts tiles tips hint home page show hide"
					>
						<div>
							<h3 class="au-sub-h">Home widgets</h3>
							<p class="au-sub-p">Choose what appears on the home page.</p>
						</div>
						{[
							['Weather', 'weather', 'Temperature pill at the top'],
							['Shortcuts', 'tiles', 'The grid of site tiles'],
							['Tips', 'tip', 'The small tip line under the tiles'],
							['Launcher hint', 'hint', 'The "tap here to open the launcher" pill'],
						].map(([label, key, sub]) => (
							<div class="au-wrow au-wrow-opts">
								<span class="au-wlab">
									<span>{label}</span>
									<small>{sub}</small>
								</span>
								<div class="au-wopts">
									<button type="button" class="au-tintopt au-wopt" data-wk={key} data-wv="1">
										Show
									</button>
									<button type="button" class="au-tintopt au-wopt" data-wk={key} data-wv="0">
										Hide
									</button>
								</div>
							</div>
						))}
						<div>
							<button type="button" class="au-reset" data-wd-reset="1">
								Reset clock and widgets
							</button>
						</div>
					</section>
				</section>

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
									values.labels.DuckDuckGo,
									values.labels.Google,
									values.labels.Bing,
									values.labels.Brave,
									values.labels.Startpage,
									values.labels.Yahoo,
									values.labels.Ecosia,
									values.labels.Qwant,
									values.labels.Yandex,
									values.labels.Mojeek,
									values.labels.Perplexity,
									values.labels.YouTube,
									values.labels.Wikipedia,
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
					<section class="settings-card" data-search="disguise cloak hide site health cancer panic lock">
						<label class="setting-row">
							<span class="setting-copy">
								<span class="setting-label">Disguise site</span>
								<span class="setting-description">
									Shows a made-up cancer-care charity website instead of Aurora. Search for Aurora in its search bar to open Aurora. Closing the tab hides Aurora again.
								</span>
							</span>
							<input type="checkbox" class="switch" data-dsgtog="1" checked />
						</label>
						<label class="setting-row">
							<span class="setting-copy">
								<span class="setting-label">Play the demo video</span>
								<span class="setting-description">Show a short demo video when you open Aurora from the disguise site.</span>
							</span>
							<input type="checkbox" class="switch" data-dsgvid="1" checked />
						</label>
						<div class="setting-row">
							<span class="setting-copy">
								<span class="setting-label">Hide Aurora now</span>
								<span class="setting-description">Cover the page with the disguise site right away.</span>
							</span>
							<button type="button" class="link-button" data-dsglock="1">Hide now</button>
						</div>
					</section>
					<section class="settings-card" data-search="floating window pop-up small window">
						<label class="setting-row">
							<span class="setting-copy">
								<span class="setting-label">Floating windows</span>
								<span class="setting-description">
									Turn sites into small movable windows on top of Aurora: hold a site tab for a second and drag it out, or use the floating window button and launcher command. Windows that are already open stay until you close them.
								</span>
							</span>
							<input type="checkbox" class="switch" data-fwtog="1" checked />
						</label>
						<label class="setting-row">
							<span class="setting-copy">
								<span class="setting-label">Float playing videos</span>
								<span class="setting-description">
									When a video is playing and you switch to another tab or leave the site, that tab turns into a floating window so the video keeps playing. Needs Floating windows on. Videos from other sites inside the page can't be detected.
								</span>
							</span>
							<input type="checkbox" class="switch" data-fwauto="1" checked />
						</label>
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
