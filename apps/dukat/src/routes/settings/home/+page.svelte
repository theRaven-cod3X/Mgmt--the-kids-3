<script lang="ts">
	import { t } from '#lib/tongue.ts';
	import SetUp from '#lib/ui/SetUp.svelte';
</script>

<div class="head"><h1>{t('A computer at home')}</h1><p>{t('Both computers have to be in one private network, such as the same home or a Tailscale network. The chain is never opened to the internet.')}</p></div>
<SetUp />
