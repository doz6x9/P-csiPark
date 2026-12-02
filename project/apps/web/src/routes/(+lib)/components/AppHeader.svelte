<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Badge, Button, getDrawerManager, getThemeManager, getToastManager } from '@atom-forge/ui';
	import { Bell, LogIn, LogOut, Moon, Sun } from 'lucide-svelte';
	import { api } from '#lib/api';
	import { parking } from '../stores/parking.svelte';
	import { session } from '../stores/session.svelte';
	import { ago } from '../status';
	import AlertsPanel from './AlertsPanel.svelte';

	const drawer = getDrawerManager();
	const theme = getThemeManager();
	const toast = getToastManager();

	const links = $derived([
		{ href: '/', label: 'Map' },
		{ href: '/find', label: 'Find parking' },
		...(session.user ? [{ href: '/watching', label: 'Watching' }] : []),
		...(session.user?.isAdmin ? [{ href: '/admin', label: 'Admin' }] : [])
	]);

	let tick = $state(Date.now());
	$effect(() => {
		const timer = setInterval(() => (tick = Date.now()), 15_000);
		return () => clearInterval(timer);
	});

	function toggleTheme() {
		theme.dark = !theme.dark;
	}

	async function openAlerts() {
		await drawer.open(AlertsPanel, {}, { position: 'right', size: 'compact', key: 'alerts' });
		void session.loadUnread();
	}

	async function signOut() {
		await api.auth.logout.$command({});
		session.signedOut();
		parking.reconnect();
		toast.show('Signed out.', { type: 'info' });
		await goto('/');
	}
</script>

<header class="sticky top-0 z-[1000] border-b border-frame bg-surface/95 backdrop-blur">
	<div class="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
		<a href="/" class="flex items-center gap-2 font-bold">
			<img src="/icons/icon.svg" alt="" class="h-8 w-8" />
			<span class="hidden sm:inline">PécsiPark</span>
		</a>
		<nav class="flex flex-1 gap-1 overflow-x-auto text-sm">
			{#each links as link (link.href)}
				<a
					href={link.href}
					class="rounded-md px-3 py-2 whitespace-nowrap transition-colors hover:bg-secondary {page.url.pathname === link.href
						? 'bg-secondary font-semibold'
						: ''}">{link.label}</a
				>
			{/each}
		</nav>
		<span
			class="hidden items-center gap-1.5 text-xs text-muted-contrast md:inline-flex"
			title={parking.connection === 'live' ? 'Receiving live updates' : 'Not connected: showing the last known state'}
		>
			<span class="h-2 w-2 rounded-full {parking.connection === 'live' ? 'bg-green-500' : parking.connection === 'connecting' ? 'bg-amber-500' : 'bg-gray-400'}"></span>
			{#key tick}
				{parking.connection === 'live' ? 'Live' : `Offline · updated ${ago(parking.lastUpdated)}`}
			{/key}
		</span>
		<Button ghost compact icon={theme.dark ? Sun : Moon} onclick={toggleTheme} />
		{#if session.user}
			<Badge count={session.unread} color="red">
				<Button ghost compact icon={Bell} onclick={openAlerts} />
			</Badge>
			<Button ghost compact icon={LogOut} label={session.user.name.split(' ')[0]} onclick={signOut} />
		{:else if session.loaded}
			<Button compact icon={LogIn} label="Sign in" onclick={() => goto('/login')} />
		{/if}
	</div>
</header>
