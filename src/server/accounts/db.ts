import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/* Aurora accounts + chat storage (SQLite, Node's built-in node:sqlite).
 * The database lives in AURORA_DATA_DIR (default ./data). On Fly.io point it at
 * a mounted volume (see fly.toml). Use ":memory:" for tests. */

export const PERMS = [
	'send', // post messages
	'attach', // upload images
	'react', // add reactions
	'post_readonly', // post in read-only / locked channels (announcements, rules)
	'delete_others', // delete other people's messages
	'mute', // timeout members, warn, slowmode, clear
	'kick', // sign a member out
	'ban', // ban and unban
	'manage_channels', // create/edit channels, lock/unlock
	'manage_roles', // create/edit roles and assign them
	'view_staff', // see staff-only channels
	'bypass_slowmode', // ignore slowmode and lockdown
	'view_audit', // read the audit log, see emails
	'admin', // every permission
] as const;
export type Perm = (typeof PERMS)[number];

export interface RoleSeed {
	name: string;
	color: string;
	badge: string;
	rank: number;
	perms: Perm[];
}

const basic: Perm[] = ['send', 'attach', 'react'];
const modPerms: Perm[] = [
	...basic,
	'delete_others',
	'mute',
	'view_staff',
	'bypass_slowmode',
];

export const DEFAULT_ROLES: RoleSeed[] = [
	{ name: 'Owner', color: '#ffd166', badge: 'OWNER', rank: 100, perms: ['admin'] },
	{
		name: 'Admin',
		color: '#ff6b81',
		badge: 'ADMIN',
		rank: 80,
		perms: [
			...modPerms,
			'post_readonly',
			'kick',
			'ban',
			'manage_channels',
			'manage_roles',
			'view_audit',
		],
	},
	{
		name: 'Mod',
		color: '#a78bfa',
		badge: 'MOD',
		rank: 60,
		perms: [...modPerms, 'post_readonly', 'kick', 'ban'],
	},
	{ name: 'Trial Mod', color: '#5eead4', badge: 'TRIAL MOD', rank: 50, perms: [...modPerms, 'kick'] },
	// Hands-on trusted members: they can see #trusted-general. Staff give it out.
	{ name: 'Trusted', color: '#7dd3fc', badge: 'TRUSTED', rank: 20, perms: basic },
	{ name: 'Member', color: '#e6fff6', badge: '', rank: 10, perms: basic },
];

interface ChannelSeed {
	name: string;
	category: string;
	topic: string;
	kind?: 'text' | 'announce' | 'voice';
	readonly?: number;
	staff?: number;
	public_read?: number;
	/** Only Trusted members and staff can see it (done with role overrides). */
	restricted?: boolean;
}

/* The default layout, in sidebar order. Voice channels ("voice") are rooms where
 * signed-in members talk; they still have a text chat of their own. */
export const DEFAULT_CHANNELS: ChannelSeed[] = [
	{ name: 'rules', category: 'info', kind: 'announce', readonly: 1, public_read: 1, topic: 'Read these before you chat.' },
	{ name: 'announcements', category: 'info', kind: 'announce', readonly: 1, public_read: 1, topic: 'News from the Aurora team.' },
	{ name: 'updates', category: 'info', kind: 'announce', readonly: 1, public_read: 1, topic: 'What is new in Aurora.' },
	{ name: 'general', category: 'social', topic: 'Talk about anything.' },
	{ name: 'general-2', category: 'social', topic: 'More room to talk.' },
	{ name: 'trusted-general', category: 'social', restricted: true, topic: 'A quieter room for trusted members.' },
	{ name: 'casino', category: 'social', topic: 'Games of luck. Pretend coins only, no real money.' },
	{ name: 'playables', category: 'social', topic: 'Games and things to play together.' },
	{ name: 'art', category: 'social', topic: 'Drawings, edits and screenshots.' },
	{ name: 'gen-vc', category: 'social', kind: 'voice', topic: 'Hang out and talk.' },
	{ name: 'share-music', category: 'social', topic: 'Songs and playlists you like.' },
	{ name: 'share-themes', category: 'social', topic: 'Show off your Aurora theme and wallpaper.' },
	{ name: 'suggest-games', category: 'suggestions', topic: 'Games you want added to Aurora.' },
	{ name: 'tag-ideas', category: 'suggestions', topic: 'Ideas for tags and ways to sort things.' },
	{ name: 'suggest-features', category: 'suggestions', topic: 'Tell us what Aurora should get next.' },
	{ name: 'report-issues', category: 'suggestions', topic: 'Something broken? Say what and where.' },
	{ name: 'staff-chat', category: 'staff', staff: 1, topic: 'Staff only.' },
];

const RULES = [
	'Welcome to Aurora Chat. Be kind and use common sense.',
	'1. No slurs, harassment or hate.\n2. Nothing sexual, and no sharing personal info (yours or anyone else\'s).\n3. No spam, scams or advertising.\n4. Do not ask staff to break these rules, and do not pretend to be staff.\n5. Staff decisions are final. Report problems in #report-issues.',
];

export type Db = DatabaseSync;

