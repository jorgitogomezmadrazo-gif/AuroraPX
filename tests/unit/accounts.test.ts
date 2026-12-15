import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, mock, test } from 'node:test';

process.env.AURORA_DATA_DIR = mkdtempSync(join(tmpdir(), 'aurora-accounts-'));
process.env.OWNER_EMAIL = 'owner@example.com';
process.env.ACCOUNTS_ORIGINS = 'https://links.example.org, https://*.mirrors.dev';
const { handleAccounts, resetLimits } = await import('../../src/server/accounts/index.ts');
const { applyLayout, getDb } = await import('../../src/server/accounts/db.ts');

let server: Server;
let base = '';

before(async () => {
	server = createServer((req, res) => void handleAccounts(req, res, '/api/accounts'));
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/accounts`;
});
after(() => server.close());
beforeEach(() => resetLimits());

let ipCounter = 0;
class Client {
	cookie = '';
	ip = `10.0.0.${++ipCounter}`;
	async call(method: string, path: string, body?: unknown, raw?: Buffer) {
		const headers: Record<string, string> = { 'fly-client-ip': this.ip };
		if (this.cookie) headers.cookie = this.cookie;
		if (raw) headers['content-type'] = 'image/png';
		else if (body !== undefined) headers['content-type'] = 'application/json';
		const reply = await fetch(base + path, {
			method,
			headers,
			body: raw ? new Uint8Array(raw) : body !== undefined ? JSON.stringify(body) : undefined,
		});
		const set = reply.headers.get('set-cookie');
		if (set) this.cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
		const type = reply.headers.get('content-type') ?? '';
		const data = type.includes('json') ? await reply.json() : await reply.arrayBuffer();
		return { status: reply.status, data: data as any, headers: reply.headers };
	}
	get = (path: string) => this.call('GET', path);
	post = (path: string, body: unknown = {}) => this.call('POST', path, body);
}

async function account(email: string, username: string) {
	const c = new Client();
	const signup = await c.post('/signup', { email, password: 'correct horse battery', remember: true });
	assert.equal(signup.status, 200, JSON.stringify(signup.data));
	const profile = await c.post('/profile', { username, display: '', over13: true, rules: true });
	assert.equal(profile.status, 200, JSON.stringify(profile.data));
	return c;
}

const channelId = async (c: Client, name: string) =>
	(await c.get('/chat/channels')).data.channels.find((ch: any) => ch.name === name)?.id as number;

describe('accounts', () => {
	test('guests have no user and see every ordinary channel read-only', async () => {
		const guest = new Client();
		const me = await guest.get('/me');
		assert.equal(me.data.user, null);
		const channels = (await guest.get('/chat/channels')).data.channels;
		const names = channels.map((c: any) => c.name);
		for (const name of ['rules', 'announcements', 'updates', 'general', 'art']) assert.ok(names.includes(name), `guests see #${name}`);
		assert.ok(!names.includes('staff-chat'), 'staff channels stay hidden');
		assert.ok(!names.includes('trusted-general'), 'role-gated channels stay hidden');
		assert.ok(channels.every((c: any) => c.canSend === false));
		const rules = await guest.get(`/chat/poll?ch=${channels[0].id}&rev=0`);
		assert.equal(rules.status, 200);
		const staff = await new Client().get(`/chat/poll?ch=${await channelId(new Client(), 'staff-chat')}&rev=0`);
		assert.equal(staff.status, 403);
		const send = await guest.post('/chat/send', { ch: 4, content: 'hi' });
		assert.equal(send.status, 401);
	});

	test('sessions renew while you use the site, and the account panel endpoints work', async () => {
		const c = await account('keeper@example.com', 'keeper');
		const hash = createHash('sha256').update(c.cookie.split('=')[1]).digest('hex');
		// Pretend the session is nearly out of time: the next visit must extend it.
		getDb().prepare('UPDATE sessions SET expires = ? WHERE hash = ?').run(Date.now() + 2 * 86_400_000, hash);
		const me = await c.get('/me');
		assert.equal(me.data.user.username, 'keeper');
		assert.match(me.headers.get('set-cookie') ?? '', /Max-Age=15552000/, 'cookie is renewed');
		const row = getDb().prepare('SELECT expires FROM sessions WHERE hash = ?').get(hash) as { expires: number };
		assert.ok(row.expires > Date.now() + 170 * 86_400_000, 'server expiry is pushed out');

		assert.equal((await c.post('/account/display', { display: '  Keeper One  ' })).data.user.display, 'Keeper One');
		assert.equal((await c.post('/account/display', { display: '   ' })).status, 400);
		assert.equal((await new Client().post('/account/display', { display: 'x' })).status, 401);

		assert.equal((await c.post('/account/password', { current: 'wrong password!!', password: 'a brand new password' })).status, 403);
		assert.equal((await c.post('/account/password', { current: 'correct horse battery', password: 'short' })).status, 400);
		const other = new Client();
		assert.equal((await other.post('/login', { email: 'keeper@example.com', password: 'correct horse battery' })).status, 200);
		assert.equal((await c.post('/account/password', { current: 'correct horse battery', password: 'a brand new password' })).status, 200);
		assert.equal((await c.get('/me')).data.user.username, 'keeper', 'this device stays signed in');
		assert.equal((await other.get('/me')).data.user, null, 'other devices are signed out');
	});

	test('signup rules: short passwords, duplicates, email check, login', async () => {
		const c = new Client();
		assert.equal((await c.post('/signup', { email: 'bad', password: 'correct horse battery' })).status, 400);
		assert.equal((await c.post('/signup', { email: 'a@example.com', password: 'short' })).status, 400);
		assert.equal((await c.post('/check', { email: 'a@example.com' })).data.exists, false);
		assert.equal((await c.post('/signup', { email: 'a@example.com', password: 'correct horse battery' })).status, 200);
		assert.equal((await c.post('/check', { email: 'A@Example.com' })).data.exists, true);
		assert.equal((await new Client().post('/signup', { email: 'a@example.com', password: 'correct horse battery' })).status, 409);
		const other = new Client();
		assert.equal((await other.post('/login', { email: 'a@example.com', password: 'wrong password here' })).status, 401);
		const ok = await other.post('/login', { email: 'a@example.com', password: 'correct horse battery' });
		assert.equal(ok.status, 200);
		assert.equal(ok.data.user.email, 'a@example.com');
		assert.equal((await other.get('/me')).data.user.profileDone, false);
		const cookieHeader = ok.headers.get('set-cookie') ?? '';
		assert.match(cookieHeader, /HttpOnly/);
		assert.match(cookieHeader, /SameSite=Lax/);
	});

	test('profile needs both checkboxes, a valid unique username, and chat waits for it', async () => {
		const c = new Client();
		await c.post('/signup', { email: 'p@example.com', password: 'correct horse battery' });
		assert.equal((await c.post('/chat/send', { ch: 4, content: 'hi' })).status, 403);
		assert.equal((await c.post('/profile', { username: 'pat', over13: false, rules: true })).status, 400);
		assert.equal((await c.post('/profile', { username: 'pat', over13: true, rules: false })).status, 400);
		assert.equal((await c.post('/profile', { username: 'a b', over13: true, rules: true })).status, 400);
		assert.equal((await c.post('/profile', { username: 'Admin', over13: true, rules: true })).status, 400);
		assert.equal((await c.post('/profile', { username: 'pat', over13: true, rules: true })).status, 200);
		const d = new Client();
		await d.post('/signup', { email: 'p2@example.com', password: 'correct horse battery' });
		assert.equal((await d.post('/profile', { username: 'PAT', over13: true, rules: true })).status, 409);
	});
});

