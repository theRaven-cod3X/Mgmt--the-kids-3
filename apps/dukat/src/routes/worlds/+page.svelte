<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { wallet, whyNot, worldDrawn, worldOpen } from '#lib/api.ts';
	import { app } from '#lib/app.svelte.ts';
	import { paint, PLANET } from '#lib/board.ts';
	import { hint, stopAt, tour, tourEnds } from '#lib/hint.ts';
	import { play as player } from '#lib/play.svelte.ts';
	import { t } from '#lib/tongue.ts';
	import type { Carries, Film, Game, OneWorld, World } from '#lib/types.ts';
	import { count, nice, nothing, number, square, until } from '#lib/words.ts';
	import Copy from '#lib/ui/Copy.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Draw from '#lib/ui/Draw.svelte';
	import Form from '#lib/ui/Form.svelte';
	import NoChain from '#lib/ui/NoChain.svelte';
	import Payments from '#lib/ui/Payments.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import Rich from '#lib/ui/Rich.svelte';
	import Views from '#lib/ui/Views.svelte';
	import Watch from '#lib/ui/Watch.svelte';

	type View = 'play' | 'mine' | 'growing' | 'payments';
	const VIEWS: { is: View; name: string }[] = [{ is: 'play', name: t('Play Pip') }, { is: 'mine', name: t('Your worlds') }, { is: 'growing', name: t('Help others grow') }, { is: 'payments', name: t('Payments') }];
	const view = $derived(VIEWS.find((v) => v.is === page.url.searchParams.get('view'))?.is ?? 'play');
	$effect(() => {
		void view;
		return tourEnds;
	});
	const show = (v: View) => goto('/worlds?view=' + v, { replace: true, reset: false });

	let room = $state<HTMLElement>();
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
		const clock = setInterval(look, 1000);
		return () => clearInterval(clock);
	});

	const worlds = $derived((game?.worlds ?? []).toSorted((a, b) => Number(a.settled) - Number(b.settled) || b.generations - a.generations || (a.id < b.id ? -1 : 1)));
	const own = $derived(worlds.filter((w) => w.owner === me));
	const others = $derived(worlds.filter((w) => w.owner !== me && (w.asked || w.stake)));
	const matches = $derived(worlds.filter((w) => w.match?.player === me && w.match?.winner));
	const won = (who: string) => matches.filter((w) => w.match?.winner === who).length;
	const time = (s: number) => until(Math.max(2, s), 0);

	// ---------- a match ----------
	const empty = () => [Array<number>(64).fill(0), Array<number>(256).fill(0)];
	let [small, big] = $state(empty());
	const drawn = $derived([...small, ...big].reduce((a, b) => a + b, 0));
	let color = $state(3);
	let guess = $state('');
	let film = $state<Film | null>(null);
	let waiting = $state('');

	const chance = () => ([small, big] = empty().map((b) => b.map(() => (Math.random() < 0.3 ? 1 : 0))));
	async function play(e: SubmitEvent) {
		e.preventDefault();
		if (drawn < 3) return void (wrong = t('Draw at least three squares.'));
		const landed = await app.sign({ do: 'play', small: small.join(''), big: big.join(''), color, guess }, t('Your drawing is on the chain'), () => t('Pip answers in the next block.'));
		wrong = '';
		if (!landed?.world) return;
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
		looks = true;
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
	const HOLDS: Record<string, string> = { alive: t('It still has room for payments, so it does not ask yet. To grow it now, press “Grow it”.'), growing: t('It is growing now.'), waiting: t('The waiting fees do not cover the cost yet.'), deposit: t('The deposit is too small. Add to it.') };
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
	/** Asks for the bigger board. If this computer looks for it, the same transaction stakes for it, and the search begins. */
	let looks = $state(true);
	const grow = (w: World) => async () => {
		const amount = looks && !w.stake ? number(game?.minStake) : undefined;
		form = null;
		wrong = '';
		if (!(await app.sign({ do: 'open_world', world: w.id, maxFee: w.next?.maxFee, amount }, t('Your world wants to grow')))) return;
		await (looks ? search(w.id) : look());
	};
	const join = (w: World) => async () => {
		form = null;
		wrong = '';
		if (await app.sign({ do: 'join_world', world: w.id, amount }, t('You are in'))) await search(w.id);
	};
	const solve = (w: World, nonce: number) =>
		act({ do: 'solve_world', world: w.id, nonce }, t('Done'), (l) => (l.accepted ? t('The world has grown, and you were paid {0} DUKT.', nice(l.paid)) : t('That was no answer: the board settled too early. A part of your stake was burned.')));

	// ---------- its planet in the big world ----------
	let name = $state('');
	const find = (w: World, nonce: number) =>
		act({ do: 'find_planet', world: w.id, nonce }, t('Open its planet'), (l) => t('It is planet {0} in the big world, and its first land is yours.', l.planet ?? 0));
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
				words: t('Board: {0}', square(side)) + ' · ' + t('{0|generation|generations}', last.generations) + (list.length > 1 ? '. ' + t('Your NFT is the {0} board it began with. The bigger ones are kept as its history.', square(32)) : '')
			};
		} catch {
			badFile = true;
		}
	}
