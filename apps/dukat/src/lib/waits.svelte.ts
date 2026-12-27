// What waits for this wallet's word. The list of places counts it, and the start page names it.
import { app } from './app.svelte.ts';
import { onPaper } from './senate.ts';

class Waiting {
	votes = $derived(app.look?.votes ? app.look.proposals.filter((p) => (p.secret ? (p.state === 'voting' && !p.handed) || (p.state === 'opening' && p.handed && !p.mine && !p.shown) : p.state === 'voting' && !p.mine)).length : 0);
	answers = $derived(app.look?.juries?.cases.filter((x) => x.state === 'open' && x.juror && !x.mine && !x.handed).length ?? 0);
	/** Answers of a juror that are sealed and can be opened. */
	opens = $derived(app.look?.juries?.cases.filter((x) => x.state === 'opening' && x.handed).length ?? 0);
	ballots = $derived(app.look?.senate?.elections.filter((e) => (e.state === 'voting' && e.may && !e.handed && e.seats.some((s) => onPaper(e, s).length)) || (e.state === 'opening' && e.handed && !e.shown)).length ?? 0);
	honours = $derived(app.look?.civic?.earned.length ?? 0);
	at = $derived({ '/assembly': this.votes, '/juries': this.answers + this.opens, '/senate': this.ballots, '/common': this.honours });
}
export const waits = new Waiting();
