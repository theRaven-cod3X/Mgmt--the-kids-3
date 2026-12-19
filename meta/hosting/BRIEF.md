# Brief for the hosting assistant

Paste this into Hostinger's AI assistant (or give it to whoever sets up the server). It does not hold a secret.

---

Hello. Please set up my project on my Hostinger VPS. Everything you need is public in
https://github.com/theRaven-cod3X/Mgmt--the-kids-3, in `meta/hosting/README.md` (the plan) and
`deploy/HOSTINGER.md` (the detailed guide).

1. **DNS.** For each of gameoflife.digital, malign.io, malign.me, malign.tech and malign.shop, set an `A @` and an
   `A *` record to my VPS's IPv4 address (and AAAA if the VPS has IPv6). Remove parking records that point elsewhere.
2. **Firewall.** If the VPS firewall in hPanel is on, allow TCP 22, 80, 443 and UDP 443.
3. **Server.** As root on the VPS:
   `apt-get update && apt-get install -y git python3 && git clone https://github.com/theRaven-cod3X/Mgmt--the-kids-3 /root/game-setup && cd /root/game-setup && bash deploy/handover.sh check && bash deploy/handover.sh plan`
   Show me the plan's output, then run `sudo bash deploy/handover.sh go`.
4. **Report back** the output of `bash deploy/handover.sh check` and which sites open with HTTPS.

Please do not ask me for passwords, API keys, wallet words or private keys, and do not store any. I add those
myself to `/etc/game/game.env` and `/etc/game/community.env`. Visitors must stay anonymous: please switch on no
access logs or analytics.

Thank you. R.P.T.P 🙏❤️
