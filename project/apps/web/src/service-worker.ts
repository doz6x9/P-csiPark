/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { assets, immutable } from '$app/manifest';
import { version } from '$app/env';

// The PécsiPark service worker: makes the app installable and lets it open without a network.
// - the app shell (built JS/CSS and the static files) is cached on install;
// - pages fall back to the cached shell when offline (the app is client-rendered, so one shell serves every route);
// - map tiles are cached as they are viewed, so the last seen map also works offline;
// - the API (/rpc) and the live stream (/events) always go to the network; the app keeps its own last state.

const sw = self as unknown as ServiceWorkerGlobalScope;
const SHELL = `shell-${version}`;
const TILES = 'osm-tiles-v1';
const MAX_TILES = 300;
const ASSETS = [...immutable.map((f) => `/${f.path.replace(/^\//, '')}`), ...assets.map((f) => `/${f.path.replace(/^\//, '')}`), '/'];

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(SHELL)
			.then((cache) => cache.addAll(ASSETS))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== TILES).map((k) => caches.delete(k))))
			.then(() => sw.clients.claim())
	);
});

async function trimTiles() {
	const cache = await caches.open(TILES);
	const keys = await cache.keys();
	for (const key of keys.slice(0, Math.max(0, keys.length - MAX_TILES))) await cache.delete(key);
}

sw.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);

	// OpenStreetMap tiles: cache first, then network.
	if (url.hostname.endsWith('tile.openstreetmap.org')) {
		event.respondWith(
			caches.open(TILES).then(async (cache) => {
				const cached = await cache.match(request);
				if (cached) return cached;
				const response = await fetch(request);
				if (response.ok) {
					await cache.put(request, response.clone());
					void trimTiles();
				}
				return response;
			})
		);
		return;
	}

	if (url.origin !== sw.location.origin) return;
	if (url.pathname.startsWith('/rpc') || url.pathname.startsWith('/events')) return;

	// Built assets and static files: always from the cache.
	if (ASSETS.includes(url.pathname)) {
		event.respondWith(caches.match(request).then((cached) => cached ?? fetch(request)));
		return;
	}

	// Page navigations: network first, the cached shell when offline.
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request).catch(async () => (await caches.match('/')) ?? Response.error())
		);
	}
});