</script>

{#snippet carries(w: World, k: Carries)}
	<details class="carries">
		<summary>{t('What it carries and earns')}</summary>
		<p class="between"><span>{t('Payments carried: {0}', k.carried)}</span><b>{k.rests ? t('It rests until it grows') : t('Room for {0} more', k.room)}</b></p>
		<p class="between"><span class="quiet">{t('You get {0}% of each carrying fee', k.share)}</span><span><Rich text={t('Earned: **{0} DUKT**', nice(k.earned))} /></span></p>
		{#if k.cost}
			<p class="quiet small">{k.waiting ? t('Fees that wait here: {0}. Once it has grown, they are worth {1} DUKT to you.', k.waiting, nice(k.worth)) : t('No fees wait here.')} {nothing(k.helps) ? t('Growing costs {0} DUKT.', nice(k.cost)) : t('Growing costs {0} DUKT, and Pip’s purse gives {1} of it.', nice(k.cost), nice(k.helps))}</p>
			{#if k.automatic}<p><Rich text={t('**Grows by itself.** Deposit: {0} DUKT.', nice(k.deposit))} /> {HOLDS[k.holds ?? ''] ?? ''}</p>{/if}
			<div class="acts">
				<button onclick={() => open('auto', w)} {@attach hint(t('The world asks for bigger boards by itself and pays from a deposit. You can stop at any time.'))}>{k.automatic ? t('Add to the deposit') : t('Grow automatically')}</button>
				{#if k.automatic}<button onclick={act({ do: 'pause_world', world: w.id }, t('Your coins are back'))}>{t('Stop growing automatically')}</button>{/if}
			</div>
		{/if}
	</details>
{/snippet}
<!-- What this computer does for a world that wants a bigger board or its planet. -->
{#snippet looking(w: World, planet: boolean)}
	{const s = $derived(game?.search?.world === w.id && game.search.address === me && Boolean(game.search.planet) === planet ? game.search : null)}
	<div class="search">
		{#if !s}<p>{planet ? t('Your computer can look for the planet. It often takes less than a minute.') : t('You are in. Your computer can look for the board now.')}</p><div class="acts"><button class="go" onclick={() => search(w.id, planet)}>{t('Start the search')}</button></div>
		{:else if s.found}<p>{t('Found. It waits here until you sign it.')}</p><p class="quiet">{t('Tries: {0}. Time: {1}.', s.tries, time(s.seconds))}</p><div class="acts"><button class="go" onclick={planet ? find(w, s.nonce) : solve(w, s.nonce)} {@attach hint(t('Your computer has found it. Sign once more, and it happens. Whoever found the bigger board gets the fee.'))}>{planet ? t('Open its planet') : t('Finish growing')}</button></div>
		{:else}
			<p>{t('Tries: {0}. Time: {1}.', s.tries, time(s.seconds))}</p>
			{#if !planet && w.asked}<p>{t('Each try plays a new board, which has to live for {0|generation|generations}.', w.asked.target)}</p>{/if}
			{#if s.usual && s.tries > 9 && s.seconds}<p>{t('On average it takes about {0} tries: {1} on this computer. Luck decides, so it can end at once or take several times longer.', s.usual, time((s.usual * s.seconds) / s.tries))}</p>{/if}
			<p class="quiet small">{t('It goes on while this app is open, and from here when you open the app again.')}</p>
			<div class="acts"><button class="cancel" onclick={() => wallet('search_end').then(look)}>{t('Stop')}</button></div>
		{/if}
	</div>
{/snippet}
<!-- The chain itself says how wide the next board is. When it is no wider than this one, the chain knows no wider one yet. -->
{#snippet widest(w: World)}
	{#if w.side === 512 && !w.playing && (w.next ?? w.asked ?? w).side <= w.side}<p>{t('This board is as wide as your chain allows today: {0}. Boards up to {1} come with a later version of the chain, and the members vote on it.', square(w.side), square(16384))}</p>{/if}
{/snippet}
<!-- How far a world has come on its way to a bigger board. -->
{#snippet stages(w: World)}
	{const found = $derived(game?.search?.world === w.id && !game.search.planet && game.search.found)}
	{const now = $derived(found ? 2 : 1)}
	<ol class="stages" style="margin:10px 0 12px">{#each [t('Asked'), t('A computer searches'), t('Finish growing')] as name, i (name)}<li class={i < now ? 'done' : i === now ? 'now' : ''} aria-current={i === now ? 'step' : undefined}>{name}</li>{/each}</ol>
{/snippet}
{#snippet card(w: World)}
	{const mine = $derived(w.owner === me)}
	<li class="block world">
		<Picture world={w} />
		<div>
			<h3>{t('World {0}', w.id.slice(0, 6))}</h3>
			{#if !w.settled}<p class="quiet">{t('Pip answers in the next block.')}</p>{:else}
				<p class="quiet">{t('Board: {0}', square(w.side))} · {w.rounds && w.side === 512 ? t('Round {0}', w.rounds + 1) + ' · ' : ''}{t('{0|generation|generations}', w.generations)}</p>
				{#if w.match}<p class="quiet">{w.match.player === me ? t('You') : t('The player')} {w.match.points ?? 0} · {t('Pip')} {w.match.pip_points ?? 0}</p>{/if}
				{#if w.playing}
					{const p = $derived(w.playing)}
					<label class="playing">{t('The chain plays the new board of {0}: generation {1} of {2}.', square(p.side), count(p.done), count(p.of))}<progress max={p.of} value={p.done}></progress></label>
				{/if}
				{#if w.asked}
					{#if mine}{@render stages(w)}{/if}
					<p>{w.asked.round > 1 ? t('Wants round {0}: new squares that keep it developing for {1|generation|generations} more.', w.asked.round, w.asked.target) : t('Wants a {0} board that develops for {1|generation|generations}.', square(w.asked.side), w.asked.target)}</p>
					<p class="quiet">{mine ? t('You set {0} DUKT aside', nice(w.asked.fee)) : t('Pays {0} DUKT', nice(w.asked.fee))} · {t('Players with a stake here: {0}', w.players)}</p>
					{#if mine && !w.stake}<p>{t('Nothing happens until a computer finds the board. Yours can look for it.')}</p>{/if}
				{:else if mine && w.side === PLANET}
					<p class="quiet">{t('This board is as wide as a planet, and finished. It stays yours, and you can begin another world.')}</p>
				{:else if mine && !w.next && !w.playing}
					<p class="quiet">{w.generations ? t('This is the biggest board on this chain.') : t('Nothing lived here, so it cannot grow.')}</p>
				{/if}
				{#if mine}{@render widest(w)}{/if}
				{#if mine && w.carries}{@render carries(w, w.carries)}{/if}
				{#if w.stake}<p class="quiet">{t('Your stake: {0} DUKT', nice(w.stake))}</p>{/if}
				{#if w.asked && w.stake && me}{@render looking(w, false)}{/if}
				{#if w.sought}
					<p>{t('Wants its planet “{0}”, with at least six big continents.', w.sought.name)}</p>
					{#if w.sought.mine}<p class="quiet">{t('You set {0} DUKT aside', nice(w.sought.fee))}</p>{@render looking(w, true)}{/if}
				{/if}
				{#if w.planet}<p><Rich text={t('Its planet in the big world: **{0}**', w.planet.name)} /></p>{/if}
				<div class="acts">
					{#if w.planet}{const id = $derived(w.planet.id)}<button class="go" disabled={opening} onclick={() => visit(id)}>{opening ? t('Opening…') : t('Go there')}</button>{/if}
					{#if mine && w.opens}<button class="go" onclick={() => open('planet', w)} {@attach hint(t('Your world becomes the first land of a new planet in the big world. You see the fee first.'))}>{t('Open its planet')}</button>{/if}
					{#if mine && w.next}<button class={w.opens ? '' : 'go'} onclick={() => open('grow', w)} {@attach hint(t('Asks for a bigger board on which life goes on longer. Your computer then searches for it. You see the fee first.'))}>{t('Grow it')}</button>{/if}
					{#if me && w.asked && !w.stake}<button class="go" onclick={() => open('join', w)} {@attach hint(t('You stake a little, and your computer searches for the bigger board. If it finds one first, the fee is yours.'))}>{mine ? t('Start the search') : t('Help it grow')}</button>{/if}
					{#if mine && w.carries && !nothing(w.carries.earned)}<button onclick={act({ do: 'collect_world', world: w.id }, t('Collected'))} {@attach hint(t('Brings what this world has earned into your wallet.'))}>{t('Collect {0} DUKT', nice(w.carries.earned))}</button>{/if}
					<button onclick={() => watch(w.id)} {@attach hint(t('Plays the whole life of this world, from the match until now. It costs nothing.'))}>{t('Watch its life')}</button>
					<button class="ask" onclick={(e) => tour(e.currentTarget.closest('.world')!)}>{t('What do these buttons do?')}</button>
				</div>
				<details class="rest">
					<summary>{t('More')}</summary>
					<div class="acts">
						{#if mine && w.asked}<button onclick={act({ do: 'close_world', world: w.id }, t('Your coins are back'))} {@attach hint(t('Takes the request back. The fee you set aside returns to you, and the world stays as it is.'))}>{t('Take the request back')}</button>{/if}
						{#if w.sought?.mine}<button onclick={act({ do: 'drop_planet', world: w.id }, t('Your coins are back'))} {@attach hint(t('Takes the request back. The fee you set aside returns to you, and the world stays as it is.'))}>{t('Take the request back')}</button>{/if}
						{#if w.stake}<button onclick={act({ do: 'leave_world', world: w.id }, t('Your coins are back'))} {@attach hint(t('Your stake returns to your wallet. Without it you cannot finish a search here.'))}>{t('Take your stake back')}</button>{/if}
						{#if mine && !w.asked && !w.playing}<button onclick={() => open('give', w)} {@attach hint(t('It then belongs to them, and only they can give it back.'))}>{t('Give it away')}</button>{/if}
						<button onclick={() => goto(resolve('/land') + '?seed=' + w.id)} {@attach hint(t('Draws a landscape from this world’s number, only to look at. The world stays as it is.'))}>{t('Show it in World maker')}</button>
						<Copy text={w.id} label={t('Copy its ID')} />
					</div>
				</details>
			{/if}
		</div>
	</li>
{/snippet}

<div class="head">
	<h1>{t('Create the block world')}</h1>
	{#if me && game && view === 'mine'}<div class="acts"><button class="raised" onclick={() => open('bring')} {@attach hint(t('For a world you finished in the website’s game. You need the file it saved.'))}>{t('Bring a finished world')}</button></div>{/if}
	{#if me && game && view === 'play'}<div class="acts"><button class={matches.length ? 'raised' : 'go'} onclick={() => tour(room!)}>{t('Show me how to play')}</button></div>{/if}
	<p>{t('You draw, you say whether life goes on, and Pip answers in the next block. The world is then yours, and other computers can make it grow.')}</p>
</div>
{#if !app.look || !game}{#if app.look && !unread}<p class="quiet">{t('Reading…')}</p>{:else if unread && app.look}<p class="wrong" role="alert">{unread}</p>{:else}<NoChain />{/if}{:else}
	{#if wrong || unread}<p class="wrong" role="alert" style="margin-bottom:14px">{wrong || unread}</p>{/if}
	<div bind:this={room}><div style="margin-bottom:20px" {@attach view === 'play' && stopAt(t('Your worlds'), t('After the match you find your world here. You can make it bigger, and you see what it earns.'), true)}><Views label={t('View')} all={VIEWS} now={view} pick={show} /></div>
	{#if view === 'payments'}<Payments mail={game.mail} />{:else if view === 'play'}
	{#if me && matches.length}<div class="score" style="margin-bottom:24px"><div><b>{won('player')}</b>{t('You')}</div><div><b>{won('pip')}</b>{t('Pip')}</div>{#if won('draw')}<p class="quiet small" style="grid-column:1/-1">{t('Draws: {0}', won('draw'))}</p>{/if}</div>{/if}
	{#if me}
		<form class="block match" onsubmit={play} style:--mine="var(--c{color})">
			<section {@attach stopAt(t('Draw your squares'), t('Press a square to bring it to life, or draw a line. Both boards become part of your world, beside Pip’s squares.'))}>
				<h2>{t('Draw your squares')}</h2>
				<p class="quiet">{t('Pip gets no more squares than you, and he sees yours only after you have sent them.')}</p>
				<div class="boards">
					<div><h3>{t('Small board')}</h3><Draw n={8} bind:cells={small} label={t('Small board')} /></div>
					<div><h3>{t('Big board')}</h3><Draw n={16} bind:cells={big} label={t('Big board')} /></div>
				</div>
				<div class="acts"><button type="button" onclick={chance} {@attach hint(t('Fills both boards by chance. You can change every square afterwards.'))}>{t('Draw for me')}</button><button type="button" onclick={() => ([small, big] = empty())}>{t('Clear')}</button><span class="quiet" role="status">{t('{0|square|squares}', drawn)}</span></div>
			</section>
			<section>
				<h2 id="colour">{t('Your colour')}</h2>
				<fieldset class="pick three" aria-labelledby="colour">
					{#each [t('Red'), t('Green'), t('Blue')] as c, i (c)}<label><input type="radio" name="color" value={i + 1} bind:group={color} /><span class="dot" style:--dot="var(--c{i + 1})">{c}</span></label>{/each}
				</fieldset>
			</section>
			<section {@attach stopAt(t('Say how it ends'), t('A right prophecy is worth 10 points. The squares that are left at the end bring more, and most points win.'))}>
				<h2>{t('Say how it ends')}</h2>
				<fieldset class="pick"><legend>{t('Your prophecy: is anything alive after 24 generations?')}</legend>
					<label><input type="radio" name="guess" value="lives" bind:group={guess} required /><span>{t('Life goes on')}</span></label>
					<label><input type="radio" name="guess" value="dies" bind:group={guess} required /><span>{t('It dies out')}</span></label>
				</fieldset>
			</section>
			<section>
				<div class="acts"><button class="go" {@attach hint(t('You see the cost first and sign with your wallet. Pip answers in the next block, and then the match plays.'))}>{t('Start the match')}</button></div>
				<p class="quiet small">{t('A match costs {0} DUKT, which is burned, and the network’s fee. You win points, never coins.', nice(game.mintFee))}</p>
			</section>
		</form>
	{:else}<p class="quiet">{t('You need a wallet first.')}</p>{/if}
	{:else if view === 'mine'}
	{#if me}
		<ul class="list">{#each own as w (w.id)}{@render card(w)}{:else}<li class="block quiet">{t('You have none yet. Your first match makes one.')}{nothing(app.look.balance) ? ' ' + t('A match costs a little, so somebody with test coins has to send you some first.') : ''}</li>{/each}</ul>
	{:else}<p class="quiet">{t('You need a wallet first.')}</p>{/if}
	{:else}
		<h2>{t('Help others grow')}</h2>
		<p class="quiet">{t('A bigger board has to develop for {0} times as many generations as the world has lived.', game.times)} {game.mail ? t('From {0} on, each step is about four times as hard to find as the one before, until the board is as wide as a planet: {1}.', square(512), square(PLANET)) + ' ' : ''}{t('Whoever finds one is paid the owner’s fee.')}</p>
		<ul class="list" style="margin-top:12px">{#each others as w (w.id)}{@render card(w)}{:else}<li class="block quiet">{t('Nobody else asks for a bigger board now.')}</li>{/each}</ul>
	{/if}</div>
{/if}

{#if waiting && !film}
	<Dialog title={t('Pip is drawing…')} onclose={() => (waiting = '')}><p class="quiet" role="status">{t('Pip answers in the next block.')}</p></Dialog>
{/if}
{#if film}<Watch world={film} {me} onclose={() => { film = null; if (view === 'play') show('mine'); }} />{/if}
{#if form?.is === 'grow' && form.world?.next && game}
	{const w = $derived(form.world)}
	<Form title={t('Grow it')} go={t('Go on')} act={grow(w)} onclose={() => (form = null)}>
		{@render widest(w)}
		<p>{form.world.next.play ? t('The new board is {0}. Some computer has to find squares that go on developing for {1|generation|generations}. Each step is about four times as hard as the one before.', square(form.world.next.side), form.world.next.target) : form.world.next.round > 1 ? t('The board stays {0}. New squares join a quarter of it, and life has to develop for {1|generation|generations} more. The more rounds, the longer the search and the higher the fee.', square(form.world.next.side), form.world.next.target) : form.world.next.round ? t('The new board is {0}. Life on it has to develop for {1|generation|generations}.', square(form.world.next.side), form.world.next.target) : t('The new board is {0}. Life on it has to develop for {1|generation|generations}, {2} times as many as now.', square(form.world.next.side), form.world.next.target, game.times)}</p>
		{#if form.world.next.play}
			<p>{t('The chain then plays the whole board for {0|generation|generations}, a little in every block. The world is wider when that is done.', form.world.next.play)}</p>
			<p class="quiet">{t('On the planet that all validators grow, only its first {0} squares are planted.', square(512))}</p>
		{/if}
		<p><b>{t('You set {0} DUKT aside', nice(form.world.next.fee))}</b></p>
		<p class="quiet">{t('The fee waits on the chain and goes to whoever finds the board. You can close the request and take the fee back until then.')}</p>
		<label class="tick"><input type="checkbox" bind:checked={looks} /><span>{t('My computer looks for it')}</span></label>
		<p class="quiet">{t('Some computer has to find the new board. If yours finds it, the fee comes back to you.')} {#if looks && !w.stake}{t('For that, {0} DUKT is staked behind this world. You can take it back at any time.', nice(game.minStake))}{/if}</p>
	</Form>
{:else if form?.is === 'planet' && form.world && game}
	{const w = $derived(form.world)}
	<Form title={t('Open its planet')} go={t('Go on')} act={async () => act({ do: 'ask_planet', world: w.id, name }, t('Now look for your planet'))()} onclose={() => (form = null)}>
		<p>{t('This world opens a planet of {0} in the big world, with continents and oceans. Its board becomes the first land there, and that land is yours.', square(16384))}</p>
		<p class="quiet">{t('You set {0} DUKT aside, and can take it back until the planet opens. Then half is burned, and half goes to Pip’s purse. Your computer looks for the planet. The NFT of the first land costs {1} DUKT, and the network’s fee comes on top. A world opens one planet, once, and lives on as before.', nice(game.planetFee), nice(game.landFee))}</p>
		<label>{t('The planet’s name')}<small>{t('2 to 24 letters. Everyone sees it, and it stays for good')}</small><input bind:value={name} required minlength="2" maxlength="24" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'auto' && form.world?.carries}
	{const w = $derived(form.world)}
	{const k = $derived(form.world.carries)}
	<Form title={k.automatic ? t('Add to the deposit') : t('Let it grow by itself')} go={t('Go on')} act={async () => act({ do: 'automate_world', world: w.id, amount }, k.automatic ? t('Done') : t('It grows by itself now'))()} onclose={() => (form = null)}>
		<p>{t('As soon as your part of the waiting fees covers what growing costs, this world asks for a bigger board. Growing costs {0} DUKT now.', nice(k.cost))} {nothing(k.helps) ? t('Your deposit pays for it.') : t('Pip’s purse gives {0} DUKT of it, and your deposit pays the rest.', nice(k.helps))}</p>
		<p class="quiet">{t('Half of what the world earns refills the deposit. You can pause at any time, and the unused deposit comes back at once. Somebody’s computer still has to find the board.')}</p>
		<label>{t('How many DUKT into the deposit')}<small>{t('In it now: {0}', nice(k.deposit))}</small><input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'join' && form.world && game}
	{const w = $derived(form.world)}
	<Form title={w.owner === me ? t('Start the search') : t('Help it grow')} go={t('Go on')} act={join(w)} onclose={() => (form = null)}>
		<p class="quiet">{t('Only who stakes at least {0} DUKT can hand in an answer. You can take it back at any time. A false answer burns {1}% of it, and this program checks each answer before you sign.', nice(game.minStake), game.burned)}</p>
		<label>{t('How many DUKT')}<input bind:value={amount} required inputmode="decimal" autocomplete="off" /></label>
	</Form>
{:else if form?.is === 'give' && form.world}
	{const w = $derived(form.world)}
	<Form title={t('Give it away')} go={t('Go on')} act={async () => act({ do: 'give_world', world: w.id, to }, t('Done'))()} onclose={() => (form = null)}>
		<p class="quiet">{t('It then belongs to them, and only they can give it back.')}</p>
		<label>{t('To')}<small>{t('An address that starts with dukat1 or cosmos1')}</small><input bind:value={to} required autocomplete="off" spellcheck="false" autocapitalize="none" /></label>
	</Form>
{:else if form?.is === 'bring' && game}
	<Form title={t('Bring a finished world')} go={t('Go on')} disabled={!saved} act={async () => act({ do: 'bring_world', file: saved?.text }, t('Your world is on the chain'))()} onclose={() => (form = null)}>
		<p class="quiet">{t('In the game, open a finished world and choose “{0}”. Then pick the saved file here.', t('Export world replay'))}</p>
		<label>{t('The saved world')}<input type="file" accept=".json,application/json" onchange={pick} /></label>
		{#if badFile}<p class="wrong" role="alert">{t('This is not a world the game saved.')}</p>{/if}
		{#if saved}
			{const s = $derived(saved)}
			<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
			<canvas width="256" height="256" style="width:200px" {@attach (c: HTMLCanvasElement) => paint(c, s.side, (i) => Number(s.end[i]))} role="img" aria-label={t('The board now')}></canvas>
			<p role="status">{saved.words}</p>
		{/if}
		<p class="quiet"><Rich text={t('**Its drawings and your address stay on the chain for good, and everyone can see them.** The NFT costs {0} DUKT, which is burned, and the network’s fee.', nice(game.mintFee))} /></p>
	</Form>
{/if}
