# Security checklist

Report issues through the private process in [SECURITY.md](../SECURITY.md). Describe impact without reproducing confidential material.

## Review

- Keep credentials, account identifiers, agent notes, screenshots of settings and private originals away from deliverables. Check history, branches, templates, profiles, certificates, files and public discussions using [the publication checklist](../docs/IDENTITY.md).
- Treat browser and Android requests as untrusted. Enforce origins, sessions, ownership, age boundaries, moderation, rate limits and payload limits on the server. Keep server secrets separate from client configuration.
- Never track devices. Do not send profile data to youth hosts. Test direct links, history, reload, new tabs, shared devices and offline caches. Keep uploads disabled. Check the [privacy notice](../docs/MANUAL.md) against actual retention and backups.
- Preserve proof formats and historical hashes. Keep private keys offline and protect wallet and signing roles. A digest alone cannot anonymize public transaction data.
- Keep the server and app dependency free at runtime. Run strict types, translations, tests and a clean release simulation. Check workflow references and the protected signing environment separately.

## Release

Verify the trusted checkout before any privileged action. Follow [Hostinger](../deploy/HOSTINGER.md) and [signed approvals](../docs/CHANGES-BY-VOTE.md). Require both an authorized SSH commit signature and a signed DAO approval for the exact release, including its waiting period. Keep rollback available.
Check [community privacy](../deploy/COMMUNITY.md), [Firebase](../deploy/FIREBASE.md) and [book restoration](../tools/library/README.md) independently. A passing test run cannot establish the state of a live service.
