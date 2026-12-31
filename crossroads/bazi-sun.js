// Where the Sun stands, for the 24 solar terms that divide the BaZi year and its months. Plain arithmetic on the
// device: no library, no request, nothing kept. Moments are milliseconds since 1970 in Universal Time, as Date uses.
//
// The Sun's longitude is the Earth's, seen from the other side. SERIES holds the largest terms of the planetary
// theory VSOP87D (Bretagnon and Francou, 1988, Bureau des Longitudes), then nutation and aberration are added as in
// Jean Meeus, Astronomical Algorithms, chapters 22, 25 and 28. test/bazi.test.js compares the result with another
// ephemeris. Within 20 seconds of the Jet Propulsion Laboratory’s DE421 from 1900 to 2050, as far as the Earth's slowing turn can be known.

/** Each term is [amplitude, phase, frequency], in radians and radians for a thousand years. */
const SERIES = [
  [
    [1.7534704567, 0, 0], [0.0334165646, 4.66926, 6283.0758], [0.0003489428, 4.6261, 12566.1517],
    [0.0000349706, 2.74412, 5753.3849], [0.0000341757, 2.82887, 3.5231], [0.000031359, 3.62767, 77713.7715],
    [0.0000267622, 4.41808, 7860.4194], [0.0000234269, 6.13516, 3930.2097], [0.0000132429, 0.74246, 11506.7698],
    [0.0000127317, 2.0371, 529.691], [0.0000119917, 1.10963, 1577.3435], [0.0000099025, 5.23268, 5884.9268],
    [0.0000090186, 2.04505, 26.2983], [0.0000085722, 3.50849, 398.149], [0.0000077979, 1.17883, 5223.6939],
    [0.0000075314, 2.53339, 5507.5532], [0.0000050526, 4.58293, 18849.2275], [0.0000049238, 4.20507, 775.5226],
    [0.0000035666, 2.91954, 0.0673], [0.0000031709, 5.84902, 11790.6291], [0.0000028413, 1.89869, 796.298],
    [0.0000027104, 0.31489, 10977.0788], [0.0000024281, 0.34481, 5486.7778], [0.0000020616, 4.80647, 2544.3144],
    [0.0000020539, 1.86948, 5573.1428], [0.0000020226, 2.45768, 6069.7768], [0.0000015552, 0.83306, 213.2991],
    [0.0000013221, 3.41118, 2942.4634], [0.0000012618, 1.08303, 20.7754], [0.0000011513, 0.64545, 0.9803],
    [0.0000010285, 0.636, 4694.003], [0.000001019, 0.97569, 15720.8388], [0.0000010172, 4.2668, 7.1135],
    [9.921e-7, 6.20993, 2146.1654], [9.761e-7, 0.68101, 155.4204], [8.58e-7, 5.98323, 161000.6857],
    [8.513e-7, 1.29871, 6275.9623], [8.471e-7, 3.6708, 71430.6956], [7.964e-7, 1.80791, 17260.1547],
    [7.876e-7, 3.03698, 12036.4607], [7.465e-7, 1.75509, 5088.6288], [7.387e-7, 3.50319, 3154.6871],
    [7.355e-7, 4.67927, 801.8209], [6.963e-7, 0.83298, 9437.7629], [6.245e-7, 3.97764, 8827.3903],
    [6.115e-7, 1.8184, 7084.8968], [5.696e-7, 2.7843, 6286.599], [5.612e-7, 4.38695, 14143.4952],
    [5.558e-7, 3.47006, 6279.5527], [5.199e-7, 0.18915, 12139.5535], [5.161e-7, 1.33283, 1748.0164],
    [5.115e-7, 0.28307, 5856.4777], [4.9e-7, 0.48735, 1194.447], [4.104e-7, 5.36817, 8429.2413],
    [4.094e-7, 2.39851, 19651.0485], [3.92e-7, 6.16833, 10447.3878], [3.677e-7, 6.04134, 10213.2855],
    [3.66e-7, 2.56955, 1059.3819], [3.595e-7, 1.70876, 2352.8662], [3.557e-7, 1.77597, 6812.7668],
    [3.329e-7, 0.59309, 17789.8456], [3.041e-7, 0.44294, 83996.8473], [3.005e-7, 2.73975, 1349.8674],
    [2.535e-7, 3.16471, 4690.4798], [2.474e-7, 0.21485, 3.5904], [2.366e-7, 0.48474, 8031.0923],
    [2.357e-7, 2.06528, 3340.6124], [2.282e-7, 5.22198, 4705.7323], [2.189e-7, 5.55594, 553.5694],
    [2.142e-7, 1.42564, 16730.4637], [2.109e-7, 4.14825, 951.7184], [2.03e-7, 0.37134, 283.8593],
    [1.992e-7, 5.22208, 12168.0027], [1.986e-7, 5.7747, 6309.3742], [1.912e-7, 3.8222, 23581.2582],
    [1.889e-7, 5.38627, 149854.4001], [1.79e-7, 2.21491, 13367.9726], [1.748e-7, 4.56053, 135.0651],
    [1.622e-7, 5.98838, 11769.8537], [1.508e-7, 4.19567, 6256.7775], [1.442e-7, 4.19315, 242.7286],
    [1.435e-7, 3.72355, 38.0277], [1.397e-7, 4.40138, 6681.2249], [1.362e-7, 1.88934, 7632.9433],
    [1.25e-7, 1.13052, 5.5229], [1.205e-7, 2.6223, 955.5997], [1.2e-7, 1.00351, 632.7837],
    [1.129e-7, 0.17739, 4164.312], [1.083e-7, 0.32735, 103.0928], [1.052e-7, 0.93872, 11926.2544],
    [1.05e-7, 5.3591, 1592.596], [1.033e-7, 6.19983, 6438.4962], [1.001e-7, 6.02915, 5746.2713],
  ],
  [ // times T
    [6283.3196674749, 0, 0], [0.0020605886, 2.67823, 6283.0758], [0.0000430343, 2.63513, 12566.1517],
    [0.0000042526, 1.59047, 3.5231], [0.0000011926, 5.79557, 26.2983], [0.0000010898, 2.96618, 1577.3435],
    [9.348e-7, 2.59213, 18849.2275],
  ],
  [ // times T^2
    [0.0005291887, 0, 0], [0.0000871984, 1.0721, 6283.076],
  ],
];

