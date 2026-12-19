import { coverSvg } from '../../../../public/arcade-art.js';
import { inviteBoard, offlineCode } from '../../../../public/invite-code.js';
import { qrSvg } from '../../../../public/qr.js';
import { pipFace } from '../../../../public/scenes.js';
import type { PageLoad } from './$types';

export const prerender = true;
export const csr = false;

// Keep the boards identical to the first printed edition, including the zero for Pip.
const activities = [
  ['falling', 0x6bb2a68a, 'Falling Garden', 'Grow a garden with me.', 'Can you join four seeds of the same colour?'],
  ['beat', 0x1afbb7d5, 'Bonnie’s Beat', 'Tap along with Bonnie.', 'Follow the beat and tap each glowing paw.'],
  ['mail', 0xb3ed2a4d, 'Mars Mail', 'A letter for Earth!', 'Plan a route to get the mail safely home.'],
  ['comet', 0x7f77331b, 'Comet Curling', 'Five shots. One sky.', 'Aim for the centre. How close can we both get?'],
  ['seed', 0x03698698, 'One Seed of Life', 'Let’s plant a tiny world.', 'Where would you plant one seed to help life grow?'],
  ['pip', 0, 'Meet Pip the Bot', 'A question for Pip.', 'Try a prepared question or explore the game tips.']
] as const;

export const load = (() => ({
  cards: activities.map(([game, seed, name, greeting, hint]) => {
    const code = offlineCode(inviteBoard(game, seed));
    return {
      game, name, greeting, hint, code,
      picture: game === 'pip' ? pipFace('Pip', '#fff8e9') : coverSvg(game),
      qr: qrSvg(code, { level: 'Q', label: name + ' offline QR code' })
    };
  })
})) satisfies PageLoad;
