// The English guide on the adult invitation page is a closed loop of prepared
// questions. It works offline and never reads an invitation, account or game.
export const PIP_GAME_TIPS = Object.freeze([
  {
    id: 'arcade-falling', question: 'How do I grow flowers in Falling Garden?',
    answer: 'Flip the pair to choose which seed lands first. Pick a lane where four or more matching seeds can touch along their sides. When they bloom, the seeds above can tumble into another match!',
    next: 'arcade-beat',
  },
  {
    id: 'arcade-beat', question: 'Can I play Bonnie’s Beat without sound?',
    answer: 'Yes! Tap the glowing paw. The beat moves back and forth between the two pairs of paws. In Relaxed mode each paw waits for your tap.',
    next: 'arcade-mail',
  },
  {
    id: 'arcade-mail', question: 'Where do I start in Mars Mail?',
    answer: 'Follow the glowing path from Mars. Turn the next tile until its opening meets the path. Keep going until my mail reaches Earth. You can leave the spare tiles alone.',
    next: 'arcade-comet',
  },
  {
    id: 'arcade-comet', question: 'Why does my throw bend in Comet Curling?',
    answer: 'Gravity pulls your comet sideways. Aim a little against the pull and adjust the power for distance. Try to land three of your five throws inside the target.',
    next: 'arcade-seed',
  },
  {
    id: 'arcade-seed', question: 'Where should I plant in One Seed of Life?',
    answer: 'Try an empty square beside two live cells. A seed with two or three neighbours survives the next step. Count across the edges too! Left meets right and top meets bottom.',
    next: 'invite-public',
  },
  {
    id: 'invite-public', question: 'Who can use a public invitation?',
    answer: 'Anyone with the link can play the same challenge again and again. The link carries only the activity and a number that sets the starting board.',
    next: 'invite-private',
  },
  {
    id: 'invite-private', question: 'Can I invite just one adult online?',
    answer: 'Choose their player number. The private link contains only a code. Only that signed-in player can use it, once within 24 hours. You can cancel or replace it before they use it.',
    next: 'invite-offline',
  },
  {
    id: 'invite-offline', question: 'How can we play the same board offline?',
    answer: 'Pass your device in guest mode to keep your profile locked. On another device with the game installed, enter the short board code. Anyone who knows that code can play the board.',
    next: 'invite-privacy',
  },
  {
    id: 'invite-privacy', question: 'Does an invitation publish my score?',
    answer: 'No. Your friend gets the challenge without your score or profile. Sharing a score is a separate choice. Keep your PIN, passwords and contact details private.',
    next: 'arcade-falling',
  },
].map(item => Object.freeze(item)));

/** @param {unknown} id */
export const pipGameTip = id => PIP_GAME_TIPS.find(tip => tip.id === id);
