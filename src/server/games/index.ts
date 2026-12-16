import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

/* Game file relay for the Games page. jsDelivr sometimes refuses game repositories (403), so the
 * page asks this server instead, which reads the same files from GitHub and falls back to
 * jsDelivr's mirrors. URLs mirror jsDelivr's, so the page only swaps its base address:
 *   <prefix>/cdn/gh/<owner>/<repo>@<ref>/<path>   one file ("latest" means the default branch)
 *   <prefix>/list/gh/<owner>/<repo>@<ref>         file list, in jsDelivr's "flat" shape
 *   <prefix>/play/gh|gl/<owner>/<repo>@<ref>/<path>  a multi-file game: every file with its real
 *                                                  type, in a sandbox (used for Selenite)
 *   <prefix>/polar[/<Provider>]                    the Polar game list (vendor/polar/games.json.gz)
 * "gl" is GitLab (Selenite lives at gitlab.com/skysthelimit.dev/selenite). Played games run with the same
 * sandbox flags Selenite's own player uses, including same-origin (Unity and most saves need it).
 * Only the repositories below are served, so this is not an open proxy. Add more with the
 * GAME_REPOS environment variable (comma separated "owner/repo"). Set GITHUB_TOKEN to raise
 * GitHub's rate limit for the file lists. */

const ALLOWED = new Set(
	[
		'gn-math/html',
		'gn-math/covers',
		'gn-math/assets',
		'daknux/assets',
		'daknux/html',
		'daknux/covers',
		// WanoCapy's Chicken Kings Vault and gmshelf's lists
		'wanocapy/chickenkingsvault',
		'gmshelf/ckv',
		'gmshelf/ugs',
		'gmshelf/truffled',
		'gmshelf/seraph',
		// GitLab repositories carry a "gl:" prefix
		'gl:skysthelimit.dev/selenite',
		...(process.env.GAME_REPOS ?? '').split(','),
	]
		.map((repo) => repo.trim().toLowerCase())
		.filter(Boolean)
);
const MAX_BYTES = 40 * 1024 * 1024;
const MIRRORS = [
	'https://fastly.jsdelivr.net',
	'https://gcore.jsdelivr.net',
	'https://testingcf.jsdelivr.net',
	'https://cdn.jsdelivr.net',
];
const TYPES: Record<string, string> = {
	'.json': 'application/json; charset=utf-8',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.gif': 'image/gif',
	'.svg': 'image/svg+xml',
	'.js': 'text/plain; charset=utf-8',
	'.css': 'text/plain; charset=utf-8',
	// Game pages are sent as text: the Games page reads them with fetch() and runs them in its own
	// frame, and opening one directly must never run it on the site's origin.
	'.html': 'text/plain; charset=utf-8',
	'.htm': 'text/plain; charset=utf-8',
};
const SAFE_NAME = /^[\w.-]+$/;
// Types for the files of a multi-file game (the /play/ route)
const PLAY_TYPES: Record<string, string> = {
	...TYPES,
	'.html': 'text/html; charset=utf-8',
	'.htm': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.wasm': 'application/wasm',
	'.mp3': 'audio/mpeg',
	'.ogg': 'audio/ogg',
	'.wav': 'audio/wav',
	'.mp4': 'video/mp4',
	'.webm': 'video/webm',
	'.ico': 'image/x-icon',
	'.txt': 'text/plain; charset=utf-8',
	'.xml': 'application/xml',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
	'.otf': 'font/otf',
	'.data': 'application/octet-stream',
	'.unityweb': 'application/octet-stream',
};
const SAFE_SEGMENT = /^[^\0-\x1f\\/]+$/;

const ua = { 'user-agent': 'Aurora-Games/1.0' };
const timeout = () => AbortSignal.timeout(20000);

function send(
	res: ServerResponse,
	status: number,
	type: string,
	body: string | Buffer,
	cache = 'no-store'
) {
	const payload = typeof body === 'string' ? Buffer.from(body) : body;
	res.writeHead(status, {
		'Content-Type': type,
		'Content-Length': payload.length,
		'Cache-Control': cache,
		'X-Content-Type-Options': 'nosniff',
		'Content-Security-Policy': 'sandbox',
		'Cross-Origin-Resource-Policy': 'same-origin',
	});
	res.end(payload);
}

const ext = (name: string) => {
	const dot = name.lastIndexOf('.');
	return dot < 0 ? '' : name.slice(dot).toLowerCase();
};

