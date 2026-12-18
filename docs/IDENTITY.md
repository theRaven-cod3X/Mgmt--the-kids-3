# Public identity and release review

Use **RTPP** for public authorship. Keep correspondence, attribution metadata, device details, personal accounts and internal notes outside public releases. Never send a credential or a private match to a chat, CI annotation, ticket, commit or screenshot. Removing material from a tip cannot recall archives, mirrors, clones or earlier messages.

## Before the next push

1. In GitHub Settings → Emails, enable email privacy and blocking of command-line pushes that expose an email. Check the public profile and recovery channels privately. Select the account’s GitHub-provided no-reply address for web commits. Inspect author **and** committer before sharing. Use a project-only identity. Set `TZ=UTC` for all agents and signers. UTC still publishes the activity time. Batch releases if timing itself is sensitive.
2. Keep development private. No automatic public pull requests. The owner reviews raw Markdown, comments, reviews, hidden attribution, links, filenames, artifacts and author metadata before publication. Avoid signing in to external accounts in a demo. Keep independent administrator access and MFA recovery before moving any account.
3. In a trusted full checkout, run the checks below. The optional `PUBLICATION_DENYLIST` must point to a private absolute file outside Git with mode 0600. Use one literal per line, never supply values in arguments. The template checks tracked text and neutral guide paths. Separately inspect rendered documents, screenshots, assets, EXIF, XMP, certificate subjects, binary packages and release archives.
4. Require review, signature verification, the publication job and test jobs for protected main. Restrict changes to workflows, deploy code and checks. Disable force pushes and deletion. Use the [verified setup and SSH-signed merge procedure](../deploy/HOSTINGER.md#verified-setup). Preserve the locally signed commit. A GitHub-created merge commit has a different identity and cannot substitute for either SSH approval. Check branch rules on a private rehearsal before relying on them.

### Checks without rewriting anything

Run the range check against immutable commit IDs, with a full history. Inspect the staged tree in a clean checkout before pushing. A passing range cannot remove prior exposure.

```sh
export TZ=UTC
git fetch --prune origin '+refs/heads/*:refs/remotes/origin/*'
node --test test/no-secrets.test.js test/publication.test.js
node scripts/publication-check.mjs --range "$(git rev-parse origin/main)" "$(git rev-parse HEAD)"
node scripts/publication-check.mjs --branches
node scripts/publication-check.mjs --history
node scripts/publication-check.mjs --github "$REPOSITORY"
```

Set `REPOSITORY` to the approved GitHub owner/repository. The last command reads all PR descriptions, reviews, inline comments and conversation comments. Use a private read-only GitHub credential supplied through `GH_TOKEN` if needed. No pagination or authorization failure counts as success. Exit 0 means no matches in the checked scope, 1 means review findings, 2 means incomplete. Branch checks inspect local and fetched tips, including stale local copies. History checks look at both identities, UTC offsets, messages and introduced text across reachable commits. The checks cannot detect every name, outside copy or old revision.

## Existing exposure requires the owner

- Decide between cleaning the existing repository in place and developing privately under a separate project identity with a reviewed, history-free public export. A recognizable product, domain, signature or reused key can still connect the two. Neither path guarantees anonymity.
- In the raw PR text, remove attribution blocks, requester lines and agent session links. Review every edit history. Delete earlier sensitive revisions where GitHub allows it. Ask authors or GitHub Support about remaining material. Recheck comments, reviews, issue text, Actions logs and artifacts separately.
- Ask hosting support to revoke the existing referral identifier. Keep referral display disabled until a neutral replacement has been reviewed. Inventory stale branches, verify unique work has been retained privately and coordinate with every collaborator before deletion.
- Only after a separate decision and protected backup, rehearse any rewrite in an offline mirror. Rewriting changes commit IDs, invalidates signatures and references, and requires new release approvals. Coordinate fresh clones, cached views, forks, tags and PR refs with GitHub Support. Never force-push a live or concurrently edited repository as a routine cleanup. Archiving leaves a public repository readable.

## Verify the public surface

| Surface | Operator checks |
| --- | --- |
| Google OAuth and Firebase | Use a project-managed account or organization. Confirm workspace recovery, least privilege and service continuity before removing old IAM grants. Check both OAuth clients, verified domain, app name, public support contact, developer contacts, email sender and reply-to. Exercise consent and verification/reset mail with a disposable adult account. Keep analytics off and the youth sites free of sign-in. A project ID or web app ID alone is not a secret. |
| Play and Android | Check account type, legal trader disclosures, store contacts, app links and signing certificate subject and issuer. Inspect existing upload and Play signing certificates privately. If necessary use the supported upload-key reset and consult Play about existing distributions. Preserve the package ID. Restrict the android-release environment to protected main with independent approval, no self-approval or bypass, and no duplicate repository or organization secrets. |
| Pip, OpenAI and external services | Check any public GPT builder profile, website ownership, support links, mail headers, provider dashboards, Turnstile, status pages, donation links and payment receipts. Keep billing and audit access private. Use verified project role inboxes such as support@gameoflife.digital and privacy@gameoflife.digital only after they accept mail and route correctly. |
| Domains and VPS | Check RDAP for gameoflife.digital, malign.io, malign.me, malign.tech and malign.shop. Confirm privacy protection where available. Review DNS, public subdomains, TLS certificate transparency, origin exposure, VPS console roles, emergency access, provider logging and backups. Registrars and payment processors still keep regulated records. Remove temporary assistant access and rotate the initial panel password privately after verified key login and recovery. |
| Community | Use a project mailbox. Verify the running nginx configuration, IP cleanup timer and a restored backup. Review older backups, staff records, anti-abuse blocklists and mail logs separately. See [community controls](../deploy/COMMUNITY.md). |
| Books and wallets | Follow the [book preflight](../contracts/book-nft/README.md) before computing new hashes. Do not silently replace historic editions or fingerprints. Review on-chain links, wallet role separation and the offline manifest fingerprint in [WALLETS.md](WALLETS.md). Leave wallet publication disabled until a separately verified manifest is pinned. |

## Legal and operational sign-off

Ask qualified counsel which controller, trader, platform, tax and crypto-asset obligations apply to the actual activities and jurisdictions. Provide accurate required legal identities to providers and regulators. A pseudonym or an inbox alone may be insufficient. If an entity will operate the service, document the genuine transfer of responsibility before changing public statements. Then update the controller setting, About, manual, shop, privacy and contractual notices, and any affected Charter provisions through the approved governance process. Check required addresses, rights, representatives, complaint routes and retention. Do not invent a controller, obscure a mandatory disclosure or imply legal clearance.

Keep the deployment timer stopped during the trust transition. Verify both offline approvals, the independent recovery procedure, a restore of both databases, library recovery and the [release gate](CHANGES-BY-VOTE.md) before switching services. Never use a shell with access to production credentials for an untrusted checkout.
