import {
	createHash,
	randomBytes,
	scrypt as scryptCallback,
	timingSafeEqual,
} from 'node:crypto';
import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { type Db, getDb, PERMS, storage } from './db.ts';

/* Aurora accounts and chat API. JSON over HTTP, session cookie `au_sid`.
 *
 *   GET  /me                      who am I (null for guests) + permissions
 *   POST /check                   does this email have an account?
 *   POST /signup | /login         email + password (12+ characters)
 *   POST /google                  Google sign-in (only when GOOGLE_CLIENT_ID is set)
 *   POST /logout | /profile
 *   POST /account/display | /account/password   (the Account panel)
 *   GET  /chat/channels | /chat/poll | /chat/history | /chat/members | /chat/user
 *   POST /chat/send | /chat/react | /chat/delete | /chat/upload | /chat/report
 *   POST /chat/presence           what you are doing on Aurora (shown in the member list)
 *   GET  /chat/img/:id
 *   POST /voice/join | /voice/leave | /voice/signal | /voice/state | /voice/disconnect
 *   GET  /voice/poll              voice channels: members + WebRTC signalling over plain HTTP
 *   GET  /admin/overview          POST /admin/role/save | /admin/role/delete |
 *                                      /admin/user/roles | /admin/user/ban |
 *                                      /admin/channel/save | /admin/channel/delete |
 *                                      /admin/report/resolve
 *
 * Every permission is checked here, on the server. The owner is the account that
 * signs up with the email in OWNER_EMAIL. The browser side is
 * views/assets/js/aurora-accounts.js and aurora-chat.js. */

class HttpError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}
const fail = (status: number, message: string): never => {
	throw new HttpError(status, message);
};

interface UserRow {
	id: number;
	email: string;
	pass: string | null;
	google: number;
	username: string | null;
	display: string;
	hue: number;
	created: number;
	last_seen: number;
	profile_done: number;
	muted_until: number;
	banned: number;
	ban_reason: string;
	bio: string;
	pronouns: string;
	avatar: string;
	banner: string;
	look: string;
}
interface RoleRow {
	id: number;
	name: string;
	color: string;
	badge: string;
	rank: number;
	perms: string;
	builtin: number;
}
interface ChannelRow {
	id: number;
	name: string;
	category: string;
	kind: string;
	topic: string;
	position: number;
	public_read: number;
	staff: number;
	readonly: number;
	locked: number;
	slowmode: number;
}
interface MessageRow {
	id: number;
	channel_id: number;
	user_id: number | null;
	kind: string;
	content: string;
	reply_to: number | null;
	attachment: string | null;
	created: number;
	deleted: number;
	rev: number;
}
interface Viewer {
	user: UserRow | null;
	roles: RoleRow[];
	perms: Set<string>;
	rank: number;
}

type Json = Record<string, unknown>;

const SESSION_COOKIE = 'au_sid';
const DAY = 86_400_000;
const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '👀', '🎄', '❄️', '✨', '💀'];
const RESERVED = new Set([
	'admin', 'administrator', 'owner', 'mod', 'moderator', 'staff', 'aurora',
	'system', 'support', 'everyone', 'here', 'null', 'undefined', 'root',
]);
const MIN_PASSWORD = 12;
// Sessions last 180 days and renew on every visit (see viewerFor).
const SESSION_TTL = 180 * DAY;
const MAX_UPLOAD = 3 * 1024 * 1024;

const dataDir = () => process.env.AURORA_DATA_DIR || 'data';
const ownerEmails = () =>
	(process.env.OWNER_EMAIL || '')
		.split(',')
		.map((email) => email.trim().toLowerCase())
		.filter(Boolean);
const googleClientId = () => process.env.GOOGLE_CLIENT_ID || '';

/* ---------- small helpers ---------- */

const hits = new Map<string, number[]>();
function limited(key: string, max: number, windowMs: number) {
	const now = Date.now();
	const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
	if (recent.length >= max) {
		hits.set(key, recent);
		return true;
	}
	recent.push(now);
	hits.set(key, recent);
	if (hits.size > 20_000) hits.clear();
	return false;
}
/** Clears the rate limiter and the in-memory presence/voice state (used by tests). */
export const resetLimits = () => {
	hits.clear();
	presence.clear();
	voiceRooms.clear();
};

const sweep = setInterval(() => {
	const now = Date.now();
	for (const [key, list] of hits)
		if (!list.length || now - list[list.length - 1] > 3_600_000) hits.delete(key);
	for (const [id, p] of presence) if (now - p.at > 3_600_000) presence.delete(id);
	sweepVoice();
	try {
		getDb().prepare('DELETE FROM sessions WHERE expires < ?').run(now);
	} catch {
		// the database may not be open yet
	}
}, 600_000);
sweep.unref();

function clientKey(req: IncomingMessage) {
	const header = req.headers['fly-client-ip'] ?? req.headers['x-forwarded-for'];
	const value = Array.isArray(header) ? header[0] : header;
	return (value?.split(',')[0] ?? req.socket.remoteAddress ?? 'unknown').trim();
}

function send(res: ServerResponse, status: number, data: unknown) {
	const body = Buffer.from(JSON.stringify(data));
	res.statusCode = status;
	res.setHeader('Content-Type', 'application/json; charset=utf-8');
	res.setHeader('Content-Length', body.length);
	res.setHeader('Cache-Control', 'no-store');
	res.end(body);
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		let size = 0;
		req.on('data', (chunk: Buffer) => {
			size += chunk.length;
			if (size > limit) {
				reject(new HttpError(413, 'That is too large.'));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on('end', () => resolve(Buffer.concat(chunks)));
		req.on('error', reject);
	});
}

async function readJson(req: IncomingMessage): Promise<Json> {
	if (!String(req.headers['content-type'] ?? '').startsWith('application/json'))
		fail(415, 'Send JSON.');
	try {
		const parsed = JSON.parse((await readBody(req, 65_536)).toString('utf8'));
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
			return parsed as Json;
	} catch (error) {
		if (error instanceof HttpError) throw error;
	}
	return fail(400, 'That request was not understood.');
}

const str = (value: unknown, max = 500) =>
	typeof value === 'string' ? value.slice(0, max) : '';
const num = (value: unknown) => {
	const n = typeof value === 'string' && value.trim() ? Number(value) : value;
	return typeof n === 'number' && Number.isFinite(n) ? Math.trunc(n) : 0;
};

// Control characters, bidi overrides and zero-width characters never belong in chat.
// biome-ignore lint/suspicious/noControlCharactersInRegex: that is the point
const JUNK = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁦-⁩﻿]/g;
const clean = (text: string) => text.normalize('NFC').replace(JUNK, '');

function parseCookies(req: IncomingMessage) {
	const out: Record<string, string> = {};
	for (const part of String(req.headers.cookie ?? '').split(';')) {
		const i = part.indexOf('=');
		if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
	}
	return out;
}

/* Every au_sid the browser sent, plus the header fallback. A browser can send
 * two cookies with the same name (an old one set with different attributes next
 * to the new one); taking only one of them made people look signed out at random,
 * so every candidate is tried until one matches a live session. The header is
 * the backup for browsers that drop or partition cookies (cloaked frames, school
 * Chromebooks that clear cookies, in-app browsers). */
function sessionTokens(req: IncomingMessage) {
	const found: string[] = [];
	for (const part of String(req.headers.cookie ?? '').split(';')) {
		const i = part.indexOf('=');
		if (i > 0 && part.slice(0, i).trim() === SESSION_COOKIE) found.push(part.slice(i + 1).trim());
	}
	const header = req.headers['x-aurora-session'];
	const value = Array.isArray(header) ? header[0] : header;
	if (value) found.push(value.trim());
	return [...new Set(found)].filter((t) => /^[0-9a-f]{64}$/.test(t));
}

function setCookie(
	req: IncomingMessage,
	res: ServerResponse,
	token: string,
	maxAgeSeconds: number | null
) {
	// Chained proxies send "https,http"; only the first hop says what the browser used.
	const forwarded = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
	const secure = forwarded === 'https' || 'encrypted' in req.socket;
	// Secure pages get SameSite=None so the cookie still travels when Aurora is
	// opened inside a frame or a cloaked tab (the handler already refuses
	// cross-site requests to /api/accounts, so this does not open a CSRF hole).
	const parts = [
		`${SESSION_COOKIE}=${token}`,
		'Path=/',
		'HttpOnly',
		secure ? 'SameSite=None' : 'SameSite=Lax',
	];
	if (maxAgeSeconds !== null) parts.push(`Max-Age=${maxAgeSeconds}`);
	if (maxAgeSeconds === 0) parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
	if (secure) parts.push('Secure');
	// append, so no other Set-Cookie on this response is lost
	const existing = res.getHeader('Set-Cookie');
	const list = Array.isArray(existing) ? existing.map(String) : existing ? [String(existing)] : [];
	res.setHeader('Set-Cookie', [...list.filter((c) => !c.startsWith(`${SESSION_COOKIE}=`)), parts.join('; ')]);
}

const sha = (text: string) => createHash('sha256').update(text).digest('hex');

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
	return new Promise((resolve, reject) =>
		scryptCallback(password, salt, 64, (error, key) =>
			error ? reject(error) : resolve(key)
		)
	);
}
async function hashPassword(password: string) {
	const salt = randomBytes(16);
	return `s1$${salt.toString('base64')}$${(await scrypt(password, salt)).toString('base64')}`;
}
const DUMMY = `s1$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(64).toString('base64')}`;
async function checkPassword(password: string, stored: string | null) {
	const [tag, salt, hash] = (stored ?? DUMMY).split('$');
	const key = await scrypt(password, Buffer.from(salt, 'base64'));
	const expected = Buffer.from(hash, 'base64');
	return (
		stored !== null &&
		tag === 's1' &&
		key.length === expected.length &&
		timingSafeEqual(key, expected)
	);
}

/* ---------- viewers, roles, permissions ---------- */

function rolesOf(db: Db, userId: number) {
	return db
		.prepare(
			`SELECT r.* FROM roles r JOIN user_roles ur ON ur.role_id = r.id
			 WHERE ur.user_id = ? ORDER BY r.rank DESC`
		)
		.all(userId) as unknown as RoleRow[];
}

function makeViewer(db: Db, user: UserRow | null): Viewer {
	const roles = user ? rolesOf(db, user.id) : [];
	const perms = new Set<string>();
	for (const role of roles)
		for (const perm of JSON.parse(role.perms) as string[]) perms.add(perm);
	return { user, roles, perms, rank: roles[0]?.rank ?? 0 };
}

