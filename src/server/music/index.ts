import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { MUSIC_UPSTREAM, musicStatus } from './supervisor.ts';

/* Music page backend relay (aurora://music). The page never talks to the music server directly: it asks
 * this route, which forwards to x8rr/music (see music-server/, a copy of github.com/x8rr/music).
 *   <prefix>/api/music/...   forwarded as /api/music/... (search, browse, album, artist, stream, art ...)
 *   <prefix>/lyrics          synced lyrics from lrclib.net (the music server has no lyrics route)
 * Set MUSIC_URL to where the music server runs (default http://127.0.0.1:2010). */

const UPSTREAM = MUSIC_UPSTREAM;
// a cold song is matched and downloaded before the first byte (up to 45 s upstream), so wait for that instead of giving up at 20 s
const TIMEOUT_MS = 50_000;
// Only these music-server routes are reachable through here
const ALLOWED =
	/^\/api\/music\/(?:source|browse|search|stream|warm|track|manifest|art|lookup\/(?:album|artist)|album\/\d+(?:\/similar)?|artist\/\d+(?:\/similar)?|ytm\/audio\/[\w-]+)$/;
const PASS_REQ = ['range', 'accept', 'if-none-match', 'if-modified-since'];
const PASS_RES = [
	'content-type',
	'content-length',
	'content-range',
	'accept-ranges',
	'cache-control',
	'etag',
	'last-modified',
];

function send(res: ServerResponse, status: number, type: string, body: string, cache = 'no-store') {
	res.writeHead(status, {
		'Content-Type': type,
		'Cache-Control': cache,
		'X-Content-Type-Options': 'nosniff',
	});
	res.end(body);
}


/* lrc.red: search by "artist title", pick the hit whose title/artist/length match, then read its .lrc file.
 * Its .lrc has word timestamps (<mm:ss.xx>) inside each line; the player only needs line times, so they are stripped. */
const norm = (v: string) =>
	v
		.toLowerCase()
		.replace(/\([^)]*\)|\[[^\]]*\]/g, '')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
async function lrcRed(artist: string, title: string, duration: number): Promise<string> {
	const headers = { 'user-agent': 'Aurora-Music/1.0' };
	try {
		const search = await fetch(`https://lrc.red/search.json?${new URLSearchParams({ q: `${artist} ${title}`.trim() })}`, {
			headers,
			signal: AbortSignal.timeout(6000),
		});
		if (!search.ok) return '';
		const hits: any[] = ((await search.json()) as any)?.hits ?? [];
		const t = norm(title);
		const a = norm(artist);
		const ok = hits.filter(
			(h) =>
				typeof h?.isrc === 'string' &&
				/^[A-Z0-9]{8,16}$/.test(h.isrc) &&
				norm(String(h.title ?? '')) === t &&
				(!a || norm(String(h.artist ?? '')).includes(a) || a.includes(norm(String(h.artist ?? '')))) &&
				(!duration || Math.abs((Number(h.duration) || 0) - duration) <= 5)
		);
		if (!ok.length) return '';
		const file = await fetch(`https://lrc.red/s/${ok[0].isrc}.lrc`, { headers, signal: AbortSignal.timeout(8000) });
		if (!file.ok) return '';
		const text = (await file.text()).slice(0, 200_000);
		const lines = text
			.split(/\r?\n/)
			.filter((l) => /^\[\d+:\d+(?:\.\d+)?\]/.test(l))
			.map((l) => l.replace(/<\d+:\d+(?:\.\d+)?>/g, '').replace(/\s+$/, ''));
		return lines.length ? lines.join('\n') : '';
	} catch {
		return '';
	}
}

