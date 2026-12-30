// Shapes of the data the server keeps and passes around. Declarations only: nothing here runs.
// The JavaScript files use them in JSDoc, for example @param {import('./types.js').Game} game.

// ---------- games ----------
// Replayable measurements of the board. Absent on older or anonymous games.
export type StoredWorldFacts = { schema: 1 } & import('../public/traits.js').Facts;

// One shared game, as the stores keep it. The API never returns the private fields (wallet, ageGroup, value, tag, deleteHash).
export interface Game {
  id: string;
  small: string; // the two drawings, as 0s and 1s
  big: string;
  guess: string; // 'lives' or 'dies'
  alive: boolean;
  right: boolean;
  generations: number;
  levels: string; // the mosaic
  ageGroup: string | null;
  wallet: string | null;
  deleteHash: string;
  createdAt: string; // ISO time
  tag: string | null; // the player's random tag
  value: string | null;
  crypto: boolean;
  isPublic: boolean;
  publicName: string | null;
  proof: string; // the fingerprint, see gameProof in dao.js
  parentId: string | null; // the world a continued world grew from
  level: number;
  size: number;
  team: string | null;
  userId: string | null; // the player number, 0_123456
  end: string | null; // the board the game ended on
  worldFacts?: StoredWorldFacts;
  profileVersion?: 1; // counted by the private profile, never supplied by a client
}

/** Exclusive position in newest-first order. A timestamp alone can match many games. */
export interface GameCursor { createdAt: string; id: string }
export interface GameQuery { before?: string; after?: GameCursor; limit?: number; kinds?: string[] }

// ---------- the ledger ----------
export interface LedgerEntry { id: string; proof: string }
export interface LedgerRecord extends LedgerEntry { day: string }
// Where a closed day's ledger root was written on a chain.
export interface Anchor { day: string; root: string; games: number; chainId: string; txHash: string; height: number | null; at: string }

// ---------- the DAO ----------
export interface Profile { address: string; handle: string; name: string | null; publicKey: string; joinedAt: string }
export interface MemberStanding { address: string; handle: string; joinedAt: string; playDays: number }
export interface Leaver { address: string; leftAt: string }

// ---------- registered players ----------
export type GamingTotals = {
  schema: 1; sharedGames: number; correctPredictions: number; continuations: number; generations: number;
  endings: Record<StoredWorldFacts['ending'], number>; badges: Record<string, number>; linkedGames: number;
};
/** One opt-in, unverified local summary. Never counted in public, chain or server-verified results. */
export type DeviceSummary = {
  games: number; wins: number; generations: number; badges: Record<string, number>;
};
/** A planet the player has named. */
export type SavedPlanet = { seed: string; name: string };
export interface Account {
  gamingTotals?: GamingTotals; // read-only to account operations, changed by game transactions
  deviceSummary?: DeviceSummary | null;
  planets?: SavedPlanet[]; // named by the player, private
  id: string; subHash: string; tag: string; userId: string | null;
  human: string; humanAt: string | null; mfa: string; createdAt: string; lastAt: string;
  team?: string | null; // fixed by the account's first shared game, so nobody plays for every team
  wallet?: string | null; // the wallet this account proved with a signature when it joined the DAO: one per account
}
export interface Session { hash: string; accountId: string; expiresAt: string }

// ---------- reports (the DSA's notice and action) ----------
// One report. `reporter` is a one-way code of the reporter's network address and the item, made with a key that is
// kept in memory and thrown away at midnight UTC: it tells two reporters apart on the same day and nothing more.
export interface Report {
  id: string; // the receipt number, R-ABCD2345
  kind: 'world' | 'name';
  target: string; // a game's ID, or a nickname exactly as it was shown
  reason: string;
  note: string | null; // the reporter's own words, at most 300 characters
  reporter: string;
  day: string; // YYYY-MM-DD, UTC
  createdAt: string;
  status: 'open' | 'kept' | 'removed';
  decidedAt: string | null;
}
// What happened to a reported item: hidden by reports until the owner looks, then kept or removed by his decision.
// A shared lantern world is flagged as sensitive instead of hidden, and stays to be seen.
export interface Moderation {
  kind: 'world' | 'name';
  target: string;
  state: 'hidden' | 'flagged' | 'kept' | 'removed';
  since: string;
  statement: string | null; // the owner's reasons, for a decision
}
export interface ReportQuery { status?: 'open' | 'kept' | 'removed'; limit?: number }

