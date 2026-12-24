// What time of the year it is, in the app's looks. Everybody gets every look, and it can be switched off.
import { t } from './tongue.ts';

export type Season = { id: 'winter' | 'spring' | 'summer' | 'autumn' | 'christmas' | 'birthday'; name: string };

const NAMES: Record<Season['id'], string> = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn', christmas: 'Christmas', birthday: 'Pip’s birthday' };

export function seasonOf(day: Date): Season {
	const [m, d] = [day.getMonth() + 1, day.getDate()];
	const id: Season['id'] = m === 1 && d === 1 ? 'birthday' : m === 12 && d >= 24 && d <= 26 ? 'christmas' : m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn';
	return { id, name: t(NAMES[id]) };
}
