import { t } from '../../../public/i18n.js';
import { INVITE_GAMES } from '../../../public/invite-code.js';
import { sceneGames } from '../../../public/scene-games.js';
import type { InviteBoard, Invitation } from '../../../public/invite-code.js';
import type { InviteOptions } from '../../../public/invite-view.js';

export type { InviteBoard as Board, Invitation, InviteOptions };
export type Ticket = { mode: 'public' | 'offline' } | { mode: 'private'; code: string; expiresAt: string };
export type Mode = Ticket['mode'];
export type PrivateTicket = Extract<Ticket, { mode: 'private' }>;
export type PrivateStep =
  | { kind: 'private'; code: string | null }
  | { kind: 'cancel'; previous?: PrivateTicket };

export type Screen =
  | { kind: 'choose' | 'receive' | 'pip' | 'tips' }
  | { kind: 'ticket'; ticket: Ticket }
  | { kind: 'ready'; back: Screen }
  | PrivateStep;

// The original numbering belongs to the portable code format. Display the five
// board games first without changing the number anyone has already printed.
export const choices = ['games', 'pip', ...INVITE_GAMES.slice(8, 13), ...INVITE_GAMES.slice(1, 8), 'life'];
export const modes = ['public', 'private', 'offline'] as const;

export function title(id: string) {
  switch (id) {
    case 'falling': return t('Falling Garden');
    case 'beat': return t('Bonnie’s Beat');
    case 'mail': return t('Mars Mail');
    case 'comet': return t('Comet Curling');
    case 'seed': return t('One Seed of Life');
    case 'life': return t('The Game of Life');
    case 'games': return t('Pip’s games');
    case 'pip': return 'Pip the Bot';
    default: return sceneGames().find(item => item.id === id)?.title ?? '';
  }
}

export function choice(id: string) {
  const n = INVITE_GAMES.indexOf(id);
  return (n >= 1 && n <= 12 ? n + ' · ' : '') + title(id);
}

export function modeTitle(mode: Mode) {
  switch (mode) {
    case 'public': return t('Public online');
    case 'private': return t('Private online');
    case 'offline': return t('Private offline');
  }
}

export function modeNote(mode: Mode) {
  switch (mode) {
    case 'public': return t('Anyone with the link can play. No profile or score is included.');
    case 'private': return t('One signed-in friend. One use. Expires in 24 hours.');
    case 'offline': return t('Play nearby without an account. Anyone with the code can play this board.');
  }
}

export function heading(screen: Screen) {
  switch (screen.kind) {
    case 'choose': return t('Invite a friend');
    case 'receive': return t('Join a game');
    case 'pip': return 'Pip the Bot';
    case 'tips': return t('Pip’s game tips');
    case 'ready': return t('Ready to play?');
    case 'cancel': return t('Cancel invite');
    case 'private': return modeTitle('private');
    case 'ticket': return modeTitle(screen.ticket.mode);
  }
}

export function back(screen: Screen): Screen {
  switch (screen.kind) {
    case 'ready': return screen.back;
    case 'private': return { kind: screen.code ? 'receive' : 'choose' };
    case 'cancel': return screen.previous
      ? { kind: 'ticket', ticket: screen.previous } : { kind: 'private', code: null };
    default: return { kind: 'choose' };
  }
}

export function incoming(value: Invitation): Screen {
  return value.kind === 'private'
    ? { kind: 'private', code: value.code }
    : { kind: 'ready', back: { kind: 'receive' } };
}

export function firstScreen(options: InviteOptions): Screen {
  if (options.showPip) return { kind: 'pip' };
  if (options.incoming === 'invalid') return { kind: 'receive' };
  if (options.incoming) return incoming(options.incoming);
  return options.createPrivate ? { kind: 'private', code: null } : { kind: 'choose' };
}
