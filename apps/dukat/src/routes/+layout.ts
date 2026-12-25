import { begin } from '#lib/tongue.ts';

// One window, no server: every screen is made here, from what the Rust side answers.
export const ssr = false;
export const prerender = true;
// The language first, so that no room is drawn in another one.
export const load = begin;
