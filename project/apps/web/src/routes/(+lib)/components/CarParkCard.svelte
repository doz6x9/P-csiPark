<script lang="ts">
	import { Card, ProgressBar } from '@atom-forge/ui';
	import { BellRing, BellOff, Footprints } from 'lucide-svelte';
	import type { CarParkView } from '@pecsipark/contracts';
	import { MIK_MAIN_BUILDING, walkingMinutes } from '@pecsipark/contracts';
	import { getToastManager } from '@atom-forge/ui';
	import { getRpcErrorMessage } from '#lib/api';
	import { parking } from '../stores/parking.svelte';
	import { session } from '../stores/session.svelte';
	import StatusChip from './StatusChip.svelte';
	import TrendBadge from './TrendBadge.svelte';
	import ToggleButton from './ToggleButton.svelte';

	type Props = { carPark: CarParkView; selected?: boolean; onselect?: (id: string) => void };
	let { carPark, selected = false, onselect }: Props = $props();

	const toast = getToastManager();
	const walk = $derived(walkingMinutes(carPark, MIK_MAIN_BUILDING));
	const watchFree = $derived(session.watchOf(carPark.id, 'free_again'));
	const watchFull = $derived(session.watchOf(carPark.id, 'almost_full'));
	let busy = $state(false);

	async function toggle(kind: 'free_again' | 'almost_full') {
		busy = true;
		const wasOn = !!session.watchOf(carPark.id, kind);
		const res = await session.toggleWatch(carPark.id, kind);
		busy = false;
		if (!res.isOK()) toast.show(getRpcErrorMessage(res), { type: 'error' });
		else
			toast.show(
				wasOn
					? `Stopped watching ${carPark.name}.`
					: kind === 'free_again'
						? `We'll tell you when ${carPark.name} has free spaces.`
						: `We'll tell you when ${carPark.name} is almost full.`,
				{ type: 'success' }
			);
	}
</script>

<Card elevate={selected ? 3 : 1} class="p-4 transition {selected ? 'ring-2 ring-accent' : ''}">
	<button type="button" class="w-full text-left" onclick={() => onselect?.(carPark.id)}>
		<div class="flex items-start justify-between gap-2">
			<div>
				<h3 class="font-semibold">{carPark.name}</h3>
				<p class="text-xs text-muted-contrast">{carPark.description}</p>
			</div>
			<StatusChip status={carPark.status} />
		</div>
		<div class="mt-3 flex items-baseline gap-1">
			<span class="text-3xl font-bold tabular-nums">{carPark.closed ? '–' : carPark.free}</span>
			<span class="text-sm text-muted-contrast">/ {carPark.capacity} free</span>
		</div>
		<ProgressBar value={carPark.occupied} max={Math.max(1, carPark.capacity)} small class="mt-2" />
		<div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-contrast">
			<TrendBadge trend={parking.trends[carPark.id]} />
			<span class="inline-flex items-center gap-1"><Footprints size={14} /> {walk} min to MIK</span>
		</div>
	</button>
	{#if session.user}
		<div class="mt-3 flex flex-wrap gap-2 border-t border-frame pt-3">
			<ToggleButton
				active={!!watchFree}
				activeStyle="accent"
				icon={watchFree ? BellOff : BellRing}
				label={watchFree ? 'Watching for space' : 'Tell me when free'}
				disabled={busy}
				onclick={() => void toggle('free_again')}
			/>
			<ToggleButton
				active={!!watchFull}
				activeStyle="accent"
				icon={watchFull ? BellOff : BellRing}
				label={watchFull ? 'Watching for full' : 'Tell me when almost full'}
				disabled={busy}
				onclick={() => void toggle('almost_full')}
			/>
		</div>
	{/if}
</Card>
