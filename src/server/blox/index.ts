import { createReadStream } from 'node:fs';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, extname, normalize, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

/* Roblox in the browser (webblox), mounted at <base>blox/. A Node port of server/blox.ts from
 * github.com/x8rr/webblox-built (which ran on Bun). It serves the host page in blox/, the epoxy
 * client, and the engine that blox/fetch-webblox.mjs puts in vendor/webblox/engine/. Every
 * response is cross-origin isolated: the engine runs on pthreads over a shared WebAssembly.Memory.
 * The Wisp relay that page uses is in ./wisp.ts. */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hostDir = resolve(root, 'blox');
const engineDir = resolve(root, 'vendor', 'webblox', 'engine');
const epoxyFile = resolve(
	root,
	'node_modules',
	'@mercuryworkshop',
	'epoxy-transport',
	'dist',
	'index.mjs'
);

const HOST_FILES = new Set(['index.html', 'host.js', 'host.css', 'sw.js']);
const MIME_TYPES: Record<string, string> = {
	'.css': 'text/css; charset=utf-8',
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.otf': 'font/otf',
	'.png': 'image/png',
	'.ttf': 'font/ttf',
	'.wasm': 'application/wasm',
};
// Engine content paths as the metadata list writes them; anything else is not something the engine asks for.
const ENGINE_PATH = /^[A-Za-z0-9_@ .()+-]+(?:\/[A-Za-z0-9_@ .()+-]+)*$/;

function isolated(headers: Record<string, string>): Headers {
	return new Headers({
		...headers,
		'Cross-Origin-Opener-Policy': 'same-origin',
		'Cross-Origin-Embedder-Policy': 'require-corp',
		'Cross-Origin-Resource-Policy': 'same-origin',
		'Referrer-Policy': 'strict-origin-when-cross-origin',
		'X-Content-Type-Options': 'nosniff',
	});
}

const notFound = () =>
	new Response('Not found', {
		status: 404,
		headers: isolated({
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'no-store',
		}),
	});

const statFile = async (path: string) => {
	try {
		const info = await stat(path);
		return info.isFile() ? info : null;
	} catch {
		return null;
	}
};

const inside = (rootDir: string, relative: string): string | null => {
	const path = resolve(rootDir, relative);
	return path.startsWith(`${rootDir}${sep}`) ? path : null;
};

// Revalidated on every load (no-cache + last-modified): the engine keeps the same paths across
// versions, so a cached WebClient.js must never outlive the WebClient.wasm it was built with.
async function serveFile(req: Request, path: string): Promise<Response | null> {
	const info = await statFile(path);
	if (!info) return null;
	const headers: Record<string, string> = {
		'content-type':
			MIME_TYPES[extname(path).toLowerCase()] || 'application/octet-stream',
		'cache-control': 'no-cache',
		'last-modified': new Date(info.mtimeMs).toUTCString(),
	};
	const since = Date.parse(req.headers.get('if-modified-since') ?? '');
	if (
		Number.isFinite(since) &&
		Math.floor(info.mtimeMs / 1000) <= Math.floor(since / 1000)
	)
		return new Response(null, { status: 304, headers: isolated(headers) });
	let file = path;
	let size = info.size;
	// fetch-webblox.mjs leaves a gzip copy of the 100 MB engine binary.
	if (/\bgzip\b/.test(req.headers.get('accept-encoding') ?? '')) {
		const gzip = await statFile(`${path}.gz`);
		if (gzip) {
			file = `${path}.gz`;
			size = gzip.size;
			headers['content-encoding'] = 'gzip';
			headers.vary = 'Accept-Encoding';
		}
	}
	headers['content-length'] = String(size);
	const body =
		req.method === 'HEAD'
			? null
			: (Readable.toWeb(createReadStream(file)) as ReadableStream);
	return new Response(body, { headers: isolated(headers) });
}

const CLIENT_VERSION_URL =
	'https://clientsettings.roblox.com/v2/client-version/WebClientApp';
const CDN_ROOT = 'https://setup.rbxcdn.com/webclient/';
const VERSION_RE = /^version-[0-9a-f]{16}$/;
let liveSource: Promise<string | null> | undefined;

/* Where engine files come from when they are not on disk. Normally that is the folder recorded by
 * `node blox/fetch-webblox.mjs` (version.json). If that script was never run (the engine folder is
 * missing, so WasmPlayer.js would be a 404), the current production engine is looked up once and
 * remembered in version.json, so every later file comes from the same version. */
