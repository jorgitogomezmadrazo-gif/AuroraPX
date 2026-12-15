import { accountsEndpoint } from '../document-helpers.tsx';

/* The Aurora sign-in card shown the first time you open the site: a big clock,
 * the date, a hexagon avatar and an email pill. From there you can sign in,
 * create an account, continue with Google (when the server has a Google client
 * ID), or continue as a guest. Guests can use everything except the chat room.
 * The steps and the account state live in views/assets/js/aurora-accounts.js;
 * the look in views/assets/css/aurora-accounts.css. The server side is
 * src/server/accounts. */
export default function AuroraAccountGate() {
	return (
		<div id="au-gate" data-endpoint={accountsEndpoint()} hidden={true} role="dialog" aria-modal="true" aria-label="Aurora sign in">
			<div class="ax-wall" aria-hidden="true"></div>
			<div class="ax-card" id="ax-card">
				<button type="button" class="ax-close" id="ax-close" aria-label="Close sign in"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
				<div class="ax-clock" aria-hidden="true">
					<span class="ax-hm"><b id="ax-hh">00</b><b id="ax-mm">00</b></span>
					<span class="ax-ap" id="ax-ap">AM</span>
				</div>
				<div class="ax-date" id="ax-date"></div>
				<div class="ax-avatar" id="ax-avatar" aria-hidden="true">
					<svg viewBox="0 0 100 100"><path d="M50 4 90 27v46L50 96 10 73V27Z" /></svg>
					<span id="ax-avatar-text"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4.5-7 8-7s7 2 8 7" /></svg></span>
				</div>

				<form class="ax-step" id="ax-email" autocomplete="on" data-step="email">
					<label class="ax-pill">
						<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 8 8 6 8-6" /></svg>
						<input id="ax-email-in" type="email" name="email" autocomplete="username email" placeholder="Enter your email" spellcheck={false} />
						<button type="submit" class="ax-go" aria-label="Continue"><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
					</label>
					<div class="ax-msg" id="ax-email-msg" role="alert"></div>
					<button type="button" class="ax-btn" id="ax-google" hidden={true}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5a4.3 4.3 0 0 1-1.9 2.8v2.3h3c1.8-1.6 2.9-4 2.9-6.8Z" /><path d="M12 21c2.5 0 4.6-.8 6.1-2.3l-3-2.3c-.8.6-1.9.9-3.1.9-2.4 0-4.5-1.6-5.2-3.8H3.7v2.4A9 9 0 0 0 12 21Z" /><path d="M6.8 13.5a5.4 5.4 0 0 1 0-3.4V7.7H3.7a9 9 0 0 0 0 8.2Z" /><path d="M12 6.7c1.4 0 2.6.5 3.6 1.4l2.7-2.7A9 9 0 0 0 3.7 7.7l3.1 2.4C7.5 8.3 9.6 6.7 12 6.7Z" /></svg><span>Continue with Google</span></button>
					<button type="button" class="ax-btn" id="ax-guest"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4.5-7 8-7s7 2 8 7" /></svg><span>Continue as guest</span></button>
					<div class="ax-links">
						<button type="button" id="ax-create">Create an account</button>
						<button type="button" id="ax-blocked">Google blocked at school?</button>
					</div>
				</form>

				<form class="ax-step" id="ax-pass" hidden={true} data-step="pass" autocomplete="on">
					<div class="ax-who"><button type="button" class="ax-back" id="ax-back" aria-label="Back">&#8592;</button><span id="ax-who-email"></span></div>
					<input type="email" name="email" autocomplete="username" id="ax-pass-user" class="ax-hidden" tabindex={-1} aria-hidden="true" />
					<label class="ax-pill">
						<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="3" /><path d="M8 10V8a4 4 0 0 1 8 0v2" /></svg>
						<input id="ax-pass-in" type="password" name="password" autocomplete="current-password" placeholder="Enter your password" />
						<button type="submit" class="ax-go" aria-label="Sign in"><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
					</label>
					<div class="ax-hint" id="ax-pass-hint"></div>
					<div class="ax-msg" id="ax-pass-msg" role="alert"></div>
					<div class="ax-links ax-passlinks">
						<label class="ax-remember"><input type="checkbox" id="ax-remember" checked={true} /><span class="ax-sw"></span><span>Remember me</span></label>
						<button type="button" id="ax-forgot">Forgot password?</button>
					</div>
				</form>

				<form class="ax-step" id="ax-reset" hidden={true} data-step="reset" autocomplete="off">
					<div class="ax-who"><button type="button" class="ax-back" id="ax-reset-back" aria-label="Back">&#8592;</button><span id="ax-reset-email"></span></div>
					<p class="ax-note" id="ax-reset-note"></p>
					<label class="ax-pill">
						<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9m-3 3 3 3m-6-1 2 2" /></svg>
						<input id="ax-reset-code" type="text" autocomplete="one-time-code" placeholder="Reset code" spellcheck={false} autocapitalize="characters" maxLength={12} />
					</label>
					<label class="ax-pill">
						<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="3" /><path d="M8 10V8a4 4 0 0 1 8 0v2" /></svg>
						<input id="ax-reset-pass" type="password" autocomplete="new-password" placeholder="New password" />
						<button type="submit" class="ax-go" aria-label="Set new password"><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
					</label>
					<div class="ax-hint" id="ax-reset-hint"></div>
					<div class="ax-msg" id="ax-reset-msg" role="alert"></div>
					<button type="button" class="ax-links-one" id="ax-reset-resend">Send a new code</button>
				</form>

				<form class="ax-step ax-profile" id="ax-profile" hidden={true} data-step="profile" autocomplete="off">
					<h2>Create your profile</h2>
					<p>One profile for all of Aurora: chat, themes and what comes next. Pick a username people can find you by.</p>
					<label class="ax-field"><span>Username</span><div class="ax-at"><i>@</i><input id="ax-username" maxlength={20} autocomplete="off" spellcheck={false} /></div></label>
					<label class="ax-field"><span>Display name</span><input id="ax-display" maxlength={24} placeholder="Optional" autocomplete="off" /></label>
					<label class="ax-check"><input type="checkbox" id="ax-13" /><span>I&#39;m 13 or older</span></label>
					<label class="ax-check"><input type="checkbox" id="ax-rules" /><span>I&#39;ll follow the rules in #rules. No slurs, nothing sexual, no sharing personal info.</span></label>
					<div class="ax-msg" id="ax-profile-msg" role="alert"></div>
					<button type="submit" class="ax-primary" id="ax-profile-go" disabled={true}>Create profile</button>
				</form>

				<div class="ax-step ax-help" id="ax-help" hidden={true} data-step="help">
					<h2>Google blocked at school?</h2>
					<p>Some school networks block Google sign-in. You do not need it: press <b>Create an account</b> (then <b>Sign in instead</b> to come back) and use any email address with a password, or keep going as a guest.</p>
					<button type="button" class="ax-primary" id="ax-help-back">Use email instead</button>
				</div>

				<div class="ax-wait" id="ax-wait" hidden={true}>Waiting for Google&hellip;</div>
			</div>
		</div>
	);
}
