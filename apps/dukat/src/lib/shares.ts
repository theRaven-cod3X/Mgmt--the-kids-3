// Who gets which part of a sum, as the chain shares it (tools/dukat-chain/mining/keeper.go, cmd/dukat-wallet/donate.go).
import { t } from './tongue.ts';
import type { Part } from './ui/Parts.svelte';

const ninths = (n: number) => `${n}/9`;
/** The fee for growing a world. */
export const growing = (): Part[] => [
	{ name: t('Mining'), size: 6, says: ninths(6), ink: 'var(--pow)' },
	{ name: t('Validators'), size: 2, says: ninths(2), ink: 'var(--pos)' },
	{ name: t('Daily jobs'), size: 1, says: ninths(1), ink: 'var(--pog)' }
];
export const gift = (): Part[] => [
	{ name: t('The treasury'), size: 80, says: '80%', ink: 'var(--sun)' },
	{ name: t('The Founder'), size: 20, says: '20%', ink: 'var(--zk)' }
];
/** The jobs for Pip and Beep, by the names the chain has for them. */
export const jobNames = (): Record<string, string> => ({ answer: t('Answer questions as Pip'), characters: t('Play the characters of the world game'), beep: t('Choose Beep’s plans for tomorrow'), maps: t('Map the first planet for hidden walks'), weather: t('Make the weather over the first planet'), worlds: t('Play the world game for members without a node'), gate: t('Let the other computers in'), proofs: t('Prove hidden walks for players who choose this computer'), teach: t('Teach Pip’s model in the background'), train: t('Teach Pip’s model when the Assembly posts a task') });
