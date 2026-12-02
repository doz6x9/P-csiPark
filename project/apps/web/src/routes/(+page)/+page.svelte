<script lang="ts">
	import { Skeleton } from '@atom-forge/ui';
	import { parking } from '../(+lib)/stores/parking.svelte';
	import ParkingMap from '../(+lib)/components/ParkingMap.svelte';
	import CarParkCard from '../(+lib)/components/CarParkCard.svelte';
	import { statusColor } from '../(+lib)/status';

	let selectedId = $state<string | null>(null);
	const sorted = $derived([...parking.carParks].sort((a, b) => Number(a.closed) - Number(b.closed) || b.free - a.free));

	function select(id: string) {
		selectedId = id;
		document.getElementById(`cp-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
	}
</script>

<svelte:head>
	<title>Map · PécsiPark</title>
</svelte:head>

<section class="mb-4 flex flex-wrap items-end justify-between gap-2">
	<div>
		<h1 class="text-2xl font-bold">Parking around PTE MIK</h1>
		<p class="text-sm text-muted-contrast">Live free spaces in the car parks around Boszorkány út 2, Pécs.</p>
	</div>
	{#if parking.loaded}
		<p class="text-sm"><b class="text-lg tabular-nums">{parking.totals.free}</b> of {parking.totals.capacity} spaces free right now</p>
	{/if}
</section>

<div class="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
	<div class="flex flex-col gap-2">
		<div class="h-[55vh] lg:h-[70vh]">
			{#if parking.carParks.length}
				<ParkingMap carParks={parking.carParks} {selectedId} onselect={select} />
			{:else}
				<Skeleton rect class="h-full w-full" />
			{/if}
		</div>
		<ul class="flex flex-wrap gap-3 text-xs text-muted-contrast">
			<li class="flex items-center gap-1"><span class="h-3 w-3 rounded-sm" style="background:{statusColor.available}"></span> Available</li>
			<li class="flex items-center gap-1"><span class="h-3 w-3 rounded-sm" style="background:{statusColor.filling_up}"></span> Filling up (under 25% free)</li>
			<li class="flex items-center gap-1"><span class="h-3 w-3 rounded-sm" style="background:{statusColor.full}"></span> Full</li>
			<li class="flex items-center gap-1"><span class="h-3 w-3 rounded-sm" style="background:{statusColor.closed}"></span> Closed</li>
		</ul>
	</div>

	<div class="flex flex-col gap-3 lg:max-h-[75vh] lg:overflow-y-auto lg:pr-1">
		{#if !parking.loaded}
			{#each [1, 2, 3] as i (i)}<Skeleton rect class="h-36 w-full" />{/each}
		{:else if parking.carParks.length === 0}
			<p class="text-sm text-muted-contrast">No car park data yet. Is the Car Park Service running?</p>
		{/if}
		{#each sorted as carPark (carPark.id)}
			<div id="cp-{carPark.id}">
				<CarParkCard {carPark} selected={carPark.id === selectedId} onselect={select} />
			</div>
		{/each}
	</div>
</div>
