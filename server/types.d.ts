// Shapes of the data the server keeps and passes around. Declarations only: nothing here runs.
// The JavaScript files use them in JSDoc, for example @param {import('./types.js').Game} game.

// ---------- games ----------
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
}

export interface GameQuery { before?: string; limit?: number; kinds?: string[] }

// ---------- the ledger ----------
export interface LedgerEntry { id: string; proof: string }
export interface LedgerRecord extends LedgerEntry { day: string }
// Where a closed day's ledger root was written on a chain.
export interface Anchor { day: string; root: string; games: number; chainId: string; txHash: string; height: number | null; at: string }

// ---------- the DAO ----------
export interface Profile { address: string; handle: string; name: string | null; publicKey: string; joinedAt: string }
export interface Leaver { address: string; leftAt: string }

// ---------- registered players ----------
export interface Account {
  id: string; subHash: string; tag: string; userId: string | null;
  human: string; humanAt: string | null; mfa: string; createdAt: string; lastAt: string;
  team?: string | null; // fixed by the account's first shared game, so nobody plays for every team
  wallet?: string | null; // the wallet this account proved with a signature when it joined the DAO: one per account
}
export interface Session { hash: string; accountId: string; expiresAt: string }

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

// ---------- a store: SQLite or Firestore, with the same methods and answers ----------
export interface Store {
  kind: 'sqlite' | 'firestore';
  saveGame(g: Game): Promise<void>;
  getGame(id: string): Promise<Game | null>;
  listGames(query?: GameQuery): Promise<Game[]>;
  deleteGame(id: string): Promise<boolean>;
  erasePlayer(tag: string): Promise<number>;
  reserveUserId(at: string): Promise<string>;
  bindUserId(id: string, tag: string): Promise<boolean>;
  leaderboard(limit?: number): Promise<LeaderRow[]>;
  world(): Promise<World>;
  stats(): Promise<Stats>;
  ledgerDay(day: string): Promise<LedgerEntry[]>;
  ledgerEntry(id: string): Promise<LedgerRecord | null>;
  saveAnchor(a: Anchor): Promise<void>;
  getAnchor(day: string): Promise<Anchor | null>;
  listAnchors(limit?: number): Promise<Anchor[]>;
  saveProfile(p: Profile): Promise<void>;
  getProfile(address: string): Promise<Profile | null>;
  deleteProfile(address: string, options?: { at?: string; remember?: boolean }): Promise<boolean>;
  listProfiles(): Promise<Profile[]>;
  listLeavers(): Promise<Leaver[]>;
  clearLeaver(address: string): Promise<void>;
  saveAccount(a: Account): Promise<void>;
  accountBySub(subHash: string): Promise<Account | null>;
  getAccount(id: string): Promise<Account | null>;
  deleteAccount(id: string): Promise<boolean>;
  saveSession(s: Session): Promise<void>;
  getSession(hash: string): Promise<Session | null>;
  deleteSession(hash: string): Promise<void>;
  close(): Promise<void>;
}

// ---------- Firestore ----------
// A value as the REST client gives it back: what JSON can hold.
export type FirestoreValue = null | boolean | number | string | FirestoreValue[] | { [field: string]: FirestoreValue };
export type DocData = { [field: string]: FirestoreValue };
export interface FirestoreDoc<T = DocData> { id: string; data: T }
// ['field', '==', value], or { or: [...] }
export type Condition = ([string, string, FirestoreValue] & { or?: undefined }) | { or: Condition[] };
export interface FirestoreQuery { collection: string; where?: Condition[]; orderBy?: [string, string][]; limit?: number }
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
  id: string; small: string; big: string; guess: string; alive: boolean; right: boolean; generations: number; levels: string;
  age_group?: string | null; wallet?: string | null; delete_hash: string; created_at: string; day: string;
  player_tag?: string | null; value?: string | null; is_crypto: boolean; is_public: boolean; public_name?: string | null; proof: string;
  parent_id?: string | null; level?: number; size?: number; team?: string | null; user_id?: string | null; end_state?: string | null;
};
export type PlayerDoc = { value?: string | null; public_name?: string | null; last_at?: string; user_id?: string; games?: number; wins?: number };
export type PlayerIdDoc = { series: number; created_at: string; tag: string | null };
export type LedgerDoc = { day: string; proof: string };
export type AnchorDoc = { day: string; root: string; games: number; chain_id: string; tx_hash: string; height?: number | null; at: string };
export type ProfileDoc = { address: string; handle: string; name?: string | null; public_key: string; joined_at: string };
export type LeaverDoc = { address: string; left_at: string };
export type AccountDoc = {
  id: string; sub_hash: string; tag: string; user_id?: string | null; human: string; human_at?: string | null; mfa: string; created_at: string; last_at: string;
  team?: string | null; wallet?: string | null;
};
export type AccountSubDoc = { account_id: string };
export type SessionDoc = { account_id: string; expires_at: string };
export type CounterDoc = Record<string, number>; // world/totals, world/values, world/stats, world/ids

export interface Collections {
  mosaics: GameDoc; players: PlayerDoc; player_ids: PlayerIdDoc; ledger: LedgerDoc; ledger_anchors: AnchorDoc; world: CounterDoc;
  dao_profiles: ProfileDoc; dao_leavers: LeaverDoc; accounts: AccountDoc; account_subs: AccountSubDoc; sessions: SessionDoc;
}
// The document type for a collection name, or for a path like 'mosaics/abc'.
export type DocOfCollection<C extends string> = C extends keyof Collections ? Collections[C] : DocData;
export type DocOfPath<P extends string> = P extends `${infer C}/${string}` ? DocOfCollection<C> : DocData;

// The Firestore client as the store uses it: each read comes back in the shape the store wrote to that collection.
export interface StoreClient {
  get<P extends string>(path: P, options?: { tx?: string }): Promise<FirestoreDoc<DocOfPath<P>> | null>;
  query<C extends string>(query: FirestoreQuery & { collection: C; tx?: string }): Promise<FirestoreDoc<DocOfCollection<C>>[]>;
  commit(writes: FirestoreWrite[], options?: { tx?: string }): Promise<void>;
  begin(): Promise<string>;
  rollback(tx: string): Promise<void>;
}