const DAY = 86_400_000, RAD = Math.PI / 180, ARCSEC = RAD / 3600;
/** The tropical year in days. */
export const YEAR_DAYS = 365.2422;

// Dynamical time minus Universal Time in seconds, every ten years from 1900 (measured, rounded). After 2020 the last
// value stays: nobody can calculate the Earth's turn in advance, and it moved by less than a second in ten years.
const DELTA_T = [-2.8, 10.4, 21.2, 24, 24.3, 29.1, 33.1, 40.2, 50.5, 56.9, 63.8, 66.1, 69.4];
/** @param {number} ms */
function deltaT(ms) {
  const at = Math.min(Math.max((ms / DAY / 365.2425 + 70) / 10, 0), DELTA_T.length - 1), i = Math.min(Math.floor(at), DELTA_T.length - 2);
  return DELTA_T[i] + (DELTA_T[i + 1] - DELTA_T[i]) * (at - i);
}
/** Thousands of Julian years since noon on 1 January 2000, in dynamical time. @param {number} ms */
const millennia = (ms) => ((ms + deltaT(ms) * 1000) / DAY + 2440587.5 - 2451545) / 365_250;
/** @param {number} degrees @param {number} [full] */
const wrap = (degrees, full = 360) => ((degrees % full) + full) % full;

/** Nutation in longitude and the obliquity of the ecliptic, in radians. @param {number} t Julian centuries */
function tilt(t) {
  const node = (125.04452 - 1934.136261 * t) * RAD, sun = (280.4665 + 36000.7698 * t) * RAD, moon = (218.3165 + 481267.8813 * t) * RAD;
  const nutation = -17.2 * Math.sin(node) - 1.32 * Math.sin(2 * sun) - 0.23 * Math.sin(2 * moon) + 0.21 * Math.sin(2 * node);
  const wobble = 9.2 * Math.cos(node) + 0.57 * Math.cos(2 * sun) + 0.1 * Math.cos(2 * moon) - 0.09 * Math.cos(2 * node);
  return { nutation: nutation * ARCSEC, obliquity: (84381.448 - 46.815 * t + wobble) * ARCSEC };
}

