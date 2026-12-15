import type { IncomingMessage, ServerResponse } from 'node:http';
import { proxyMangadex } from './mangadex.ts';
import { proxyImage, proxyPill } from './mangapill.ts';

/* Aurora Manga API. A Node port of github.com/x8rr/manga (which ran on Bun):
 *   <prefix>/mangadex/...   MangaDex (search, latest, :uuid, :uuid/chapters, chapter/:uuid/pages)
 *   <prefix>/pill/...       MangaPill (search, title/:id/:slug, .../chapters, chapter/:id/:slug/pages)
 *   <prefix>/img?u=...      image proxy for MangaPill covers and pages
 * Everything is GET only. The browser page is views/assets/js/aurora-manga.js. */

function send(
	res: ServerResponse,
	status: number,
	type: string,
	body: string | Buffer,
	cache: string
) {
	const payload = typeof body === 'string' ? Buffer.from(body) : body;
	res.statusCode = status;
	res.setHeader('Content-Type', type);
	res.setHeader('Content-Length', payload.length);
	res.setHeader('Cache-Control', cache);
	res.end(payload);
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
	send(
		res,
		status,
		'application/json; charset=utf-8',
		JSON.stringify(data),
		status === 200 ? 'public, max-age=300' : 'no-store'
	);
}

/** Handles one request under `prefix` (for example "/api/manga"). */
export async function handleManga(
	req: IncomingMessage,
	res: ServerResponse,
	prefix: string
) {
	if (req.method !== 'GET' && req.method !== 'HEAD')
		return send(res, 405, 'text/plain', 'Method not allowed', 'no-store');
	const url = new URL(req.url || '/', 'http://localhost');
	const pathname = url.pathname.replace(/\/{2,}/g, '/');
	const rest = pathname.slice(prefix.length) || '/';

	if (rest === '/img') {
		const upstream = await proxyImage(url.searchParams.get('u') || '');
		const body = Buffer.from(await upstream.arrayBuffer());
		return send(
			res,
			upstream.status,
			upstream.headers.get('content-type') || 'text/plain',
			body,
			upstream.headers.get('cache-control') || 'no-store'
		);
	}

	if (rest.startsWith('/pill/')) {
		const result = await proxyPill(
			rest,
			url.searchParams,
			fetch,
			`${prefix}/img`
		);
		return sendJson(res, result.status, result.body);
	}

	if (rest === '/mangadex' || rest.startsWith('/mangadex/')) {
		const result = await proxyMangadex(rest, url.searchParams);
		return sendJson(res, result.status, result.body);
	}

	return sendJson(res, 404, { error: 'not found' });
}
