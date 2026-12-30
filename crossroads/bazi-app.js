// The application as a character of its own: its birth chart and its roadmap, by the same calendar as a player's. The
// symbols give a year its colour and its themes. They never decide a release: security, accessibility, privacy, reliability
// and what players need come first, and the real plan with its dates is crossroads/roadmap.js.
import { birthChart } from './bazi-chart.js';
import { ELEMENT_THEMES, yearPeriods } from './bazi-roadmap.js';

/** The application's birthday, Pip's own, never changes. An application has no birthplace, so the time and the zone are an
 * agreement: 00:00 Universal Time until the owner sets another (`provisional`). It has no sex, so no ten-year cycle is drawn. */
export const APP_BIRTH = Object.freeze({ date: '2027-01-01', localTime: '00:00', timeAccuracy: /** @type {const} */ ('exact'), timezone: 'UTC' });
export const APP_CHART = Object.freeze({ version: '1', provisional: true });
/** A milestone of the project the owner chose, not a day the calendar points to. */
export const APP_MILESTONE = '2030-03-03';

export const appChart = () => birthChart(APP_BIRTH, { timeBasis: 'civil' });

/** The owner's themes for the first twelve years, by the year of Li Chun. @type {Readonly<Record<number, { theme: string, work: readonly string[] }>>} */
const PRODUCT = Object.freeze({
  2027: { theme: 'Establish and nurture', work: ['Core application architecture', 'Pip’s welcome', 'User creation', 'Personal roadmap engine', 'Accessibility', 'Community foundations', 'Privacy-first profiles', 'Shared design system'] },
  2028: { theme: 'Experiment and explore', work: ['New games', 'Experimental mechanics', 'Modular game architecture', 'Creative tools', 'Better talks with Pip', 'Content made by the community', 'Technical innovation'] },
  2029: { theme: 'Refine and master', work: ['Performance', 'Security hardening', 'Interface consistency', 'Documentation', 'Game balancing', 'Accessibility improvements', 'Less needless complexity'] },
  2030: { theme: 'Protect and consolidate', work: ['Community governance', 'Trust and safety', 'Sustainable infrastructure', 'Long-term maintenance', 'Transparent rules', 'Community stewardship'] },
  2031: { theme: 'Community and accessibility', work: [] }, 2032: { theme: 'Knowledge and intelligent systems', work: [] }, 2033: { theme: 'Infrastructure and sustainability', work: [] },
  2034: { theme: 'Exploration and expansion', work: [] }, 2035: { theme: 'Cooperation and harmony', work: [] }, 2036: { theme: 'Architectural transformation', work: [] },
  2037: { theme: 'Strategic refinement', work: [] }, 2038: { theme: 'Renewed momentum', work: [] },
});

/** The application's years up to a day, from its birth in the last weeks of the Fire Horse. A year without a theme of the
 * owner's takes its element's. @param {number} until ms */
export function appRoadmap(until) {
  return yearPeriods(appChart().instant, until).map((one) => {
    const { domain, focus } = ELEMENT_THEMES[one.pillar.element];
    return { ...one, product: PRODUCT[Number(one.id.slice(5))] || { theme: domain, work: [`${focus}.`] } };
  });
}
