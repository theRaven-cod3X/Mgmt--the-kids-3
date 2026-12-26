package prove

import (
	"crypto/hpke"
	"encoding/binary"
	"errors"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// A letter brings a walk to the computer that makes its proof. It is sealed with HPKE (RFC 9180) from Go's standard
// library, so only the holder of the key can read it, not even who wrote it. The chain keeps letters for good, so the key
// is a pair of X25519 and ML-KEM-768: a quantum computer that breaks the first one some day does not open old letters.
// Every letter is equally long.

var (
	kem = hpke.MLKEM768X25519()
	kdf = hpke.HKDFSHA256()
	aes = hpke.AES256GCM()
)

const opened = 1 + 2*32 + 4 + hidden.Steps/2

// LetterKey opens the letters to one helper.
type LetterKey struct{ key hpke.PrivateKey }

func NewLetterKey() (LetterKey, error) {
	k, err := kem.GenerateKey()
	return LetterKey{k}, err
}

func ReadLetterKey(secret []byte) (LetterKey, error) {
	k, err := kem.NewPrivateKey(secret)
	return LetterKey{k}, err
}

// Secret is what the helper keeps, and Public what everybody may know.
func (k LetterKey) Secret() ([]byte, error) { return k.key.Bytes() }
func (k LetterKey) Public() []byte          { return k.key.PublicKey().Bytes() }

// Write seals a walk. The chance of a first one is not in it, because the chain shows that. "bound" says for whom the
// proof is, and a letter opens for nobody else's.
func Write(w hidden.Walk, bound hidden.Number, public []byte) ([]byte, error) {
	to, err := kem.NewPublicKey(public)
	if err != nil {
		return nil, err
	}
	if len(w.Path) == 0 || hidden.Fits(w.Path) != len(w.Path) {
		return nil, errors.New("this walk is too long for one proof")
	}
	first, opens := byte(0), w.Salt
	if w.Salt == nil {
		first, opens = 1, w.Secret
	}
	if !hidden.IsNumber(opens) || !hidden.IsNumber(w.NewSalt) {
		return nil, errLetter
	}
	text := append(append([]byte{first}, opens...), w.NewSalt...)
	text = binary.BigEndian.AppendUint16(text, uint16(w.Path[0].X))
	text = binary.BigEndian.AppendUint16(text, uint16(w.Path[0].Y))
	steps := make([]byte, hidden.Steps/2)
	for i := range hidden.Steps {
		way := 4 // a rest, also after the end
		if i+1 < len(w.Path) {
			dx, dy := w.Path[i+1].X-w.Path[i].X, w.Path[i+1].Y-w.Path[i].Y
			if dx < -1 || dx > 1 || dy < -1 || dy > 1 {
				return nil, errLetter
			}
			way = (dx+1)*3 + dy + 1
		}
		steps[i/2] |= byte(way) << (i % 2 * 4)
	}
	return hpke.Seal(to, kdf, aes, bound[:], append(text, steps...))
}

// Read opens a letter. The chance of a first walk still has to be filled in.
func (k LetterKey) Read(letter []byte, bound hidden.Number) (w hidden.Walk, err error) {
	text, err := hpke.Open(k.key, kdf, aes, bound[:], letter)
	if err != nil || len(text) != opened || text[0] > 1 {
		return w, errLetter
	}
	if text[0] == 1 {
		w.Secret = text[1:33]
	} else {
		w.Salt = text[1:33]
	}
	w.NewSalt = text[33:65]
	at := hidden.Place{X: int(binary.BigEndian.Uint16(text[65:])), Y: int(binary.BigEndian.Uint16(text[67:]))}
	w.Path = []hidden.Place{at}
	for i := range hidden.Steps {
		way := int(text[69+i/2] >> (i % 2 * 4) & 15)
		if way > 8 {
			return w, errLetter
		}
		at = hidden.Place{X: at.X + way/3 - 1, Y: at.Y + way%3 - 1}
		w.Path = append(w.Path, at)
	}
	return w, nil
}

var errLetter = errors.New("this letter holds no walk for this computer")
