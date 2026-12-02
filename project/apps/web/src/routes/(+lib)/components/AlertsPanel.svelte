<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, EmptyState, getDrawerManager } from '@atom-forge/ui';
	import { BellOff, CheckCheck, X } from 'lucide-svelte';
	import { api } from '#lib/api';
	import { session } from '../stores/session.svelte';
	import { ago } from '../status';

	type AlertItem = { id: string; text: string; kind: string; read: boolean; createdAt: string };

	const drawer = getDrawerManager();
	let alerts = $state<AlertItem[]>([]);
	let loading = $state(true);

	async function load() {
		const res = await api.watching.alerts.$query({});
		if (res.isOK()) alerts = res.result as AlertItem[];
		loading = false;
	}

	async function markAllRead() {
		const res = await api.watching.markRead.$command({});
		if (res.isOK()) {
			session.unread = (res.result as { unread: number }).unread;
			alerts = alerts.map((a) => ({ ...a, read: true }));
		}
	}

	onMount(load);
</script>

<div class="flex h-full flex-col">
	<header class="flex items-center justify-between border-b border-frame p-4">
		<h2 class="text-lg font-semibold">Alerts</h2>
		<div class="flex gap-2">
			<Button compact ghost icon={CheckCheck} label="Mark all read" disabled={session.unread === 0} onclick={markAllRead} />
			<Button compact ghost icon={X} onclick={() => drawer.close()} />
		</div>
	</header>
	<div class="flex-1 overflow-y-auto p-4">
		{#if !loading && alerts.length === 0}
			<EmptyState
				icon={BellOff}
				title="No alerts yet"
				description="Watch a car park on the map, and we'll tell you here when it has free spaces or is almost full."
			/>
		{:else}
			<ul class="flex flex-col gap-2">
				{#each alerts as alert (alert.id)}
					<li class="rounded-md border border-frame p-3 {alert.read ? 'opacity-70' : 'bg-muted'}">
						<p class="text-sm">{alert.text}</p>
						<p class="mt-1 text-xs text-muted-contrast">{ago(alert.createdAt)}</p>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>
