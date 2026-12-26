<script lang="ts">
	import { t } from '#lib/tongue.ts';
	import SetUp from '#lib/ui/SetUp.svelte';
</script>

<div class="head"><h1>{t('A server (VPS)')}</h1><p>{t('A rented server, also called VPS. The app shows the lines, and you run them yourself.')}</p></div>
<SetUp server />