describe('owner, roles and permissions', () => {
	let owner: Client;
	let mod: Client;
	let member: Client;
	let general: number;
	let rules: number;

	before(async () => {
		owner = await account('owner@example.com', 'boss');
		member = await account('m1@example.com', 'member1');
		mod = await account('mod@example.com', 'modguy');
		general = await channelId(owner, 'general');
		rules = await channelId(owner, 'rules');
	});

	test('only the OWNER_EMAIL account is Owner', async () => {
		const me = (await owner.get('/me')).data;
		assert.deepEqual(me.user.roles.map((r: any) => r.name).sort(), ['Member', 'Owner']);
		assert.ok(me.perms.includes('admin'));
		const m = (await member.get('/me')).data;
		assert.deepEqual(m.user.roles.map((r: any) => r.name), ['Member']);
		assert.ok(!m.perms.includes('admin'));
		const imposter = new Client();
		await imposter.post('/signup', { email: 'OWNER@example.com ', password: 'correct horse battery' });
		assert.equal((await imposter.post('/login', { email: 'owner@example.com', password: 'nope nope nope nope' })).status, 401);
	});

	test('members chat, cannot post in read-only channels, owner can', async () => {
		assert.equal((await member.post('/chat/send', { ch: general, content: 'hello <b>there</b>' })).status, 200);
		const denied = await member.post('/chat/send', { ch: rules, content: 'nope' });
		assert.equal(denied.status, 403);
		assert.equal((await owner.post('/chat/send', { ch: rules, content: '6. Be nice' })).status, 200);
		const poll = (await member.get(`/chat/poll?ch=${general}&rev=0`)).data;
		const msg = poll.messages.find((m: any) => m.content === 'hello <b>there</b>');
		assert.ok(msg, 'message stored as plain text');
		assert.equal(msg.user.username, 'member1');
	});

	test('staff-only channels are hidden from members', async () => {
		const staff = await channelId(owner, 'staff-chat');
		assert.ok(staff);
		assert.equal(await channelId(member, 'staff-chat'), undefined);
		assert.equal((await member.get(`/chat/poll?ch=${staff}&rev=0`)).status, 403);
		assert.equal((await member.post('/chat/send', { ch: staff, content: 'hi' })).status, 403);
	});

	test('commands: role add, rank rules, mute, ban', async () => {
		assert.equal((await member.post('/chat/send', { ch: general, content: '/mute @modguy 5m' })).status, 403);
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/role add @modguy Mod' })).status, 200);
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/role add @modguy Owner' })).status, 403);
		const staff = await channelId(mod, 'staff-chat');
		assert.ok(staff, 'mods can see staff channels');
		assert.equal((await mod.post('/chat/send', { ch: general, content: '/mute @boss 5m' })).status, 403, 'cannot touch the owner');
		assert.equal((await mod.post('/chat/send', { ch: general, content: '/role add @member1 Mod' })).status, 403, 'mods cannot manage roles');
		assert.equal((await mod.post('/chat/send', { ch: general, content: '/mute @member1 5m spam' })).status, 200);
		const muted = await member.post('/chat/send', { ch: general, content: 'still here' });
		assert.equal(muted.status, 403);
		assert.match(muted.data.error, /muted/);
		assert.equal((await mod.post('/chat/send', { ch: general, content: '/unmute @member1' })).status, 200);
		assert.equal((await member.post('/chat/send', { ch: general, content: 'back' })).status, 200);

		const victim = await account('v@example.com', 'victim');
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/ban @victim rude' })).status, 200);
		assert.equal((await victim.get('/me')).data.user, null, 'ban ends sessions');
		const again = await new Client().post('/login', { email: 'v@example.com', password: 'correct horse battery' });
		assert.equal(again.status, 403);
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/unban victim' })).status, 200);
		assert.equal((await new Client().post('/login', { email: 'v@example.com', password: 'correct horse battery' })).status, 200);
	});

	test('reactions, replies, delete and incremental polling', async () => {
		const first = (await member.post('/chat/send', { ch: general, content: 'react to me' })).data.id;
		let poll = (await member.get(`/chat/poll?ch=${general}&rev=0`)).data;
		const rev = poll.rev;
		assert.equal((await owner.post('/chat/react', { id: first, emoji: '🎄' })).status, 200);
		assert.equal((await owner.post('/chat/react', { id: first, emoji: 'x' })).status, 400);
		const reply = (await owner.post('/chat/send', { ch: general, content: 'replying', reply: first })).data.id;
		poll = (await member.get(`/chat/poll?ch=${general}&rev=${rev}`)).data;
		const changed = poll.messages.find((m: any) => m.id === first);
		assert.deepEqual(changed.reactions, [{ e: '🎄', n: 1, me: false }]);
		assert.equal(poll.messages.find((m: any) => m.id === reply).reply.id, first);
		assert.equal((await owner.post('/chat/react', { id: first, emoji: '🎄' })).status, 200, 'toggles off');
		assert.equal((await member.post('/chat/delete', { id: reply })).status, 403, 'not your message');
		assert.equal((await member.post('/chat/delete', { id: first })).status, 200);
		poll = (await member.get(`/chat/poll?ch=${general}&rev=${rev}`)).data;
		assert.equal(poll.messages.find((m: any) => m.id === first).deleted, true);
		assert.equal((await mod.post('/chat/delete', { id: reply })).status, 403, 'mods cannot delete the owner');
		const other = (await member.post('/chat/send', { ch: general, content: 'delete me' })).data.id;
		assert.equal((await mod.post('/chat/delete', { id: other })).status, 200, 'mods delete members');
	});

	test('slowmode, lock and lockdown', async () => {
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/slowmode 30s' })).status, 200);
		assert.equal((await member.post('/chat/send', { ch: general, content: 'one' })).status, 200);
		assert.equal((await member.post('/chat/send', { ch: general, content: 'two' })).status, 429);
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/slowmode off' })).status, 200);
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/lock' })).status, 200);
		assert.equal((await member.post('/chat/send', { ch: general, content: 'locked?' })).status, 403);
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/unlock' })).status, 200);
		resetLimits();
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/lockdown on' })).status, 200);
		assert.equal((await member.post('/chat/send', { ch: general, content: 'during' })).status, 403);
		assert.equal((await owner.post('/chat/send', { ch: general, content: 'staff can talk' })).status, 200);
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/lockdown off' })).status, 200);
	});

	test('image upload checks the real bytes and serves safely', async () => {
		const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
		assert.equal((await member.call('POST', '/chat/upload', undefined, Buffer.from('<script>alert(1)</script>'))).status, 400);
		const up = await member.call('POST', '/chat/upload', undefined, png);
		assert.equal(up.status, 200);
		const sent = await member.post('/chat/send', { ch: general, content: '', att: up.data.id });
		assert.equal(sent.status, 200);
		assert.equal((await mod.post('/chat/send', { ch: general, content: 'steal', att: up.data.id })).status, 400);
		const img = await new Client().call('GET', `/chat/img/${up.data.id}`);
		assert.equal(img.status, 200);
		assert.equal(img.headers.get('content-type'), 'image/png');
		assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
		assert.equal((await new Client().call('GET', '/chat/img/../../etc/passwd')).status, 404);
	});

	test('admin panel: roles, channel overrides, and rank limits', async () => {
		assert.equal((await member.get('/admin/overview')).status, 403);
		assert.equal((await mod.get('/admin/overview')).status, 200);
		assert.equal((await mod.post('/admin/role/save', { name: 'Sneaky', rank: 5, perms: ['send'] })).status, 403);
		const made = await owner.post('/admin/role/save', { name: 'Supporter', color: '#ff00ff', badge: 'SUPPORTER', rank: 20, perms: ['send', 'attach', 'react'] });
		assert.equal(made.status, 200);
		const role = made.data.roles.find((r: any) => r.name === 'Supporter');
		assert.ok(role);
		assert.equal((await owner.post('/admin/role/save', { name: 'Bad', rank: 20, perms: ['admin'] })).status, 200, 'owner may grant admin perm');
		const memberId = made.data.users.find((u: any) => u.username === 'member1').id;
		const assigned = await owner.post('/admin/user/roles', { userId: memberId, roleIds: [role.id, made.data.roles.find((r: any) => r.name === 'Member').id] });
		assert.equal(assigned.status, 200);
		const shown = (await member.get('/chat/poll?ch=' + general + '&rev=0')).data.messages.find((m: any) => m.user?.username === 'member1');
		assert.ok(shown.user.badges.some((b: any) => b.badge === 'SUPPORTER'));
		// a private channel only Supporters can see
		const saved = await owner.post('/admin/channel/save', { name: 'supporters', category: 'social', overrides: [{ role: role.id, view: 1, send: 1 }, { role: made.data.roles.find((r: any) => r.name === 'Member').id, view: 0, send: 0 }] });
		assert.equal(saved.status, 200);
		assert.ok(await channelId(member, 'supporters'), 'Supporter allow beats Member deny');
		assert.equal(await channelId(mod, 'supporters'), undefined, 'Mod is a Member too, so denied');
		assert.ok((await owner.get('/admin/overview')).data.audit.length > 0);
		assert.equal((await mod.get('/admin/overview')).data.audit.length, 0, 'mods cannot read the audit log');
	});

	test('logout ends the session', async () => {
		const c = await account('bye@example.com', 'byebye');
		assert.ok((await c.get('/me')).data.user);
		await c.post('/logout');
		assert.equal((await c.get('/me')).data.user, null);
	});
});

