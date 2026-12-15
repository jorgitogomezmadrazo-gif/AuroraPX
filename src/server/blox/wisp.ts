import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { logging, server as wisp } from '@mercuryworkshop/wisp-js/server';
import { serverUrl } from '../../config.ts';

/* The Wisp relay the webblox page uses (<base>blox/wisp/). The page's epoxy client ends TLS in
 * the browser, so this only ever sees encrypted bytes, and it is limited to Roblox hosts on port
 * 443: nothing else is reachable, so it is not an open proxy. It is separate from the site's
 * finalwisp instances. */
wisp.options.hostname_whitelist = [
	/(^|\.)(roblox\.com|rbxcdn\.com|robloxlabs\.com)$/i,
];
wisp.options.port_whitelist = [443];
logging.set_level(logging.WARN);

export const bloxPrefix = () => `${serverUrl.pathname}blox/`;
export const bloxWispPath = () => `${bloxPrefix()}wisp/`;

export const isBloxWisp = (url: string | null | undefined) =>
	(url ?? '').split(/[?#]/, 1)[0].startsWith(bloxWispPath());

export const routeBloxWisp = (
	req: IncomingMessage,
	socket: Duplex,
	head: Buffer
) => wisp.routeRequest(req, socket, head);