async function engineSource(): Promise<string | null> {
	try {
		const source = JSON.parse(
			await readFile(resolve(engineDir, 'version.json'), 'utf8')
		).source;
		if (typeof source === 'string' && source.startsWith(CDN_ROOT))
			return source;
	} catch {
		/* no version.json yet: look the engine up below */
	}
	liveSource ??= (async () => {
		try {
			const res = await fetch(CLIENT_VERSION_URL, {
				signal: AbortSignal.timeout(15_000),
			});
			if (!res.ok) return null;
			const live = (await res.json()) as {
				clientVersionUpload?: string;
				version?: string;
			};
			if (!VERSION_RE.test(live.clientVersionUpload ?? '')) return null;
			const source = `${CDN_ROOT}${live.clientVersionUpload}-RobloxWebClient`;
			try {
				await mkdir(engineDir, { recursive: true });
				await writeFile(
					resolve(engineDir, 'version.json'),
					`${JSON.stringify(
						{
							clientVersionUpload: live.clientVersionUpload,
							version: live.version ?? null,
							source,
							complete: false,
							runtime: true,
						},
						null,
						2
					)}\n`
				);
			} catch {
				/* read-only disk: the version is still used for this run */
			}
			return source;
		} catch {
			return null;
		}
	})();
	const source = await liveSource;
	if (!source) liveSource = undefined; // try again on the next request
	return source;
}

const saving = new Set<string>();

// The metadata list is the engine's own prefetch list, not a promise that it never asks for
// anything else, so a file missing from disk comes from the CDN folder the engine was pulled from.
// Files fetched this way are also saved next to the others, so each one is downloaded only once.
async function fromCdn(req: Request, relative: string): Promise<Response> {
	const source = await engineSource();
	if (!source) return notFound();
	const target = inside(engineDir, normalize(relative));
	const save = req.method === 'GET' && target && !saving.has(target);
	let upstream: Response;
	try {
		upstream = await fetch(`${source}/${encodeURI(relative)}`, {
			method: req.method,
			signal: save ? undefined : req.signal,
		});
	} catch {
		return notFound();
	}
	if (!upstream.ok) return notFound();
	let body: ReadableStream | null = req.method === 'HEAD' ? null : upstream.body;
	if (save && body && target && upstream.status === 200) {
		saving.add(target);
		const [toClient, toDisk] = body.tee();
		body = toClient;
		void (async () => {
			const part = `${target}.part`;
			try {
				await mkdir(dirname(target), { recursive: true });
				await new Promise<void>((done, fail) => {
					const out = createWriteStream(part);
					out.on('error', fail);
					out.on('finish', () => done());
					Readable.fromWeb(toDisk as never)
						.on('error', fail)
						.pipe(out);
				});
				await rename(part, target);
			} catch {
				await rm(part, { force: true }).catch(() => {});
			} finally {
				saving.delete(target);
			}
		})();
	}
	return new Response(body, {
		headers: isolated({
			'content-type':
				MIME_TYPES[extname(relative).toLowerCase()] ||
				upstream.headers.get('content-type') ||
				'application/octet-stream',
			'cache-control': 'no-cache',
		}),
	});
}

async function handle(req: Request, relativeInput: string): Promise<Response> {
	if (req.method !== 'GET' && req.method !== 'HEAD')
		return new Response('Method not allowed', {
			status: 405,
			headers: isolated({ allow: 'GET, HEAD' }),
		});
	let relative: string;
	try {
		relative = decodeURIComponent(relativeInput);
	} catch {
		return notFound();
	}
	if (relative === '') relative = 'index.html';
	if (relative === 'epoxy.mjs')
		return (await serveFile(req, epoxyFile)) ?? notFound();
	if (HOST_FILES.has(relative))
		return (await serveFile(req, resolve(hostDir, relative))) ?? notFound();
	if (!relative.startsWith('engine/')) return notFound();
	const enginePath = relative.slice('engine/'.length);
	if (
		!ENGINE_PATH.test(enginePath) ||
		enginePath.split('/').some((part) => part === '.' || part === '..')
	)
		return notFound();
	const path = inside(engineDir, normalize(enginePath));
	if (!path) return notFound();
	return (await serveFile(req, path)) ?? fromCdn(req, enginePath);
}

/** Serves one request under `prefix` (for example "/blox/"). */
export async function serveBlox(
	req: IncomingMessage,
	res: ServerResponse,
	prefix: string
) {
	const url = new URL(req.url || '/', `http://${req.headers.host ?? 'localhost'}`);
	let response: Response;
	if (url.pathname !== prefix.slice(0, -1) && !url.pathname.startsWith(prefix)) {
		response = notFound();
	} else if (url.pathname === prefix.slice(0, -1)) {
		response = new Response(null, {
			status: 308,
			headers: { location: `${prefix}${url.search}` },
		});
	} else {
		const headers = new Headers();
		for (const [name, value] of Object.entries(req.headers))
			if (typeof value === 'string') headers.set(name, value);
		const abort = new AbortController();
		res.on('close', () => abort.abort());
		response = await handle(
			new Request(url, {
				method: req.method,
				headers,
				signal: abort.signal,
			}),
			url.pathname.slice(prefix.length)
		);
	}
	res.writeHead(response.status, Object.fromEntries(response.headers));
	if (response.body && req.method !== 'HEAD')
		Readable.fromWeb(response.body as never).pipe(res);
	else res.end();
}