describe('channels, voice, presence and reports', () => {
	let owner: Client;
	let alice: Client;
	let bob: Client;
	let carol: Client;
	let aliceId: number;
	let bobId: number;
	let general: number;
	let vc: number;

	const me = async (c: Client) => (await c.get('/me')).data.user.id as number;

	before(async () => {
		owner = new Client();
		assert.equal((await owner.post('/login', { email: 'owner@example.com', password: 'correct horse battery' })).status, 200);
		alice = await account('alice@example.com', 'alice');
		bob = await account('bob@example.com', 'bobby');
		carol = await account('carol@example.com', 'carol');
		aliceId = await me(alice);
		bobId = await me(bob);
		general = await channelId(alice, 'general');
		vc = await channelId(alice, 'gen-vc');
	});

	test('the default layout has the social, voice and suggestion channels in order', async () => {
		const channels = (await alice.get('/chat/channels')).data.channels as any[];
		const names = channels.map((c) => c.name);
		for (const name of ['general', 'general-2', 'casino', 'playables', 'art', 'gen-vc', 'share-music', 'share-themes', 'suggest-games', 'tag-ideas', 'suggest-features', 'report-issues'])
			assert.ok(names.includes(name), `${name} exists`);
		assert.equal(channels.find((c) => c.name === 'gen-vc').kind, 'voice');
		assert.ok(names.indexOf('general') < names.indexOf('gen-vc') && names.indexOf('gen-vc') < names.indexOf('share-themes'));
		assert.ok(names.indexOf('share-themes') < names.indexOf('suggest-games'));
		assert.equal(names.includes('trusted-general'), false, 'Members cannot see trusted-general');
		assert.ok(await channelId(owner, 'trusted-general'), 'staff can');
	});

	test('the Trusted role opens trusted-general', async () => {
		const overview = (await owner.get('/admin/overview')).data;
		const trusted = overview.roles.find((r: any) => r.name === 'Trusted');
		const member = overview.roles.find((r: any) => r.name === 'Member');
		assert.ok(trusted, 'Trusted role exists');
		assert.equal((await owner.post('/admin/user/roles', { userId: bobId, roleIds: [member.id, trusted.id] })).status, 200);
		assert.ok(await channelId(bob, 'trusted-general'));
		assert.equal(await channelId(carol, 'trusted-general'), undefined);
		const room = await channelId(bob, 'trusted-general');
		assert.equal((await carol.get(`/chat/poll?ch=${room}&rev=0`)).status, 403);
		assert.equal((await bob.post('/chat/send', { ch: room, content: 'hi trusted' })).status, 200);
		assert.equal((await owner.post('/admin/user/roles', { userId: bobId, roleIds: [member.id] })).status, 200);
	});

	test('voice: join, signalling, state, leave', async () => {
		assert.equal((await new Client().post('/voice/join', { ch: vc })).status, 401);
		assert.equal((await alice.post('/voice/join', { ch: general })).status, 404, 'text channels are not voice rooms');
		const a = await alice.post('/voice/join', { ch: vc });
		assert.equal(a.status, 200);
		assert.deepEqual(a.data.peers, []);
		assert.ok(a.data.ice.length > 0);
		const b = await bob.post('/voice/join', { ch: vc });
		assert.deepEqual(b.data.peers, [aliceId], 'the newcomer calls the people already there');
		assert.deepEqual(b.data.members.map((m: any) => m.username), ['alice', 'bobby']);

		const listed = (await carol.get('/chat/channels')).data;
		assert.deepEqual(listed.voice[vc].map((m: any) => m.username), ['alice', 'bobby']);
		const polled = (await carol.get(`/chat/poll?ch=${general}&rev=0`)).data;
		assert.equal(polled.voice[vc].length, 2);

		assert.equal((await bob.post('/voice/signal', { ch: vc, to: aliceId, data: { type: 'offer', sdp: 'v=0' } })).status, 200);
		assert.equal((await bob.post('/voice/signal', { ch: vc, to: aliceId, data: { type: 'candidate', candidate: { candidate: 'x' } } })).status, 200);
		assert.equal((await bob.post('/voice/signal', { ch: vc, to: aliceId, data: { type: 'evil' } })).status, 400);
		assert.equal((await bob.post('/voice/signal', { ch: vc, to: bobId, data: { type: 'offer' } })).status, 404, 'not to yourself');
		assert.equal((await carol.post('/voice/signal', { ch: vc, to: aliceId, data: { type: 'offer' } })).status, 404, 'carol is not in the room');
		assert.equal((await bob.post('/voice/signal', { ch: vc, to: aliceId, data: { type: 'offer', sdp: 'x'.repeat(30_000) } })).status, 413);

		const got = (await alice.get(`/voice/poll?ch=${vc}`)).data;
		assert.deepEqual(got.signals.map((s: any) => [s.from, s.data.type]), [[bobId, 'offer'], [bobId, 'candidate']]);
		assert.equal((await alice.get(`/voice/poll?ch=${vc}`)).data.signals.length, 0, 'signals are delivered once');

		assert.equal((await bob.post('/voice/state', { ch: vc, muted: true, deaf: false })).status, 200);
		const state = (await alice.get(`/voice/poll?ch=${vc}`)).data.members.find((m: any) => m.id === bobId);
		assert.equal(state.muted, true);
		assert.equal(state.deaf, false);

		assert.equal((await bob.post('/voice/leave')).status, 200);
		assert.equal((await alice.get(`/voice/poll?ch=${vc}`)).data.members.length, 1);
		const gone = await bob.get(`/voice/poll?ch=${vc}`);
		assert.equal(gone.status, 404);
		assert.equal(gone.data.gone, true);
	});

	test('voice: rooms are capped, muted members stay out, staff can disconnect people', async () => {
		const others: Client[] = [];
		for (let i = 0; i < 7; i++) {
			const c = await account(`vcfill${i}@example.com`, `vcfill${i}`);
			others.push(c);
			assert.equal((await c.post('/voice/join', { ch: vc })).status, 200);
		}
		assert.equal((await alice.post('/voice/join', { ch: vc })).status, 200, 'room holds 8');
		const full = await bob.post('/voice/join', { ch: vc });
		assert.equal(full.status, 409);
		assert.match(full.data.error, /full/);
		// joining another room (or the same one again) never leaves a ghost behind
		assert.equal((await alice.post('/voice/join', { ch: vc })).status, 200);
		assert.equal((await carol.get('/chat/channels')).data.voice[vc].length, 8);

		assert.equal((await alice.post('/voice/disconnect', { userId: bobId })).status, 403, 'members cannot');
		assert.equal((await owner.post('/voice/disconnect', { userId: await me(others[0]) })).status, 200);
		assert.equal((await others[0].get(`/voice/poll?ch=${vc}`)).status, 404);
		assert.equal((await carol.get('/chat/channels')).data.voice[vc].length, 7);

		assert.equal((await owner.post('/chat/send', { ch: general, content: '/mute @bobby 5m' })).status, 200);
		assert.equal((await bob.post('/voice/join', { ch: vc })).status, 403);
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/unmute @bobby' })).status, 200);
	});

	test('voice: people who stop polling drop out of the room', async () => {
		resetLimits();
		assert.equal((await alice.post('/voice/join', { ch: vc })).status, 200);
		mock.timers.enable({ apis: ['Date'], now: Date.now() });
		try {
			mock.timers.tick(20_000);
			const voice = (await carol.get('/chat/channels')).data.voice;
			assert.equal(voice[vc], undefined, 'everyone timed out');
		} finally {
			mock.timers.reset();
		}
	});

	test('presence: the member list shows what people are doing, and respects hiding it', async () => {
		resetLimits();
		assert.equal((await new Client().post('/chat/presence', { view: 'home' })).status, 401);
		await alice.post('/chat/presence', { view: 'games', detail: 'Slope', share: true });
		await bob.post('/chat/presence', { view: 'manga', detail: 'One Piece', share: false });
		const find = async (name: string) => ((await carol.get('/chat/members')).data.members as any[]).find((m) => m.username === name);

		const a = await find('alice');
		assert.equal(a.online, true);
		assert.equal(a.activity, 'Playing Slope');
		const b = await find('bobby');
		assert.equal(b.online, true);
		assert.equal(b.activity, null, 'hidden activity stays hidden');

		await alice.post('/chat/presence', { view: 'manga', detail: 'Berserk', share: true });
		assert.equal((await find('alice')).activity, 'Reading Berserk');
		await alice.post('/chat/presence', { view: 'chat', detail: general, share: true });
		assert.equal((await find('alice')).activity, 'Chatting in #general');
		await alice.post('/chat/presence', { view: 'chat', detail: await channelId(owner, 'staff-chat'), share: true });
		assert.equal((await find('alice')).activity, 'In chat', 'staff channel names are not shown');
		await alice.post('/chat/presence', { view: 'chat', detail: await channelId(owner, 'trusted-general'), share: true });
		assert.equal((await find('alice')).activity, 'In chat', 'role-gated channel names are not shown');
		await alice.post('/chat/presence', { view: 'site', detail: 'https://secret.example/path', share: true });
		assert.equal((await find('alice')).activity, 'Browsing the web', 'addresses are never shown');
		await alice.post('/chat/presence', { view: 'bogus', share: true });
		assert.equal((await find('alice')).activity, 'On Home');
		await alice.post('/chat/presence', { view: 'games', detail: 'Slope', share: true, away: true });
		assert.equal((await find('alice')).activity, 'Away');

		await alice.post('/chat/presence', { offline: true });
		const gone = await find('alice');
		assert.equal(gone.online, false);
		assert.equal(gone.activity, null);

		await alice.post('/chat/presence', { view: 'home', share: true });
		await alice.post('/voice/join', { ch: vc });
		assert.equal((await find('alice')).voice, 'gen-vc', 'voice room shows next to the name');
		await alice.post('/voice/leave');
	});

	test('profile cards: roles, join date, and unknown members', async () => {
		const card = (await carol.get(`/chat/user?id=${aliceId}`)).data.member;
		assert.equal(card.username, 'alice');
		assert.ok(card.joined > 0);
		assert.deepEqual(card.roles.map((r: any) => r.name), ['Member']);
		assert.equal(card.top, null, 'plain members have no hoisted role');
		const boss = (await carol.get(`/chat/user?id=${(await me(owner))}`)).data.member;
		assert.equal(boss.top.name, 'Owner');
		assert.equal((await carol.get('/chat/user?id=99999')).status, 404);
		assert.equal((await new Client().get(`/chat/user?id=${aliceId}`)).status, 401);
	});

	test('reports: members report, staff see and resolve them', async () => {
		resetLimits();
		const sent = (await bob.post('/chat/send', { ch: general, content: 'something rude' })).data.id;
		assert.equal((await bob.post('/chat/report', { id: sent, reason: 'me' })).status, 400, 'not your own message');
		const rulesId = await channelId(alice, 'rules');
		const sys = (await alice.get(`/chat/poll?ch=${rulesId}&rev=0`)).data.messages.find((m: any) => m.kind === 'sys');
		assert.equal((await alice.post('/chat/report', { id: sys.id, reason: 'x' })).status, 400, 'system messages are not reportable');
		assert.equal((await alice.post('/chat/report', { id: sent, reason: 'harassment' })).status, 200);
		assert.equal((await alice.post('/chat/report', { id: sent, reason: 'again' })).status, 409);
		assert.equal((await alice.get('/admin/overview')).status, 403, 'members cannot read reports');

		const reports = (await owner.get('/admin/overview')).data.reports as any[];
		const mine = reports.find((r) => r.messageId === sent);
		assert.equal(mine.snapshot, 'something rude');
		assert.equal(mine.reporter, 'alice');
		assert.equal(mine.author, 'bobby');
		assert.equal(mine.reason, 'harassment');
		assert.equal(mine.channel, 'general');
		assert.equal((await alice.post('/admin/report/resolve', { id: mine.id })).status, 403);
		const after = (await owner.post('/admin/report/resolve', { id: mine.id })).data.reports as any[];
		assert.equal(after.some((r) => r.messageId === sent), false);
	});

	test('channels: admins can make voice channels; deleting one empties its room', async () => {
		const saved = await owner.post('/admin/channel/save', { name: 'karaoke', category: 'social', kind: 'voice', topic: 'Sing' });
		assert.equal(saved.status, 200);
		const room = saved.data.channels.find((c: any) => c.name === 'karaoke');
		assert.equal(room.kind, 'voice');
		assert.equal((await alice.post('/voice/join', { ch: room.id })).status, 200);
		assert.equal((await owner.post('/admin/channel/delete', { id: room.id })).status, 200);
		assert.equal((await alice.get(`/voice/poll?ch=${room.id}`)).status, 404);
	});

	test('an older database gets the new channels once, and deleted ones stay deleted', async () => {
		const db = getDb();
		db.exec("DELETE FROM channels WHERE name IN ('casino', 'gen-vc'); DELETE FROM settings WHERE key = 'layout_v2'");
		applyLayout(db);
		const names = () => (db.prepare('SELECT name FROM channels').all() as { name: string }[]).map((r) => r.name);
		assert.ok(names().includes('casino') && names().includes('gen-vc'), 'missing defaults come back');
		db.exec("DELETE FROM channels WHERE name = 'casino'");
		applyLayout(db);
		assert.equal(names().includes('casino'), false, 'it does not run twice');
	});
});