type Repo = { owner: string; repo: string; ref: string; host: 'gh' | 'gl' };
function parseRepo(
	host: 'gh' | 'gl',
	owner: string,
	repo: string,
	ref: string
): Repo | null {
	if (![owner, repo, ref].every((part) => SAFE_NAME.test(part))) return null;
	const key = `${owner}/${repo}`.toLowerCase();
	if (!ALLOWED.has(host === 'gl' ? `gl:${key}` : key)) return null;
	return { owner, repo, ref, host };
}

async function firstOk(urls: string[], headers: Record<string, string> = ua) {
	for (const url of urls) {
		try {
			const upstream = await fetch(url, { headers, signal: timeout() });
			if (upstream.ok) return upstream;
		} catch {
			// try the next source
		}
	}
	return null;
}

function fileSources(r: Repo, path: string) {
	if (r.host === 'gl') {
		const ref = r.ref === 'latest' ? 'HEAD' : r.ref;
		return [
			`https://gitlab.com/${r.owner}/${r.repo}/-/raw/${ref}/${path}`,
			...MIRRORS.map(
				(mirror) => `${mirror}/gl/${r.owner}/${r.repo}@${r.ref === 'latest' ? 'main' : r.ref}/${path}`
			),
		];
	}
	const gitRef = r.ref === 'latest' ? 'HEAD' : r.ref;
	return [
		`https://raw.githubusercontent.com/${r.owner}/${r.repo}/${gitRef}/${path}`,
		...MIRRORS.map((mirror) => `${mirror}/gh/${r.owner}/${r.repo}@${r.ref}/${path}`),
	];
}

/* Selenite's pages point at the root of its own site ("/js/all.min.js", "/semag/<game>/..."). Played
 * from here, that root is this route, so those paths are pointed back at the repository. */
