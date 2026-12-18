# Verification gaps

Use this list to decide what still needs evidence for a specific release. A local test can verify a code path. Hosted services, policies and real devices require separate checks.

| Area | Evidence to collect | Hold if missing |
| --- | --- | --- |
| Youth isolation | Test every host directly, including aliases, attempted adult paths, redirects and old tabs | Affected routes |
| Books | Restore from the approved private source and compare each published response with its manifest entry | Library cutover |
| Accounts | Test ownership, separation of sign-in methods, locking, export and deletion with disposable adult accounts | Affected account features |
| Pip | Check safe refusals, reviewer failure, allowance recovery and isolation of the reviewed FAQ store | Live answers |
| Public community | Verify TLS, upstream health, moderation, reporting, redaction, retention and deletion procedures | Posting and live links |
| Accessibility | Complete keyboard, screen-reader, zoom and reduced-motion journeys on phones and larger screens | Any flow a user cannot complete or leave |
| Languages | Check translation coverage plus native review of safety, consent and recovery text | Misleading or missing safety instructions |
| Android | Confirm the protected signing policy, package identity, installed behavior and browser return on a test device | Store release |
| Governance | Verify both signatures on the exact candidate and the full wait | Production switch |

Use [the technical checks](READINESS.md) and [public identity review](../../docs/IDENTITY.md). Store detailed findings privately. Keep any published status limited to the affected feature, result and next verification step.
