// The list of places: every page of the app has one spot in it, and Ctrl with a digit reaches them all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { onward, placeOf, places, yours } from '../src/lib/rooms.ts';

const ROUTES = new URL('../src/routes/', import.meta.url);
const pages = readdirSync(ROUTES, { recursive: true }).filter((f) => f.endsWith('+page.svelte')).map((f) => '/' + f.replace(/\/?\+page\.svelte$/, ''));
const listed = (all) => all.flatMap((p) => (p.pages.length ? p.pages : [p])).map((p) => p.at);

test('each page stands in the list once, beside the introduction', () => {
	const all = [...listed(places()), ...yours().map((p) => p.at)];
	assert.equal(new Set(all).size, all.length);
	assert.deepEqual([...all, '/begin'].sort(), pages.sort());
});

test('a closed place counts what waits inside, and a device without a node has no validator page', () => {
	const all = places({ '/assembly': 2, '/juries': 1 });
	assert.equal(placeOf(all, '/senate').n, 3);
	assert.equal(placeOf(all, '/senate').pages.find((p) => p.at === '/juries').n, 1);
	assert.equal(placeOf(all, '/wallet').n, 0);
	const phone = places({}, false);
	assert.ok(!listed(phone).some((at) => at.startsWith('/node') || at === '/work/mining' || at.startsWith('/settings/')));
	assert.deepEqual(phone.slice(-3).map((p) => p.at), ['/work', '/network', '/settings']);
});

test('Ctrl and a digit open a place, and then its next page, once round', () => {
	const place = placeOf(places(), '/stake');
	let at = onward(place, '/');
	const seen = [at];
	while ((at = onward(place, at)) !== seen[0]) seen.push(at);
	assert.deepEqual(seen, place.pages.map((p) => p.at));
	assert.equal(onward(places()[0], '/'), '/');
});

test('every link inside the app leads to a page that is there', () => {
	const src = new URL('../src/', import.meta.url);
	for (const file of readdirSync(src, { recursive: true }).filter((f) => /\.(svelte|ts)$/.test(f) && !f.includes('tongues/')))
		for (const [, to] of readFileSync(new URL(file, src), 'utf8').matchAll(/(?:href="|goto\('|leave\('|\bat: ')(\/[a-z/]*)/g)) assert.ok(existsSync(new URL('.' + to.replace(/\/?$/, '/') + '+page.svelte', ROUTES)), file + ' ' + to);
});
