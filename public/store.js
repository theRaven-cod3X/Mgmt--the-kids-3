// Player profiles live on this device only. Nothing in here is sent anywhere by this file.
// Several people can share one device: nobody is signed in when the page opens.
const KEY = 'gol.profiles';
const LANG_KEY = 'gol.lang';
const SEEN_KEY = 'gol.credits';
const THEME_KEY = 'gol.theme';
const SOUND_KEY = 'gol.sound';
const MUSIC_KEY = 'gol.musicVolume';
const MUSIC_DEFAULT = 50; // percent
const COLORS = ['#1F5FA8', '#B5462F', '#3E9B5F', '#E39B1C', '#7A4FA3', '#12305C'];

function read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
let profiles = read(KEY, []);
// Older players get a leaderboard tag the first time the page loads with this version.
if (profiles.some((p) => !p.tag || p.ageGroup === undefined)) {
  profiles.forEach((p) => { p.tag = p.tag || randomId(); if (p.ageGroup === undefined) p.ageGroup = (p.answers && p.answers.ageGroup) || null; });
  write(KEY, profiles);
}
let current = null; // kept in memory only, so every visit starts signed out


export const store = {
  list: () => profiles,
  current: () => current,
  signIn(id) { current = profiles.find((p) => p.id === id) || null; return current; },
  signOut() { current = null; },
  create(name, gate, kind = 'human', ageGroup = null) {
    const profile = {
      id: randomId(), // random, not derived from the device: this is not a fingerprint
      tag: randomId(), // random too; sent with shared games so the leaderboard can count wins
      name: name.trim().slice(0, 20) || null,
      color: COLORS[profiles.length % COLORS.length],
      kind, // 'human', 'cat', 'dog', 'snake' or 'mouse': family animals play too
      gate, // 'ok' or 'young'
      wallet: null, walletSkipped: false,
      share: false, // add finished mosaics to the public gallery: off until the player ticks the box
      ageGroup, // a coarse band such as '25-44'; the birth year is never kept
      value: null, valueAsked: false, shareValue: false, // what matters most, and whether to share it
      games: [],
    };
    profiles.push(profile); write(KEY, profiles);
    current = profile;
    return profile;
  },
  save() { write(KEY, profiles); },
  remove(id) { profiles = profiles.filter((p) => p.id !== id); if (current && current.id === id) current = null; write(KEY, profiles); },
  wantsSound: () => read(SOUND_KEY, false),
  setSound(on) { write(SOUND_KEY, on); },
  musicVolume() { const v = Number(read(MUSIC_KEY, MUSIC_DEFAULT)); return Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : MUSIC_DEFAULT; },
  setMusicVolume(percent) { write(MUSIC_KEY, Math.min(100, Math.max(0, Math.round(Number(percent)) || 0))); },
  theme: () => read(THEME_KEY, null),
  setTheme(name) { write(THEME_KEY, name); },
  creditsSeen: () => read(SEEN_KEY, false),
  markCreditsSeen() { write(SEEN_KEY, true); },
  language: () => read(LANG_KEY, null),
  setLanguage(code) { write(LANG_KEY, code); },
};