function viewerFor(db: Db, req: IncomingMessage, res?: ServerResponse): Viewer {
	const now = Date.now();
	let row: (UserRow & { session_expires: number }) | undefined;
	let token = '';
	for (const candidate of sessionTokens(req)) {
		row = db
			.prepare(
				`SELECT u.*, s.expires AS session_expires FROM sessions s JOIN users u ON u.id = s.user_id
				 WHERE s.hash = ? AND s.expires > ? AND u.banned = 0`
			)
			.get(sha(candidate), now) as unknown as (UserRow & { session_expires: number }) | undefined;
		if (row) {
			token = candidate;
			break;
		}
	}
	if (!row) return makeViewer(db, null);
	const { session_expires: expires, ...user } = row;
	// Sliding session: every visit pushes the expiry back out (at most once an
	// hour) and renews the browser cookie, so an active person is never signed out.
	// The cookie is also re-sent when it only arrived through the header, which
	// repairs a browser that lost it.
	const viaCookie = parseCookies(req)[SESSION_COOKIE] === token;
	if (expires - now < SESSION_TTL - 3_600_000) {
		db.prepare('UPDATE sessions SET expires = ? WHERE hash = ?').run(now + SESSION_TTL, sha(token));
		if (res && !res.headersSent) setCookie(req, res, token, SESSION_TTL / 1000);
	} else if (!viaCookie && res && !res.headersSent) {
		setCookie(req, res, token, SESSION_TTL / 1000);
	}
	if (now - user.last_seen > 60_000)
		db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now, user.id);
	// An account with no role at all (a restored database, a deleted role, an
	// older Google sign-in) could not send anywhere and got "You cannot chat in
	// this channel". Everyone with a finished profile is at least a Member.
	if (user.profile_done && !rolesOf(db, user.id).length) grantRole(db, user.id, 'Member');
	return makeViewer(db, user as UserRow);
}

const has = (viewer: Viewer, perm: string) =>
	viewer.perms.has('admin') || viewer.perms.has(perm);

function requireUser(viewer: Viewer) {
	if (!viewer.user) fail(401, 'Sign in to do that.');
	return viewer.user as UserRow;
}
function requireProfile(viewer: Viewer) {
	const user = requireUser(viewer);
	if (!user.profile_done) fail(403, 'Finish creating your profile first.');
	return user;
}

function overridesFor(db: Db, channelId: number, viewer: Viewer) {
	if (!viewer.roles.length) return [];
	const marks = viewer.roles.map(() => '?').join(',');
	return db
		.prepare(
			`SELECT can_view, can_send FROM channel_roles WHERE channel_id = ? AND role_id IN (${marks})`
		)
		.all(channelId, ...viewer.roles.map((r) => r.id)) as unknown as {
		can_view: number | null;
		can_send: number | null;
	}[];
}

// An override of 1 from any of your roles allows; otherwise a 0 denies; otherwise the default.
function decide(values: (number | null)[], fallback: boolean) {
	if (values.some((v) => v === 1)) return true;
	if (values.some((v) => v === 0)) return false;
	return fallback;
}

// Guests (and people who have not finished their profile) can see every
// ordinary channel, read-only. Staff channels and channels a role gate hides
// (like #trusted-general) stay hidden. Before this, guests saw only three
// channels, so any dropped session made the rest vanish and reappear.
function guestCanView(db: Db, channel: ChannelRow) {
	if (channel.public_read === 1) return true;
	if (channel.staff) return false;
	const gated = db
		.prepare('SELECT 1 FROM channel_roles WHERE channel_id = ? AND can_view = 0 LIMIT 1')
		.get(channel.id);
	return !gated;
}

function canView(db: Db, viewer: Viewer, channel: ChannelRow) {
	if (!viewer.user) return guestCanView(db, channel);
	if (!viewer.user.profile_done) return guestCanView(db, channel);
	const base = channel.staff ? has(viewer, 'view_staff') : true;
	return decide(
		overridesFor(db, channel.id, viewer).map((o) => o.can_view),
		base || channel.public_read === 1
	);
}

const lockdown = (db: Db) =>
	(db.prepare("SELECT value FROM settings WHERE key = 'lockdown'").get() as
		| { value: string }
		| undefined)?.value === '1';

function canSend(db: Db, viewer: Viewer, channel: ChannelRow) {
	const user = viewer.user;
	if (!user || !user.profile_done || user.banned) return false;
	if (user.muted_until > Date.now()) return false;
	if (!canView(db, viewer, channel)) return false;
	const staffer = has(viewer, 'post_readonly');
	if ((channel.readonly || channel.locked) && !staffer) return false;
	if (lockdown(db) && !has(viewer, 'bypass_slowmode')) return false;
	return decide(
		overridesFor(db, channel.id, viewer).map((o) => o.can_send),
		has(viewer, 'send')
	);
}

/** Why this person cannot post in a channel, in plain words (empty when they can). */
function sendBlockReason(db: Db, viewer: Viewer, channel: ChannelRow) {
	const user = viewer.user;
	if (!user) return 'Sign in to chat.';
	if (!user.profile_done) return 'Finish creating your profile to chat.';
	if (user.muted_until > Date.now()) return `You are muted for ${fmtDuration(user.muted_until - Date.now())}.`;
	if (!canView(db, viewer, channel)) return 'You cannot see this channel.';
	if ((channel.readonly || channel.locked) && !has(viewer, 'post_readonly')) return 'Only staff can post here.';
	if (lockdown(db) && !has(viewer, 'bypass_slowmode')) return 'Chat is in lockdown right now.';
	if (!canSend(db, viewer, channel)) return 'Your roles do not let you post in this channel.';
	return '';
}

function channelById(db: Db, id: unknown) {
	return db.prepare('SELECT * FROM channels WHERE id = ?').get(num(id)) as unknown as
		| ChannelRow
		| undefined;
}

function visibleChannels(db: Db, viewer: Viewer) {
	const all = db
		.prepare('SELECT * FROM channels ORDER BY position, id')
		.all() as unknown as ChannelRow[];
	return all.filter((c) => canView(db, viewer, c));
}

function userRank(db: Db, userId: number) {
	const row = db
		.prepare(
			`SELECT MAX(r.rank) AS rank FROM roles r JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?`
		)
		.get(userId) as { rank: number | null };
	return row.rank ?? 0;
}

function audit(db: Db, actor: UserRow | null, action: string, target = '', detail = '') {
	db.prepare(
		'INSERT INTO audit (actor_id, action, target, detail, created) VALUES (?, ?, ?, ?, ?)'
	).run(actor?.id ?? null, action, target.slice(0, 120), detail.slice(0, 400), Date.now());
}

function grantRole(db: Db, userId: number, roleName: string) {
	const role = db.prepare('SELECT id FROM roles WHERE name = ?').get(roleName) as
		| { id: number }
		| undefined;
	if (role)
		db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(
			userId,
			role.id
		);
}

function ownerExists(db: Db) {
	return !!db
		.prepare(
			`SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.name = 'Owner' LIMIT 1`
		)
		.get();
}

function grantStartingRoles(db: Db, user: UserRow) {
	grantRole(db, user.id, 'Member');
	if (ownerEmails().includes(user.email.toLowerCase()) && !ownerExists(db)) {
		grantRole(db, user.id, 'Owner');
		audit(db, user, 'owner.claimed', user.email);
	}
}

/* ---------- password reset (one-time codes) ---------- */

const RESET_TTL = 30 * 60_000;
const RESET_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

/** Email goes out through Resend (https://resend.com) when RESEND_API_KEY and MAIL_FROM are set. */
const mailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
async function sendMail(to: string, subject: string, text: string) {
	try {
		const reply = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text }),
			signal: AbortSignal.timeout(10_000),
		});
		return reply.ok;
	} catch {
		return false;
	}
}

function makeResetCode(db: Db, userId: number) {
	let code = '';
	for (const byte of randomBytes(8)) code += RESET_ALPHABET[byte % RESET_ALPHABET.length];
	db.prepare(
		'INSERT INTO password_resets (user_id, hash, expires, tries) VALUES (?, ?, ?, 0) ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, expires = excluded.expires, tries = 0'
	).run(userId, sha(code), Date.now() + RESET_TTL);
	return code;
}

/* ---------- sessions ---------- */

function startSession(
	db: Db,
	req: IncomingMessage,
	res: ServerResponse,
	user: UserRow,
	remember: boolean
) {
	const token = randomBytes(32).toString('hex');
	// People kept getting signed out, so every session is a long, renewing one;
	// "remember" no longer shortens it. Signing out is explicit.
	void remember;
	const ttl = SESSION_TTL;
	db.prepare('INSERT INTO sessions (hash, user_id, created, expires) VALUES (?, ?, ?, ?)').run(
		sha(token),
		user.id,
		Date.now(),
		Date.now() + ttl
	);
	setCookie(req, res, token, ttl / 1000);
	return token;
}

const HEX = /^#[0-9a-f]{6}$/i;
const FONT_IDS = ['default', 'rounded', 'serif', 'mono', 'cursive'];
/** The saved card look, cleaned. Anything unexpected falls back to nothing. */
function cleanLook(raw: unknown) {
	const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const color = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
	return {
		top: color(o.top, '#14b8a6'),
		bottom: color(o.bottom, '#0d2b24'),
		nameMode: o.nameMode === 'gradient' ? 'gradient' : 'solid',
		nameA: color(o.nameA, '#ffffff'),
		nameB: color(o.nameB, '#4ade80'),
		glow: o.glow === true,
		font: FONT_IDS.includes(String(o.font)) ? String(o.font) : 'default',
	};
}
function parseLook(text: string | null | undefined) {
	if (!text) return null;
	try {
		return cleanLook(JSON.parse(text));
	} catch {
		return null;
	}
}

function meJson(db: Db, viewer: Viewer) {
	const user = viewer.user;
	return {
		user: user
			? {
					id: user.id,
					email: user.email,
					username: user.username,
					display: user.display || user.username,
					hue: user.hue,
					bio: user.bio ?? '',
					pronouns: user.pronouns ?? '',
					avatar: user.avatar || null,
					banner: user.banner || null,
					look: parseLook(user.look),
					profileDone: !!user.profile_done,
					joined: user.created,
					hasPassword: !!user.pass,
					viaGoogle: !!user.google,
					mutedUntil: user.muted_until > Date.now() ? user.muted_until : 0,
					roles: viewer.roles.map((r) => ({ id: r.id, name: r.name, color: r.color, badge: r.badge })),
					rank: viewer.rank,
				}
			: null,
		perms: viewer.perms.has('admin') ? [...PERMS] : [...viewer.perms],
		google: googleClientId() || null,
		lockdown: lockdown(db),
		minPassword: MIN_PASSWORD,
	};
}

const emailPattern = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;
function normalizeEmail(value: unknown) {
	const email = str(value, 254).trim().toLowerCase();
	if (!emailPattern.test(email)) fail(400, 'Enter a valid email address.');
	return email;
}

const userByEmail = (db: Db, email: string) =>
	db.prepare('SELECT * FROM users WHERE email = ?').get(email) as unknown as
		| UserRow
		| undefined;

function newUser(db: Db, email: string, pass: string | null, google: boolean) {
	const hue = Math.floor(Math.random() * 360);
	const result = db
		.prepare('INSERT INTO users (email, pass, google, hue, created) VALUES (?, ?, ?, ?, ?)')
		.run(email, pass, google ? 1 : 0, hue, Date.now());
	const user = db.prepare('SELECT * FROM users WHERE id = ?').get(
		Number(result.lastInsertRowid)
	) as unknown as UserRow;
	grantStartingRoles(db, user);
	return user;
}

