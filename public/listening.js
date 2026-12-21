// Official listening links for the maker's shelves (crossroads/artists.js, SHELVES). Grown-ups only: these links are
// written into Euterpe's page (patron-music.html, by scripts/community-demo.mjs) inside a <template>, and shown after
// the visitor confirms they are 18 or older. Never on malign.io, malign.me or malign.tech, never embedded or played here.
// Each link was checked on 21 Dec 2026 with YouTube's own oEmbed answer: the video is uploaded by the artist's own
// channel (or the artist's VEVO channel), and `channel` is that uploader's address. Add a link only after that check.

/** @typedef {{ title: string, url: string }} Song */
/** @typedef {{ channel: string, songs: readonly Song[] }} Listening */
/** @type {Readonly<Record<string, Listening>>} */
export const LISTENING = Object.freeze({
  'daft-punk': { channel: 'https://www.youtube.com/@DaftPunkVEVO', songs: [{ title: 'Get Lucky (official audio)', url: 'https://www.youtube.com/watch?v=5NV6Rdv1a3I' }] },
  bonobo: { channel: 'https://www.youtube.com/@bonobo', songs: [{ title: 'Kerala (official audio)', url: 'https://www.youtube.com/watch?v=S0Q4gqBUs7c' }] },
  fvlcrvm: { channel: 'https://www.youtube.com/@fvlcrvmvevo3031', songs: [{ title: 'Meaning', url: 'https://www.youtube.com/watch?v=ZCiooDSvs6U' }] },
  fallgrapp: { channel: 'https://www.youtube.com/@Fallgrapp', songs: [{ title: 'Vlasy (official video)', url: 'https://www.youtube.com/watch?v=dffvSBLyQMY' }] },
  'deti-rave': { channel: 'https://www.youtube.com/@detirave', songs: [{ title: 'Дворовые рейвы (official music video)', url: 'https://www.youtube.com/watch?v=BaPvzdxsvco' }] },
  meowlau: { channel: 'https://www.youtube.com/@MEOWLAUXVAL', songs: [{ title: 'DARK (official video)', url: 'https://www.youtube.com/watch?v=1S_IHAZ0gHU' }] },
  limperatrice: { channel: 'https://www.youtube.com/@limperatrice_', songs: [{ title: 'Sweet & Sublime, feat. Erick the Architect (official music video)', url: 'https://www.youtube.com/watch?v=hDYiiOBLh8M' }] },
  'jadu-heart': { channel: 'https://www.youtube.com/@JaduHeart', songs: [{ title: 'The Cure (official video)', url: 'https://www.youtube.com/watch?v=HjUoM_oaNwc' }] },
  luvver: { channel: 'https://www.youtube.com/@LUVVER', songs: [{ title: 'RISIN (official video)', url: 'https://www.youtube.com/watch?v=Ffi4Gszb5N4' }] },
  adonxs: { channel: 'https://www.youtube.com/@ageofadonxs', songs: [{ title: 'Cold Summer (official video)', url: 'https://www.youtube.com/watch?v=lolqYhXsyk8' }] },
  skinshape: { channel: 'https://www.youtube.com/@skinshapemusic', songs: [{ title: 'I Didn’t Know (official video)', url: 'https://www.youtube.com/watch?v=ulOgzjdBdzY' }] },
  'yellow-days': { channel: 'https://www.youtube.com/@yellowdaysvevo8118', songs: [{ title: 'Love Is Everywhere (official video)', url: 'https://www.youtube.com/watch?v=HVs-JXBQYp4' }] },
  babeheaven: { channel: 'https://www.youtube.com/@babeheaven6089', songs: [{ title: 'Heaven (official video)', url: 'https://www.youtube.com/watch?v=s2C4fNl0b08' }] },
  'horkyze-slize': { channel: 'https://www.youtube.com/@horkyzeslizeofficial2482', songs: [{ title: 'Nervy (oficiálny videoklip)', url: 'https://www.youtube.com/watch?v=Zdfc4XiwSng' }] },
  'billy-barman': { channel: 'https://www.youtube.com/@BillyBarmanOfficial', songs: [{ title: 'Bernard (official video)', url: 'https://www.youtube.com/watch?v=rfuTXKLc9po' }] },
  'korben-dallas': { channel: 'https://www.youtube.com/@KorbenBand', songs: [{ title: 'Raketa (official video)', url: 'https://www.youtube.com/watch?v=V8tSYrbe9_M' }] },
  para: { channel: 'https://www.youtube.com/@brutalnazostava', songs: [{ title: 'To okolo nás, feat. Jana Kirschner & Matej Starkov (official video)', url: 'https://www.youtube.com/watch?v=wCI6rEWQXIA' }] },
  polemic: { channel: 'https://www.youtube.com/@polemic.official', songs: [{ title: 'Futbalová (official video)', url: 'https://www.youtube.com/watch?v=sgPN6pPb8IU' }] },
  'helenine-oci': { channel: 'https://www.youtube.com/@helenineoci446', songs: [{ title: 'Langoš (official video)', url: 'https://www.youtube.com/watch?v=D5-nai9QPgY' }] },
  'berlin-manson': { channel: 'https://www.youtube.com/@berlinmanson6450', songs: [{ title: 'Kde budeme bývať? (video)', url: 'https://www.youtube.com/watch?v=ZD0q04aL088' }] },
  'poshlaya-molly': { channel: 'https://www.youtube.com/@poshlayamolly', songs: [{ title: 'ЛОЛ', url: 'https://www.youtube.com/watch?v=UDiOCgjYZhw' }] },
  everlast: { channel: 'https://www.youtube.com/@EverlastVEVO', songs: [{ title: 'What It’s Like (official music video)', url: 'https://www.youtube.com/watch?v=nsAUZXiPYCM' }] },
  'groovy-nobody': { channel: 'https://www.youtube.com/@thegroovynobody', songs: [{ title: 'Sunsick (official music video)', url: 'https://www.youtube.com/watch?v=xJGjCh-16b0' }] },
  'fvck-kvlt': { channel: 'https://www.youtube.com/@fvckkvlt', songs: [{ title: 'Tik Tok (official video)', url: 'https://www.youtube.com/watch?v=XdnAzI6Gen8' }] },
  'dusan-vlk': { channel: 'https://www.youtube.com/@dusan_vlk', songs: [{ title: 'PHONKWATRGÜN (prod. Under Cxnstructixn)', url: 'https://www.youtube.com/watch?v=-9ClltMahuQ' }] },
  'wolfies-just-fine': { channel: 'https://www.youtube.com/@jonlajoie', songs: [{ title: 'Everyone Is Dead Except Us (official music video)', url: 'https://www.youtube.com/watch?v=_lOrs5crSlo' }] },
});