// A finished lantern game that a signed-in adult shared. The server worked out everything but the number.
export interface LanternWorld {
  id: string; // W-ABCD2345, made from the game itself
  tag: string; // whose it is, never shown
  name: string | null; // its maker's name for it
  adultName: boolean; // that name is 18+: others get a made-up one until they ask for sensitive content
  number: number; // the world it began with
  land: number; stars: number; won: number;
  picture: string; // its finished ground, 64 by 64, one digit a square
  createdAt: string;
  likes: number;
}

// ---------- totals ----------
export interface LeaderRow { tag: string; wins: number; games: number; publicName: string | null; userId: string | null }
export interface Side { games: number; lost: number }
export interface TeamTally { games: number; wins: number }
export interface World {
  games: number; wins: number;
  sides: Record<string, Side>; // 'lives' and 'dies'
  values: { value: string; players: number }[];
  teams: Record<string, TeamTally>;
}
export interface Count { value: string | null; games: number }
export interface Stats { games: number; ageGroup: Count[]; value: Count[] }

export type Invite = { game: string; seed: number; expiresAt: string };
export type InviteDoc = Invite & { digest: string; recipient: string | null };

// ---------- a store: SQLite or Firestore, with the same methods and answers ----------
export interface Store {
  kind: 'sqlite' | 'firestore';
  saveGame(g: Game, accountId?: string): Promise<void>;
  getGame(id: string): Promise<Game | null>;
  listGames(query?: GameQuery): Promise<Game[]>;
  /** One player's own games, newest first: for their copy of what is kept (GDPR Art. 15 and 20). */
  gamesOf(tag: string, limit?: number, after?: GameCursor): Promise<Game[]>;
  deleteGame(id: string): Promise<boolean>;
  /** keepNumber keeps a registered account's player number; keepArcade (legacy tag-only erasure) keeps its arcade scores. */
  erasePlayer(tag: string, options?: { keepNumber?: boolean, keepArcade?: boolean }): Promise<number>;
  /** Clear all optional links on the account's games while preserving gameplay and membership. */
  withdrawGameDetails(accountId: string, tag: string): Promise<number>;
  /** Replace the private device snapshot for this account, or clear it with null. */
  saveDeviceSummary(accountId: string, tag: string, summary: DeviceSummary | null): Promise<void>;
  /** Replace the private list of named planets for this account. */
  savePlanets(accountId: string, tag: string, planets: SavedPlanet[]): Promise<void>;
  /** False when this very game is already shared. */
  saveLantern(w: LanternWorld): Promise<boolean>;
  getLantern(id: string): Promise<LanternWorld | null>;
  listLanterns(order: 'new' | 'likes', limit: number): Promise<LanternWorld[]>;
  lanternsOf(tag: string): Promise<LanternWorld[]>; // newest first
  /** Names a player's own world, or takes its name away with null. The world then; null when it is not theirs. */
  nameLantern(id: string, tag: string, name: string | null, adultName: boolean): Promise<LanternWorld | null>;
  /** Takes a player's own world back, with every like it had. */
  deleteLantern(id: string, tag: string): Promise<boolean>;
  /** One like for each account. How many there are then; null when there is no such world. */
  likeLantern(id: string, tag: string, on: boolean): Promise<number | null>;
  lanternLikesOf(tag: string): Promise<string[]>;
  issueInvite(owner: Account, playerNumber: string, invite: Invite & { digest: string }): Promise<void>;
  revokeInvite(owner: Account, digest?: string): Promise<void>;
  acceptInvite(owner: Account, digest: string, now: () => Date): Promise<Invite | null>;
  outgoingInvite(owner: Account): Promise<Invite | null>;
  pruneInvites(before: string): Promise<void>;
  reserveUserId(at: string): Promise<string>;
  bindUserId(id: string, tag: string): Promise<boolean>;
  leaderboard(limit?: number): Promise<LeaderRow[]>;
  /** Opt-in personal bests, separate from Life. Tags stay inside the server. */
  saveArcadeScore(accountId: string, game: string, score: number): Promise<boolean>;
  arcadeLeaders(game: string, limit?: number): Promise<Array<{ tag: string; score: number }>>;
  arcadeScoresOf(accountId: string): Promise<Record<string, number>>;
  removeArcadeScore(accountId: string, game: string): Promise<void>;
  world(): Promise<World>;
  /** Only aggregate fields reach the office summary. Suppress small membership counts in the API. */
  officeCounts(): Promise<{ games: number; members: number }>;
  stats(): Promise<Stats>;
  ledgerDay(day: string): Promise<LedgerEntry[]>;
  ledgerEntry(id: string): Promise<LedgerRecord | null>;
  saveAnchor(a: Anchor): Promise<void>;
  getAnchor(day: string): Promise<Anchor | null>;
  listAnchors(limit?: number): Promise<Anchor[]>;
  saveProfile(p: Profile): Promise<void>;
  /** Current unambiguous signed membership, with up to seven distinct UTC play days. */
  memberStanding(accountId: string, at?: number): Promise<MemberStanding | null>;
  /** keepNumber keeps a registered account's player number; keepArcade (legacy tag-only erasure) keeps its arcade scores. */
  erasePlayer(tag: string, options?: { keepNumber?: boolean, keepArcade?: boolean }): Promise<number>;
  saveLinkedProfile(accountId: string, p: Profile): Promise<boolean>;
  /** Older databases may link a signed membership to more than one account. */
  hasOtherWalletOwner(accountId: string, address: string): Promise<boolean>;
  getProfile(address: string): Promise<Profile | null>;
  deleteProfile(address: string, options?: { at?: string; remember?: boolean }): Promise<boolean>;
  listProfiles(): Promise<Profile[]>;
  countProfiles(): Promise<number>;
  listLeavers(): Promise<Leaver[]>;
  clearLeaver(address: string): Promise<void>;
  saveAccount(a: Account, update?: 'login' | 'wallet'): Promise<void>;
  accountBySub(subHash: string): Promise<Account | null>;
  /** Writes an account's sign-in hash again, made with a newer secret; false when it no longer stands under `from`. */
  rekeyAccount(id: string, from: string, to: string): Promise<boolean>;
  getAccount(id: string): Promise<Account | null>;
  deleteAccount(id: string): Promise<boolean>;
  saveSession(s: Session): Promise<void>;
  getSession(hash: string): Promise<Session | null>;
  deleteSession(hash: string): Promise<void>;
  /** Ends every session of an account but the one whose hash is given (null: all of them). */
  deleteSessionsOf(accountId: string, keep: string | null): Promise<void>;
  /** Erases every session that ran out before that time; how many went. */
  pruneSessions(before: string): Promise<number>;
  /** A wallet left the DAO: no account and no shared game names it any more. */
  forgetWallet(address: string): Promise<void>;
  // reports and what was decided about them
  saveReport(r: Report): Promise<void>; // refuses a receipt number that is already taken
  getReport(id: string): Promise<Report | null>;
  itemReports(kind: string, target: string, status?: string): Promise<Report[]>; // one item's reports, oldest first ('open' by default)
  listReports(query?: ReportQuery): Promise<Report[]>; // newest first
  decideReports(kind: string, target: string, status: 'kept' | 'removed', at: string): Promise<number>; // closes the item's open reports
  pruneReports(before: string): Promise<number>; // erases reports decided before that time
  saveModeration(m: Moderation): Promise<void>;
  listModeration(): Promise<Moderation[]>;
  close(): Promise<void>;
}