/** The Sun's apparent longitude in degrees, 0 up to 360. The March equinox is 0. @param {number} ms */
export function sunLongitude(ms) {
  const t = millennia(ms), century = t * 10;
  const earth = SERIES.reduce((sum, terms, power) => sum + terms.reduce((all, [size, phase, speed]) => all + size * Math.cos(phase + speed * t), 0) * t ** power, 0);
  // Aberration depends on the distance to the Sun, which three terms give well enough.
  const distance = 1.00014 + 0.01671 * Math.cos(3.0984635 + 6283.07585 * t) + 0.00014 * Math.cos(3.05525 + 12566.1517 * t);
  return wrap((earth + Math.PI + tilt(century).nutation - (0.09033 + 20.4898 / distance) * ARCSEC) / RAD);
}

/** The equation of time in minutes: how far a sundial is ahead of a steady clock. @param {number} ms */
export function equationOfTime(ms) {
  const t = millennia(ms), { nutation, obliquity } = tilt(t * 10), sun = sunLongitude(ms) * RAD;
  const mean = 280.4664567 + 360007.6982779 * t + 0.03032028 * t * t;
  const ascension = Math.atan2(Math.cos(obliquity) * Math.sin(sun), Math.cos(sun)) / RAD;
  const degrees = wrap(mean - 0.0057183 - ascension + nutation / RAD * Math.cos(obliquity) + 180) - 180;
  return degrees * 4;
}

/** The 24 solar terms from Li Chun, 15 degrees apart. The even places (0, 2, 4…) begin the twelve BaZi months. */
export const TERMS = Object.freeze(['立春 Li Chun', '雨水 Yu Shui', '惊蛰 Jing Zhe', '春分 Chun Fen', '清明 Qing Ming', '谷雨 Gu Yu', '立夏 Li Xia', '小满 Xiao Man',
  '芒种 Mang Zhong', '夏至 Xia Zhi', '小暑 Xiao Shu', '大暑 Da Shu', '立秋 Li Qiu', '处暑 Chu Shu', '白露 Bai Lu', '秋分 Qiu Fen', '寒露 Han Lu', '霜降 Shuang Jiang',
  '立冬 Li Dong', '小雪 Xiao Xue', '大雪 Da Xue', '冬至 Dong Zhi', '小寒 Xiao Han', '大寒 Da Han']);

/** The first millisecond at which the Sun has reached a longitude, near a guess. A period that starts there is the new one
 * for `solarMonth` too. @param {number} degrees @param {number} guess ms */
function reach(degrees, guess) {
  const left = (/** @type {number} */ ms) => wrap(degrees - sunLongitude(ms) + 180) - 180;
  let at = guess;
  for (let i = 0; i < 12; i++) {
    const off = left(at);
    at += off / 360 * YEAR_DAYS * DAY;
    if (Math.abs(off) < 1e-9) break;
  }
  at = Math.round(at);
  while (left(at) > 0) at++;
  while (left(at - 1) <= 0) at--;
  return at;
}

/** When solar term `term` of the solar year that begins at Li Chun of `year` begins. Terms past 23 or below 0 run on
 * into the years beside it: term 24 is the next Li Chun. @param {number} year @param {number} term @returns {number} ms */
export function termStart(year, term) {
  const whole = year + Math.floor(term / 24), place = wrap(term, 24);
  return reach(wrap(315 + place * 15), Date.UTC(whole, 1, 4) + place * YEAR_DAYS / 24 * DAY);
}

/** The solar year and month of a moment: month 0 begins at Li Chun, month 11 ends at the next one. @param {number} ms */
export function solarMonth(ms) {
  const month = Math.floor(wrap(sunLongitude(ms) - 315) / 30), year = new Date(ms).getUTCFullYear();
  // January and early February still belong to the solar year before: its months 10 and 11.
  return { year: month >= 10 && new Date(ms).getUTCMonth() < 2 ? year - 1 : year, month };
}
