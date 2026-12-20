# Brief for the hosting assistant

[Hosting baseline](README.md) · [DAO review](../analysis/DAO-REVIEW.md) · [Analysis index](../README.md)

Paste this into Hostinger's AI assistant (or give it to whoever sets up the server). It does not hold a secret.

---

Please prepare my Hostinger VPS using the approved release of
https://github.com/theRaven-cod3X/Mgmt--the-kids-3. Follow trusted copies of `meta/hosting/README.md`
and `deploy/HOSTINGER.md`. Stop and report missing prerequisites. Keep production unchanged during review.

1. **DNS.** Compare all 31 configured names with the approved VPS. Check `raven` on all five
   domains and both `crypto` and `dao` in gameoflife.digital. Save the current zone privately. Report
   conflicts without changing mail records, TXT records or nameservers. Use
   `bash deploy/handover.sh raven` for the six static site blocks and `bash deploy/handover.sh dao`
   for the adult shortcut. It redirects to `https://gameoflife.digital/dao.html` and preserves only
   `?slow=1`. Keep the private notes offline.
2. **Firewall.** If the VPS firewall in hPanel is on, check access for TCP 22, 80, 443 and UDP 443.
3. **Server.** Follow `deploy/HOSTINGER.md#verified-setup` on every run. Use a fresh root-owned clone under
   `/root` and the independently approved full SHA. Before checkout or running repository files, use
   `git verify-commit` with the administrator's trusted SSH keys in `/etc/game/allowed_signers`.
   In that verified checkout run `bash deploy/handover.sh check` and `bash deploy/handover.sh plan`.
4. **Release.** Wait for approval of the plan, signed DAO approval for that exact SHA, backups, verified
   private EU book restore and all release checks before any live change. Keep existing SSH access and the
   deployment pause with `HARDEN_SSH=0 AUTO_DEPLOY=0 bash deploy/handover.sh go` only after approval.
   If history diverges, stop and follow the recovery section in `deploy/HOSTINGER.md`.
5. **Report** check results, blockers and HTTPS status only. Keep addresses and raw logs private.

Never ask for secrets or wallet addresses in chat. I provision service credentials privately. Wallet recovery
words and private signing keys stay offline. Keep access logs and analytics off.

Thank you. R.P.T.P 🙏❤️