function rootToRepo(text: string, base: string, html: boolean) {
	let out = text.replace(
		/(\burl\(\s*["']?)\/(?!\/)/g,
		(_m, head) => `${head}${base}/`
	);
	if (html) {
		out = out
			.replace(/(\bsrc\s*=\s*["'])\/(?!\/)/gi, (_m, head) => `${head}${base}/`)
			.replace(/<link\b[^>]*>/gi, (tag) =>
				tag.replace(/(\bhref\s*=\s*["'])\/(?!\/)/i, (_m, head) => `${head}${base}/`)
			);
	}
	return out;
}

async function relayFile(
	res: ServerResponse,
	r: Repo,
	segments: string[],
	play = false,
	prefix = ''
) {
	const path = segments.map(encodeURIComponent).join('/');
	// Selenite's own site script (tab cloak, its chat socket, panic-key redirects) has no job inside
	// Aurora, and its socket and redirects would only get in a game's way.
	if (play && r.host === 'gl' && /^js\/all(?:\.min)?\.js$/.test(segments.join('/')))
		return void send(res, 200, 'text/javascript; charset=utf-8', '/* Selenite site script: not used here */', 'public, max-age=3600');
	const upstream = await firstOk(fileSources(r, path));
	if (!upstream) return send(res, 404, 'text/plain', 'Not found');
	const length = Number(upstream.headers.get('content-length') ?? 0);
	if (length > MAX_BYTES) return send(res, 413, 'text/plain', 'Too large');
	const body = Buffer.from(await upstream.arrayBuffer());
	if (body.length > MAX_BYTES) return send(res, 413, 'text/plain', 'Too large');
	const name = segments[segments.length - 1];
	if (play) {
		let payload = body;
		const kind = ext(name);
		if ((kind === '.html' || kind === '.htm' || kind === '.css') && prefix)
			payload = Buffer.from(
				rootToRepo(
					body.toString('utf8'),
					`${prefix}/play/${r.host}/${r.owner}/${r.repo}@${r.ref}`,
					kind !== '.css'
				)
			);
		// A game page runs in a sandbox with no access to this site's cookies or storage; its own
		// files load from this same route, so they need CORS/CORP headers to reach the sandbox.
		res.writeHead(200, {
			'Content-Type': PLAY_TYPES[ext(name)] || 'application/octet-stream',
			'Content-Length': payload.length,
			'Cache-Control': 'public, max-age=3600',
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy':
				'sandbox allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-forms allow-modals allow-downloads',
			'Cross-Origin-Resource-Policy': 'cross-origin',
			'Access-Control-Allow-Origin': '*',
		});
		return void res.end(payload);
	}
	send(
		res,
		200,
		TYPES[ext(name)] || 'application/octet-stream',
		body,
		'public, max-age=3600'
	);
}

/* GitLab has no single "all files" call: the tree comes in pages of 100, fetched a few at a time. */
async function listGitlab(r: Repo): Promise<string[] | null> {
	const project = encodeURIComponent(`${r.owner}/${r.repo}`);
	const base = `https://gitlab.com/api/v4/projects/${project}/repository/tree?recursive=true&per_page=100${
		r.ref === 'latest' ? '' : `&ref=${encodeURIComponent(r.ref)}`
	}`;
	const page = async (n: number) => {
		const res = await fetch(`${base}&page=${n}`, { headers: ua, signal: timeout() });
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const rows = (await res.json()) as { type: string; path: string }[];
		return {
			rows,
			total: Number(res.headers.get('x-total-pages') ?? 0),
			next: Number(res.headers.get('x-next-page') ?? 0),
		};
	};
	try {
		const first = await page(1);
		const files = first.rows.filter((e) => e.type === 'blob').map((e) => `/${e.path}`);
		const last = Math.min(first.total || 0, 150);
		if (last > 1) {
			for (let n = 2; n <= last; n += 6) {
				const batch = await Promise.all(
					Array.from({ length: Math.min(6, last - n + 1) }, (_, i) => page(n + i))
				);
				for (const b of batch)
					for (const e of b.rows) if (e.type === 'blob') files.push(`/${e.path}`);
			}
		} else {
			let next = first.next;
			for (let guard = 0; next && guard < 150; guard++) {
				const b = await page(next);
				for (const e of b.rows) if (e.type === 'blob') files.push(`/${e.path}`);
				next = b.next;
			}
		}
		return files;
	} catch {
		return null;
	}
}

const lists = new Map<string, { at: number; body: string }>();
async function relayList(res: ServerResponse, r: Repo) {
	const key = `${r.host}:${r.owner}/${r.repo}@${r.ref}`.toLowerCase();
	const hit = lists.get(key);
	if (hit && Date.now() - hit.at < 10 * 60 * 1000)
		return send(res, 200, 'application/json; charset=utf-8', hit.body, 'public, max-age=300');

	if (r.host === 'gl') {
		const found = await listGitlab(r);
		if (!found) return send(res, 502, 'text/plain', 'Could not list files');
		const out = JSON.stringify({ files: found.map((name) => ({ name })) });
		lists.set(key, { at: Date.now(), body: out });
		return send(res, 200, 'application/json; charset=utf-8', out, 'public, max-age=300');
	}
	const headers: Record<string, string> = {
		...ua,
		accept: 'application/vnd.github+json',
	};
	if (process.env.GITHUB_TOKEN)
		headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
	let files: string[] | null = null;
	try {
		let ref = r.ref;
		if (ref === 'latest') {
			const info = await fetch(
				`https://api.github.com/repos/${r.owner}/${r.repo}`,
				{ headers, signal: timeout() }
			);
			if (info.ok) ref = (await info.json()).default_branch || 'main';
		}
		const tree = await fetch(
			`https://api.github.com/repos/${r.owner}/${r.repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
			{ headers, signal: timeout() }
		);
		if (tree.ok) {
			const data = await tree.json();
			// a truncated tree is missing files, so it is not used
			if (!data.truncated && Array.isArray(data.tree))
				files = data.tree
					.filter((e: { type: string }) => e.type === 'blob')
					.map((e: { path: string }) => `/${e.path}`);
		}
	} catch {
		// fall through to jsDelivr's list
	}
	if (!files) {
		const upstream = await firstOk([
			`https://data.jsdelivr.com/v1/packages/gh/${r.owner}/${r.repo}@${r.ref}?structure=flat`,
		]);
		if (upstream) {
			const data = await upstream.json().catch(() => null);
			if (data && Array.isArray(data.files))
				files = data.files.map((f: { name: string }) => f.name);
		}
	}
	if (!files) return send(res, 502, 'text/plain', 'Could not list files');
	const body = JSON.stringify({ files: files.map((name) => ({ name })) });
	lists.set(key, { at: Date.now(), body });
	send(res, 200, 'application/json; charset=utf-8', body, 'public, max-age=300');
}

/* ---- Polar list: ~58,000 embeddable games from 11 providers ---- */
const polarRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
type PolarRow = [title: string, thumb: string, embed: string];
let polarCache: Map<string, { json: Buffer; gz: Buffer }> | null = null;
let polarLoading: Promise<typeof polarCache> | null = null;
function polarLoad() {
	polarLoading ??= (async () => {
		try {
			const raw = await readFile(resolve(polarRoot, 'vendor', 'polar', 'games.json.gz'));
			const data = JSON.parse(gunzipSync(raw).toString('utf8')) as {
				sources: Record<string, PolarRow[]>;
			};
			const cache = new Map<string, { json: Buffer; gz: Buffer }>();
			const put = (key: string, value: unknown) => {
				const json = Buffer.from(JSON.stringify(value));
				cache.set(key, { json, gz: gzipSync(json, { level: 6 }) });
			};
			const names = Object.keys(data.sources);
			put(
				'',
				names.map((name) => ({ name, count: data.sources[name].length }))
			);
			for (const name of names) put(name.toLowerCase(), data.sources[name]);
			put(
				'all',
				names.flatMap((name) => data.sources[name].map((row) => [...row, name]))
			);
			return cache;
		} catch {
			polarLoading = null; // try again on the next request
			return null;
		}
	})();
	return polarLoading;
}
async function relayPolar(req: IncomingMessage, res: ServerResponse, name: string) {
	const cache = await polarLoad();
	const hit = cache?.get(name.toLowerCase());
	if (!hit) return send(res, 404, 'text/plain', 'Not found');
	const gzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
	const body = gzip ? hit.gz : hit.json;
	res.writeHead(200, {
		'Content-Type': 'application/json; charset=utf-8',
		'Content-Length': body.length,
		...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
		Vary: 'Accept-Encoding',
		'Cache-Control': 'public, max-age=3600',
		'X-Content-Type-Options': 'nosniff',
		'Cross-Origin-Resource-Policy': 'same-origin',
	});
	res.end(req.method === 'HEAD' ? undefined : body);
}

/* ---- PS5-Net2 library: the html game catalog (names, authors, file names) and its covers, kept on this server ---- */
let ps5Catalog: Buffer | null = null;
async function relayPs5(req: IncomingMessage, res: ServerResponse, what: string, id: string) {
	const head = {
		'X-Content-Type-Options': 'nosniff',
		'Cross-Origin-Resource-Policy': 'same-origin',
	};
	try {
		if (what === 'catalog') {
			ps5Catalog ??= await readFile(resolve(polarRoot, 'vendor', 'ps5', 'catalog.json.gz'));
			const gzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
			const body = gzip ? ps5Catalog : gunzipSync(ps5Catalog);
			res.writeHead(200, {
				'Content-Type': 'application/json; charset=utf-8',
				'Content-Length': body.length,
				...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
				Vary: 'Accept-Encoding',
				'Cache-Control': 'public, max-age=3600',
				...head,
			});
			return res.end(req.method === 'HEAD' ? undefined : body);
		}
		if (what === 'cover' && /^\d{1,6}$/.test(id)) {
			const body = await readFile(resolve(polarRoot, 'vendor', 'ps5', 'covers', `${id}.webp`));
			res.writeHead(200, {
				'Content-Type': 'image/webp',
				'Content-Length': body.length,
				'Cache-Control': 'public, max-age=604800',
				...head,
			});
			return res.end(req.method === 'HEAD' ? undefined : body);
		}
	} catch {
		// fall through to 404
	}
	return send(res, 404, 'text/plain', 'Not found');
}

/** Handles one request under `prefix` (for example "/api/games"). */
export async function handleGames(
	req: IncomingMessage,
	res: ServerResponse,
	prefix: string
) {
	if (req.method !== 'GET' && req.method !== 'HEAD')
		return send(res, 405, 'text/plain', 'Method not allowed');
	const pathname = new URL(req.url || '/', 'http://localhost').pathname;
	const rest = pathname.slice(prefix.length);
	let parts: string[];
	try {
		parts = rest.split('/').filter((part, i) => i === 0 || part !== '').map(decodeURIComponent);
	} catch {
		return send(res, 404, 'text/plain', 'Not found');
	}
	if (parts[1] === 'polar' && parts.length <= 3)
		return relayPolar(req, res, parts[2] ?? '');
	if (parts[1] === 'ps5' && parts.length <= 3)
		return relayPs5(req, res, parts[2] ?? '', (parts[3] ?? '').replace(/\.webp$/, ''));
	if (parts[1] === 'ps5' && parts[2] === 'cover' && parts.length === 4)
		return relayPs5(req, res, 'cover', parts[3].replace(/\.webp$/, ''));
	// parts: ["", "cdn"|"list"|"play", "gh"|"gl", owner, "repo@ref", ...path]
	const [, kind, source, owner, repoRef, ...path] = parts;
	const at = (repoRef ?? '').lastIndexOf('@');
	const r =
		(source === 'gh' || source === 'gl') && owner && at > 0
			? parseRepo(source, owner, repoRef.slice(0, at), repoRef.slice(at + 1))
			: null;
	if (!r) return send(res, 404, 'text/plain', 'Not found');
	if (kind === 'list' && path.length === 0) return relayList(res, r);
	if (
		(kind === 'cdn' || kind === 'play') &&
		path.length > 0 &&
		path.every((s) => s !== '.' && s !== '..' && SAFE_SEGMENT.test(s))
	)
		return relayFile(res, r, path, kind === 'play', prefix);
	return send(res, 404, 'text/plain', 'Not found');
}
