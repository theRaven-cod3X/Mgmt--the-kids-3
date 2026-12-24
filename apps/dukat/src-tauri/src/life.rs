//! Conway's Game of Life on a board without edges: what leaves on one side comes back on the other, as everywhere in
//! this project (public/life.js, tools/dukat-chain/mining). A board is one byte for each square, row by row.

/// The sides a board or a land can have.
pub const SIDES: [usize; 4] = [32, 64, 128, 256];
/// No pattern file with a bigger board is opened.
const WIDEST: usize = 256;

/// One generation later.
pub fn step(cells: &[u8], n: usize) -> Vec<u8> {
    let mut next = vec![0; n * n];
    for y in 0..n {
        let (up, row, down) = (((y + n - 1) % n) * n, y * n, ((y + 1) % n) * n);
        for x in 0..n {
            let (left, right) = ((x + n - 1) % n, (x + 1) % n);
            let around = cells[up + left]
                + cells[up + x]
                + cells[up + right]
                + cells[row + left]
                + cells[row + right]
                + cells[down + left]
                + cells[down + x]
                + cells[down + right];
            next[row + x] = u8::from(around == 3 || (around == 2 && cells[row + x] == 1));
        }
    }
    next
}

/// The side of a board the window sent, after a check that it is one.
pub fn side(cells: &[u8]) -> Result<usize, String> {
    SIDES
        .into_iter()
        .find(|n| n * n == cells.len() && cells.iter().all(|c| *c < 2))
        .ok_or_else(|| "this is no board".into())
}

/// A board as other Game of Life programs save it (run length encoded, .rle).
pub fn write(cells: &[u8], n: usize) -> String {
    let mut out = format!("#C From the Dukat app. The board has no edges.\nx = {n}, y = {n}, rule = B3/S23:T{n},{n}\n");
    let mut line = String::new();
    let mut put = |times: usize, sign: char| {
        let run = if times > 1 {
            format!("{times}{sign}")
        } else {
            sign.to_string()
        };
        if line.len() + run.len() > 70 {
            out.push_str(&line);
            out.push('\n');
            line.clear();
        }
        line.push_str(&run);
        if sign == '!' {
            out.push_str(&line);
            out.push('\n');
        }
    };
    let mut ends = 0; // rows to close before the next living square
    for row in cells.chunks(n) {
        let mut x = 0;
        while x < n {
            let run = row[x..].iter().take_while(|c| **c == row[x]).count();
            if row[x] == 1 || x + run < n {
                if ends > 0 {
                    put(ends, '$');
                    ends = 0;
                }
                put(run, if row[x] == 1 { 'o' } else { 'b' });
            }
            x += run;
        }
        ends += 1;
    }
    put(1, '!');
    out
}

