<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button, Card, EmptyState, getToastManager } from '@atom-forge/ui';
	import { BellOff, Trash2, MapPin } from 'lucide-svelte';
	import { api, getRpcErrorMessage } from '#lib/api';
	import { parking } from '../(+lib)/stores/parking.svelte';
	import { session } from '../(+lib)/stores/session.svelte';
	import StatusChip from '../(+lib)/components/StatusChip.svelte';

	const toast = getToastManager();

	$effect(() => {
		if (session.loaded && !session.user) void goto('/login?next=/watching');
	});

	async function remove(watchId: string) {
		const res = await api.watching.unwatch.$command({ watchId });
		if (!res.isOK()) toast.show(getRpcErrorMessage(res), { type: 'error' });
		await session.loadWatches();
	}

	const kindText = { free_again: 'Tell me when it has free spaces', almost_full: 'Tell me when it is almost full' };
</script>

<svelte:head>
	<title>Watching · PécsiPark</title>
</svelte:head>

<h1 class="text-2xl font-bold">Watching</h1>
<p class="mb-4 text-sm text-muted-contrast">You get an alert in the app when one of these car parks changes.</p>

{#if session.watches.length === 0}
	<EmptyState icon={BellOff} title="You are not watching any car park" description="Open the map and tap “Tell me when free” on a car park.">
		<Button icon={MapPin} label="Open the map" onclick={() => goto('/')} />
	</EmptyState>
{:else}
	<ul class="flex flex-col gap-2">
		{#each session.watches as watch (watch.id)}
			{@const cp = parking.byId(watch.carParkId)}
			<li>
				<Card class="flex items-center gap-3 p-3">
					<div class="flex-1">
						<div class="flex items-center gap-2">
							<span class="font-semibold">{cp?.name ?? watch.carParkName ?? watch.carParkId}</span>
							{#if cp}<StatusChip status={cp.status} />{/if}
						</div>
						<p class="text-xs text-muted-contrast">
							{kindText[watch.kind]}{cp ? ` · ${cp.free} of ${cp.capacity} free now` : ''}
						</p>
					</div>
					<Button compact destructive outline icon={Trash2} label="Stop" onclick={() => remove(watch.id)} />
				</Card>
			</li>
		{/each}
	</ul>
{/if}