/* Chat history lives in aurora.db, so it only survives a deploy or restart when the data folder is on a
 * mounted volume. A folder on the same disk as "/" is part of the container and is erased with it. */
export const storage: { dir: string; persistent: boolean | null; warning: string } = {
	dir: '',
	persistent: null,
	warning: '',
};
function checkStorage(dir: string) {
	storage.dir = dir;
	try {
		const onRoot = statSync(dir).dev === statSync('/').dev;
		const inContainer = process.env.AURORA_DATA_DIR === '/data' || process.env.FLY_APP_NAME || process.env.RENDER;
		storage.persistent = !(onRoot && inContainer);
	} catch {
		storage.persistent = null;
	}
	if (storage.persistent === false) {
		storage.warning =
			'Chat history is NOT on a persistent volume, so every deploy or restart will erase all accounts and messages. Create a volume and mount it at /data (see ACCOUNTS.md, step 2).';
		console.warn(`[aurora] WARNING: ${storage.warning}`);
	}
}
let db: Db | null = null;

export function openDb(dir = process.env.AURORA_DATA_DIR || 'data'): Db {
	let file = ':memory:';
	if (dir !== ':memory:') {
		mkdirSync(join(dir, 'uploads'), { recursive: true });
		file = join(dir, 'aurora.db');
		checkStorage(dir);
	}
	const database = new DatabaseSync(file);
	database.exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA foreign_keys = ON;
		PRAGMA busy_timeout = 5000;
		CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY,
			email TEXT NOT NULL UNIQUE COLLATE NOCASE,
			pass TEXT,
			google INTEGER NOT NULL DEFAULT 0,
			username TEXT UNIQUE COLLATE NOCASE,
			display TEXT NOT NULL DEFAULT '',
			hue INTEGER NOT NULL DEFAULT 160,
			created INTEGER NOT NULL,
			last_seen INTEGER NOT NULL DEFAULT 0,
			profile_done INTEGER NOT NULL DEFAULT 0,
			muted_until INTEGER NOT NULL DEFAULT 0,
			banned INTEGER NOT NULL DEFAULT 0,
			ban_reason TEXT NOT NULL DEFAULT ''
		);
		CREATE TABLE IF NOT EXISTS sessions (
			hash TEXT PRIMARY KEY,
			user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			created INTEGER NOT NULL,
			expires INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS roles (
			id INTEGER PRIMARY KEY,
			name TEXT NOT NULL UNIQUE COLLATE NOCASE,
			color TEXT NOT NULL DEFAULT '#e6fff6',
			badge TEXT NOT NULL DEFAULT '',
			rank INTEGER NOT NULL DEFAULT 10,
			perms TEXT NOT NULL DEFAULT '[]',
			builtin INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE IF NOT EXISTS user_roles (
			user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
			PRIMARY KEY (user_id, role_id)
		);
		CREATE TABLE IF NOT EXISTS channels (
			id INTEGER PRIMARY KEY,
			name TEXT NOT NULL UNIQUE COLLATE NOCASE,
			category TEXT NOT NULL DEFAULT 'social',
			kind TEXT NOT NULL DEFAULT 'text',
			topic TEXT NOT NULL DEFAULT '',
			position INTEGER NOT NULL DEFAULT 0,
			public_read INTEGER NOT NULL DEFAULT 0,
			staff INTEGER NOT NULL DEFAULT 0,
			readonly INTEGER NOT NULL DEFAULT 0,
			locked INTEGER NOT NULL DEFAULT 0,
			slowmode INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE IF NOT EXISTS channel_roles (
			channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
			role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
			can_view INTEGER,
			can_send INTEGER,
			PRIMARY KEY (channel_id, role_id)
		);
		CREATE TABLE IF NOT EXISTS messages (
			id INTEGER PRIMARY KEY,
			channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
			user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
			kind TEXT NOT NULL DEFAULT 'msg',
			content TEXT NOT NULL DEFAULT '',
			reply_to INTEGER,
			attachment TEXT,
			created INTEGER NOT NULL,
			deleted INTEGER NOT NULL DEFAULT 0,
			rev INTEGER NOT NULL DEFAULT 0
		);
		CREATE INDEX IF NOT EXISTS messages_channel ON messages(channel_id, id);
		CREATE INDEX IF NOT EXISTS messages_rev ON messages(channel_id, rev);
		CREATE TABLE IF NOT EXISTS reactions (
			message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
			user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			emoji TEXT NOT NULL,
			PRIMARY KEY (message_id, user_id, emoji)
		);
		CREATE TABLE IF NOT EXISTS uploads (
			id TEXT PRIMARY KEY,
			user_id INTEGER NOT NULL,
			mime TEXT NOT NULL,
			size INTEGER NOT NULL,
			created INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS audit (
			id INTEGER PRIMARY KEY,
			actor_id INTEGER,
			action TEXT NOT NULL,
			target TEXT NOT NULL DEFAULT '',
			detail TEXT NOT NULL DEFAULT '',
			created INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS reports (
			id INTEGER PRIMARY KEY,
			message_id INTEGER NOT NULL,
			channel_id INTEGER,
			reporter_id INTEGER NOT NULL,
			author_id INTEGER,
			reason TEXT NOT NULL DEFAULT '',
			snapshot TEXT NOT NULL DEFAULT '',
			created INTEGER NOT NULL,
			resolved INTEGER NOT NULL DEFAULT 0,
			resolver_id INTEGER
		);
		CREATE INDEX IF NOT EXISTS reports_open ON reports(resolved, id);
		CREATE TABLE IF NOT EXISTS password_resets (
			user_id INTEGER PRIMARY KEY,
			hash TEXT NOT NULL,
			expires INTEGER NOT NULL,
			tries INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
	`);
	// Profile fields added after the first release. ALTER only when missing.
	const have = new Set(
		(database.prepare('PRAGMA table_info(users)').all() as unknown as { name: string }[]).map((c) => c.name)
	);
	for (const [name, def] of [
		['bio', "TEXT NOT NULL DEFAULT ''"],
		['pronouns', "TEXT NOT NULL DEFAULT ''"],
		['avatar', "TEXT NOT NULL DEFAULT ''"],
		['banner', "TEXT NOT NULL DEFAULT ''"],
		['look', "TEXT NOT NULL DEFAULT ''"],
	] as const)
		if (!have.has(name)) database.exec(`ALTER TABLE users ADD COLUMN ${name} ${def}`);
	seed(database);
	return database;
}

function seed(database: Db) {
	const hasRoles = database.prepare('SELECT COUNT(*) AS n FROM roles').get() as {
		n: number;
	};
	if (!hasRoles.n) {
		const insert = database.prepare(
			'INSERT INTO roles (name, color, badge, rank, perms, builtin) VALUES (?, ?, ?, ?, ?, 1)'
		);
		for (const r of DEFAULT_ROLES)
			insert.run(r.name, r.color, r.badge, r.rank, JSON.stringify(r.perms));
	}
	const fresh = !(
		database.prepare('SELECT COUNT(*) AS n FROM channels').get() as { n: number }
	).n;
	applyLayout(database);
	if (fresh) {
		const rules = database
			.prepare("SELECT id FROM channels WHERE name = 'rules'")
			.get() as { id: number };
		const post = database.prepare(
			`INSERT INTO messages (channel_id, user_id, kind, content, created, rev)
			 VALUES (?, NULL, 'sys', ?, ?, (SELECT COALESCE(MAX(rev), 0) + 1 FROM messages))`
		);
		for (const text of RULES) post.run(rules.id, text, Date.now());
	}
}

/* Brings a database up to the current default layout exactly once (the flag lives
 * in `settings`). New installs get every default channel; older databases get the
 * ones they are missing, the Trusted role, and the new sidebar order. Channels an
 * admin deletes later stay deleted, because this never runs a second time. */
export function applyLayout(database: Db) {
	const done = database
		.prepare("SELECT 1 FROM settings WHERE key = 'layout_v2'")
		.get();
	if (done) return;

	database
		.prepare(
			"INSERT OR IGNORE INTO roles (name, color, badge, rank, perms, builtin) VALUES (?, ?, ?, ?, ?, 1)"
		)
		.run('Trusted', '#7dd3fc', 'TRUSTED', 20, JSON.stringify(basic));

	const insert = database.prepare(
		`INSERT OR IGNORE INTO channels (name, category, kind, topic, position, public_read, staff, readonly)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
	);
	const roleId = (name: string) =>
		(database.prepare('SELECT id FROM roles WHERE name = ?').get(name) as
			| { id: number }
			| undefined)?.id;
	const gate = database.prepare(
		'INSERT OR REPLACE INTO channel_roles (channel_id, role_id, can_view, can_send) VALUES (?, ?, ?, NULL)'
	);

	// Channels already there keep their place after the defaults; the defaults
	// are laid out in the order above.
	const known = new Set(DEFAULT_CHANNELS.map((c) => c.name));
	database
		.prepare('SELECT id, name FROM channels')
		.all()
		.forEach((row) => {
			const r = row as { id: number; name: string };
			if (!known.has(r.name.toLowerCase()))
				database.prepare('UPDATE channels SET position = position + 100 WHERE id = ?').run(r.id);
		});

	DEFAULT_CHANNELS.forEach((c, i) => {
		const made = insert.run(
			c.name,
			c.category,
			c.kind ?? 'text',
			c.topic,
			i,
			c.public_read ?? 0,
			c.staff ?? 0,
			c.readonly ?? 0
		);
		database.prepare('UPDATE channels SET position = ? WHERE name = ?').run(i, c.name);
		if (c.restricted && made.changes) {
			const id = Number(made.lastInsertRowid);
			const member = roleId('Member');
			if (member) gate.run(id, member, 0);
			for (const name of ['Trusted', 'Trial Mod', 'Mod', 'Admin', 'Owner']) {
				const role = roleId(name);
				if (role) gate.run(id, role, 1);
			}
		}
	});
	database
		.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('layout_v2', '1')")
		.run();
}

export function getDb(): Db {
	db ??= openDb();
	return db;
}

export function setDb(database: Db | null) {
	db = database;
}
