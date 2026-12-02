<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { getToastManager } from '@atom-forge/ui';
	import { parking } from '../stores/parking.svelte';
	import { session } from '../stores/session.svelte';
	import AppHeader from './AppHeader.svelte';

	let { children }: { children: Snippet } = $props();
	const toast = getToastManager();

	onMount(() => {
		void session.load();
		void parking.load().then(() => parking.connect());
		const off = parking.onAlert((alert) => {
			session.unread += 1;
			toast.show(alert.text, { type: alert.kind === 'almost_full' || alert.kind === 'closed' ? 'warning' : 'success', duration: 6000 });
		});
		return () => {
			off();
			parking.disconnect();
		};
	});
</script>

<div class="flex min-h-dvh flex-col bg-canvas text-canvas-contrast">
	<AppHeader />
	{#if parking.fromCache}
		<div class="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
			You are offline. This is the last known state; it will update when you are back online.
		</div>
	{/if}
	<main class="mx-auto w-full max-w-6xl flex-1 px-4 py-4">
		{@render children()}
	</main>
	<footer class="border-t border-frame px-4 py-3 text-center text-xs text-muted-contrast">
		PécsiPark · Programming 5 project · Map data © OpenStreetMap contributors · Occupancy is simulated
	</footer>
</div>
