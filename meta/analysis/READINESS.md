# Release readiness

Record results against one exact candidate. Keep a skipped check visible, including the missing prerequisite. Repeat affected checks whenever code, configuration or the candidate changes.

## Local checks

| Command | Evidence |
| --- | --- |
| `node --test` | Domain contracts, game rules, storage, authorization and release behavior |
| `npm run typecheck` | Strict JavaScript type checking |
| `node scripts/untranslated.mjs` | Translation coverage across the game languages |
| `node --test test/domain-routes.test.js` | Actual loopback routing when Caddy and the supporting tools are present |

Also run tests against an extracted candidate with no Git metadata and a restricted environment. Check the [installed app](../../scripts/check-installed.cjs), [offline behavior](../../scripts/check-offline.cjs), [shared devices](../../scripts/check-shared-device.cjs) and [cross-site navigation](../../scripts/check-flight.cjs). Keep synthetic accounts and fixtures out of production.

## Before changing a live site

1. Follow [publication review](../../docs/IDENTITY.md) and the [verified setup procedure](../../deploy/HOSTINGER.md). Confirm the exact approved source, rollback files and a tested restore.
2. Validate Caddy in isolation. Check each intended domain and alias, TLS, redirects, age-specific content, rejected API paths and ordinary navigation after refresh or Back.
3. Follow the [library restore procedure](../../tools/library/README.md). Check HTTP 200 and SHA-256 for all 33 public PDFs on both garden hosts, giving 66 checks. Ensure other hosts refuse the cache.
4. Verify any enabled [Firebase services](../../deploy/FIREBASE.md) and [community services](../../deploy/COMMUNITY.md) separately, including access rules and retention.
5. Require both [release signatures and the waiting period](DAO-REVIEW.md). Verify the rollback target also meets the release policy. Keep automated deployment paused during a release hold.

After an authorized switch, repeat the public route checks and verify service health. Keep logs free of credentials and personal information. If a check fails, follow the controlled rollback procedure in the hosting guide.