/* ---------- messages ---------- */

interface PublicUser {
	id: number;
	username: string;
	display: string;
	hue: number;
	avatar: string | null;
	color: string;
	badges: { name: string; badge: string; color: string }[];
}

function publicUsers(db: Db, ids: number[]) {
	const out = new Map<number, PublicUser>();
	if (!ids.length) return out;
	const marks = ids.map(() => '?').join(',');
	const users = db
		.prepare(`SELECT id, username, display, hue, avatar FROM users WHERE id IN (${marks})`)
		.all(...ids) as unknown as Pick<UserRow, 'id' | 'username' | 'display' | 'hue' | 'avatar'>[];
	const roles = db
		.prepare(
			`SELECT ur.user_id, r.name, r.color, r.badge, r.rank FROM user_roles ur
			 JOIN roles r ON r.id = ur.role_id WHERE ur.user_id IN (${marks}) ORDER BY r.rank DESC`
		)
		.all(...ids) as unknown as { user_id: number; name: string; color: string; badge: string; rank: number }[];
	for (const u of users) {
		const mine = roles.filter((r) => r.user_id === u.id);
		out.set(u.id, {
			id: u.id,
			username: u.username ?? 'unknown',
			display: u.display || u.username || 'unknown',
			hue: u.hue,
			avatar: u.avatar || null,
			color: mine[0]?.color ?? '#e6fff6',
			badges: mine
				.filter((r) => r.badge)
				.slice(0, 3)
				.map((r) => ({ name: r.name, badge: r.badge, color: r.color })),
		});
	}
	return out;
}

function hydrate(db: Db, rows: MessageRow[], viewer: Viewer) {
	if (!rows.length) return [];
	const users = publicUsers(
		db,
		[...new Set(rows.map((r) => r.user_id).filter((id): id is number => id !== null))]
	);
	const ids = rows.map((r) => r.id);
	const marks = ids.map(() => '?').join(',');
	const reactions = db
		.prepare(
			`SELECT message_id, emoji, COUNT(*) AS n, MAX(user_id = ?) AS me FROM reactions
			 WHERE message_id IN (${marks}) GROUP BY message_id, emoji ORDER BY MIN(rowid)`
		)
		.all(viewer.user?.id ?? 0, ...ids) as unknown as { message_id: number; emoji: string; n: number; me: number }[];
	const replyIds = [...new Set(rows.map((r) => r.reply_to).filter((id): id is number => id !== null))];
	const replies = new Map<number, { id: number; name: string; text: string }>();
	if (replyIds.length) {
		const rm = replyIds.map(() => '?').join(',');
		const found = db
			.prepare(`SELECT id, user_id, content, deleted, attachment FROM messages WHERE id IN (${rm})`)
			.all(...replyIds) as unknown as Pick<MessageRow, 'id' | 'user_id' | 'content' | 'deleted' | 'attachment'>[];
		const authors = publicUsers(db, [...new Set(found.map((f) => f.user_id).filter((id): id is number => id !== null))]);
		for (const f of found)
			replies.set(f.id, {
				id: f.id,
				name: (f.user_id !== null && authors.get(f.user_id)?.display) || 'Aurora',
				text: f.deleted ? 'Message deleted' : f.content.slice(0, 90) || (f.attachment ? 'Image' : ''),
			});
	}
	return rows.map((row) => {
		if (row.deleted) return { id: row.id, ch: row.channel_id, rev: row.rev, deleted: true };
		return {
			id: row.id,
			ch: row.channel_id,
			rev: row.rev,
			kind: row.kind,
			content: row.content,
			created: row.created,
			att: row.attachment,
			reply: row.reply_to !== null ? (replies.get(row.reply_to) ?? null) : null,
			user: row.user_id !== null ? (users.get(row.user_id) ?? null) : null,
			reactions: reactions
				.filter((r) => r.message_id === row.id)
				.map((r) => ({ e: r.emoji, n: r.n, me: !!r.me })),
		};
	});
}

const nextRev = '(SELECT COALESCE(MAX(rev), 0) + 1 FROM messages)';
function bump(db: Db, messageId: number) {
	db.prepare(`UPDATE messages SET rev = ${nextRev} WHERE id = ?`).run(messageId);
}
function postMessage(
	db: Db,
	channelId: number,
	userId: number | null,
	kind: string,
	content: string,
	replyTo: number | null = null,
	attachment: string | null = null
) {
	const result = db
		.prepare(
			`INSERT INTO messages (channel_id, user_id, kind, content, reply_to, attachment, created, rev)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ${nextRev})`
		)
		.run(channelId, userId, kind, content, replyTo, attachment, Date.now());
	return Number(result.lastInsertRowid);
}

/* ---------- commands ---------- */

function parseDuration(text: string) {
	const match = /^(\d{1,6})([smhd])$/i.exec(text);
	if (!match) return 0;
	const unit = { s: 1000, m: 60_000, h: 3_600_000, d: DAY }[match[2].toLowerCase() as 's' | 'm' | 'h' | 'd'];
	return Math.min(Number(match[1]) * unit, 28 * DAY);
}
const fmtDuration = (ms: number) =>
	ms >= DAY ? `${Math.round(ms / DAY)}d` : ms >= 3_600_000 ? `${Math.round(ms / 3_600_000)}h` : ms >= 60_000 ? `${Math.round(ms / 60_000)}m` : `${Math.round(ms / 1000)}s`;

const HELP: [string, string, string?][] = [
	['/help', 'Show the commands you can use.'],
	['/me <action>', 'Say something about yourself, like /me waves.'],
	['/shrug [text]', 'Add a shrug to your message.'],
	['/nick <name>', 'Change your display name.'],
	['/mute @user 10m [reason]', 'Time a member out (30s to 28d).', 'mute'],
	['/unmute @user', 'End a timeout.', 'mute'],
	['/warn @user reason', 'Warn a member in the channel.', 'mute'],
	['/slowmode 10s|off', 'Slow this channel down.', 'mute'],
	['/clear 20', 'Delete the last messages here (up to 100).', 'mute'],
	['/kick @user', 'Sign a member out.', 'kick'],
	['/ban @user [reason]', 'Ban a member.', 'ban'],
	['/unban username', 'Lift a ban.', 'ban'],
	['/lock', 'Lock this channel (staff can still post).', 'manage_channels'],
	['/unlock', 'Unlock this channel.', 'manage_channels'],
	['/announce text', 'Post in #announcements.', 'post_readonly'],
	['/role add|remove @user role', 'Give or take a role.', 'manage_roles'],
	['/whois @user', 'See account details.', 'view_audit'],
	['/lockdown on|off', 'Only staff can chat while on.', 'admin'],
	['/resetpw @user', 'Make a one-time password reset code for a member.', 'admin'],
];

function targetUser(db: Db, token: string | undefined) {
	const name = (token ?? '').replace(/^@/, '');
	if (!name) fail(400, 'Say who, like @username.');
	const user = db.prepare('SELECT * FROM users WHERE username = ?').get(name) as unknown as UserRow | undefined;
	return user ?? fail(404, `No member called ${name}.`);
}

function guardTarget(db: Db, viewer: Viewer, target: UserRow) {
	const actor = requireUser(viewer);
	if (target.id === actor.id) fail(400, 'You cannot do that to yourself.');
	const rank = userRank(db, target.id);
	if (rank >= viewer.rank) fail(403, 'You cannot act on someone with the same or a higher rank.');
}

