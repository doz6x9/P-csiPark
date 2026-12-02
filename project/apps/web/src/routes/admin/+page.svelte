<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { Button, Card, Input, LineChart, Switch, getToastManager } from '@atom-forge/ui';
	import { Pause, Play, FastForward, Sunrise, Save } from 'lucide-svelte';
	import { api, getRpcErrorMessage } from '#lib/api';
	import { parking } from '../(+lib)/stores/parking.svelte';
	import { session } from '../(+lib)/stores/session.svelte';
	import StatusChip from '../(+lib)/components/StatusChip.svelte';
	import ToggleButton from '../(+lib)/components/ToggleButton.svelte';

	type SimStatus = { running: boolean; speed: number; simulatedTime: string; demand: number; eventsSent: number };
	type Point = { at: string; free: number; occupied: number; capacity: number };

	const toast = getToastManager();
	let capacities = $state<Record<string, string>>({});
	let sim = $state<SimStatus | null>(null);
	let history = $state<Point[]>([]);

	$effect(() => {
		if (session.loaded && !session.user?.isAdmin) void goto('/');
	});

	/** The capacity typed in the row, or the stored one while the row is untouched. */
	function capacityOf(id: string) {
		return capacities[id] ?? String(parking.carParks.find((cp) => cp.id === id)?.capacity ?? '');
	}

	async function loadSim() {
		const res = await api.admin.simulator.$query({});
		sim = res.isOK() ? (res.result as SimStatus) : null;
	}

	async function loadHistory() {
		const res = await api.admin.history.$query({ hours: 12 });
		if (res.isOK()) history = res.result as Point[];
	}

	async function saveCapacity(id: string) {
		const capacity = Number(capacityOf(id));
		const res = await api.admin.updateCarPark.$command({ id, capacity });
		toast.show(res.isOK() ? 'Capacity saved.' : getRpcErrorMessage(res), { type: res.isOK() ? 'success' : 'error' });
	}

	async function setClosed(id: string, closed: boolean) {
		const res = await api.admin.updateCarPark.$command({ id, closed });
		if (!res.isOK()) toast.show(getRpcErrorMessage(res), { type: 'error' });
	}

	async function speed(value: number) {
		const res = await api.admin.setSimulatorSpeed.$command({ speed: value });
		if (res.isOK()) sim = res.result as SimStatus;
		else toast.show(getRpcErrorMessage(res), { type: 'error' });
	}

	async function morningRush() {
		const res = await api.admin.setSimulatorHour.$command({ hour: 7.25 });
		if (res.isOK()) sim = res.result as SimStatus;
		else toast.show(getRpcErrorMessage(res), { type: 'error' });
	}

	onMount(() => {
		void loadSim();
		void loadHistory();
		const timer = setInterval(() => {
			void loadSim();
			void loadHistory();
		}, 10_000);
		return () => clearInterval(timer);
	});

	const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Budapest' });
</script>

<svelte:head>
	<title>Admin · PécsiPark</title>
</svelte:head>

<h1 class="mb-4 text-2xl font-bold">Admin</h1>

<div class="grid gap-4 lg:grid-cols-2">
	<Card class="p-4">
		<h2 class="mb-3 font-semibold">Car parks</h2>
		<div class="overflow-x-auto">
			<table class="w-full text-sm">
				<thead class="text-left text-xs text-muted-contrast">
					<tr><th class="py-2">Name</th><th>Status</th><th>Capacity</th><th>Open</th></tr>
				</thead>
				<tbody>
					{#each parking.carParks as cp (cp.id)}
						<tr class="border-t border-frame">
							<td class="py-2 pr-2">
								<div class="font-medium">{cp.name}</div>
								<div class="text-xs text-muted-contrast">{cp.occupied} parked</div>
							</td>
							<td class="pr-2"><StatusChip status={cp.status} /></td>
							<td class="pr-2">
								<div class="flex items-center gap-1">
									<Input compact type="integer" bind:value={() => capacityOf(cp.id), (v) => (capacities[cp.id] = v)} class="w-20" />
									<Button compact ghost icon={Save} onclick={() => saveCapacity(cp.id)} />
								</div>
							</td>
							<td><Switch compact value={!cp.closed} onchange={(open) => setClosed(cp.id, !open)} /></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</Card>

	<Card class="p-4">
		<h2 class="mb-1 font-semibold">Traffic simulator</h2>
		{#if sim}
			<p class="mb-3 text-sm text-muted-contrast">
				Simulated time <b class="text-canvas-contrast">{time(sim.simulatedTime)}</b> · speed {sim.speed}× · demand
				{Math.round(sim.demand * 100)}% · {sim.eventsSent} gate events sent
			</p>
			<div class="flex flex-wrap gap-2">
				<ToggleButton active={sim.speed === 0} icon={Pause} label="Pause" onclick={() => speed(0)} />
				<ToggleButton active={sim.speed === 1} icon={Play} label="Real time" onclick={() => speed(1)} />
				<ToggleButton active={sim.speed === 10} icon={FastForward} label="10×" onclick={() => speed(10)} />
				<ToggleButton active={sim.speed === 60} icon={FastForward} label="60×" onclick={() => speed(60)} />
				<Button compact accent icon={Sunrise} label="Jump to the morning rush" onclick={morningRush} />
			</div>
		{:else}
			<p class="text-sm text-muted-contrast">The simulator is not reachable.</p>
		{/if}
	</Card>

	<Card class="p-4 lg:col-span-2">
		<h2 class="mb-3 font-semibold">Occupancy, last 12 hours (all car parks)</h2>
		{#if history.length > 1}
			<LineChart
				labels={history.map((p) => time(p.at))}
				smooth
				datasets={[
					{ label: 'Parked cars', data: history.map((p) => p.occupied), fill: true },
					{ label: 'Capacity', data: history.map((p) => p.capacity) }
				]}
			/>
		{:else}
			<p class="text-sm text-muted-contrast">Not enough history yet: the chart fills up as the simulator runs.</p>
		{/if}
	</Card>
</div>
