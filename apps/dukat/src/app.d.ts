declare module '$art/*.png' {
	const at: string;
	export default at;
}
declare module '$art/zodiac.js' {
	/** A model of small cubes (page/blocks.js). `cubes` holds the number of a colour and one, or 0 for air. */
	type Blocks = { wide: number; deep: number; high: number; cubes: Uint8Array; palette: number[][] };
	export const ZODIAC: Record<string, () => Blocks>;
}
