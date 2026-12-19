# Adult DAO entrances

The desk lives at `https://gameoflife.digital/dao.html#desk`. Keep sign-in, wallet checks and the API on the existing adult game origin. The desk applies the same adult checks on every direct visit. A room fragment or `slow=1` selects a view and grants no permissions.

## Routing

| Entrance | Destination |
| --- | --- |
| `gameoflife.digital/dao` or `www.gameoflife.digital/dao` | `/dao.html#desk` on the canonical game host |
| `/dao/desk`, `/dao/motions`, `/dao/assembly`, `/dao/senate`, `/dao/imperator`, `/dao/account` on either game host | The corresponding section of `/dao.html` |
| `dao.gameoflife.digital/`, `community.gameoflife.digital/` | `/dao.html#desk` |
| `senate.gameoflife.digital/` | `/dao.html#senate` |
| `/motions`, `/assembly`, `/senate`, `/imperator`, `/account`, `/desk` on any enabled alias | The corresponding section of `/dao.html` |

Aliases also accept the listed `/dao` paths and `/dao.html`. Each alias works over HTTP and HTTPS with an explicit GET or HEAD redirect. Other methods and unknown paths return 404. The alias has no upstream, login handler, cookie setter or file server. Every destination is fixed, including a fragment so a browser cannot inherit one from the source URL. A `slow=1` query selects the literal `?slow=1` before the fragment. All other query data is dropped. Existing senior shortcuts such as `https://seniors.gameoflife.digital/dao/assembly` get the same larger view through the adult game origin.

The optional hosts are separate from the adult community page, forum, wiki and youth sites. Leave them out of authentication redirect lists, allowed origins, `DOMAINS`, `AGE_LINKS` and every other hosting role. Use host-only cookies if a separate service needs cookies. Browsers can send their own destination cookies independently of any redirect.

## VPS preparation and rollback

1. Confirm the approved release serves the desk and its assets on the adult game origin. The example `deploy/Caddyfile` includes the clean game paths only. Other game domains stay unchanged.
2. Select the aliases you actually own. In the Hostinger DNS zone for `gameoflife.digital`, add an A record to the same VPS for each selected label (`dao`, `community`, `senate`). Add AAAA only for a working IPv6 address on this VPS. Each optional `www.dao`, `www.community` or `www.senate` also needs its own DNS record, such as a CNAME to its matching alias. Check existing records and services for conflicts first. Confirm ports 80 and 443 reach Caddy and wait for DNS to resolve.
3. Preview the generated routing locally in the reviewed checkout. This helper only prints the configuration. The example below uses the basic game settings and omits the other production hosts.

   ```sh
   bash -c 'source deploy/vps-setup.sh
     render_caddyfile "gameoflife.digital www.gameoflife.digital" 8080 "" "" "" "" "" "" "" "" "" "dao.gameoflife.digital community.gameoflife.digital senate.gameoflife.digital"' |
     caddy adapt --adapter caddyfile --config - >/dev/null
   ```

4. After release approval and a backup of the existing Caddyfile and deploy configuration, use the reviewed VPS setup procedure in [HOSTINGER.md](HOSTINGER.md). Set `DAO_DOMAINS="dao.gameoflife.digital community.gameoflife.digital senate.gameoflife.digital"` in front of the normal `bash deploy/vps-setup.sh` invocation, listing only the names selected in step 2. Add any selected `www` names explicitly. Preserve all existing hosting settings. The installer remembers the list in `/etc/game/deploy.conf`. Omitting it reuses that list. Running the installer affects services beyond Caddy, so review the complete plan first.
5. For rollback, restore the previous approved list through the same procedure. Explicit `DAO_DOMAINS=""` removes all optional aliases. Verify routing and certificate coverage before retiring their DNS records. Keep the prior configuration available in case Caddy validation or reload fails.

## Verification

Run the offline routing tests with Bash, Node and Caddy on PATH.

```sh
node --test test/dao-domains.test.js test/domain-routes.test.js
```

After an approved rollout, validate Caddy and inspect the first response without following redirects. Use synthetic values only.

```sh
caddy validate --config /etc/caddy/Caddyfile
curl -sSI 'https://dao.gameoflife.digital/motions?slow=1&probe=discard'
curl -sSI 'https://senate.gameoflife.digital/'
curl -sSI 'https://community.gameoflife.digital/api/dao'
curl -sS -X POST -D - -o /dev/null 'https://dao.gameoflife.digital/'
```

Expect 302 to `https://gameoflife.digital/dao.html?slow=1#motions` and `https://gameoflife.digital/dao.html#senate`, then two 404 responses without a Location header. Confirm `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and no Set-Cookie on redirects. In a clean browser verify the adult entry check, room selection, larger view, refresh and Back. Confirm the existing DAO book and its edition manifest still open.