/// A saved pattern, in the middle of the smallest board that holds it and is not smaller than `least`.
pub fn read(text: &str, least: usize) -> Result<Vec<u8>, String> {
    let bad = || "this is no Game of Life pattern (.rle)".to_string();
    let mut lines = text
        .lines()
        .map(str::trim)
        .skip_while(|l| l.is_empty() || l.starts_with('#'));
    let head = lines.next().ok_or_else(bad)?;
    if !head.starts_with('x') {
        return Err(bad());
    }
    if let Some((_, rule)) = head.split_once("rule") {
        let rule = rule
            .trim_start_matches([' ', '='])
            .split([':', ','])
            .next()
            .unwrap_or_default()
            .trim()
            .to_uppercase();
        if !["B3/S23", "23/3", "S23/B3"].contains(&rule.as_str()) {
            return Err("this pattern follows other rules than Conway's Game of Life".into());
        }
    }
    let (mut x, mut y, mut times) = (0usize, 0usize, 0usize);
    let mut living = Vec::new();
    'all: for line in lines.filter(|l| !l.starts_with('#')) {
        for sign in line.chars().filter(|c| !c.is_whitespace()) {
            if let Some(digit) = sign.to_digit(10) {
                times = times * 10 + digit as usize;
                if times > WIDEST * WIDEST {
                    return Err(bad());
                }
                continue;
            }
            let run = times.max(1);
            times = 0;
            match sign {
                'b' | '.' => x += run,
                'o' | 'A' => {
                    if x + run > WIDEST || y >= WIDEST {
                        return Err(format!("this pattern is bigger than {WIDEST} × {WIDEST}"));
                    }
                    living.extend((x..x + run).map(|x| (x, y)));
                    x += run;
                }
                '$' => (x, y) = (0, y + run),
                '!' => break 'all,
                _ => return Err(bad()),
            }
        }
    }
    if living.is_empty() {
        return Err("nothing lives in this pattern".into());
    }
    let ends = |of: fn(&(usize, usize)) -> usize| {
        let all = living.iter().map(of);
        (all.clone().min().unwrap_or(0), all.max().unwrap_or(0))
    };
    let ((left, right), (top, bottom)) = (ends(|c| c.0), ends(|c| c.1));
    let (wide, high) = (right - left + 1, bottom - top + 1);
    let n = SIDES
        .into_iter()
        .find(|n| *n >= least && *n >= wide.max(high))
        .unwrap_or(WIDEST);
    // A whole saved board keeps its place, because its edges meet.
    let whole = head.contains(&format!(":T{n},{n}"));
    let (dx, dy) = if whole {
        (left, top)
    } else {
        ((n - wide) / 2, (n - high) / 2)
    };
    let mut cells = vec![0; n * n];
    for (x, y) in living {
        cells[(y - top + dy) * n + x - left + dx] = 1;
    }
    Ok(cells)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn board(n: usize, living: &[(usize, usize)]) -> Vec<u8> {
        let mut cells = vec![0; n * n];
        for (x, y) in living {
            cells[y * n + x] = 1;
        }
        cells
    }

    #[test]
    fn a_glider_comes_back_around_the_board() {
        let start = board(32, &[(1, 0), (2, 1), (0, 2), (1, 2), (2, 2)]);
        let mut cells = start.clone();
        for t in 1..=128 {
            cells = step(&cells, 32);
            assert_eq!(cells.iter().map(|c| *c as usize).sum::<usize>(), 5);
            assert_eq!(cells == start, t == 128, "generation {t}"); // one square down and right in four generations
        }
    }

    #[test]
    fn a_board_is_saved_and_opened() {
        let mut cells = board(64, &[(0, 0), (63, 0), (5, 9), (6, 9), (7, 9), (63, 63)]);
        for _ in 0..3 {
            assert_eq!(read(&write(&cells, 64), 32).unwrap(), cells);
            cells = step(&cells, 64);
        }
        assert!(write(&board(64, &[(0, 0)]), 64).ends_with("\no!\n"));
    }

    #[test]
    fn a_pattern_from_elsewhere_comes_into_the_middle() {
        let glider = "#N Glider\r\nx = 3, y = 3, rule = B3/S23\r\nbob$2bo$3o!\r\n";
        assert_eq!(
            read(glider, 64).unwrap(),
            board(64, &[(31, 30), (32, 31), (30, 32), (31, 32), (32, 32)])
        );
        for no in [
            "",
            "hello",
            "x = 3, y = 3, rule = B36/S23\nbo!",
            "x = 1, y = 1\nz!",
            "x = 1, y = 1\n!",
            "x = 1, y = 1\n999o!",
            "x = 1, y = 1\n99999999999999999999o!",
        ] {
            assert!(read(no, 32).is_err(), "{no:?}");
        }
    }

    #[test]
    fn only_boards_are_boards() {
        assert_eq!(side(&[0; 32 * 32]), Ok(32));
        assert!(side(&[0; 100]).is_err());
        assert!(side(&[2; 32 * 32]).is_err());
    }
}
