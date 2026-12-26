// Command ceremony takes the public numbers of the Ignition ceremony (Aztec, 2019, 176 participants) and writes the part
// that our proofs need. The numbers are safe as long as one participant threw their secret away. Nobody here adds one.
//
//	go run . ../prove/ignition.srs        downloads 322 MB once, and keeps nothing but the 4 MB it writes
//
// It checks the file's own checksum, that every point is on the curve, and with Consensys' verifier that the points are the
// powers of one number. That each participant built on the one before is what gnark-ignition-verifier checks from the whole
// 1.1 TB; we rely on others for that.
package main

import (
	"bytes"
	"encoding/binary"
	"io"
	"log"
	"net/http"
	"os"

	"github.com/consensys/gnark-crypto/ecc/bn254"
	"github.com/consensys/gnark-crypto/ecc/bn254/fp"
	"github.com/consensys/gnark-crypto/ecc/bn254/kzg"
	"github.com/consensys/gnark-ignition-verifier/ignition"
	"golang.org/x/crypto/blake2b"
)

const (
	source = "https://aztec-ignition.s3.amazonaws.com/MAIN%20IGNITION/sealed/transcript00.dat"
	points = 1<<17 + 3 // as many as gnark asks for with 2^17 rules
	head   = 28
)

func main() {
	log.SetFlags(0)
	if len(os.Args) != 2 {
		log.Fatal("go run . FILE")
	}
	res, err := http.Get(source)
	if err != nil {
		log.Fatal(err)
	}
	defer res.Body.Close()
	data, err := io.ReadAll(res.Body)
	if err != nil || res.StatusCode != http.StatusOK {
		log.Fatal("the transcript did not come: ", res.Status, " ", err)
	}
	all := int(binary.BigEndian.Uint32(data[16:]))
	at := head + all*bn254.SizeOfG1AffineUncompressed
	if len(data) != at+2*bn254.SizeOfG2AffineUncompressed+blake2b.Size || binary.BigEndian.Uint32(data) != 0 {
		log.Fatal("this is not the first transcript")
	}
	if sum := blake2b.Sum512(data[:len(data)-blake2b.Size]); !bytes.Equal(sum[:], data[len(data)-blake2b.Size:]) {
		log.Fatal("the checksum is wrong")
	}
	got := ignition.NewContribution(all)
	for i := range got.G1 {
		p := data[head+i*bn254.SizeOfG1AffineUncompressed:]
		got.G1[i].X, got.G1[i].Y = number(p), number(p[fp.Bytes:])
		if !got.G1[i].IsInSubGroup() {
			log.Fatal("a point is not on the curve")
		}
	}
	for i := range got.G2 {
		p := data[at+i*bn254.SizeOfG2AffineUncompressed:]
		got.G2[i].X.A0, got.G2[i].X.A1, got.G2[i].Y.A0, got.G2[i].Y.A1 = number(p), number(p[fp.Bytes:]), number(p[2*fp.Bytes:]), number(p[3*fp.Bytes:])
		if !got.G2[i].IsInSubGroup() {
			log.Fatal("a point is not on the second curve")
		}
	}
	if !got.IsValid() {
		log.Fatal("the points are not the powers of one number")
	}
	_, _, one, two := bn254.Generators()
	var srs kzg.SRS
	srs.Pk.G1 = append([]bn254.G1Affine{one}, got.G1[:points-1]...)
	srs.Vk.G1, srs.Vk.G2 = one, [2]bn254.G2Affine{two, got.G2[0]}
	srs.Vk.Lines[0], srs.Vk.Lines[1] = bn254.PrecomputeLines(two), bn254.PrecomputeLines(got.G2[0])
	out, err := os.Create(os.Args[1])
	if err != nil {
		log.Fatal(err)
	}
	if _, err := srs.WriteTo(out); err != nil {
		log.Fatal(err)
	}
	if err := out.Close(); err != nil {
		log.Fatal(err)
	}
	log.Printf("%d points of %d, x times the second generator is %s", points, all, got.G2[0].String())
}

// number reads four words, the lowest first, each with its highest byte first.
func number(p []byte) (n fp.Element) {
	var b [fp.Bytes]byte
	for i := range 4 {
		copy(b[24-8*i:], p[8*i:8*i+8])
	}
	if err := n.SetBytesCanonical(b[:]); err != nil {
		log.Fatal(err)
	}
	return n
}
