package worldchain

// Step writes the next generation of a board of n by n cells, with their colours, by the game's own rule.
func Step(board, next []byte, n int) { step(board, next, n) }
