<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Card, Field, NativeSelect, Skeleton, getToastManager } from '@atom-forge/ui';
	import { Crosshair, Navigation, School, Footprints, TriangleAlert } from 'lucide-svelte';
	import type { CarParkStatus } from '@pecsipark/contracts';
	import { api, getRpcErrorMessage } from '#lib/api';
	import { parking } from '../(+lib)/stores/parking.svelte';
	import StatusChip from '../(+lib)/components/StatusChip.svelte';
	import TrendBadge from '../(+lib)/components/TrendBadge.svelte';
	import ToggleButton from '../(+lib)/components/ToggleButton.svelte';
	import type { Trend } from '../(+lib)/status';

	type Recommendation = {
		id: string;
		name: string;
		free: number;
		capacity: number;
		status: CarParkStatus;
		trend: Trend;
		walkingMinutes: number;
		expectedFreeOnArrival: number;
		likelyFullOnArrival: boolean;
		reason: string;
	};

	const toast = getToastManager();
	let from = $state<'mik' | 'gps'>('mik');
	let position = $state<{ lat: number; lon: number } | null>(null);
	let eta = $state(0);
	let results = $state<Recommendation[] | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);

	const etaOptions = [
		{ value: 0, label: 'Now' },
		{ value: 5, label: 'In 5 minutes' },
		{ value: 10, label: 'In 10 minutes' },
		{ value: 15, label: 'In 15 minutes' },
		{ value: 30, label: 'In 30 minutes' }
	];

	async function search() {
		loading = true;
		const res = await api.parking.recommend.$query({
			from: from === 'gps' && position ? position : undefined,
			etaMinutes: eta
		});
		loading = false;
		if (res.isOK()) {
			results = res.result as Recommendation[];
			error = null;
		} else error = getRpcErrorMessage(res);
	}

	function useLocation() {
		if (!navigator.geolocation) {
			toast.show('Your browser cannot share its location.', { type: 'error' });
			return;
		}
		navigator.geolocation.getCurrentPosition(
			(p) => {
				position = { lat: p.coords.latitude, lon: p.coords.longitude };
				from = 'gps';
				void search();
			},
			() => toast.show('Location access was denied.', { type: 'warning' }),
			{ enableHighAccuracy: true, timeout: 10_000 }
		);
	}

	function directions(id: string) {
		const cp = parking.byId(id);
		return cp ? `https://www.google.com/maps/dir/?api=1&destination=${cp.lat},${cp.lon}&travelmode=driving` : '#';
	}

	onMount(() => {
		void search();
		// Refresh the ranking when the live data changes (at most every 5 s).
		let pending: ReturnType<typeof setTimeout> | null = null;
		const off = parking.onChange(() => {
			pending ??= setTimeout(() => {
				pending = null;
				void search();
			}, 5000);
		});
		return () => {
			off();
			if (pending) clearTimeout(pending);
		};
	});

	const best = $derived(results?.find((r) => r.status !== 'closed' && r.expectedFreeOnArrival > 0) ?? null);
</script>

<svelte:head>
	<title>Find parking · PécsiPark</title>
</svelte:head>

<h1 class="text-2xl font-bold">Find parking</h1>
<p class="mb-4 text-sm text-muted-contrast">
	The best car park for you, by free spaces when you arrive and the walk to where you are going.
</p>

<Card class="mb-4 p-4">
	<div class="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
		<Field label="Walking to">
			<div class="flex gap-2">
				<ToggleButton active={from === 'mik'} icon={School} label="MIK building" onclick={() => ((from = 'mik'), search())} />
				<ToggleButton active={from === 'gps'} icon={Crosshair} label={position ? 'My location' : 'Use my location'} onclick={useLocation} />
			</div>
		</Field>
		<Field label="I arrive">
			<NativeSelect options={etaOptions} bind:value={eta} />
		</Field>
		<Button label="Search" loading={loading} onclick={search} />
	</div>
</Card>

{#if error}
	<p class="mb-4 rounded-md bg-muted p-3 text-sm">{error}</p>
{/if}

{#if results === null}
	<Skeleton rect class="h-40 w-full" />
{:else}
	{#if best}
		<Card elevate={3} class="mb-4 border-2 border-accent p-5">
			<p class="text-xs font-semibold tracking-wide text-accent uppercase">Best choice</p>
			<div class="mt-1 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="text-2xl font-bold">{best.name}</h2>
					<p class="text-sm text-muted-contrast">{best.reason}</p>
				</div>
				<a
					href={directions(best.id)}
					target="_blank"
					rel="noopener"
					class="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast hover:brightness-95"
				>
					<Navigation size={16} /> Directions
				</a>
			</div>
		</Card>
	{:else}
		<p class="mb-4 flex items-center gap-2 rounded-md bg-muted p-3 text-sm">
			<TriangleAlert size={16} /> Every car park around MIK is expected to be full. Try a later arrival, or watch one on the map.
		</p>
	{/if}

	<ol class="flex flex-col gap-2">
		{#each results as r, i (r.id)}
			<li>
				<Card class="flex flex-wrap items-center gap-3 p-3">
					<span class="w-6 text-center text-lg font-bold text-muted-contrast">{i + 1}</span>
					<div class="min-w-40 flex-1">
						<div class="flex items-center gap-2">
							<span class="font-semibold">{r.name}</span>
							<StatusChip status={r.status} />
						</div>
						<div class="mt-1 flex flex-wrap gap-3 text-xs text-muted-contrast">
							<TrendBadge trend={r.trend} />
							<span class="inline-flex items-center gap-1"><Footprints size={14} /> {r.walkingMinutes} min walk</span>
							{#if r.likelyFullOnArrival}<span class="text-red-600 dark:text-red-400">Likely full when you arrive</span>{/if}
						</div>
					</div>
					<div class="text-right">
						<div class="text-xl font-bold tabular-nums">{r.status === 'closed' ? '–' : r.free}</div>
						<div class="text-xs text-muted-contrast">free now{eta ? `, ~${r.expectedFreeOnArrival} on arrival` : ''}</div>
					</div>
				</Card>
			</li>
		{/each}
	</ol>
{/if}
