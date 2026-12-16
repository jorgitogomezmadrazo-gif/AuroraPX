import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/* Runs the bundled music server (music-server/, a copy of github.com/x8rr/music) next to Aurora, so the Music
 * page works without a second deployment. Skipped when MUSIC_URL is set (then the music server runs somewhere
 * else) or when MUSIC_AUTOSTART=0. The server is restarted if it stops. */

const PORT = Number(process.env.MUSIC_PORT) || 2010;
export const MUSIC_MANAGED = !process.env.MUSIC_URL && process.env.MUSIC_AUTOSTART !== '0';
export const MUSIC_UPSTREAM = (process.env.MUSIC_URL || `http://127.0.0.1:${PORT}`).replace(/\/+$/, '');

let child: ChildProcess | null = null;
let startedAt = 0;
let fails = 0;
let lastError = '';
let stopped = false;

const findDir = () =>
	[resolve(process.cwd(), 'music-server'), resolve(import.meta.dirname ?? '.', '..', 'music-server'), resolve(import.meta.dirname ?? '.', '..', '..', 'music-server')].find(
		(d) => existsSync(resolve(d, 'index.ts'))
	);

function launch() {
	if (stopped) return;
	const dir = findDir();
	if (!dir) {
		lastError = 'music-server folder not found';
		return;
	}
	const env = { ...process.env, MUSIC_PORT: String(PORT) } as NodeJS.ProcessEnv;
	delete env.PORT;
	startedAt = Date.now();
	const bun = process.env.BUN_PATH || 'bun';
	const proc = spawn(bun, ['index.ts'], { cwd: dir, env, stdio: ['ignore', 'inherit', 'inherit'] });
	child = proc;
	proc.on('error', (e: NodeJS.ErrnoException) => {
		lastError = e.code === 'ENOENT' ? 'bun is not installed' : e.message;
		console.error(`[music] could not start the music server: ${lastError}`);
		child = null;
		if (e.code !== 'ENOENT') retry();
	});
	proc.on('exit', (code, signal) => {
		child = null;
		if (stopped) return;
		lastError = `music server exited (${signal ?? code})`;
		console.error(`[music] ${lastError}`);
		retry();
	});
}

function retry() {
	// ran for a minute: that was a healthy run, so start counting again
	if (Date.now() - startedAt > 60_000) fails = 0;
	if (++fails > 8) {
		console.error('[music] the music server keeps stopping; giving up (restart Aurora to try again).');
		return;
	}
	setTimeout(launch, Math.min(30_000, 1000 * 2 ** fails)).unref();
}

export function startMusicServer() {
	if (!MUSIC_MANAGED || child) return;
	console.log(`[music] starting the bundled music server on port ${PORT}`);
	launch();
	for (const sig of ['SIGINT', 'SIGTERM'] as const)
		process.once(sig, () => {
			stopped = true;
			child?.kill();
		});
	process.once('exit', () => child?.kill());
}

/** For <prefix>/status: is the music server up, and if not, why. */
export async function musicStatus() {
	let up = false;
	try {
		const r = await fetch(`${MUSIC_UPSTREAM}/api/music/source`, { signal: AbortSignal.timeout(2500) });
		up = r.status < 500;
	} catch {
		up = false;
	}
	return {
		up,
		managed: MUSIC_MANAGED,
		songs: !!process.env.YTM_BASE,
		error: up ? '' : MUSIC_MANAGED ? lastError || 'the music server is still starting' : 'MUSIC_URL is not reachable',
	};
}