describe('forgot password', () => {
	test('staff reset codes: wrong codes are limited, the right one sets a new password and signs out old sessions', async () => {
		resetLimits();
		const owner = new Client();
		assert.equal((await owner.post('/login', { email: 'owner@example.com', password: 'correct horse battery' })).status, 200);
		const general = await channelId(owner, 'general');
		const forgetful = await account('forgetful@example.com', 'forgetful');
		const oldSession = forgetful.cookie;
		assert.equal((await forgetful.post('/chat/send', { ch: general, content: '/resetpw @forgetful' })).status, 403, 'members cannot make codes');
		assert.equal((await owner.post('/chat/send', { ch: general, content: '/resetpw @forgetful' })).status, 200);
		const row = getDb().prepare('SELECT hash FROM password_resets').all();
		assert.equal(row.length, 1);
		const notice = (await owner.post('/chat/send', { ch: general, content: '/resetpw @forgetful' })).data.notice as string;
		const code = /: ([A-Z2-9]{8}) /.exec(notice)?.[1] ?? '';
		assert.ok(code, 'staff are shown the code');
		const guest = new Client();
		assert.equal((await guest.post('/reset', { email: 'forgetful@example.com', code: 'WRONGCOD', password: 'brand new password' })).status, 400);
		assert.equal((await guest.post('/reset', { email: 'forgetful@example.com', code, password: 'short' })).status, 400, 'new password must be long enough');
		const done = await guest.post('/reset', { email: 'forgetful@example.com', code: code.toLowerCase(), password: 'brand new password' });
		assert.equal(done.status, 200, JSON.stringify(done.data));
		assert.equal(done.data.user.email, 'forgetful@example.com', 'signed in after the reset');
		assert.equal((await guest.post('/reset', { email: 'forgetful@example.com', code, password: 'another new password' })).status, 400, 'a code works once');
		assert.equal((await new Client().post('/login', { email: 'forgetful@example.com', password: 'correct horse battery' })).status, 401);
		assert.equal((await new Client().post('/login', { email: 'forgetful@example.com', password: 'brand new password' })).status, 200);
		forgetful.cookie = oldSession;
		assert.equal((await forgetful.get('/me')).data.user, null, 'old sessions are signed out');
	});

	test('five wrong guesses burn the code, and /forgot never reveals whether an email exists', async () => {
		resetLimits();
		const owner = new Client();
		await owner.post('/login', { email: 'owner@example.com', password: 'correct horse battery' });
		const general = await channelId(owner, 'general');
		await account('guesser@example.com', 'guesser');
		const notice = (await owner.post('/chat/send', { ch: general, content: '/resetpw @guesser' })).data.notice as string;
		const code = /: ([A-Z2-9]{8}) /.exec(notice)?.[1] ?? '';
		const c = new Client();
		for (let i = 0; i < 5; i++) assert.equal((await c.post('/reset', { email: 'guesser@example.com', code: 'AAAAAAAA', password: 'brand new password' })).status, 400);
		assert.equal((await c.post('/reset', { email: 'guesser@example.com', code, password: 'brand new password' })).status, 400, 'the right code no longer works');
		const known = await new Client().post('/forgot', { email: 'guesser@example.com' });
		const unknown = await new Client().post('/forgot', { email: 'nobody@example.com' });
		assert.deepEqual(known.data, unknown.data);
		assert.equal(known.data.mail, false, 'no mail service configured here');
	});
});

