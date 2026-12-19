# Book NFT privacy

**Minting publishes the full wallet address permanently.** The public transaction carries
`eth_owner` for MetaMask or `owner` for Cosmos, alongside the token, book, edition and any
parent. Anyone can follow a token from a bookplate to that transaction. A claim links the
Cosmos recipient to the MetaMask wallet. Burning a token leaves the transaction history intact.

The public record and QR code omit the holder’s address. The back office keeps it with the
request, including after minting. Escrow uses a deterministic address hash for lookup and
one-per-wallet checks. Anyone can hash a known address and compare it. See the
[contract rules](../README.md) and [retention policy](../../docs/MANUAL.md).

## Before publishing a new book fingerprint

An unpublished file can still be recognised. Anyone with an identical copy can match its
SHA-256 against the catalogue or a mint’s `content_sha256`. Keep historical fingerprints,
edition IDs, signatures and proofs unchanged. Treat a revised file as a separate edition.

1. Work offline in a private folder outside Git, shared storage, release directories and web
   roots. Keep the original unchanged. Use a neutral filename such as `edition.pdf`. Never
   upload the source or paste inspection output into chat, tickets, logs or a pull request.
2. Review the source and assets. Remove personal details, comments, tracked changes,
   attachments, hidden layers, image metadata and identifying links. Export a fresh,
   accessible PDF with author and document properties cleared. Incremental edits can
   leave old objects in the file. Rebuild from clean sources if in doubt.
3. Inspect the final export locally with current offline PDF tools in an isolated viewer.
   These read-only commands show potentially sensitive values on screen. Avoid recording
   the session.

   ```sh
   pdfinfo edition.pdf
   pdfinfo -meta edition.pdf
   pdfinfo -url edition.pdf
   exiftool -a -u -G1 -s -ee edition.pdf
   pdfdetach -list edition.pdf
   pdffonts edition.pdf
   pdftotext edition.pdf -
   ```

4. Stop if a tool fails, cannot inspect the file, or finds unresolved information. Check
   document properties and XMP for names, creator paths, timestamps, document or instance
   IDs, and revision history. Inspect embedded assets and font metadata separately for
   local paths. Review links, QR codes, extracted text, accessibility text and every rendered
   page. A clean metadata report alone cannot certify anonymity. After any change, repeat
   the checks on the new export.
5. Only after clearance, run `sha256sum edition.pdf` locally and record the page count from
   `pdfinfo`. Confirm the exact approved bytes are the ones being fingerprinted. Get the
   required edition and release approvals before publishing the digest. If publishing a
   match would put anyone at risk, withhold the digest and mint. Keep private books out of Git.