// ---------- Firestore ----------
// A value as the REST client gives it back: what JSON can hold.
export type FirestoreValue = null | boolean | number | string | FirestoreValue[] | { [field: string]: FirestoreValue };
export type DocData = { [field: string]: FirestoreValue };
export interface FirestoreDoc<T = DocData> { id: string; data: T }
// ['field', '==', value], or { or: [...] }
export type Condition = ([string, string, FirestoreValue] & { or?: undefined }) | { or: Condition[] };
export interface FirestoreQuery {
  collection: string; where?: Condition[]; orderBy?: [string, string][]; limit?: number;
  /** One value per orderBy field. Supply the document ID for __name__. */
  startAfter?: FirestoreValue[];
}
export interface FirestoreWrite {
  path: string;
  set?: { [field: string]: FirestoreValue | undefined };
  merge?: boolean;
  increment?: Record<string, number>;
  exists?: boolean;
  delete?: boolean;
}
// A service-account key file, as Google gives it.
export interface ServiceAccount { client_email: string; private_key: string; private_key_id?: string; token_uri?: string; project_id?: string }

// The documents the Firestore store writes, collection by collection (see storage/firestore.js).
export type GameDoc = {
  // Retired fields, recognized only so withdrawal can clear old values.
  gender?: string | null; country?: string | null;
  id: string; small: string; big: string; guess: string; alive: boolean; right: boolean; generations: number; levels: string;
  age_group?: string | null; wallet?: string | null; delete_hash: string; created_at: string; day: string;
  player_tag?: string | null; value?: string | null; is_crypto: boolean; is_public: boolean; public_name?: string | null; proof: string;
  parent_id?: string | null; level?: number; size?: number; team?: string | null; user_id?: string | null; end_state?: string | null;
  world_facts?: StoredWorldFacts; profile_version?: 1;
};
export type PlayerDoc = { value?: string | null; public_name?: string | null; is_public?: boolean; last_at?: string; user_id?: string; games?: number; wins?: number };
export type PlayerIdDoc = { series: number; created_at: string; tag: string | null };
export type LedgerDoc = { day: string; proof: string };
export type AnchorDoc = { day: string; root: string; games: number; chain_id: string; tx_hash: string; height?: number | null; at: string };
export type ProfileDoc = { address: string; handle: string; name?: string | null; public_key: string; joined_at: string };
export type LeaverDoc = { address: string; left_at: string };
export type AccountDoc = {
  gaming_profile?: GamingTotals | null;
  device_summary?: DeviceSummary | null;
  planets?: SavedPlanet[] | null;
  id: string; sub_hash: string; tag: string; user_id?: string | null; human: string; human_at?: string | null; mfa: string; created_at: string; last_at: string;
  team?: string | null; wallet?: string | null;
};
export type AccountSubDoc = { account_id: string };
export type SessionDoc = { account_id: string; expires_at: string };
export type CounterDoc = Record<string, number>; // world/totals, world/values, world/stats, world/ids
export type ReportDoc = {
  id: string; kind: string; target: string; reason: string; note?: string | null; reporter: string; day: string; created_at: string;
  status: string; decided_at?: string | null;
};
export type ModerationDoc = { kind: string; target: string; state: string; since: string; statement?: string | null };

