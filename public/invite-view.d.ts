// The generated panel is checked at its TypeScript source in ui/. Only this
// boundary connects it to the game. Keep player credentials in the host.
import type { Invitation, InviteBoard } from './invite-code.js';
import type { privateInvitations } from './api.js';

export interface InviteOptions {
  board?: InviteBoard;
  incoming?: Invitation | 'invalid';
  showPip?: boolean;
  createPrivate?: boolean;
  playerNumber?: string | null;
  unlocked: boolean;
  client: (signal: AbortSignal) => ReturnType<typeof privateInvitations> | null;
  signIn: (code: string | null, action: 'switch' | 'new' | 'login', board: InviteBoard) => void;
  play: (board: InviteBoard, pass: boolean) => void;
}

export function mountPanel(target: HTMLElement, options: InviteOptions): () => void;