function runCommand(db: Db, viewer: Viewer, channel: ChannelRow, text: string, replyTo: number | null): { notice?: string } {
	const actor = requireProfile(viewer);
	const [raw, ...args] = text.slice(1).trim().split(/\s+/);
	const command = (raw ?? '').toLowerCase();
	const rest = args.join(' ');
	const need = (perm: string) => {
		if (!has(viewer, perm)) fail(403, 'You do not have permission for that command.');
	};
	const say = (content: string) => postMessage(db, channel.id, null, 'sys', content);
	const sendable = () => {
		if (!canSend(db, viewer, channel)) fail(403, 'You cannot chat in this channel right now.');
	};

	switch (command) {
		case 'help': {
			const lines = HELP.filter(([, , perm]) => !perm || has(viewer, perm)).map(([c, d]) => `${c}  -  ${d}`);
			return { notice: lines.join('\n') };
		}
		case 'me':
			sendable();
			if (!rest) fail(400, 'Try /me waves.');
			postMessage(db, channel.id, actor.id, 'me', clean(rest).slice(0, 500), replyTo);
			return {};
		case 'shrug':
			sendable();
			postMessage(db, channel.id, actor.id, 'msg', `${clean(rest).slice(0, 1900)} ¯\\_(ツ)_/¯`.trim(), replyTo);
			return {};
		case 'nick': {
			if (actor.muted_until > Date.now()) fail(403, 'You are muted right now.');
			if (limited(`nick:${actor.id}`, 3, 3_600_000)) fail(429, 'You can change your name 3 times an hour.');
			const name = clean(rest).trim();
			if (name.length < 2 || name.length > 24) fail(400, 'A display name is 2 to 24 characters.');
			db.prepare('UPDATE users SET display = ? WHERE id = ?').run(name, actor.id);
			return { notice: `Your display name is now ${name}.` };
		}
		case 'mute': {
			need('mute');
			const target = targetUser(db, args[0]);
			guardTarget(db, viewer, target);
			const ms = parseDuration(args[1] ?? '');
			if (!ms) fail(400, 'Use a time like 30s, 10m, 2h or 1d.');
			db.prepare('UPDATE users SET muted_until = ? WHERE id = ?').run(Date.now() + ms, target.id);
			audit(db, actor, 'mute', target.username ?? '', `${fmtDuration(ms)} ${args.slice(2).join(' ')}`);
			say(`${target.username} was muted for ${fmtDuration(ms)}.`);
			return {};
		}
		case 'unmute': {
			need('mute');
			const target = targetUser(db, args[0]);
			db.prepare('UPDATE users SET muted_until = 0 WHERE id = ?').run(target.id);
			audit(db, actor, 'unmute', target.username ?? '');
			return { notice: `${target.username} can chat again.` };
		}
		case 'warn': {
			need('mute');
			const target = targetUser(db, args[0]);
			guardTarget(db, viewer, target);
			const reason = clean(args.slice(1).join(' ')).slice(0, 200) || 'Please follow the rules.';
			audit(db, actor, 'warn', target.username ?? '', reason);
			say(`Warning for ${target.username}: ${reason}`);
			return {};
		}
		case 'slowmode': {
			need('mute');
			const value = (args[0] ?? '').toLowerCase();
			const seconds = value === 'off' || value === '0' ? 0 : Math.round(parseDuration(value) / 1000);
			if (value !== 'off' && value !== '0' && !seconds) fail(400, 'Use /slowmode 10s or /slowmode off.');
			if (seconds > 3600) fail(400, 'The longest slowmode is 1h.');
			db.prepare('UPDATE channels SET slowmode = ? WHERE id = ?').run(seconds, channel.id);
			audit(db, actor, 'slowmode', channel.name, String(seconds));
			say(seconds ? `Slowmode is ${seconds}s.` : 'Slowmode is off.');
			return {};
		}
		case 'clear': {
			need('mute');
			const count = Math.min(Math.max(Math.trunc(Number(args[0])) || 0, 1), 100);
			const ids = db
				.prepare('SELECT id FROM messages WHERE channel_id = ? AND deleted = 0 ORDER BY id DESC LIMIT ?')
				.all(channel.id, count) as unknown as { id: number }[];
			for (const { id } of ids) {
				db.prepare('UPDATE messages SET deleted = 1 WHERE id = ?').run(id);
				bump(db, id);
			}
			audit(db, actor, 'clear', channel.name, String(ids.length));
			return { notice: `Deleted ${ids.length} messages.` };
		}
		case 'kick': {
			need('kick');
			const target = targetUser(db, args[0]);
			guardTarget(db, viewer, target);
			db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
			leaveVoice(target.id);
			audit(db, actor, 'kick', target.username ?? '');
			say(`${target.username} was kicked.`);
			return {};
		}
		case 'ban': {
			need('ban');
			const target = targetUser(db, args[0]);
			guardTarget(db, viewer, target);
			const reason = clean(args.slice(1).join(' ')).slice(0, 200);
			db.prepare('UPDATE users SET banned = 1, ban_reason = ? WHERE id = ?').run(reason, target.id);
			db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
			leaveVoice(target.id);
			audit(db, actor, 'ban', target.username ?? '', reason);
			say(`${target.username} was banned.`);
			return {};
		}
		case 'unban': {
			need('ban');
			const target = targetUser(db, args[0]);
			db.prepare("UPDATE users SET banned = 0, ban_reason = '' WHERE id = ?").run(target.id);
			audit(db, actor, 'unban', target.username ?? '');
			return { notice: `${target.username} is unbanned.` };
		}
		case 'lock':
		case 'unlock': {
			need('manage_channels');
			db.prepare('UPDATE channels SET locked = ? WHERE id = ?').run(command === 'lock' ? 1 : 0, channel.id);
			audit(db, actor, command, channel.name);
			say(command === 'lock' ? 'This channel is locked.' : 'This channel is unlocked.');
			return {};
		}
		case 'announce': {
			need('post_readonly');
			const body = clean(rest).slice(0, 2000);
			if (!body) fail(400, 'Write the announcement after /announce.');
			const target = db.prepare("SELECT id FROM channels WHERE name = 'announcements'").get() as { id: number } | undefined;
			if (!target) fail(404, 'There is no #announcements channel.');
			postMessage(db, (target as { id: number }).id, actor.id, 'msg', body);
			audit(db, actor, 'announce', 'announcements', body.slice(0, 100));
			return { notice: 'Posted in #announcements.' };
		}
		case 'role': {
			need('manage_roles');
			const action = (args[0] ?? '').toLowerCase();
			if (action !== 'add' && action !== 'remove') fail(400, 'Use /role add @user role or /role remove @user role.');
			const target = targetUser(db, args[1]);
			guardTarget(db, viewer, target);
			const roleName = args.slice(2).join(' ');
			const role = db.prepare('SELECT * FROM roles WHERE name = ?').get(roleName) as unknown as RoleRow | undefined;
			if (!role) return fail(404, `There is no role called ${roleName}.`);
			if (role.name.toLowerCase() === 'owner') fail(403, 'The Owner role cannot be handed out.');
			if (role.rank >= viewer.rank) fail(403, 'You can only manage roles below your own rank.');
			if (action === 'add') {
				db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(target.id, role.id);
			} else {
				db.prepare('DELETE FROM user_roles WHERE user_id = ? AND role_id = ?').run(target.id, role.id);
			}
			audit(db, actor, `role.${action}`, target.username ?? '', role.name);
			return { notice: `${action === 'add' ? 'Gave' : 'Removed'} ${role.name} ${action === 'add' ? 'to' : 'from'} ${target.username}.` };
		}
		case 'resetpw': {
			need('admin');
			const target = targetUser(db, args[0]);
			guardTarget(db, viewer, target);
			if (!target.pass) fail(400, `${target.username} signs in with Google, so there is no password to reset.`);
			const code = makeResetCode(db, target.id);
			audit(db, actor, 'resetpw', target.username ?? '');
			return { notice: `Reset code for ${target.username}: ${code} (works for 30 minutes). Send it to them privately. They press Forgot password? on the sign-in card, enter their email, this code and a new password.` };
		}
		case 'whois': {
			need('view_audit');
			const target = targetUser(db, args[0]);
			const roles = rolesOf(db, target.id).map((r) => r.name).join(', ') || 'none';
			return {
				notice: `${target.username}: ${target.email}, joined ${new Date(target.created).toISOString().slice(0, 10)}, roles ${roles}${target.banned ? ', BANNED' : ''}${target.muted_until > Date.now() ? ', muted' : ''}`,
			};
		}
		case 'lockdown': {
			need('admin');
			const on = (args[0] ?? '').toLowerCase() === 'on';
			if (!on && (args[0] ?? '').toLowerCase() !== 'off') fail(400, 'Use /lockdown on or /lockdown off.');
			db.prepare("INSERT INTO settings (key, value) VALUES ('lockdown', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(on ? '1' : '0');
			audit(db, actor, 'lockdown', on ? 'on' : 'off');
			say(on ? 'Chat is in lockdown. Only staff can post.' : 'Lockdown is over.');
			return {};
		}
		default:
			return fail(404, `Unknown command /${command}. Try /help.`);
	}
}

/* ---------- uploads ---------- */

function sniffImage(buffer: Buffer): string | null {
	if (buffer.length < 12) return null;
	if (buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
	if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
	if (buffer.subarray(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
	if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
	return null;
}

/* ---------- admin ---------- */

const hexColor = (value: unknown, fallback = '#e6fff6') => {
	const text = str(value, 7);
	return /^#[0-9a-f]{6}$/i.test(text) ? text : fallback;
};

function adminOverview(db: Db, viewer: Viewer) {
	if (
		!has(viewer, 'manage_roles') &&
		!has(viewer, 'view_audit') &&
		!has(viewer, 'ban') &&
		!has(viewer, 'delete_others') &&
		!has(viewer, 'mute')
	)
		fail(403, 'Staff only.');
	const roles = (db.prepare('SELECT * FROM roles ORDER BY rank DESC').all() as unknown as RoleRow[]).map((r) => ({
		id: r.id,
		name: r.name,
		color: r.color,
		badge: r.badge,
		rank: r.rank,
		perms: JSON.parse(r.perms),
		builtin: !!r.builtin,
	}));
	const seeEmail = has(viewer, 'view_audit');
	const users = (db.prepare('SELECT * FROM users WHERE profile_done = 1 ORDER BY id DESC LIMIT 300').all() as unknown as UserRow[]).map((u) => ({
		id: u.id,
		username: u.username,
		email: seeEmail ? u.email : '',
		banned: !!u.banned,
		muted: u.muted_until > Date.now(),
		roles: rolesOf(db, u.id).map((r) => r.id),
		rank: userRank(db, u.id),
	}));
	const channels = (db.prepare('SELECT * FROM channels ORDER BY position, id').all() as unknown as ChannelRow[]).map((c) => ({
		...c,
		overrides: db
			.prepare('SELECT role_id AS role, can_view AS view, can_send AS send FROM channel_roles WHERE channel_id = ?')
			.all(c.id),
	}));
	const log = has(viewer, 'view_audit')
		? (db
				.prepare(
					`SELECT a.id, a.action, a.target, a.detail, a.created, u.username AS actor
					 FROM audit a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.id DESC LIMIT 100`
				)
				.all())
		: [];
	const reports =
		has(viewer, 'delete_others') || has(viewer, 'mute') || has(viewer, 'view_audit')
			? db
					.prepare(
						`SELECT r.id, r.message_id AS messageId, r.reason, r.snapshot, r.created,
						        c.name AS channel, rp.username AS reporter, au.username AS author, r.author_id AS authorId
						 FROM reports r
						 LEFT JOIN channels c ON c.id = r.channel_id
						 LEFT JOIN users rp ON rp.id = r.reporter_id
						 LEFT JOIN users au ON au.id = r.author_id
						 WHERE r.resolved = 0 ORDER BY r.id DESC LIMIT 100`
					)
					.all()
			: [];
	return { roles, users, channels, audit: log, reports, perms: PERMS };
}

/* ---------- presence and voice (in memory, gone when the server restarts) ---------- */

const ONLINE_MS = 90_000; // a heartbeat this recent means "online"
const ONLINE_FALLBACK_MS = 150_000; // used when the server has not heard a heartbeat yet
const VOICE_STALE_MS = 15_000; // no voice poll for this long and you are out of the room
const VOICE_MAX = 8; // calls are peer to peer, so the room size is capped
const VIEWS = new Set(['home', 'site', 'games', 'music', 'manga', 'extensions', 'chat']);

interface Presence {
	at: number;
	view: string;
	detail: string;
	share: boolean;
	away: boolean;
}
const presence = new Map<number, Presence>();

interface VoiceMember {
	at: number;
	joined: number;
	muted: boolean;
	deaf: boolean;
	queue: { from: number; data: Json }[];
}
const voiceRooms = new Map<number, Map<number, VoiceMember>>();

function sweepVoice() {
	const now = Date.now();
	for (const [id, room] of voiceRooms) {
		for (const [userId, member] of room)
			if (now - member.at > VOICE_STALE_MS) room.delete(userId);
		if (!room.size) voiceRooms.delete(id);
	}
}
function leaveVoice(userId: number) {
	for (const [id, room] of voiceRooms) {
		room.delete(userId);
		if (!room.size) voiceRooms.delete(id);
	}
}
function voiceChannelOf(userId: number) {
	for (const [id, room] of voiceRooms) if (room.has(userId)) return id;
	return 0;
}

/** STUN by default. Set AURORA_ICE_SERVERS to a JSON list to add a TURN server. */
function iceServers(): unknown[] {
	const raw = process.env.AURORA_ICE_SERVERS;
	if (raw) {
		try {
			const parsed = JSON.parse(raw);
			if (Array.isArray(parsed)) return parsed.slice(0, 8);
		} catch {
			// fall through to the default
		}
	}
	return [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
}

function voiceMembers(db: Db, channelId: number) {
	const room = voiceRooms.get(channelId);
	if (!room) return [];
	const pub = publicUsers(db, [...room.keys()]);
	return [...room.entries()]
		.sort((a, b) => a[1].joined - b[1].joined)
		.flatMap(([userId, member]) => {
			const user = pub.get(userId);
			return user
				? [
						{
							id: user.id,
							username: user.username,
							display: user.display,
							hue: user.hue,
							color: user.color,
							muted: member.muted || member.deaf,
							deaf: member.deaf,
						},
					]
				: [];
		});
}

/** Who is in each voice channel this viewer can see, by channel id. */
function voiceOccupants(db: Db, visible: ChannelRow[]) {
	sweepVoice();
	const out: Record<number, ReturnType<typeof voiceMembers>> = {};
	for (const channel of visible)
		if (channel.kind === 'voice' && voiceRooms.has(channel.id))
			out[channel.id] = voiceMembers(db, channel.id);
	return out;
}

/** A channel whose name everyone signed in can see (so it is fine to show it as an activity). */
const isOpenChannel = (db: Db, channel: ChannelRow) =>
	!channel.staff &&
	!db.prepare('SELECT 1 FROM channel_roles WHERE channel_id = ? AND can_view = 0').get(channel.id);

function activityText(db: Db, p: Presence | undefined): string | null {
	if (!p || !p.share || !p.at) return null;
	if (p.away) return 'Away';
	switch (p.view) {
		case 'games':
			return p.detail ? `Playing ${p.detail}` : 'Browsing games';
		case 'music':
			return p.detail ? `Listening to ${p.detail}` : 'Listening to music';
		case 'manga':
			return p.detail ? `Reading ${p.detail}` : 'Browsing manga';
		case 'extensions':
			return 'Browsing extensions';
		case 'site':
			return 'Browsing the web';
		case 'chat': {
			const channel = p.detail ? channelById(db, p.detail) : undefined;
			return channel && isOpenChannel(db, channel) ? `Chatting in #${channel.name}` : 'In chat';
		}
		default:
			return 'On Home';
	}
}

interface MemberInfo {
	id: number;
	username: string;
	display: string;
	hue: number;
	color: string;
	badges: PublicUser['badges'];
	roles: { name: string; color: string; rank: number }[];
	top: { name: string; color: string; rank: number } | null;
	rank: number;
	online: boolean;
	joined: number;
	activity: string | null;
	voice: string | null;
}

function memberInfo(db: Db, viewer: Viewer, ids: number[]): MemberInfo[] {
	if (!ids.length) return [];
	const marks = ids.map(() => '?').join(',');
	const rows = db
		.prepare(`SELECT id, last_seen, created FROM users WHERE id IN (${marks}) AND profile_done = 1 AND banned = 0`)
		.all(...ids) as unknown as { id: number; last_seen: number; created: number }[];
	const pub = publicUsers(db, rows.map((r) => r.id));
	const roleRows = db
		.prepare(
			`SELECT ur.user_id, r.name, r.color, r.rank FROM user_roles ur
			 JOIN roles r ON r.id = ur.role_id WHERE ur.user_id IN (${marks}) ORDER BY r.rank DESC`
		)
		.all(...ids) as unknown as { user_id: number; name: string; color: string; rank: number }[];
	const visible = new Map(visibleChannels(db, viewer).map((c) => [c.id, c.name]));
	const now = Date.now();
	const out: MemberInfo[] = [];
	for (const row of rows) {
		const user = pub.get(row.id);
		if (!user) continue;
		const mine = roleRows.filter((r) => r.user_id === row.id).map(({ name, color, rank }) => ({ name, color, rank }));
		const p = presence.get(row.id);
		const online = p ? p.at > 0 && now - p.at < ONLINE_MS : now - row.last_seen < ONLINE_FALLBACK_MS;
		const room = online ? voiceChannelOf(row.id) : 0;
		const top = mine[0] && mine[0].rank > 10 ? mine[0] : null;
		out.push({
			...user,
			roles: mine,
			top,
			rank: mine[0]?.rank ?? 0,
			online,
			joined: row.created,
			activity: online ? activityText(db, p) : null,
			voice: room && visible.has(room) ? (visible.get(room) as string) : null,
		});
	}
	return out;
}

/* ---------- the router ---------- */

async function route(db: Db, req: IncomingMessage, res: ServerResponse, rest: string, url: URL) {
	const method = req.method ?? 'GET';
	const viewer = viewerFor(db, req, res);
	const ip = clientKey(req);

	if (method === 'GET' && rest === '/me') return send(res, 200, meJson(db, viewer));

	if (method === 'POST' && rest === '/check') {
		if (limited(`check:${ip}`, 20, 60_000)) fail(429, 'Slow down a little.');
		const email = normalizeEmail((await readJson(req)).email);
		const user = userByEmail(db, email);
		return send(res, 200, { exists: !!user, google: !!user?.google && !user.pass });
	}

	if (method === 'POST' && rest === '/signup') {
		if (limited(`signup:${ip}`, 5, 3_600_000)) fail(429, 'Too many new accounts from here. Try again later.');
		const body = await readJson(req);
		const email = normalizeEmail(body.email);
		const password = str(body.password, 200);
		if (password.length < MIN_PASSWORD) fail(400, `Use at least ${MIN_PASSWORD} characters.`);
		if (userByEmail(db, email)) fail(409, 'That email already has an account. Sign in instead.');
		const user = newUser(db, email, await hashPassword(password), false);
		const session = startSession(db, req, res, user, body.remember !== false);
		return send(res, 200, { ...meJson(db, makeViewer(db, user)), session });
	}

	if (method === 'POST' && rest === '/login') {
		const body = await readJson(req);
		const email = normalizeEmail(body.email);
		if (limited(`login:${ip}`, 12, 600_000) || limited(`login:${email}`, 8, 600_000))
			fail(429, 'Too many tries. Wait a few minutes.');
		const user = userByEmail(db, email);
		const ok = await checkPassword(str(body.password, 200), user?.pass ?? null);
		if (!user || !ok) {
			if (user && !user.pass) fail(401, 'This account uses Google. Use Continue with Google.');
			fail(401, 'Wrong email or password.');
		}
		const found = user as UserRow;
		if (found.banned) fail(403, `This account is banned.${found.ban_reason ? ` Reason: ${found.ban_reason}` : ''}`);
		grantStartingRoles(db, found);
		const session = startSession(db, req, res, found, body.remember !== false);
		return send(res, 200, { ...meJson(db, makeViewer(db, found)), session });
	}

	if (method === 'POST' && rest === '/forgot') {
		const email = normalizeEmail((await readJson(req)).email);
		if (limited(`forgot:${ip}`, 6, 600_000) || limited(`forgot:${email}`, 3, 3_600_000))
			fail(429, 'Too many reset requests. Try again in a while.');
		const user = userByEmail(db, email);
		// The reply is the same whether or not the email has an account.
		if (user && user.pass && !user.banned && mailConfigured()) {
			const code = makeResetCode(db, user.id);
			await sendMail(
				user.email,
				'Your Aurora reset code',
				`Your Aurora password reset code is ${code}\n\nIt works for 30 minutes. If you did not ask for it, ignore this email and your password stays the same.`
			);
		}
		return send(res, 200, { ok: true, mail: mailConfigured() });
	}

	if (method === 'POST' && rest === '/reset') {
		const body = await readJson(req);
		const email = normalizeEmail(body.email);
		if (limited(`reset:${ip}`, 15, 600_000) || limited(`reset:${email}`, 10, 600_000))
			fail(429, 'Too many tries. Wait a few minutes.');
		const password = str(body.password, 200);
		if (password.length < MIN_PASSWORD) fail(400, `Use at least ${MIN_PASSWORD} characters.`);
		const code = str(body.code, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
		const user = userByEmail(db, email);
		const row = user
			? (db.prepare('SELECT * FROM password_resets WHERE user_id = ?').get(user.id) as unknown as { hash: string; expires: number; tries: number } | undefined)
			: undefined;
		if (!user || !row || row.expires < Date.now() || row.tries >= 5) {
			if (user && row && (row.expires < Date.now() || row.tries >= 5)) db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);
			fail(400, 'That code is wrong or has expired. Ask for a new one.');
		}
		const found = user as UserRow;
		if (sha(code) !== (row as { hash: string }).hash) {
			db.prepare('UPDATE password_resets SET tries = tries + 1 WHERE user_id = ?').run(found.id);
			fail(400, 'That code is wrong or has expired. Ask for a new one.');
		}
		if (found.banned) fail(403, 'This account is banned.');
		db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(await hashPassword(password), found.id);
		db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(found.id);
		db.prepare('DELETE FROM sessions WHERE user_id = ?').run(found.id);
		audit(db, found, 'password.reset', found.username ?? found.email);
		grantStartingRoles(db, found);
		const session = startSession(db, req, res, found, body.remember !== false);
		return send(res, 200, { ...meJson(db, makeViewer(db, found)), session });
	}

	if (method === 'POST' && rest === '/google') {
		const clientId = googleClientId();
		if (!clientId) fail(404, 'Google sign-in is not set up.');
		if (limited(`google:${ip}`, 20, 600_000)) fail(429, 'Too many tries. Wait a few minutes.');
		const body = await readJson(req);
		let info: Json = {};
		try {
			const reply = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(str(body.credential, 4000))}`, { signal: AbortSignal.timeout(8000) });
			if (reply.ok) info = (await reply.json()) as Json;
		} catch {
			// handled below
		}
		if (info.aud !== clientId || String(info.email_verified) !== 'true' || Number(info.exp) * 1000 < Date.now() || typeof info.email !== 'string')
			fail(401, 'Google could not verify you.');
		const email = normalizeEmail(info.email);
		let user = userByEmail(db, email);
		if (user?.banned) fail(403, 'This account is banned.');
		user ??= newUser(db, email, null, true);
		grantStartingRoles(db, user);
		const session = startSession(db, req, res, user, true);
		return send(res, 200, { ...meJson(db, makeViewer(db, user)), session });
	}

	if (method === 'POST' && rest === '/logout') {
		for (const token of sessionTokens(req)) db.prepare('DELETE FROM sessions WHERE hash = ?').run(sha(token));
		setCookie(req, res, '', 0);
		return send(res, 200, { ok: true });
	}

	if (method === 'POST' && rest === '/profile') {
		const user = requireUser(viewer);
		if (user.profile_done) fail(400, 'Your profile is already set up.');
		const body = await readJson(req);
		const username = str(body.username, 40).trim();
		if (!/^[a-z0-9_.]{3,20}$/i.test(username)) fail(400, 'Usernames are 3 to 20 letters, numbers, dots or underscores.');
		if (RESERVED.has(username.toLowerCase())) fail(400, 'That username is reserved.');
		const display = clean(str(body.display, 60)).trim().slice(0, 24);
		if (body.over13 !== true) fail(400, 'You must be 13 or older.');
		if (body.rules !== true) fail(400, 'Agree to follow the rules to continue.');
		if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) fail(409, 'That username is taken.');
		db.prepare('UPDATE users SET username = ?, display = ?, profile_done = 1 WHERE id = ?').run(username, display, user.id);
		const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
		return send(res, 200, meJson(db, makeViewer(db, updated)));
	}

	/* ----- account settings (the Account panel) ----- */

	if (method === 'POST' && rest === '/account/display') {
		const user = requireProfile(viewer);
		if (limited(`display:${user.id}`, 6, 3_600_000)) fail(429, 'You can change your display name a few times an hour.');
		const body = await readJson(req);
		const display = clean(str(body.display, 60)).trim().slice(0, 24);
		if (!display) fail(400, 'Enter a display name.');
		db.prepare('UPDATE users SET display = ? WHERE id = ?').run(display, user.id);
		const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
		return send(res, 200, meJson(db, makeViewer(db, updated)));
	}

	/* ----- profile: bio, pronouns, avatar, banner, card look ----- */

	if (method === 'POST' && rest === '/account/profile') {
		const user = requireProfile(viewer);
		if (limited(`prof:${user.id}`, 30, 600_000)) fail(429, 'Slow down a little.');
		const body = await readJson(req);
		if (typeof body.bio === 'string')
			db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(clean(body.bio).slice(0, 190).trim(), user.id);
		if (typeof body.pronouns === 'string')
			db.prepare('UPDATE users SET pronouns = ? WHERE id = ?').run(clean(body.pronouns).replace(/\s+/g, ' ').slice(0, 20).trim(), user.id);
		if (typeof body.banner === 'string' || body.banner === null) {
			const value = body.banner === null || body.banner === '' ? '' : HEX.test(String(body.banner)) ? String(body.banner).toLowerCase() : null;
			if (value === null) fail(400, 'Pick a color.');
			db.prepare('UPDATE users SET banner = ? WHERE id = ?').run(value, user.id);
		}
		if (body.avatar === null) db.prepare("UPDATE users SET avatar = '' WHERE id = ?").run(user.id);
		if (body.look !== undefined) db.prepare('UPDATE users SET look = ? WHERE id = ?').run(body.look === null ? '' : JSON.stringify(cleanLook(body.look)), user.id);
		const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
		return send(res, 200, meJson(db, makeViewer(db, updated)));
	}

	// Raw image body, like /chat/upload. ?as=avatar or ?as=banner stores it on the profile.
	if (method === 'POST' && rest === '/account/image') {
		const user = requireProfile(viewer);
		const kind = url.searchParams.get('as');
		if (kind !== 'avatar' && kind !== 'banner') fail(400, 'Pick avatar or banner.');
		if (limited(`pimg:${user.id}`, 12, 3_600_000)) fail(429, 'Too many picture changes. Try again later.');
		const data = await readBody(req, MAX_UPLOAD);
		const mime = sniffImage(data);
		if (!mime) fail(400, 'Upload a PNG, JPEG, GIF or WebP image (3 MB max).');
		const id = randomBytes(16).toString('hex');
		writeFileSync(join(dataDir(), 'uploads', id), data);
		db.prepare('INSERT INTO uploads (id, user_id, mime, size, created) VALUES (?, ?, ?, ?, ?)').run(id, user.id, mime, data.length, Date.now());
		db.prepare(`UPDATE users SET ${kind} = ? WHERE id = ?`).run(kind === 'banner' ? `img:${id}` : id, user.id);
		const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
		return send(res, 200, meJson(db, makeViewer(db, updated)));
	}

	if (method === 'GET' && rest.startsWith('/profile/view/')) {
		const name = decodeURIComponent(rest.slice('/profile/view/'.length)).replace(/^@/, '');
		const found = db.prepare('SELECT * FROM users WHERE username = ? AND profile_done = 1 AND banned = 0').get(name) as unknown as UserRow | undefined;
		if (!found) fail(404, 'No one has that username.');
		const them = found as UserRow;
		const pub = publicUsers(db, [them.id]).get(them.id);
		return send(res, 200, {
			user: {
				...pub,
				bio: them.bio,
				pronouns: them.pronouns,
				banner: them.banner || null,
				look: parseLook(them.look),
				joined: them.created,
				online: Date.now() - them.last_seen < 120_000,
			},
		});
	}

	if (method === 'POST' && rest === '/account/password') {
		const user = requireUser(viewer);
		if (limited(`pw:${user.id}`, 8, 600_000)) fail(429, 'Too many tries. Wait a few minutes.');
		const body = await readJson(req);
		const next = str(body.password, 200);
		if (next.length < MIN_PASSWORD) fail(400, `Use at least ${MIN_PASSWORD} characters.`);
		if (user.pass && !(await checkPassword(str(body.current, 200), user.pass)))
			fail(403, 'Your current password is not right.');
		db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(await hashPassword(next), user.id);
		// Other devices are signed out; this one stays signed in.
		const keep = sessionTokens(req).map(sha);
		const mine = db.prepare('SELECT hash FROM sessions WHERE user_id = ?').all(user.id) as unknown as { hash: string }[];
		for (const { hash } of mine) if (!keep.includes(hash)) db.prepare('DELETE FROM sessions WHERE hash = ?').run(hash);
		return send(res, 200, { ok: true });
	}

	/* ----- chat ----- */

	if (method === 'GET' && rest === '/chat/channels') {
		const latest = new Map(
			(db.prepare('SELECT channel_id, MAX(id) AS last FROM messages WHERE deleted = 0 GROUP BY channel_id').all() as unknown as { channel_id: number; last: number }[]).map((r) => [r.channel_id, r.last])
		);
		const visibleList = visibleChannels(db, viewer);
		return send(res, 200, {
			// only staff are told that chat history is not being kept across restarts
			storageWarning: storage.warning && viewer.perms.has('admin') ? storage.warning : '',
			voice: voiceOccupants(db, visibleList),
			channels: visibleList.map((c) => ({
				id: c.id,
				name: c.name,
				category: c.category,
				kind: c.kind,
				topic: c.topic,
				locked: !!c.locked,
				slowmode: c.slowmode,
				staff: !!c.staff,
				canSend: canSend(db, viewer, c),
				last: latest.get(c.id) ?? 0,
			})),
			reactions: REACTIONS,
			me: viewer.user?.id ?? 0,
		});
	}

	if (method === 'GET' && rest === '/chat/poll') {
		const channel = channelById(db, url.searchParams.get('ch'));
		if (!channel || !canView(db, viewer, channel)) fail(403, 'You cannot see that channel.');
		const found = channel as ChannelRow;
		const since = Math.max(num(Number(url.searchParams.get('rev'))), 0);
		let rows: MessageRow[];
		if (!since) {
			rows = (db.prepare('SELECT * FROM messages WHERE channel_id = ? AND deleted = 0 ORDER BY id DESC LIMIT 60').all(found.id) as unknown as MessageRow[]).reverse();
		} else {
			rows = db.prepare('SELECT * FROM messages WHERE channel_id = ? AND rev > ? ORDER BY rev LIMIT 200').all(found.id, since) as unknown as MessageRow[];
		}
		const top = db.prepare('SELECT COALESCE(MAX(rev), 0) AS rev FROM messages WHERE channel_id = ?').get(found.id) as { rev: number };
		const rev = since && rows.length === 200 ? rows[rows.length - 1].rev : top.rev;
		const last = db.prepare('SELECT channel_id, MAX(id) AS last FROM messages WHERE deleted = 0 GROUP BY channel_id').all() as unknown as { channel_id: number; last: number }[];
		const visibleList = visibleChannels(db, viewer);
		const visible = new Set(visibleList.map((c) => c.id));
		return send(res, 200, {
			voice: voiceOccupants(db, visibleList),
			messages: hydrate(db, rows, viewer),
			rev,
			last: Object.fromEntries(last.filter((l) => visible.has(l.channel_id)).map((l) => [l.channel_id, l.last])),
			// `me` lets the page notice when the server stopped recognising its session
			me: viewer.user?.id ?? 0,
			channel: { locked: !!found.locked, slowmode: found.slowmode, canSend: canSend(db, viewer, found), why: sendBlockReason(db, viewer, found), topic: found.topic },
		});
	}

	if (method === 'GET' && rest === '/chat/history') {
		const channel = channelById(db, url.searchParams.get('ch'));
		if (!channel || !canView(db, viewer, channel)) fail(403, 'You cannot see that channel.');
		const before = num(Number(url.searchParams.get('before')));
		const rows = (db.prepare('SELECT * FROM messages WHERE channel_id = ? AND deleted = 0 AND id < ? ORDER BY id DESC LIMIT 50').all((channel as ChannelRow).id, before || 2 ** 52) as unknown as MessageRow[]).reverse();
		return send(res, 200, { messages: hydrate(db, rows, viewer), more: rows.length === 50 });
	}

	if (method === 'GET' && rest === '/chat/members') {
		requireProfile(viewer);
		const rows = db.prepare('SELECT id FROM users WHERE profile_done = 1 AND banned = 0 ORDER BY last_seen DESC LIMIT 300').all() as unknown as { id: number }[];
		const members = memberInfo(db, viewer, rows.map((r) => r.id));
		members.sort((a, b) => Number(b.online) - Number(a.online) || b.rank - a.rank || a.username.localeCompare(b.username));
		return send(res, 200, { members });
	}

	if (method === 'GET' && rest === '/chat/user') {
		requireProfile(viewer);
		const [member] = memberInfo(db, viewer, [num(Number(url.searchParams.get('id')))]);
		if (!member) fail(404, 'No such member.');
		return send(res, 200, { member });
	}

	if (method === 'POST' && rest === '/chat/presence') {
		const user = requireProfile(viewer);
		if (limited(`presence:${user.id}`, 40, 60_000)) fail(429, 'Slow down a little.');
		const body = await readJson(req);
		if (body.offline === true) {
			presence.set(user.id, { at: 0, view: 'home', detail: '', share: false, away: false });
			return send(res, 200, { ok: true });
		}
		const view = VIEWS.has(str(body.view, 12)) ? str(body.view, 12) : 'home';
		const detail = view === 'chat' ? String(num(body.detail)) : clean(str(body.detail, 60)).trim();
		presence.set(user.id, { at: Date.now(), view, detail, share: body.share !== false, away: body.away === true });
		return send(res, 200, { ok: true });
	}

	if (method === 'POST' && rest === '/chat/report') {
		const user = requireProfile(viewer);
		if (limited(`report:${user.id}`, 5, 600_000)) fail(429, 'You have sent a lot of reports. Try again in a few minutes.');
		const body = await readJson(req);
		const message = db.prepare('SELECT * FROM messages WHERE id = ? AND deleted = 0').get(num(body.id)) as unknown as MessageRow | undefined;
		const channel = message && channelById(db, message.channel_id);
		if (!message || !channel || !canView(db, viewer, channel)) fail(404, 'That message is gone.');
		const found = message as MessageRow;
		if (found.kind === 'sys' || found.user_id === null) fail(400, 'That message cannot be reported.');
		if (found.user_id === user.id) fail(400, 'That is your own message.');
		if (db.prepare('SELECT 1 FROM reports WHERE message_id = ? AND reporter_id = ? AND resolved = 0').get(found.id, user.id))
			fail(409, 'You already reported that message.');
		const reason = clean(str(body.reason, 200)).trim() || 'No reason given';
		const snapshot = `${found.content.slice(0, 300)}${found.attachment ? ' [image]' : ''}`;
		db.prepare('INSERT INTO reports (message_id, channel_id, reporter_id, author_id, reason, snapshot, created) VALUES (?, ?, ?, ?, ?, ?, ?)').run(found.id, found.channel_id, user.id, found.user_id, reason, snapshot, Date.now());
		return send(res, 200, { ok: true });
	}

	/* ----- voice channels ----- */

	if (method === 'POST' && rest === '/voice/join') {
		const user = requireProfile(viewer);
		if (limited(`vjoin:${user.id}`, 12, 60_000)) fail(429, 'Slow down a little.');
		const body = await readJson(req);
		const channel = channelById(db, body.ch);
		if (!channel || channel.kind !== 'voice' || !canView(db, viewer, channel)) fail(404, 'That voice channel does not exist.');
		const found = channel as ChannelRow;
		if (user.muted_until > Date.now()) fail(403, 'You are muted right now.');
		if (lockdown(db) && !has(viewer, 'bypass_slowmode')) fail(403, 'Chat is in lockdown right now.');
		if (found.locked && !has(viewer, 'post_readonly')) fail(403, 'This voice channel is locked.');
		leaveVoice(user.id);
		sweepVoice();
		const room = voiceRooms.get(found.id) ?? new Map<number, VoiceMember>();
		if (room.size >= VOICE_MAX) fail(409, `This voice channel is full (${VOICE_MAX} people).`);
		const peers = [...room.keys()];
		const now = Date.now();
		room.set(user.id, { at: now, joined: now, muted: false, deaf: false, queue: [] });
		voiceRooms.set(found.id, room);
		return send(res, 200, { ok: true, me: user.id, peers, members: voiceMembers(db, found.id), ice: iceServers() });
	}

	if (method === 'POST' && rest === '/voice/leave') {
		const user = requireProfile(viewer);
		leaveVoice(user.id);
		return send(res, 200, { ok: true });
	}

	if (method === 'GET' && rest === '/voice/poll') {
		const user = requireProfile(viewer);
		sweepVoice();
		const id = num(Number(url.searchParams.get('ch')));
		const me = voiceRooms.get(id)?.get(user.id);
		if (!me) return send(res, 404, { error: 'You are not in this voice channel.', gone: true });
		const channel = channelById(db, id);
		if (!channel || !canView(db, viewer, channel) || user.muted_until > Date.now()) {
			leaveVoice(user.id);
			return send(res, 403, { error: 'You were removed from the voice channel.', gone: true });
		}
		me.at = Date.now();
		return send(res, 200, { members: voiceMembers(db, id), signals: me.queue.splice(0) });
	}

	if (method === 'POST' && rest === '/voice/signal') {
		const user = requireProfile(viewer);
		if (limited(`vsig:${user.id}`, 600, 10_000)) fail(429, 'Too many voice messages.');
		const body = await readJson(req);
		const room = voiceRooms.get(num(body.ch));
		const target = room?.get(num(body.to));
		if (!room?.has(user.id) || !target || num(body.to) === user.id) fail(404, 'That person is not in the call.');
		const data = body.data as Json;
		const type = data && typeof data === 'object' ? data.type : undefined;
		if (type !== 'offer' && type !== 'answer' && type !== 'candidate') fail(400, 'Unknown voice message.');
		if (JSON.stringify(data).length > 20_000) fail(413, 'That voice message is too large.');
		const peer = target as VoiceMember;
		peer.queue.push({ from: user.id, data });
		if (peer.queue.length > 300) peer.queue.splice(0, 100);
		return send(res, 200, { ok: true });
	}

	if (method === 'POST' && rest === '/voice/state') {
		const user = requireProfile(viewer);
		const body = await readJson(req);
		const me = voiceRooms.get(num(body.ch))?.get(user.id);
		if (!me) fail(404, 'You are not in this voice channel.');
		(me as VoiceMember).muted = body.muted === true;
		(me as VoiceMember).deaf = body.deaf === true;
		return send(res, 200, { ok: true });
	}

	if (method === 'POST' && rest === '/voice/disconnect') {
		const actor = requireProfile(viewer);
		if (!has(viewer, 'mute')) fail(403, 'You do not have permission to do that.');
		const body = await readJson(req);
		const target = db.prepare('SELECT * FROM users WHERE id = ?').get(num(body.userId)) as unknown as UserRow | undefined;
		if (!target) fail(404, 'No such member.');
		guardTarget(db, viewer, target as UserRow);
		leaveVoice((target as UserRow).id);
		audit(db, actor, 'voice.disconnect', (target as UserRow).username ?? '');
		return send(res, 200, { ok: true });
	}

	if (method === 'POST' && rest === '/chat/send') {
		const user = requireProfile(viewer);
		if (limited(`send:${user.id}`, 6, 8000)) fail(429, 'You are sending messages too fast.');
		const body = await readJson(req);
		const channel = channelById(db, body.ch) ?? fail(404, 'That channel does not exist.');
		const found = channel as ChannelRow;
		if (!canView(db, viewer, found)) fail(403, 'You cannot see that channel.');
		const content = clean(str(body.content, 4000)).replace(/\n{4,}/g, '\n\n\n').trim();
		let replyTo: number | null = null;
		if (body.reply) {
			const target = db.prepare('SELECT id FROM messages WHERE id = ? AND channel_id = ? AND deleted = 0').get(num(body.reply), found.id) as { id: number } | undefined;
			replyTo = target?.id ?? null;
		}
		if (content.startsWith('/') && !content.startsWith('//')) {
			const outcome = runCommand(db, viewer, found, content, replyTo);
			return send(res, 200, { ok: true, ...outcome });
		}
		if (!canSend(db, viewer, found)) {
			if (user.muted_until > Date.now()) fail(403, `You are muted for ${fmtDuration(user.muted_until - Date.now())}.`);
			if (lockdown(db)) fail(403, 'Chat is in lockdown right now.');
			fail(403, sendBlockReason(db, viewer, found) || 'You cannot send messages here.');
		}
		if (found.slowmode && !has(viewer, 'bypass_slowmode') && limited(`slow:${user.id}:${found.id}`, 1, found.slowmode * 1000))
			fail(429, `Slowmode is on. Wait ${found.slowmode}s between messages.`);
		let attachment: string | null = null;
		if (typeof body.att === 'string' && body.att) {
			if (!has(viewer, 'attach')) fail(403, 'You cannot attach images.');
			const own = db.prepare('SELECT id FROM uploads WHERE id = ? AND user_id = ?').get(body.att, user.id) as { id: number } | undefined;
			const used = db.prepare('SELECT 1 FROM messages WHERE attachment = ?').get(body.att);
			if (!own || used) fail(400, 'That image is not available.');
			attachment = body.att;
		}
		if (!content && !attachment) fail(400, 'Write something first.');
		if (content.length > 2000) fail(400, 'Messages are 2000 characters at most.');
		const id = postMessage(db, found.id, user.id, content.startsWith('//') ? 'msg' : 'msg', content.startsWith('//') ? content.slice(1) : content, replyTo, attachment);
		return send(res, 200, { ok: true, id });
	}

	if (method === 'POST' && rest === '/chat/react') {
		const user = requireProfile(viewer);
		if (!has(viewer, 'react')) fail(403, 'You cannot react.');
		if (limited(`react:${user.id}`, 20, 10_000)) fail(429, 'Slow down a little.');
		const body = await readJson(req);
		const emoji = str(body.emoji, 8);
		if (!REACTIONS.includes(emoji)) fail(400, 'That reaction is not available.');
		const message = db.prepare('SELECT * FROM messages WHERE id = ? AND deleted = 0').get(num(body.id)) as unknown as MessageRow | undefined;
		const channel = message && channelById(db, message.channel_id);
		if (!message || !channel || !canView(db, viewer, channel)) fail(404, 'That message is gone.');
		const found = message as MessageRow;
		const existing = db.prepare('SELECT 1 FROM reactions WHERE message_id = ? AND user_id = ? AND emoji = ?').get(found.id, user.id, emoji);
		if (existing) {
			db.prepare('DELETE FROM reactions WHERE message_id = ? AND user_id = ? AND emoji = ?').run(found.id, user.id, emoji);
		} else {
			const kinds = db.prepare('SELECT COUNT(DISTINCT emoji) AS n FROM reactions WHERE message_id = ?').get(found.id) as { n: number };
			if (kinds.n >= 8) fail(400, 'That message has too many different reactions.');
			db.prepare('INSERT INTO reactions (message_id, user_id, emoji) VALUES (?, ?, ?)').run(found.id, user.id, emoji);
		}
		bump(db, found.id);
		return send(res, 200, { ok: true });
	}

	if (method === 'POST' && rest === '/chat/delete') {
		const user = requireProfile(viewer);
		const body = await readJson(req);
		const message = db.prepare('SELECT * FROM messages WHERE id = ? AND deleted = 0').get(num(body.id)) as unknown as MessageRow | undefined;
		if (!message) fail(404, 'That message is gone.');
		const found = message as MessageRow;
		const mine = found.user_id === user.id;
		if (!mine && !has(viewer, 'delete_others')) fail(403, 'You cannot delete that.');
		if (!mine && found.user_id !== null && userRank(db, found.user_id) >= viewer.rank && !viewer.perms.has('admin'))
			fail(403, 'You cannot delete a message from someone of equal or higher rank.');
		db.prepare('UPDATE messages SET deleted = 1 WHERE id = ?').run(found.id);
		bump(db, found.id);
		if (!mine) audit(db, user, 'message.delete', String(found.id), found.content.slice(0, 100));
		return send(res, 200, { ok: true });
	}

	if (method === 'POST' && rest === '/chat/upload') {
		const user = requireProfile(viewer);
		if (!has(viewer, 'attach')) fail(403, 'You cannot upload images.');
		if (user.muted_until > Date.now()) fail(403, 'You are muted right now.');
		if (limited(`upload:${user.id}`, 20, 3_600_000)) fail(429, 'Upload limit reached. Try again later.');
		const data = await readBody(req, MAX_UPLOAD);
		const mime = sniffImage(data);
		if (!mime) fail(400, 'Upload a PNG, JPEG, GIF or WebP image (3 MB max).');
		const id = randomBytes(16).toString('hex');
		writeFileSync(join(dataDir(), 'uploads', id), data);
		db.prepare('INSERT INTO uploads (id, user_id, mime, size, created) VALUES (?, ?, ?, ?, ?)').run(id, user.id, mime, data.length, Date.now());
		return send(res, 200, { id });
	}

	if (method === 'GET' && rest.startsWith('/chat/img/')) {
		const id = rest.slice('/chat/img/'.length);
		const row = /^[0-9a-f]{32}$/.test(id) ? (db.prepare('SELECT mime FROM uploads WHERE id = ?').get(id) as { mime: string } | undefined) : undefined;
		const file = join(dataDir(), 'uploads', id);
		if (!row || !existsSync(file)) fail(404, 'Not found.');
		res.statusCode = 200;
		res.setHeader('Content-Type', (row as { mime: string }).mime);
		res.setHeader('Cache-Control', 'private, max-age=86400');
		res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
		res.setHeader('X-Content-Type-Options', 'nosniff');
		createReadStream(file).pipe(res);
		return;
	}

	/* ----- admin ----- */

	if (method === 'GET' && rest === '/admin/overview') return send(res, 200, adminOverview(db, viewer));

	if (rest.startsWith('/admin/') && method === 'POST') {
		const actor = requireProfile(viewer);
		const body = await readJson(req);

		if (rest === '/admin/role/save') {
			if (!has(viewer, 'manage_roles')) fail(403, 'You cannot manage roles.');
			const name = clean(str(body.name, 30)).trim();
			if (!name) fail(400, 'A role needs a name.');
			const rank = Math.min(Math.max(num(body.rank), 1), 99);
			if (rank >= viewer.rank && !viewer.perms.has('admin')) fail(403, 'You can only make roles below your own rank.');
			const perms = (Array.isArray(body.perms) ? body.perms : []).filter((p): p is string => typeof p === 'string' && (PERMS as readonly string[]).includes(p));
			if (perms.includes('admin') && !viewer.perms.has('admin')) fail(403, 'Only an admin-permission holder can grant "admin".');
			for (const p of perms) if (!has(viewer, p)) fail(403, `You cannot grant "${p}" because you do not have it.`);
			const existing = body.id ? (db.prepare('SELECT * FROM roles WHERE id = ?').get(num(body.id)) as unknown as RoleRow | undefined) : undefined;
			if (existing) {
				if (existing.name === 'Owner') fail(403, 'The Owner role cannot be edited.');
				if (existing.rank >= viewer.rank) fail(403, 'You cannot edit a role at or above your rank.');
				db.prepare('UPDATE roles SET name = ?, color = ?, badge = ?, rank = ?, perms = ? WHERE id = ?').run(name, hexColor(body.color), clean(str(body.badge, 14)).toUpperCase(), rank, JSON.stringify(perms), existing.id);
			} else {
				if (db.prepare('SELECT 1 FROM roles WHERE name = ?').get(name)) fail(409, 'A role with that name exists.');
				db.prepare('INSERT INTO roles (name, color, badge, rank, perms) VALUES (?, ?, ?, ?, ?)').run(name, hexColor(body.color), clean(str(body.badge, 14)).toUpperCase(), rank, JSON.stringify(perms));
			}
			audit(db, actor, existing ? 'role.edit' : 'role.create', name);
			return send(res, 200, adminOverview(db, viewer));
		}

		if (rest === '/admin/role/delete') {
			if (!has(viewer, 'manage_roles')) fail(403, 'You cannot manage roles.');
			const role = db.prepare('SELECT * FROM roles WHERE id = ?').get(num(body.id)) as unknown as RoleRow | undefined;
			if (!role) fail(404, 'No such role.');
			const found = role as RoleRow;
			if (found.builtin || found.rank >= viewer.rank) fail(403, 'You cannot delete that role.');
			db.prepare('DELETE FROM roles WHERE id = ?').run(found.id);
			audit(db, actor, 'role.delete', found.name);
			return send(res, 200, adminOverview(db, viewer));
		}

		if (rest === '/admin/user/roles') {
			if (!has(viewer, 'manage_roles')) fail(403, 'You cannot manage roles.');
			const target = db.prepare('SELECT * FROM users WHERE id = ?').get(num(body.userId)) as unknown as UserRow | undefined;
			if (!target) fail(404, 'No such member.');
			guardTarget(db, viewer, target as UserRow);
			const wanted = (Array.isArray(body.roleIds) ? body.roleIds : []).map(num);
			const all = db.prepare('SELECT * FROM roles').all() as unknown as RoleRow[];
			const current = new Set(rolesOf(db, (target as UserRow).id).map((r) => r.id));
			for (const role of all) {
				const want = wanted.includes(role.id);
				if (want === current.has(role.id)) continue;
				if (role.name === 'Owner' || role.rank >= viewer.rank) fail(403, `You cannot change the ${role.name} role.`);
				if (want) db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run((target as UserRow).id, role.id);
				else db.prepare('DELETE FROM user_roles WHERE user_id = ? AND role_id = ?').run((target as UserRow).id, role.id);
				audit(db, actor, want ? 'role.add' : 'role.remove', (target as UserRow).username ?? '', role.name);
			}
			return send(res, 200, adminOverview(db, viewer));
		}

		if (rest === '/admin/user/ban') {
			if (!has(viewer, 'ban')) fail(403, 'You cannot ban.');
			const target = db.prepare('SELECT * FROM users WHERE id = ?').get(num(body.userId)) as unknown as UserRow | undefined;
			if (!target) fail(404, 'No such member.');
			guardTarget(db, viewer, target as UserRow);
			const ban = body.ban === true;
			db.prepare('UPDATE users SET banned = ?, ban_reason = ? WHERE id = ?').run(ban ? 1 : 0, ban ? clean(str(body.reason, 200)) : '', (target as UserRow).id);
			if (ban) {
				db.prepare('DELETE FROM sessions WHERE user_id = ?').run((target as UserRow).id);
				leaveVoice((target as UserRow).id);
			}
			audit(db, actor, ban ? 'ban' : 'unban', (target as UserRow).username ?? '', str(body.reason, 200));
			return send(res, 200, adminOverview(db, viewer));
		}

		if (rest === '/admin/report/resolve') {
			if (!has(viewer, 'delete_others') && !has(viewer, 'mute')) fail(403, 'You cannot handle reports.');
			const report = db.prepare('SELECT id, message_id FROM reports WHERE id = ?').get(num(body.id)) as { id: number; message_id: number } | undefined;
			if (!report) fail(404, 'No such report.');
			const messageId = (report as { message_id: number }).message_id;
			db.prepare('UPDATE reports SET resolved = 1, resolver_id = ? WHERE message_id = ? AND resolved = 0').run(actor.id, messageId);
			audit(db, actor, 'report.resolve', String(messageId));
			return send(res, 200, adminOverview(db, viewer));
		}

		if (rest === '/admin/channel/save') {
			if (!has(viewer, 'manage_channels')) fail(403, 'You cannot manage channels.');
			const name = clean(str(body.name, 30)).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
			if (!name) fail(400, 'A channel needs a name (letters, numbers, dashes).');
			const category = clean(str(body.category, 24)).trim().toLowerCase() || 'social';
			const kind = body.kind === 'announce' ? 'announce' : body.kind === 'voice' ? 'voice' : 'text';
			const topic = clean(str(body.topic, 120)).trim();
			const flags = [body.public_read === true ? 1 : 0, body.staff === true ? 1 : 0, body.readonly === true ? 1 : 0];
			const slowmode = Math.min(Math.max(num(body.slowmode), 0), 3600);
			let id = num(body.id);
			if (id && channelById(db, id)) {
				db.prepare('UPDATE channels SET name = ?, category = ?, kind = ?, topic = ?, public_read = ?, staff = ?, readonly = ?, slowmode = ? WHERE id = ?').run(name, category, kind, topic, ...flags, slowmode, id);
			} else {
				if (db.prepare('SELECT 1 FROM channels WHERE name = ?').get(name)) fail(409, 'A channel with that name exists.');
				const position = (db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM channels').get() as { p: number }).p;
				id = Number(db.prepare('INSERT INTO channels (name, category, kind, topic, position, public_read, staff, readonly, slowmode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(name, category, kind, topic, position, ...flags, slowmode).lastInsertRowid);
			}
			if (Array.isArray(body.overrides)) {
				db.prepare('DELETE FROM channel_roles WHERE channel_id = ?').run(id);
				const insert = db.prepare('INSERT OR REPLACE INTO channel_roles (channel_id, role_id, can_view, can_send) VALUES (?, ?, ?, ?)');
				const tri = (value: unknown) => (value === 1 || value === 0 ? value : null);
				for (const o of body.overrides as Json[]) {
					if (db.prepare('SELECT 1 FROM roles WHERE id = ?').get(num(o.role))) insert.run(id, num(o.role), tri(o.view), tri(o.send));
				}
			}
			audit(db, actor, 'channel.save', name);
			return send(res, 200, adminOverview(db, viewer));
		}

		if (rest === '/admin/channel/delete') {
			if (!has(viewer, 'manage_channels')) fail(403, 'You cannot manage channels.');
			const channel = channelById(db, body.id);
			if (!channel) fail(404, 'No such channel.');
			db.prepare('DELETE FROM channels WHERE id = ?').run((channel as ChannelRow).id);
			voiceRooms.delete((channel as ChannelRow).id);
			audit(db, actor, 'channel.delete', (channel as ChannelRow).name);
			return send(res, 200, adminOverview(db, viewer));
		}
	}

	return fail(404, 'Not found.');
}

/** Handles one request under `prefix` (for example "/api/accounts"). */
/* Other Aurora links (their own domains) may use this server when their origin is
 * listed in ACCOUNTS_ORIGINS, a comma separated list such as
 *   https://links-a.fly.dev,https://*.example.org
 * They authenticate with the x-aurora-session header, never with cookies, so no
 * Access-Control-Allow-Credentials is sent. */
function originPatterns() {
	return (process.env.ACCOUNTS_ORIGINS ?? '').split(',').map((o) => o.trim().toLowerCase().replace(/\/+$/, '')).filter(Boolean);
}
export function allowedOrigin(origin: string | undefined) {
	if (!origin) return null;
	const value = origin.toLowerCase();
	for (const pattern of originPatterns()) {
		if (pattern === '*') continue; // never "everyone": list your domains
		if (!pattern.includes('*')) {
			if (pattern === value) return origin;
			continue;
		}
		const [scheme, host] = pattern.split('://');
		const match = /^([a-z]+):\/\/([^/]+)$/.exec(value);
		if (!match || !host?.startsWith('*.') || match[1] !== scheme) continue;
		const suffix = host.slice(1); // ".example.org"
		if (match[2].endsWith(suffix) && match[2].length > suffix.length) return origin;
	}
	return null;
}

export async function handleAccounts(req: IncomingMessage, res: ServerResponse, prefix: string) {
	const allowed = allowedOrigin(typeof req.headers.origin === 'string' ? req.headers.origin : undefined);
	if (allowed) {
		res.setHeader('Access-Control-Allow-Origin', allowed);
		res.setHeader('Vary', 'Origin');
		res.setHeader('Access-Control-Allow-Headers', 'content-type, x-aurora-session');
		res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
		res.setHeader('Access-Control-Max-Age', '86400');
	}
	if (req.method === 'OPTIONS') {
		res.statusCode = allowed ? 204 : 403;
		return void res.end();
	}
	const url = new URL(req.url || '/', 'http://localhost');
	const rest = url.pathname.replace(/\/{2,}/g, '/').slice(prefix.length) || '/';
	try {
		await route(getDb(), req, res, rest, url);
	} catch (error) {
		if (res.headersSent) return;
		if (error instanceof HttpError) return send(res, error.status, { error: error.message });
		console.error('accounts error:', error);
		send(res, 500, { error: 'Something went wrong. Try again.' });
	}
}
