import { route, values } from '../document-helpers.tsx';

export default function ProxyPreloads() {
	// Only preload the engine that will actually run; preloading missing
	// v3 files just adds failed requests.
	const [core, api] = values.scramjetV3
		? ['/scram3/scramjet3.js', '/scram3/controller3.api.js']
		: ['/scram/scramjet.js', '/scram/controller.api.js'];
	return (
		<>
			<link rel="preload" as="script" href={route(core)} />
			<link rel="preload" as="script" href={route(api)} />
		</>
	);
}
