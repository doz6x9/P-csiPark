<script lang="ts">
	import { Icon } from '@atom-forge/ui';
	import { TrendingDown, TrendingUp, MoveRight } from 'lucide-svelte';
	import { type Trend, trendText } from '../status';

	let { trend }: { trend: Trend | undefined } = $props();
	const icon = $derived(trend?.direction === 'filling' ? TrendingDown : trend?.direction === 'emptying' ? TrendingUp : MoveRight);
	const tone = $derived(
		trend?.direction === 'filling' ? 'text-amber-600 dark:text-amber-400' : trend?.direction === 'emptying' ? 'text-green-600 dark:text-green-400' : 'text-muted-contrast'
	);
</script>

<span class="inline-flex items-center gap-1 text-xs {tone}" title="Change of free spaces over the last 15 minutes">
	<Icon {icon} size="4" />
	{trendText(trend)}
</span>
