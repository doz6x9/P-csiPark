<script lang="ts">
	import './app.css';
	import { Root } from '@atom-forge/ui';
	import type { LayoutProps } from './$types';
	import AppShell from './(+lib)/components/AppShell.svelte';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
	<title>PécsiPark · Free parking at PTE MIK</title>
</svelte:head>

<!-- Root provides the theme and the overlay managers (modal, drawer, toast); there is one for the whole app. -->
<Root>
	<AppShell>
		{@render children()}
	</AppShell>
</Root>
