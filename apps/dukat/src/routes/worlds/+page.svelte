<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { wallet, whyNot, worldDrawn, worldOpen } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { paint, PLANET } from '#lib/board.ts';
	import { play as player } from '#lib/play.svelte.ts';
	import type { Carries, Film, Game, OneWorld, World } from '#lib/types.ts';
	import { count, nice, nothing, number, plural, square } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Draw from '#lib/ui/Draw.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Payments from '#lib/ui/Payments.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import Views from '#lib/ui/Views.svelte';
	import Watch from '#lib/ui/Watch.svelte';

	type View = 'mine' | 'growing' | 'payments';
	const VIEWS: { is: View; name: string }[] = [{ is: 'mine', name: 'Your worlds' }, { is: 'growing', name: 'Others want to grow' }, { is: 'payments', name: 'Payments' }];
	const view = $derived(VIEWS.find((v) => v.is === page.url.searchParams.get('view'))?.is ?? 'mine');

	let game = $state<Game | null>(null);
	let wrong = $state(''); // of the last thing somebody pressed
	let unread = $state(''); // the chain does not answer
	const me = $derived(app.me?.address);

	async function look() {
		const who = me;
		try {
			const next = await wallet<Game>('game', { address: who ?? '' });
			if (who === me) [game, unread] = [next, ''];
			if (who && who === me) player.game = next;
		} catch (e) {
			unread = whyNot(e);
		}
	}
	// With every new block, and every second while this computer looks for a board.
	const block = $derived(app.look?.height);
	$effect(() => {
		void [block, me];
		void look();
	});
	const searching = $derived(Boolean(game?.search && !game.search.found));
	$effect(() => {
		if (!searching) return;
		const t = setInterval(look, 1000);
		return () => clearInterval(t);
	});

	const worlds = $derived((game?.worlds ?? []).toSorted((a, b) => Number(a.settled) - Number(b.settled) || b.generations - a.generations || (a.id < b.id ? -1 : 1)));
	const own = $derived(worlds.filter((w) => w.owner === me));
	const others = $derived(worlds.filter((w) => w.owner !== me && (w.asked || w.stake)));
	const matches = $derived(worlds.filter((w) => w.match?.player === me && w.match?.winner));
	const won = (who: string) => matches.filter((w) => w.match?.winner === who).length;
	const time = (s: number) => (s < 1 ? 'less than a second' : s < 90 ? plural(s, 'second', 'seconds') : s < 5400 ? plural(Math.round(s / 60), 'minute', 'minutes') : plural(Math.round(s / 3600), 'hour', 'hours'));

	// ---------- a match ----------
	const empty = () => [Array<number>(64).fill(0), Array<number>(256).fill(0)];
	let [small, big] = $state(empty());
	const drawn = $derived([...small, ...big].reduce((a, b) => a + b, 0));
	let color = $state(3);
	let guess = $state('');
	let playing = $state(false);
	let film = $state<Film | null>(null);
	let waiting = $state('');

	const chance = () => ([small, big] = empty().map((b) => b.map(() => (Math.random() < 0.3 ? 1 : 0))));
	async function play(e: SubmitEvent) {
		e.preventDefault();
		if (drawn < 3) return void (wrong = 'Draw at least three squares.');
		const landed = await app.sign({ do: 'play', small: small.join(''), big: big.join(''), color, guess }, 'Your drawing is on the chain', () => 'Pip draws in the next block.');
		wrong = '';
		if (!landed?.world) return;
		playing = false;
		[small, big] = empty();
		guess = '';
		// Pip's squares come out of the block after the player's.
		waiting = landed.world;
		try {
			for (let tries = 0; tries < 60 && waiting; tries++) {
				const w = await wallet<OneWorld>('world', { world: waiting });
				if (w.settled) {
					await watch(w.id);
					break;
				}
				await new Promise((r) => setTimeout(r, 1000));
			}
		} catch (x) {
			wrong = whyNot(x);
		}
		waiting = '';
		await look();
	}
	async function watch(id: string) {
		wrong = '';
		try {
			film = await wallet<Film>('film', { world: id });
		} catch (e) {
			wrong = whyNot(e);
		}
	}

	// ---------- growing ----------
	type Form = 'grow' | 'join' | 'give' | 'bring' | 'auto' | 'planet';
	let form = $state<{ is: Form; world?: World } | null>(null);
	let amount = $state('');
	let to = $state('');
	function open(is: Form, world?: World) {
		amount = is === 'join' ? number(game?.minStake) : is === 'auto' ? wanting(world) : '';
		to = name = '';
		saved = null;
		form = { is, world };
	}
	/** What the deposit still needs for the next growth. */
	const wanting = (w?: World) => {
		const k = w?.carries;
		if (!k?.cost) return '';
		const more = Number(number(k.cost)) - Number(number(k.helps)) - Number(number(k.deposit));
		return more > 0 ? String(Math.ceil(more * 1e4) / 1e4) : '0';
	};
	const HOLDS: Record<string, string> = { alive: 'It still has room.', growing: 'It is growing now.', waiting: 'The waiting fees do not cover the cost yet.', deposit: 'The deposit is too small. Add to it.' };
	async function search(world: string, planet = false) {
		wrong = '';
		try {
			await wallet('search', { address: me, world, planet });
			await look();
		} catch (e) {
			wrong = whyNot(e);
		}
	}
	const act = (intent: Parameters<typeof app.sign>[0], title: string, done?: Parameters<typeof app.sign>[2]) => async () => {
		form = null;
		wrong = '';
		if (await app.sign(intent, title, done)) await look();
	};
	const solve = (w: World, nonce: number) =>
		act({ do: 'solve_world', world: w.id, nonce }, 'Handed in', (l) => (l.accepted ? `The world has grown, and you were paid ${nice(l.paid)} DUKT.` : 'That was no answer: the board settled too early. A part of your stake was burned.'));

	// ---------- its planet in the big world ----------
	let name = $state('');
	const find = (w: World, nonce: number) =>
		act({ do: 'find_planet', world: w.id, nonce }, 'A new planet', (l) => `It is planet ${count(l.planet ?? 0)} in the big world, and its first land is yours.`);
	let opening = $state(false);
	async function visit(planet: number) {
		wrong = '';
		opening = true;
		try {
			await worldOpen((await worldDrawn()) ? 'drawn' : 'all', planet);
		} catch (e) {
			wrong = whyNot(e);
		} finally {
			opening = false;
		}
	}

	// ---------- a world from the website's game ----------
	let saved = $state<{ text: string; words: string; side: number; end: string } | null>(null);
	let badFile = $state(false);
	async function pick(e: Event & { currentTarget: HTMLInputElement }) {
		saved = null;
		badFile = false;
		const file = e.currentTarget.files?.[0];
		if (!file) return;
		try {
			// A real one is far smaller. dukat-wallet and the chain check what is in it.
			const text = file.size < 200_000 ? await file.text() : '';
			const list = JSON.parse(text);
			const last = list.at(-1);
			const side = 32 * 2 ** last.level;
			if (last.end.length !== side * side) throw new Error('not a board');
			saved = {
				text,
				side,
				end: last.end,
				words: `${square(side)} board · ${plural(last.generations, 'generation', 'generations')}${list.length > 1 ? `. The ${square(32)} board it began with becomes your NFT, and the bigger ones are kept as its history.` : ''}`
			};
		} catch {
			badFile = true;
		}
	}
