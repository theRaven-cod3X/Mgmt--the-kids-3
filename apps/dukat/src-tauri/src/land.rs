//! Lands made by the Game of Life. A seed fills several boards by chance, small ones and big ones. Each lives for a few
//! generations, and where there was much life the land is high. The small boards give the shape of the coasts, and the
//! big ones the detail. Everything is counted in whole numbers, so the same seed gives the same land on every computer.
//! docs/LANDS.md describes the file. A change of what comes out needs a new VERSION.

use std::collections::VecDeque;

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};

use crate::life;

const VERSION: u32 = 1;
pub const TILES: [&str; 8] = [
    "deep sea", "sea", "sand", "grass", "forest", "swamp", "rock", "snow",
];
const DEEP: u8 = 0;
const SEA: u8 = 1;
const SAND: u8 = 2;
const GRASS: u8 = 3;
const FOREST: u8 = 4;
const SWAMP: u8 = 5;
const ROCK: u8 = 6;
const SNOW: u8 = 7;

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    Islands,
    Mainland,
    Highlands,
    /// A piece of a planet: made by the window, not by `make`.
    Planet,
}

/// What a land is made from. It is all a program needs to make the same land again.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Recipe {
    pub seed: String,
    pub side: usize,
    pub kind: Kind,
}

#[derive(Debug, Serialize)]
pub struct Land {
    format: &'static str,
    version: u32,
    #[serde(flatten)]
    recipe: Recipe,
    /// The left edge meets the right one, and the top meets the bottom.
    wraps: bool,
    /// Heights below this are under water.
    sea_level: u8,
    tile_names: [&'static str; 8],
    /// One byte for each square, row by row, as base64.
    tiles: String,
    heights: String,
    /// 1 where something still lives on the land after the last generation.
    life: String,
    /// A dry square on the biggest land, for a player to begin on.
    start: [usize; 2],
    islands: usize,
    /// Where the piece lies, if the land is a piece of a planet.
    #[serde(skip_serializing_if = "Option::is_none")]
    planet: Option<Place>,
}

/// The corner of a piece on its planet, and how many squares of the planet lie between two of the piece.
#[derive(Clone, Copy, Debug, Serialize)]
struct Place {
    side: usize,
    x: usize,
    y: usize,
    step: usize,
}

/// A piece of a planet, as the window worked it out (src/lib/planet-map.js).
#[derive(Debug, Deserialize)]
pub struct Piece {
    seed: String,
    x: usize,
    y: usize,
    step: usize,
    tiles: Vec<u8>,
    heights: Vec<u8>,
}

/// Chance that is the same everywhere (splitmix64).
struct Dice(u64);

impl Dice {
    fn new(seed: &str, about: &str) -> Self {
        // FNV-1a over both texts, with a zero between them.
        let mix = seed
            .bytes()
            .chain([0])
            .chain(about.bytes())
            .fold(0xcbf2_9ce4_8422_2325, |h: u64, b| {
                (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
            });
        Dice(mix)
    }
    fn roll(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }
}

/// How often each square of a small world was alive, from 0 to 1,023, on a board of side n.
fn trace(seed: &str, about: &str, m: usize, n: usize) -> Vec<u32> {
    let mut dice = Dice::new(seed, &format!("{about} {m}"));
    let mut cells: Vec<u8> = (0..m * m).map(|_| u8::from(dice.roll() % 8 < 3)).collect();
    let mut heat = vec![0u32; m * m];
    for _ in 0..16 {
        for (h, c) in heat.iter_mut().zip(&cells) {
            *h += 64 * u32::from(*c);
        }
        cells = life::step(&cells, m);
    }
    let heat = blurred(&heat, m);
    let (least, most) = (
        heat.iter().copied().min().unwrap_or(0),
        heat.iter().copied().max().unwrap_or(0),
    );
    let heat: Vec<u32> = heat
        .iter()
        .map(|h| (h - least) * 1023 / (most - least).max(1))
        .collect();
    // Between the squares of the small world the way goes up and down smoothly.
    let big = n / m;
    let ease = |t: usize| (t * t * (3 * big - 2 * t) * 256 / (big * big * big)) as u32;
    (0..n * n)
        .map(|i| {
            let (x, y) = (i % n, i / n);
            let (x0, y0, tx, ty) = (x / big, y / big, ease(x % big), ease(y % big));
            let (x1, y1) = ((x0 + 1) % m, (y0 + 1) % m);
            let at = |x: usize, y: usize| heat[y * m + x];
            let top = at(x0, y0) * (256 - tx) + at(x1, y0) * tx;
            let bottom = at(x0, y1) * (256 - tx) + at(x1, y1) * tx;
            (top * (256 - ty) + bottom * ty) >> 16
        })
        .collect()
}

/// Each square becomes the mean of itself and its eight neighbours.
fn blurred(from: &[u32], n: usize) -> Vec<u32> {
    (0..n * n)
        .map(|i| {
            let (x, y) = (i % n, i / n);
            let mut sum = 0;
            for dy in [n - 1, 0, 1] {
                for dx in [n - 1, 0, 1] {
                    sum += from[(y + dy) % n * n + (x + dx) % n];
                }
            }
            sum / 9
        })
        .collect()
}

/// Several worlds on top of each other, each weaker than the one before. The squares are then ranked, so 0 to 255
/// are all there equally often, whatever the seed.
fn layers(seed: &str, about: &str, n: usize, sizes: impl Iterator<Item = usize>) -> Vec<u8> {
    let mut sum = vec![0u32; n * n];
    let mut weight = 64;
    for m in sizes {
        for (s, t) in sum.iter_mut().zip(trace(seed, about, m, n)) {
            *s += t * weight;
        }
        weight = weight * 5 / 8;
    }
    let mut order: Vec<usize> = (0..n * n).collect();
    order.sort_by_key(|i| (sum[*i], *i));
    let mut ranked = vec![0; n * n];
    for (rank, i) in order.into_iter().enumerate() {
        ranked[i] = (rank * 256 / (n * n)) as u8;
    }
    ranked
}

/// The lands that hang together, by the number of the land for each square, and their sizes. 0 is water.
fn count_islands(tiles: &[u8], n: usize) -> (Vec<usize>, Vec<usize>) {
    let mut of = vec![0; n * n];
    let mut sizes = vec![0];
    for from in 0..n * n {
        if tiles[from] <= SEA || of[from] > 0 {
            continue;
        }
        let number = sizes.len();
        sizes.push(0);
        of[from] = number;
        let mut next = VecDeque::from([from]);
        while let Some(i) = next.pop_front() {
            sizes[number] += 1;
            let (x, y) = (i % n, i / n);
            for (x, y) in [
                ((x + 1) % n, y),
                ((x + n - 1) % n, y),
                (x, (y + 1) % n),
                (x, (y + n - 1) % n),
            ] {
                let to = y * n + x;
                if tiles[to] > SEA && of[to] == 0 {
                    of[to] = number;
                    next.push_back(to);
                }
            }
        }
    }
    (of, sizes)
}

/// A dry square on the biggest land, as near to the middle as can be, and how many lands there are.
fn begin(tiles: &[u8], n: usize) -> Option<(usize, usize)> {
    let (of, sizes) = count_islands(tiles, n);
    let biggest = (1..sizes.len())
        .max_by_key(|i| (sizes[*i], usize::MAX - i))
        .unwrap_or(0);
    let middle = (n / 2) as i64;
    let begin = (0..n * n)
        .filter(|i| of[*i] == biggest && (SAND..=FOREST).contains(&tiles[*i]))
        .min_by_key(|i| ((i % n) as i64 - middle).pow(2) + ((i / n) as i64 - middle).pow(2))?;
    Some((begin, sizes.len() - 1))
}

const PLANET: usize = 16_384;
const PIECE: usize = 256;
const WATER: u8 = 74;

/// The land in a piece of a planet, and the name of its file. Nothing lives on it yet.
pub fn cut(piece: Piece) -> Result<(String, Land), String> {
    let Piece {
        seed,
        x,
        y,
        step,
        tiles,
        heights,
    } = piece;
    let fits = |at: usize| at.is_multiple_of(step) && at <= PLANET - PIECE * step;
    let whole = !seed.trim().is_empty()
        && seed.chars().count() <= 100
        && [1, 4, 16, 64].contains(&step)
        && fits(x)
        && fits(y)
        && tiles.len() == PIECE * PIECE
        && heights.len() == tiles.len()
        && tiles
            .iter()
            .zip(&heights)
            .all(|(t, h)| *t <= SNOW && (*t <= SEA) == (*h < WATER));
    if !whole {
        return Err("this is no piece of a planet".into());
    }
    let (begin, islands) =
        begin(&tiles, PIECE).ok_or("there is only sea here. Move the map to some land")?;
    let land = Land {
        format: "dukat-land",
        version: VERSION,
        recipe: Recipe {
            seed,
            side: PIECE,
            kind: Kind::Planet,
        },
        wraps: false,
        sea_level: WATER,
        tile_names: TILES,
        tiles: STANDARD.encode(&tiles),
        heights: STANDARD.encode(&heights),
        life: STANDARD.encode(vec![0; tiles.len()]),
        start: [begin % PIECE, begin / PIECE],
        islands,
        planet: Some(Place {
            side: PLANET,
            x,
            y,
            step,
        }),
    };
    Ok((format!("{}-at-{x}-{y}-by-{step}", stem(&land)), land))
}

pub fn make(recipe: Recipe) -> Result<Land, String> {
    let Recipe {
        seed,
        side: n,
        kind,
    } = Recipe {
        seed: recipe.seed.trim().to_string(),
        ..recipe
    };
    if seed.is_empty() || seed.chars().count() > 100 {
        return Err("a seed has 1 to 100 letters".into());
    }
    if !life::SIDES[1..].contains(&n) {
        return Err("a land is 64, 128 or 256 squares wide".into());
    }
    let sea = match kind {
        Kind::Islands => 160,
        Kind::Mainland => 108,
        Kind::Highlands => 56,
        Kind::Planet => return Err("a planet is made on its map".into()),
    };
    let first = if matches!(kind, Kind::Islands) { 16 } else { 8 };
    let heights = layers(
        &seed,
        "height",
        n,
        std::iter::successors(Some(first), |m| Some(m * 2)).take_while(|m| *m <= n / 2),
    );
    let rain = layers(&seed, "rain", n, [8, 16, 32].into_iter());

    let (rock, snow) = if matches!(kind, Kind::Highlands) {
        (205, 238)
    } else {
        (232, 247)
    };
    let tiles: Vec<u8> = heights
        .iter()
        .zip(&rain)
        .map(|(h, rain)| match *h {
            h if h < sea / 5 * 3 => DEEP,
            h if h < sea => SEA,
            h if h < sea + 7 => SAND,
            h if h >= snow => SNOW,
            h if h >= rock => ROCK,
            h if h < sea + 28 && *rain > 215 => SWAMP,
            _ if *rain > 140 => FOREST,
            _ => GRASS,
        })
        .collect();

    // What lives there is one more world, on the squares of the land itself.
    let mut dice = Dice::new(&seed, "life");
    let mut cells: Vec<u8> = (0..n * n).map(|_| u8::from(dice.roll() % 8 < 3)).collect();
    for _ in 0..200 {
        cells = life::step(&cells, n);
    }
    for (c, t) in cells.iter_mut().zip(&tiles) {
        *c &= u8::from((SAND..=SWAMP).contains(t));
    }

    let (begin, islands) = begin(&tiles, n).ok_or("this seed gives no land. Try another")?;

    Ok(Land {
        format: "dukat-land",
        version: VERSION,
        recipe: Recipe {
            seed,
            side: n,
            kind,
        },
        wraps: true,
        sea_level: sea,
        tile_names: TILES,
        tiles: STANDARD.encode(&tiles),
        heights: STANDARD.encode(&heights),
        life: STANDARD.encode(&cells),
        start: [begin % n, begin / n],
        islands,
        planet: None,
    })
}

/// A name for the file, from what the land is made from.
pub fn stem(land: &Land) -> String {
    let mut name: String = land
        .recipe
        .seed
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .take(40)
        .collect();
    while name.contains("--") {
        name = name.replace("--", "-");
    }
    let name = name.trim_matches('-');
    format!(
        "land-{}-{}",
        if name.is_empty() { "of-mine" } else { name },
        land.recipe.side
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const KINDS: [Kind; 3] = [Kind::Islands, Kind::Mainland, Kind::Highlands];
    fn land(seed: &str, side: usize, kind: Kind) -> Land {
        make(Recipe {
            seed: seed.into(),
            side,
            kind,
        })
        .unwrap()
    }
    fn open(text: &str) -> Vec<u8> {
        STANDARD.decode(text).unwrap()
    }

    #[test]
    fn a_seed_always_gives_the_same_land() {
        // Written down once. If this fails, lands people know have changed, and VERSION has to go up.
        let known = land("Pip", 64, Kind::Islands);
        let sum = [&known.tiles, &known.heights, &known.life]
            .iter()
            .flat_map(|t| open(t))
            .fold(0u64, |h, b| h.wrapping_mul(31).wrapping_add(u64::from(b)));
        assert_eq!(
            (sum, known.start, known.islands),
            (3_661_920_476_588_282_743, [36, 36], 5)
        );
        assert_ne!(known.tiles, land("Beep", 64, Kind::Islands).tiles);
        assert_eq!(known.tiles, land("  Pip ", 64, Kind::Islands).tiles);
    }

    #[test]
    fn every_land_can_be_played_on() {
        for seed in ["Pip", "Beep", "1", "f7b7c4", "žltý kôň", "a", "b", "c"] {
            for side in [64, 128, 256] {
                if side == 256 && seed != "Pip" {
                    continue; // they take long, and are made the same way
                }
                for kind in KINDS {
                    let l = land(seed, side, kind);
                    let (tiles, heights, life) = (open(&l.tiles), open(&l.heights), open(&l.life));
                    assert!(
                        tiles.len() == side * side
                            && heights.len() == tiles.len()
                            && life.len() == tiles.len()
                    );
                    assert!((SAND..=FOREST).contains(&tiles[l.start[1] * side + l.start[0]]));
                    for i in 0..tiles.len() {
                        assert_eq!(tiles[i] <= SEA, heights[i] < l.sea_level);
                        assert!(life[i] == 0 || tiles[i] > SEA);
                    }
                    let dry = tiles.iter().filter(|t| **t > SEA).count() * 100 / tiles.len();
                    let wanted = match kind {
                        Kind::Islands => 35..40,
                        Kind::Mainland => 55..60,
                        Kind::Highlands => 75..80,
                        Kind::Planet => unreachable!(),
                    };
                    assert!(
                        wanted.contains(&dry),
                        "{seed} {side} {kind:?}: {dry}% is dry"
                    );
                    assert!(
                        [SAND, GRASS, FOREST, ROCK, SNOW]
                            .iter()
                            .all(|t| tiles.contains(t)),
                        "{seed} {side} {kind:?}"
                    );
                    let (of, sizes) = count_islands(&tiles, side);
                    let home = sizes[of[l.start[1] * side + l.start[0]]];
                    assert!(
                        sizes.iter().all(|s| *s <= home) && home > side * side / 50,
                        "{seed} {side} {kind:?}: {home}"
                    );
                }
            }
        }
    }

    #[test]
    fn neighbours_have_much_the_same_height() {
        for kind in KINDS {
            let (h, n) = (open(&land("Pip", 128, kind).heights), 128);
            let far: usize = (0..n * n)
                .map(|i| h[i].abs_diff(h[i / n * n + (i + 1) % n]) as usize)
                .sum();
            assert!(far / (n * n) < 12, "{kind:?}: {}", far / (n * n));
        }
    }

    #[test]
    fn a_piece_of_a_planet_becomes_a_land() {
        let piece = |x, step, low: u8| Piece {
            seed: "Pip".into(),
            x,
            y: 512,
            step,
            tiles: (0..PIECE * PIECE)
                .map(|i| if i % PIECE < 100 { SEA } else { GRASS })
                .collect(),
            heights: (0..PIECE * PIECE)
                .map(|i| if i % PIECE < 100 { low } else { 90 })
                .collect(),
        };
        let (name, land) = cut(piece(1024, 4, 60)).unwrap();
        assert_eq!(name, "land-pip-256-at-1024-512-by-4");
        assert_eq!((land.start, land.islands), ([128, 128], 1));
        let file = serde_json::to_value(&land).unwrap();
        assert_eq!(file["kind"], "planet");
        assert_eq!(file["wraps"], false);
        assert_eq!(file["planet"]["side"], 16_384);
        // Off the planet, between the points of the map, and dry land under water.
        for wrong in [
            piece(16_384, 4, 60),
            piece(1023, 4, 60),
            piece(1024, 5, 60),
            piece(1024, 4, 80),
        ] {
            assert!(cut(wrong).is_err());
        }
        let mut sea = piece(1024, 4, 60);
        sea.tiles.fill(SEA);
        sea.heights.fill(60);
        assert!(cut(sea).is_err());
        assert!(make(Recipe {
            seed: "Pip".into(),
            side: 256,
            kind: Kind::Planet
        })
        .is_err());
    }

    #[test]
    fn what_is_no_recipe_is_refused() {
        for (seed, side) in [
            ("", 64),
            ("  ", 64),
            ("a", 32),
            ("a", 65),
            (&*"a".repeat(101), 64),
        ] {
            assert!(make(Recipe {
                seed: seed.into(),
                side,
                kind: Kind::Islands
            })
            .is_err());
        }
        assert_eq!(
            stem(&land("../../Žltý kôň", 64, Kind::Islands)),
            "land-lt-k-64"
        );
        assert_eq!(stem(&land("世界", 64, Kind::Islands)), "land-of-mine-64");
    }
}
