<script lang="ts">
	import { Button, type IconDefinition } from '@atom-forge/ui';

	type Props = {
		active: boolean;
		label: string;
		icon?: IconDefinition;
		disabled?: boolean;
		/** Style of the active state: accent (highlighted) or the default primary style. */
		activeStyle?: 'accent' | 'primary';
		onclick: () => void;
	};

	let { active, label, icon, disabled = false, activeStyle = 'primary', onclick }: Props = $props();
</script>

{#if !active}
	<Button compact secondary {label} {icon} {disabled} {onclick} />
{:else if activeStyle === 'accent'}
	<Button compact accent {label} {icon} {disabled} {onclick} />
{:else}
	<Button compact {label} {icon} {disabled} {onclick} />
{/if}