const lrcCache = new Map<string, { at: number; body: string }>();
async function lyrics(res: ServerResponse, query: URLSearchParams) {
	const artist = (query.get('artist') ?? '').slice(0, 200);
	const title = (query.get('title') ?? '').slice(0, 200);
	const album = (query.get('album') ?? '').slice(0, 200);
	const duration = Math.round(Number(query.get('duration')) || 0);
	if (!title) return send(res, 400, 'application/json', '{"error":"title required"}');
	const key = `${artist}|${title}|${album}|${duration}`.toLowerCase();
	const hit = lrcCache.get(key);
	if (hit && Date.now() - hit.at < 3_600_000)
		return send(res, 200, 'application/json; charset=utf-8', hit.body, 'public, max-age=3600');
	const headers = { 'user-agent': 'Aurora-Music/1.0' };
	const get = async (url: string) => {
		try {
			const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
			return r.ok ? await r.json() : null;
		} catch {
			return null;
		}
	};
	const p = new URLSearchParams({ track_name: title, artist_name: artist });
	if (album) p.set('album_name', album);
	if (duration) p.set('duration', String(duration));
	let found: any = await get(`https://lrclib.net/api/get?${p}`);
	if (!found) {
		const list = await get(
			`https://lrclib.net/api/search?${new URLSearchParams({ track_name: title, artist_name: artist })}`
		);
		if (Array.isArray(list))
			found =
				list.find(
					(r: any) => r.syncedLyrics && (!duration || Math.abs((r.duration ?? 0) - duration) <= 4)
				) ??
				list.find((r: any) => r.syncedLyrics || r.plainLyrics) ??
				null;
	}
	let synced = typeof found?.syncedLyrics === 'string' ? found.syncedLyrics : '';
	// Second source when LRCLIB has no timed lyrics for this song
	if (!synced) synced = await lrcRed(artist, title, duration);
	const body = JSON.stringify({
		synced,
		plain:
			typeof found?.plainLyrics === 'string' && found.plainLyrics
				? found.plainLyrics
				: synced.replace(/^\[[^\]]*\]\s*/gm, ''),
	});
	lrcCache.set(key, { at: Date.now(), body });
	if (lrcCache.size > 500) lrcCache.delete(lrcCache.keys().next().value as string);
	send(res, 200, 'application/json; charset=utf-8', body, 'public, max-age=3600');
}

/** Handles one request under `prefix` (for example "/api/music"). */
export async function handleMusic(req: IncomingMessage, res: ServerResponse, prefix: string) {
	if (req.method !== 'GET' && req.method !== 'HEAD')
		return send(res, 405, 'text/plain', 'Method not allowed');
	const url = new URL(req.url || '/', 'http://localhost');
	const rest = url.pathname.slice(prefix.length) || '/';
	if (rest === '/lyrics') return lyrics(res, url.searchParams);
	if (rest === '/status') return send(res, 200, 'application/json', JSON.stringify(await musicStatus()));
	// The page asks for <prefix>/api/music/browse, <prefix>/api/music/stream ...; a bare <prefix>/browse works too
	const path = rest.startsWith('/api/music/') ? rest : `/api/music${rest === '/' ? '' : rest}`;
	if (!ALLOWED.test(path)) return send(res, 404, 'text/plain', 'Not found');
	const headers: Record<string, string> = {};
	for (const h of PASS_REQ) if (typeof req.headers[h] === 'string') headers[h] = req.headers[h] as string;
	const ctl = new AbortController();
	res.on('close', () => ctl.abort());
	const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
	try {
		const up = await fetch(`${UPSTREAM}${path}${url.search}`, { headers, signal: ctl.signal, redirect: 'manual' });
		clearTimeout(timer);
		const out: Record<string, string> = { 'X-Content-Type-Options': 'nosniff' };
		for (const h of PASS_RES) {
			const v = up.headers.get(h);
			if (v) out[h] = v;
		}
		res.writeHead(up.status, out);
		if (req.method === 'HEAD' || !up.body) return void res.end();
		Readable.fromWeb(up.body as any).on('error', () => res.destroy()).pipe(res);
	} catch {
		clearTimeout(timer);
		if (!res.headersSent)
			send(res, 502, 'application/json', JSON.stringify({ error: 'The music server is not running yet. If Aurora just started, wait a few seconds and reload.', status: await musicStatus().catch(() => null) }));
		else res.destroy();
	}
}
