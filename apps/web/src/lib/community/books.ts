// The bookshelf of the community page. Only the server knows the codes (server/book-nfts.js), and it checks them again
// for every download. Nothing here keeps a code after the window is closed.

/** `cells` is the picture on the cover, 9 x 9. */
export type Book = { key: string; title: string; pages: number; colour: string; cells: string[] };
export type Opened = { languages: string[] } | 'wrong' | 'missing' | 'wait' | 'failed';
export type Shelf = {
	open: (key: string, code: string) => Promise<Opened>;
	/** The PDF. Throws when the server does not give it. */
	read: (key: string, code: string, language: string) => Promise<Blob>;
};

const post = (what: string, body: object) =>
	fetch('/api/books/' + what, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ adult: true, ...body }) });

export const serverShelf: Shelf = {
	async open(book, pass) {
		try {
			const reply = await post('unlock', { book, pass });
			const said: { book?: string; readable?: boolean; languages?: string[]; reason?: string } = await reply.json();
			if (reply.status === 429) return 'wait';
			if (reply.ok) return said.book === book && said.readable ? { languages: said.languages ?? ['en'] } : 'missing';
			return said.reason === 'missing' || said.reason === 'fingerprint' || said.reason === 'closed' ? 'missing' : 'wrong';
		} catch {
			return 'failed';
		}
	},
	async read(book, pass, language) {
		const reply = await post('read', { book, pass, language });
		if (!reply.ok) throw new Error('Refused.');
		return reply.blob();
	}
};
