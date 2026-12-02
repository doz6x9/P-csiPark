<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Button, Card, Field, Input } from '@atom-forge/ui';
	import { api, getFieldErrors, getRpcErrorMessage } from '#lib/api';
	import { parking } from '../(+lib)/stores/parking.svelte';
	import { session, type Me } from '../(+lib)/stores/session.svelte';

	let email = $state('');
	let password = $state('');
	let errors = $state<Record<string, string>>({});
	let message = $state<string | null>(null);
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		const res = await api.auth.login.$command({ email, password });
		busy = false;
		if (res.isOK()) {
			session.signedIn(res.result as Me);
			parking.reconnect();
			const next = page.url.searchParams.get('next');
			await goto(next?.startsWith('/') ? next : '/');
			return;
		}
		errors = getFieldErrors(res);
		message = Object.keys(errors).length ? null : getRpcErrorMessage(res);
	}
</script>

<svelte:head>
	<title>Sign in · PécsiPark</title>
</svelte:head>

<div class="mx-auto max-w-sm py-8">
	<Card class="p-6">
		<h1 class="mb-1 text-xl font-bold">Sign in</h1>
		<p class="mb-4 text-sm text-muted-contrast">Sign in to watch car parks and get alerts.</p>
		<form class="flex flex-col gap-4" onsubmit={submit}>
			<Field label="E-mail" error={errors.email}>
				<Input bind:value={email} autocomplete="email" placeholder="you@example.com" />
			</Field>
			<Field label="Password" error={errors.password}>
				<Input bind:value={password} type="password" autocomplete="current-password" />
			</Field>
			{#if message}<p class="text-sm text-red-600 dark:text-red-400" role="alert">{message}</p>{/if}
			<Button type="submit" label="Sign in" loading={busy} grow />
		</form>
		<p class="mt-4 text-center text-sm">No account yet? <a class="text-accent underline" href="/register">Create one</a></p>
	</Card>
</div>