describe('staying signed in and profile', () => {
	test('a stale duplicate cookie does not hide a live session, and the header token is a backup', async () => {
		resetLimits();
		const c = new Client();
		const signup = await c.post('/signup', { email: 'sticky@example.com', password: 'correct horse battery', remember: true });
		const token = signup.data.session as string;
		assert.match(token, /^[0-9a-f]{64}$/, 'login responses carry the backup token');
		await c.post('/profile', { username: 'sticky', display: '', over13: true, rules: true });
		const real = c.cookie;
		// an old cookie with the same name arrives first
		c.cookie = `au_sid=${'0'.repeat(64)}; ${real}`;
		assert.equal((await c.get('/me')).data.user?.username, 'sticky');
		// no cookie at all, only the header
		const bare = await fetch(`${base}/me`, { headers: { 'x-aurora-session': token } });
		assert.equal((await bare.json() as any).user?.username, 'sticky');
		assert.match(bare.headers.get('set-cookie') ?? '', /au_sid=/, 'the cookie is repaired');
		assert.equal(((await (await fetch(`${base}/me`, { headers: { 'x-aurora-session': 'f'.repeat(64) } })).json()) as any).user, null);
	});

	test('an account with no roles is made a Member, so it can chat', async () => {
		resetLimits();
		const c = await account('roleless@example.com', 'roleless');
		getDb().prepare("DELETE FROM user_roles WHERE user_id = (SELECT id FROM users WHERE username = 'roleless')").run();
		const general = await channelId(c, 'general');
		const sent = await c.post('/chat/send', { ch: general, content: 'hello again' });
		assert.equal(sent.status, 200, JSON.stringify(sent.data));
	});

	test('a blocked channel says why', async () => {
		resetLimits();
		const c = await account('whywhy@example.com', 'whywhy');
		const rules = await channelId(c, 'rules');
		const poll = await c.get(`/chat/poll?ch=${rules}&rev=0`);
		assert.equal(poll.data.channel.canSend, false);
		assert.match(poll.data.channel.why, /staff/i);
		assert.ok(poll.data.me > 0);
	});

	test('bio, pronouns, banner color, look and picture are saved and shown', async () => {
		resetLimits();
		const c = await account('pretty@example.com', 'pretty');
		const set = await c.post('/account/profile', { bio: 'hi there', pronouns: 'she/her', banner: '#aa3355', look: { top: '#112233', bottom: '#445566', nameMode: 'gradient', glow: true, font: 'serif', nameA: 'javascript:1' } });
		assert.equal(set.status, 200, JSON.stringify(set.data));
		assert.equal(set.data.user.bio, 'hi there');
		assert.equal(set.data.user.pronouns, 'she/her');
		assert.equal(set.data.user.banner, '#aa3355');
		assert.equal(set.data.user.look.top, '#112233');
		assert.equal(set.data.user.look.nameA, '#ffffff', 'bad colors are dropped');
		assert.equal((await c.post('/account/profile', { banner: 'url(x)' })).status, 400);
		const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
		const up = await c.call('POST', '/account/image?as=avatar', undefined, png);
		assert.equal(up.status, 200, JSON.stringify(up.data));
		assert.match(up.data.user.avatar, /^[0-9a-f]{32}$/);
		const general = await channelId(c, 'general');
		await c.post('/chat/send', { ch: general, content: 'with a face' });
		const poll = await c.get(`/chat/poll?ch=${general}&rev=0`);
		assert.equal(poll.data.messages.at(-1).user.avatar, up.data.user.avatar);
		const view = await new Client().get('/profile/view/pretty');
		assert.equal(view.data.user.bio, 'hi there');
		assert.equal((await new Client().get('/profile/view/nobodyhere')).status, 404);
		assert.equal((await c.post('/account/profile', { avatar: null })).data.user.avatar, null);
	});
});