export type LanternDoc = { id: string; tag: string; name: string | null; adult_name: boolean; number: number; land: number; stars: number; won: number; picture: string; created_at: string; likes: number };

export interface Collections {
  lantern_worlds: LanternDoc; lantern_likes: { world_id: string; tag: string };
  arcade_scores: Record<string, number>;
  invites: InviteDoc;
  mosaics: GameDoc; players: PlayerDoc; player_ids: PlayerIdDoc; ledger: LedgerDoc; ledger_anchors: AnchorDoc; world: CounterDoc;
  dao_profiles: ProfileDoc; dao_leavers: LeaverDoc; accounts: AccountDoc; account_subs: AccountSubDoc; sessions: SessionDoc;
  reports: ReportDoc; moderation: ModerationDoc;
}
// The document type for a collection name, or for a path like 'mosaics/abc'.
export type DocOfCollection<C extends string> = C extends keyof Collections ? Collections[C] : DocData;
export type DocOfPath<P extends string> = P extends `${infer C}/${string}` ? DocOfCollection<C> : DocData;

// The Firestore client as the store uses it: each read comes back in the shape the store wrote to that collection.
export interface StoreClient {
  get<P extends string>(path: P, options?: { tx?: string }): Promise<FirestoreDoc<DocOfPath<P>> | null>;
  countProfiles(): Promise<number>;
  query<C extends string>(query: FirestoreQuery & { collection: C; tx?: string }): Promise<FirestoreDoc<DocOfCollection<C>>[]>;
  commit(writes: FirestoreWrite[], options?: { tx?: string }): Promise<void>;
  begin(): Promise<string>;
  rollback(tx: string): Promise<void>;
}
