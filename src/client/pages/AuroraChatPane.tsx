import { accountsEndpoint } from '../document-helpers.tsx';

/* Aurora Chat (aurora://chat): a Discord-style room with channels in
 * collapsible categories, voice channels, roles and badges, replies, reactions,
 * image uploads, slash commands and a member list that shows what people are
 * doing. Guests can read every ordinary channel (staff and role-gated ones stay hidden) but
 * need an account to chat. The server (src/server/accounts) checks every
 * permission; this page only draws what the server allows. Behavior:
 * views/assets/js/aurora-chat.js (+ aurora-voice.js, aurora-presence.js), look:
 * views/assets/css/aurora-chat.css. */
export default function AuroraChatPane() {
	return (
		<div id="au-chat" aria-label="Aurora Chat" data-endpoint={accountsEndpoint()}>
			<aside class="ac-side" id="ac-side">
				<div class="ac-brand"><span>Aurora</span> Chat</div>
				<nav class="ac-chlist" id="ac-channels" aria-label="Channels"></nav>
				<div class="ac-vbar" id="ac-vbar" hidden={true}></div>
				<div class="ac-me" id="ac-me"></div>
			</aside>
			<div class="ac-scrim" id="ac-scrim"></div>
			<section class="ac-main">
				<header class="ac-top">
					<button type="button" class="ac-ico ac-menu" id="ac-menu" aria-label="Channels">&#9776;</button>
					<span class="ac-hash" id="ac-hash">#</span>
					<h2 id="ac-title">chat</h2>
					<span class="ac-topic" id="ac-topic"></span>
					<label class="ac-search"><input id="ac-search" type="search" placeholder="Search this channel" autocomplete="off" /></label>
					<button type="button" class="ac-ico" id="ac-members-btn" aria-label="Members" aria-pressed="false" title="Members">
						<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-4 3.2-6 6.5-6s5.900 2 6.500 6" /><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.300c2 .7 3.200 2.600 3.500 5.700" /></svg>
					</button>
				</header>
				<div class="ac-voice" id="ac-voice" hidden={true}></div>
				<div class="ac-scroll" id="ac-scroll">
					<button type="button" class="ac-older" id="ac-older" hidden={true}>Load older messages</button>
					<div class="ac-list" id="ac-list"></div>
					<div class="ac-empty" id="ac-empty" hidden={true}>No messages yet &mdash; say hi!</div>
				</div>
				<div class="ac-foot">
					<div class="ac-bar ac-lockbar" id="ac-lockbar" hidden={true}></div>
					<div class="ac-bar ac-replybar" id="ac-replybar" hidden={true}></div>
					<div class="ac-bar ac-attbar" id="ac-attbar" hidden={true}></div>
					<div class="ac-err" id="ac-err" role="alert"></div>
					<form class="ac-compose" id="ac-compose" autocomplete="off">
						<input type="file" id="ac-file" accept="image/png,image/jpeg,image/gif,image/webp" hidden={true} />
						<button type="button" class="ac-ico" id="ac-attach" aria-label="Attach an image" title="Attach an image">
							<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.800" /><path d="m21 16-5-5-8 8" /></svg>
						</button>
						<textarea id="ac-input" rows={1} maxlength={2000} placeholder="Message" aria-label="Message"></textarea>
						<button type="submit" class="ac-send" id="ac-send" aria-label="Send"><svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
					</form>
				</div>
			</section>
			<div class="ac-scrim" id="ac-mscrim"></div>
			<aside class="ac-members" id="ac-memberpane" hidden={true} aria-label="Members">
				<div class="ac-mhdr">
					<b id="ac-mtitle">Members</b>
					<button type="button" class="ac-ico ac-small" id="ac-mmenu" aria-label="Member list options" title="More actions">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg>
					</button>
					<button type="button" class="ac-ico ac-small" id="ac-mclose" aria-label="Close member list" title="Close">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
					</button>
				</div>
				<div class="ac-mlist" id="ac-mlist"></div>
			</aside>
			<div class="ac-pop" id="ac-emoji" hidden={true}></div>
			<div class="ac-ctx" id="ac-ctx" hidden={true} role="menu"></div>
			<div class="ac-dialog" id="ac-dialog" hidden={true} role="dialog" aria-modal="true"></div>
			<div class="ac-toast" id="ac-toast" role="status" aria-live="polite"></div>
			<div class="ac-lightbox" id="ac-lightbox" hidden={true}><img alt="" /></div>
			<div class="ac-admin" id="ac-admin" hidden={true} role="dialog" aria-modal="true" aria-label="Chat admin"></div>
		</div>
	);
}