describe('one accounts server for many links', () => {
	const call = (origin: string, method = 'GET', headers: Record<string, string> = {}) =>
		fetch(`${base}/me`, { method, headers: { origin, ...headers } });

	test('listed origins (including wildcard subdomains) get CORS headers, others do not', async () => {
		const ok = await call('https://links.example.org');
		assert.equal(ok.headers.get('access-control-allow-origin'), 'https://links.example.org');
		assert.equal(ok.headers.get('access-control-allow-credentials'), null, 'header tokens only, no cookies');
		assert.equal((await call('https://a1.mirrors.dev')).headers.get('access-control-allow-origin'), 'https://a1.mirrors.dev');
		for (const bad of ['https://evil.example', 'https://mirrors.dev', 'https://a.mirrors.dev.evil.com', 'http://links.example.org'])
			assert.equal((await call(bad)).headers.get('access-control-allow-origin'), null, bad);
	});

	test('preflight is answered for listed origins and refused otherwise', async () => {
		const pre = await call('https://x.mirrors.dev', 'OPTIONS', { 'access-control-request-method': 'POST' });
		assert.equal(pre.status, 204);
		assert.match(pre.headers.get('access-control-allow-headers') ?? '', /x-aurora-session/);
		assert.equal((await call('https://evil.example', 'OPTIONS')).status, 403);
	});

	test('an account made on one link signs in on another through the header token', async () => {
		resetLimits();
		const signup = await fetch(`${base}/signup`, { method: 'POST', headers: { origin: 'https://a.mirrors.dev', 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nomad@example.com', password: 'correct horse battery' }) });
		assert.equal(signup.status, 200);
		// a brand new link logs in with the same email and password and gets its own token
		const login = await fetch(`${base}/login`, { method: 'POST', headers: { origin: 'https://b.mirrors.dev', 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nomad@example.com', password: 'correct horse battery' }) });
		const token = ((await login.json()) as any).session as string;
		const me = (await (await fetch(`${base}/me`, { headers: { origin: 'https://b.mirrors.dev', 'x-aurora-session': token } })).json()) as any;
		assert.equal(me.user.email, 'nomad@example.com');
	});
});
