<script lang="ts">
	// One button for the whole app: green goes on, orange is neutral, wine red leaves (ai/RULES.md, UI language).
	import { Button } from 'bits-ui';
	import type { Snippet } from 'svelte';

	type Props = {
		kind?: 'go' | 'wait' | 'stop';
		href?: string;
		current?: boolean;
		onclick?: () => void;
		children: Snippet;
	};
	let { kind = 'wait', href, current = false, onclick, children }: Props = $props();

	const colours = {
		go: 'bg-go text-white font-bold',
		wait: 'bg-wait text-night',
		stop: 'bg-stop text-white border-2 border-red-900'
	};
</script>

<Button.Root
	{href}
	{onclick}
	aria-current={current ? 'page' : undefined}
	class="inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-white aria-[current=page]:ring-2 aria-[current=page]:ring-white {colours[
		kind
	]}"
>
	{@render children()}
</Button.Root>
