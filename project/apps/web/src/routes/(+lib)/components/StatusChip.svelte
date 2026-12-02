<script lang="ts">
	import { Chip } from '@atom-forge/ui';
	import type { CarParkStatus } from '@pecsipark/contracts';
	import { statusChip, statusText } from '../status';

	let { status }: { status: CarParkStatus } = $props();
</script>

<Chip class="whitespace-nowrap" color={statusChip[status]}>{statusText[status]}</Chip>
