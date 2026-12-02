<script lang="ts">
	import { onMount } from 'svelte';
	import type { CarParkView } from '@pecsipark/contracts';
	import { MIK_MAIN_BUILDING } from '@pecsipark/contracts';
	import type { Map as LeafletMap, Polygon, Marker } from 'leaflet';
	import 'leaflet/dist/leaflet.css';
	import { statusColor, statusText } from '../status';

	type Props = {
		carParks: CarParkView[];
		selectedId?: string | null;
		onselect?: (id: string) => void;
		class?: string;
	};

	let { carParks, selectedId = null, onselect, class: className = '' }: Props = $props();

	let container: HTMLDivElement;
	let map: LeafletMap | null = null;
	let L: typeof import('leaflet') | null = null;
	const layers = new Map<string, { polygon: Polygon; label: Marker }>();
	let fitted = false;

	function labelHtml(cp: CarParkView) {
		const text = cp.closed ? 'Closed' : `${cp.free}`;
		return `<div class="pp-label" style="--c:${statusColor[cp.status]}"><b>${text}</b><span>${cp.name}</span></div>`;
	}

	function sync() {
		if (!map || !L) return;
		for (const cp of carParks) {
			const color = statusColor[cp.status];
			const selected = cp.id === selectedId;
			const style = { color, weight: selected ? 4 : 2, fillColor: color, fillOpacity: selected ? 0.55 : 0.35 };
			const existing = layers.get(cp.id);
			if (existing) {
				existing.polygon.setStyle(style);
				existing.polygon.setTooltipContent(`${cp.name}: ${statusText[cp.status]}, ${cp.free}/${cp.capacity} free`);
				existing.label.setIcon(L.divIcon({ className: 'pp-label-wrap', html: labelHtml(cp), iconSize: [0, 0] }));
				continue;
			}
			const outline = cp.outline.length >= 3 ? cp.outline : [[cp.lat, cp.lon] as [number, number]];
			const polygon = L.polygon(outline, style)
				.addTo(map)
				.bindTooltip(`${cp.name}: ${statusText[cp.status]}, ${cp.free}/${cp.capacity} free`)
				.on('click', () => onselect?.(cp.id));
			const label = L.marker([cp.lat, cp.lon], {
				icon: L.divIcon({ className: 'pp-label-wrap', html: labelHtml(cp), iconSize: [0, 0] }),
				keyboard: false
			})
				.addTo(map)
				.on('click', () => onselect?.(cp.id));
			layers.set(cp.id, { polygon, label });
		}
		if (!fitted && layers.size > 0) {
			// Show every car park on first load, whatever the screen size.
			fitted = true;
			const bounds = L.latLngBounds([[MIK_MAIN_BUILDING.lat, MIK_MAIN_BUILDING.lon]]);
			for (const { polygon } of layers.values()) bounds.extend(polygon.getBounds());
			map.fitBounds(bounds, { padding: [32, 32], maxZoom: 18 });
		}
	}

	onMount(() => {
		let disposed = false;
		(async () => {
			L = (await import('leaflet')).default;
			if (disposed) return;
			map = L.map(container, { zoomControl: true, attributionControl: true }).setView(
				[MIK_MAIN_BUILDING.lat, MIK_MAIN_BUILDING.lon],
				17
			);
			L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
				maxZoom: 19,
				attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
			}).addTo(map);
			L.circleMarker([MIK_MAIN_BUILDING.lat, MIK_MAIN_BUILDING.lon], {
				radius: 7,
				color: '#0f766e',
				fillColor: '#14b8a6',
				fillOpacity: 1,
				weight: 2
			})
				.addTo(map)
				.bindTooltip('PTE MIK main building (Boszorkány út 2)');
			sync();
		})();
		return () => {
			disposed = true;
			map?.remove();
			map = null;
			layers.clear();
			fitted = false;
		};
	});

	$effect(() => {
		// Re-style the layers whenever a car park or the selection changes.
		for (const cp of carParks) void [cp.status, cp.free, cp.capacity, cp.name, cp.closed];
		void selectedId;
		sync();
	});

	$effect(() => {
		const cp = carParks.find((c) => c.id === selectedId);
		if (cp && map) map.panTo([cp.lat, cp.lon]);
	});
</script>

<div bind:this={container} class="h-full min-h-72 w-full overflow-hidden rounded-lg border border-frame {className}" role="region" aria-label="Map of the car parks"></div>

<style>
	:global(.pp-label-wrap) {
		background: none;
		border: none;
	}
	:global(.pp-label) {
		transform: translate(-50%, -50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		pointer-events: auto;
		cursor: pointer;
		white-space: nowrap;
	}
	:global(.pp-label b) {
		background: var(--c);
		color: white;
		border-radius: 9999px;
		min-width: 2rem;
		padding: 0.1rem 0.45rem;
		text-align: center;
		font-size: 0.8rem;
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.35);
	}
	:global(.pp-label span) {
		font-size: 0.65rem;
		font-weight: 600;
		color: #111827;
		text-shadow:
			0 0 3px white,
			0 0 3px white;
	}
</style>