</script>

{#snippet carries(w: World, k: Carries)}
	<div class="carries">
		<p class="between"><span>{plural(k.carried, 'payment', 'payments')} carried</span><b>{k.rests ? 'It rests until it grows' : `Room for ${count(k.room)} more`}</b></p>
		<p class="between"><span class="quiet">You get {k.share}% of each carrying fee</span><span>Earned <b>{nice(k.earned)} DUKT</b></span></p>
		{#if k.cost}
			<p class="quiet small">{k.waiting ? `The fees of ${plural(k.waiting, 'payment', 'payments')} wait here, worth ${nice(k.worth)} DUKT to you once it has grown.` : 'No fees wait here.'} Growing costs {nice(k.cost)} DUKT{nothing(k.helps) ? '' : `, and Pip’s purse gives ${nice(k.helps)} of it`}.</p>
			{#if k.automatic}<p><b>Grows by itself.</b> Deposit: {nice(k.deposit)} DUKT. {HOLDS[k.holds ?? ''] ?? ''}</p>{/if}
		{/if}
		<div class="acts">
			{#if !nothing(k.earned)}<button class="go" onclick={act({ do: 'collect_world', world: w.id }, 'Collected')}>Collect {nice(k.earned)} DUKT</button>{/if}
			{#if k.cost}<button onclick={() => open('auto', w)}>{k.automatic ? 'Add to the deposit' : 'Let it grow by itself'}</button>{/if}
			{#if k.automatic}<button onclick={act({ do: 'pause_world', world: w.id }, 'Paused. The unused deposit is back')}>Pause growing by itself</button>{/if}
		</div>
	</div>
{/snippet}
<!-- What this computer does for a world that wants a bigger board or its planet. -->
{#snippet looking(w: World, planet: boolean)}
	{const s = $derived(game?.search?.world === w.id && game.search.address === me && Boolean(game.search.planet) === planet ? game.search : null)}
	<div class="search">
		{#if !s}<p>{planet ? 'Your computer can look for the planet. It often takes less than a minute.' : 'You are in. Your computer can look for the board now.'}</p><div class="acts"><button class="go" onclick={() => search(w.id, planet)}>Start looking</button></div>
		{:else if s.found}<p>Found after {plural(s.tries, 'try', 'tries')} in {time(s.seconds)}.</p><div class="acts"><button class="go" onclick={planet ? find(w, s.nonce) : solve(w, s.nonce)}>Hand it in</button></div>
		{:else}<p>Looking. {plural(s.tries, 'try', 'tries')} in {time(s.seconds)}.</p><p class="quiet small">It goes on while this app is open.</p><div class="acts"><button class="cancel" onclick={() => wallet('search_end').then(look)}>Stop</button></div>{/if}
	</div>
{/snippet}
{#snippet card(w: World)}
	{const mine = $derived(w.owner === me)}
	<li class="block world">
		<Picture world={w} />
		<div>
			<h3>World {w.id.slice(0, 6)}</h3>
			{#if !w.settled}<p class="quiet">Pip answers in the next block.</p>{:else}
				<p class="quiet">{square(w.side)} board · {w.rounds && w.side === 512 ? `round ${count(w.rounds + 1)} · ` : w.side === PLANET ? 'as wide as a planet · ' : ''}{plural(w.generations, 'generation', 'generations')}</p>
				{#if w.match}<p class="quiet">{w.match.player === me ? 'You' : 'Player'} {w.match.points ?? 0}, Pip {w.match.pip_points ?? 0}</p>{/if}
				{#if w.playing}
					{const p = $derived(w.playing)}
					<label class="playing">{p.daily ? 'Its ground moves a little every day' : `The chain is playing its ${p.side > w.side ? 'new ' : ''}${square(p.side)} board`}: generation {count(p.done)} of {count(p.of)}.<progress max={p.of} value={p.done}></progress></label>
				{/if}
				{#if w.asked}
					<p>{w.asked.play ? `${w.asked.side > w.side ? `Wants a ${square(w.asked.side)} board` : 'Wants new life'}: squares that go on developing for ${count(w.asked.target)} generations.` : w.asked.round > 1 ? `Wants round ${count(w.asked.round)}: new squares that keep it developing for ${count(w.asked.target)} more generations.` : `Wants a ${square(w.asked.side)} board that develops for ${count(w.asked.target)} generations.`}</p>
					<p class="quiet">{mine ? 'You set' : 'Pays'} {nice(w.asked.fee)} DUKT{mine ? ' aside' : ''} · {plural(w.players, 'player has', 'players have')} a stake here</p>
				{:else if mine && !w.next && !w.playing}
					<p class="quiet">{w.generations ? 'This is the biggest board on this chain.' : 'Nothing lived here, so it cannot grow.'}</p>
				{/if}
				{#if mine && w.carries}{@render carries(w, w.carries)}{/if}
				{#if w.stake}<p class="quiet">Your stake: {nice(w.stake)} DUKT</p>{/if}
				{#if w.asked && w.stake && me}{@render looking(w, false)}{/if}
				{#if w.sought}
					<p>Wants its planet “{w.sought.name}”, with at least six big continents.</p>
					{#if w.sought.mine}<p class="quiet">You set {nice(w.sought.fee)} DUKT aside</p>{@render looking(w, true)}{/if}
				{/if}
				{#if w.planet}<p>Its planet in the big world: <b>{w.planet.name}</b></p>{/if}
				<div class="acts">
					{#if w.planet}{const id = $derived(w.planet.id)}<button class="go" disabled={opening} onclick={() => visit(id)}>{opening ? 'Opening…' : 'Go to its planet'}</button>{/if}
					{#if mine && w.opens}<button class="go" onclick={() => open('planet', w)}>Open its planet</button>{/if}
					{#if mine && w.next}<button class={w.opens ? '' : 'go'} onclick={() => open('grow', w)}>{w.next.round > 1 ? `Ask for round ${count(w.next.round)}` : w.next.side === w.side ? 'Ask for new life' : 'Ask for a bigger board'}</button>{/if}
					{#if me && w.asked && !w.stake}<button class={mine ? '' : 'go'} onclick={() => open('join', w)}>Join with a stake</button>{/if}
					<button onclick={() => watch(w.id)}>{w.side > 32 ? 'Watch it grow' : w.match ? 'Watch the match' : 'Watch it live'}</button>
					{#if w.stake}<button onclick={act({ do: 'leave_world', world: w.id }, 'Your stake is back')}>Take your stake back</button>{/if}
					{#if mine && w.asked}<button onclick={act({ do: 'close_world', world: w.id }, 'Closed. The fee is back')}>Close the request</button>{/if}
					{#if w.sought?.mine}<button onclick={act({ do: 'drop_planet', world: w.id }, 'Stopped. The fee is back')}>Stop looking for its planet</button>{/if}
					{#if mine && !w.asked && !w.playing}<button onclick={() => open('give', w)}>Give it away</button>{/if}
					<button onclick={() => goto(resolve('/land') + '?seed=' + w.id)}>Make a land from it</button>
					<Copy text={w.id} label="Copy its ID" />
				</div>
			{/if}
		</div>
	</li>
{/snippet}

<div class="head">
	<h1>Worlds</h1>
	{#if me && game}<div class="acts"><button class="raised" onclick={() => open('bring')}>Bring a finished world</button><button class="go" onclick={() => (playing = !playing)}>{playing ? 'Close the drawing' : 'Play Pip'}</button></div>{/if}
	<p>You draw, you say whether life goes on, and Pip answers in the next block. The world is then yours, and other computers can make it grow.</p>
</div>
{#if !app.look || !game}{#if app.look && !unread}<p class="quiet">Looking…</p>{:else if unread && app.look}<p class="wrong" role="alert">{unread}</p>{:else}<NoChain />{/if}{:else}
	{#if wrong || unread}<p class="wrong" role="alert" style="margin-bottom:14px">{wrong || unread}</p>{/if}
	{#if playing}
		<form class="block" onsubmit={play} style="display:grid;gap:18px;margin-bottom:24px;--mine:var(--c{color})">
			<p class="quiet">Pip gets no more squares than you, and he sees yours only after you have sent them.</p>
			<div class="boards">
				<div><h3>Small board</h3><Draw n={8} bind:cells={small} label="Small board" /></div>
				<div><h3>Big board</h3><Draw n={16} bind:cells={big} label="Big board" /></div>
			</div>
			<div class="acts"><button type="button" onclick={chance}>Draw for me</button><button type="button" onclick={() => ([small, big] = empty())}>Clear</button><span class="quiet" role="status">{plural(drawn, 'square', 'squares')}</span></div>
			<fieldset class="pick three"><legend>Your colour</legend>
				{#each ['Red', 'Green', 'Blue'] as c, i (c)}<label><input type="radio" name="color" value={i + 1} bind:group={color} /><span class="dot" style:--dot="var(--c{i + 1})">{c}</span></label>{/each}
			</fieldset>
			<fieldset class="pick"><legend>Your prophecy: is anything alive after 24 generations?</legend>
				<label><input type="radio" name="guess" value="lives" bind:group={guess} required /><span>Life goes on</span></label>
				<label><input type="radio" name="guess" value="dies" bind:group={guess} required /><span>It dies out</span></label>
			</fieldset>
			<div class="acts"><button class="go">Play Pip</button><span class="quiet small">A match costs {nice(game.mintFee)} DUKT, which is burned, and the network’s fee. You win points, never coins.</span></div>
		</form>
	{/if}
	<div style="margin-bottom:20px"><Views label="What to see" all={VIEWS} now={view} pick={(v) => goto('/worlds?view=' + v, { replace: true, reset: false })} /></div>
	{#if view === 'payments'}<Payments mail={game.mail} />{:else if view === 'mine'}
	{#if me && matches.length}<div class="score" style="margin-bottom:24px"><div><b>{won('player')}</b>You</div><div><b>{won('pip')}</b>Pip</div>{#if won('draw')}<p class="quiet small" style="grid-column:1/-1">{plural(won('draw'), 'match', 'matches')} ended in a draw.</p>{/if}</div>{/if}
	{#if me}
		<ul class="list">{#each own as w (w.id)}{@render card(w)}{:else}<li class="block quiet">You have none yet. Your first match makes one.{nothing(app.look.balance) ? ' A match costs a little, so somebody with test coins has to send you some first.' : ''}</li>{/each}</ul>
	{:else}<p class="quiet">You need a wallet first.</p>{/if}
	{:else}
		<h2>Worlds that want to grow</h2>
		<p class="quiet">A bigger board has to develop for {game.times} times as many generations as the world has lived. {game.mail ? `From ${square(512)} on, each step is about four times as hard to find as the one before, until the board is as wide as a planet, ${square(PLANET)}. ` : ''}Whoever finds one is paid the owner’s fee.</p>
		<ul class="list" style="margin-top:12px">{#each others as w (w.id)}{@render card(w)}{:else}<li class="block quiet">Nobody else asks for a bigger board now.</li>{/each}</ul>
	{/if}
{/if}

{#if waiting && !film}
	<Dialog title="Pip is drawing" onclose={() => (waiting = '')}><p class="quiet" role="status">His squares come out of the next block.</p></Dialog>
{/if}
{#if film}<Watch world={film} {me} onclose={() => (film = null)} />{/if}
{#if form?.is === 'grow' && form.world?.next && game}
	{const w = $derived(form.world)}
	<Form title={(w.next?.round ?? 0) > 1 ? `Ask for round ${count(w.next?.round ?? 0)}` : w.next?.side === w.side ? 'Ask for new life' : 'Ask for a bigger board'} go="Go on" act={act({ do: 'open_world', world: w.id, maxFee: w.next?.maxFee }, 'Your world wants to grow')} onclose={() => (form = null)}>
		<p>{form.world.next.play ? `${form.world.next.side > w.side ? `The new board is ${square(form.world.next.side)}${form.world.next.side === PLANET ? ', as wide as a planet' : ''}` : 'The board is as wide as a planet and stays so'}. Others look for squares that go on developing for ${count(form.world.next.target)} generations.${form.world.next.side > w.side ? ' Each step is about four times as hard to find as the one before.' : ''} The chain then puts them on the board and plays all of it for ${count(form.world.next.play)} generations, a little in every block.` : form.world.next.round > 1 ? `The board stays ${square(form.world.next.side)}. New squares join a quarter of it, and life has to develop for ${count(form.world.next.target)} more generations. The more rounds, the longer the search and the higher the fee.` : form.world.next.round ? `The new board is ${square(form.world.next.side)}. Life on it has to develop for ${count(form.world.next.target)} generations.` : `The new board is ${square(form.world.next.side)}. Life on it has to develop for ${count(form.world.next.target)} generations, ${game.times} times as many as now.`} You set {nice(form.world.next.fee)} DUKT aside.</p>
		<p class="quiet">The fee waits on the chain and goes to whoever finds the board. You can close the request and take the fee back until then.</p>
	</Form>
{:else if form?.is === 'planet' && form.world && game}
	{const w = $derived(form.world)}
	<Form title="Open its planet" go="Go on" act={async () => act({ do: 'ask_planet', world: w.id, name }, 'Now look for your planet')()} onclose={() => (form = null)}>
		<p>This world opens a planet of {square(16384)} in the big world, with continents and oceans. Its board becomes the first land there, and that land is yours.</p>
		<p class="quiet">You set {nice(game.planetFee)} DUKT aside, and can take it back until the planet opens. Then half is burned, and half goes to Pip’s purse. Your computer looks for the planet. The NFT of the first land costs {nice(game.landFee)} DUKT, and the network’s fee comes on top. A world opens one planet, once, and lives on as before.</p>
		<label>The planet’s name<small>2 to 24 letters. Everyone sees it, and it stays for good</small><input bind:value={name} required minlength="2" maxlength="24" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'auto' && form.world?.carries}
	{const w = $derived(form.world)}
	{const k = $derived(form.world.carries)}
	<Form title={k.automatic ? 'Add to the deposit' : 'Let it grow by itself'} go="Go on" act={async () => act({ do: 'automate_world', world: w.id, amount }, k.automatic ? 'Added' : 'It grows by itself now')()} onclose={() => (form = null)}>
		<p>As soon as your part of the waiting fees covers what growing costs, this world asks for a bigger board. Growing costs {nice(k.cost)} DUKT now. {nothing(k.helps) ? 'Your deposit pays for it.' : `Pip’s purse gives ${nice(k.helps)} of it, and your deposit pays the rest.`}</p>
		<p class="quiet">Half of what the world earns refills the deposit. You can pause at any time, and the unused deposit comes back at once. Somebody’s computer still has to find the board.</p>
		<label>How many DUKT into the deposit<small>There are {nice(k.deposit)} in it</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'join' && form.world && game}
	{const w = $derived(form.world)}
	<Form title="Stake behind this world" go="Go on" act={async () => act({ do: 'join_world', world: w.id, amount }, 'You are in')()} onclose={() => (form = null)}>
		<p class="quiet">Only who stakes at least {nice(game.minStake)} DUKT can hand in an answer. You can take it back at any time. A false answer burns {game.burned}% of it, and this program checks each answer before you sign.</p>
		<label>How many DUKT<input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'give' && form.world}
	{const w = $derived(form.world)}
	<Form title="Give this world away" go="Go on" act={async () => act({ do: 'give_world', world: w.id, to }, 'Given')()} onclose={() => (form = null)}>
		<p class="quiet">It then belongs to them, and only they can give it back.</p>
		<label>To<small>An address that starts with dukat1 or cosmos1</small><input bind:value={to} required autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
	</Form>
{:else if form?.is === 'bring' && game}
	<Form title="Bring a finished world" go="Go on" disabled={!saved} act={async () => act({ do: 'bring_world', file: saved?.text }, 'Your world is on the chain')()} onclose={() => (form = null)}>
		<p class="quiet">In the game, open a finished world and choose “Export world replay”. Then pick the saved file here.</p>
		<label>The saved world<input type="file" accept=".json,application/json" onchange={pick} /></label>
		{#if badFile}<p class="wrong" role="alert">This is not a world the game saved.</p>{/if}
		{#if saved}
			{const s = $derived(saved)}
			<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
			<canvas width="256" height="256" style="width:200px" {@attach (c: HTMLCanvasElement) => paint(c, s.side, (i) => Number(s.end[i]))} role="img" aria-label="How the world ended"></canvas>
			<p role="status">{saved.words}</p>
		{/if}
		<p class="quiet"><b>Its drawings and your address stay on the chain for good, and everyone can see them.</b> The NFT costs {nice(game.mintFee)} DUKT, which is burned, and the network’s fee.</p>
	</Form>
{/if}
