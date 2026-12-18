#!/usr/bin/env python3
"""One step from a fresh VPS to the whole project running: the game, Pip's sites, the forum and the wiki with one
account, and the DAO's public wallets. Python 3.8+ standard library only. Run it once, as root, from a copy of the
repository (deploy/HOSTINGER.md says how to get one there):

  sudo python3 deploy/setup.py --domains "gameoflife.digital www.gameoflife.digital" \\
      --crossroads malign.io --kids malign.me --teens malign.tech --shop malign.shop \\
      --forum forum.gameoflife.digital --wiki wiki.gameoflife.digital \\
      --wallets /root/wallets-public.json --owner-wallets 0xYourMetaMaskAddress

Or put the same settings in a JSON file and run  sudo python3 deploy/setup.py --config /root/setup.json
Add --dry-run to see every step without changing anything (no root needed).

What it does, in order, stopping at the first problem:
  1. Checks the wallet file before anything else: the shape, and that nothing secret is in it. Keys are made
     offline (tools/wallets/wallets.py on your own computer); this server only ever holds public addresses.
  2. deploy/vps-setup.sh: the system, Node, Caddy with HTTPS, the game's service, deploys and backups.
  3. Checks every wallet's proof of control with the game's own code, then installs the file as
     /etc/game/wallets.json (root and the game only) and names it in the game's settings, with your back-office
     wallets (OFFICE_OWNER_WALLETS).
  4. deploy/community-setup.sh, when --forum or --wiki is given: Discourse and MediaWiki, signing in through the game.
  5. Restarts the game and checks that it answers, then lists what is still yours to do.
Every step is safe to run again. Secrets the scripts make (ADMIN_TOKEN, ACCOUNT_SECRET, the sign-in key) are made
on the server, kept in /etc/game, readable by root only, and never printed.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
GAME_ENV = '/etc/game/game.env'
WALLETS_TARGET = '/etc/game/wallets.json'
SITE_NAME = re.compile(r'^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$')
WALLET = re.compile(r'^(0x[0-9a-fA-F]{40}|cosmos1[02-9ac-hj-np-z]{38,58})$')

# The same rules the game uses (server/wallets.js): a field named like a secret, or a value shaped like one.
SECRET_NAMES = re.compile(r'private|secret|mnemonic|seed|words|xprv|passphrase|entropy|share', re.I)
SECRET_VALUES = [
    re.compile(r'^([a-z]+\s+){11,23}[a-z]+$'),             # 12 to 24 seed words
    re.compile(r'^(0x)?[0-9a-fA-F]{64}$'),                  # a raw 32-byte key
    re.compile(r'^[xyzt]prv[1-9A-HJ-NP-Za-km-z]{100,}$'),   # an extended private key
    re.compile(r'^[1-9A-HJ-NP-Za-km-z]{86,90}$'),           # a Solana secret key in base58
]


def say(text):
    print(text, flush=True)


def step(n, text):
    say(f'\n==> {n}. {text}')


def die(text):
    say(f'\nStopped: {text}')
    sys.exit(1)


def secret_in(node, path='file'):
    """Where a secret hides in a JSON value, or None."""
    if isinstance(node, dict):
        for key, value in node.items():
            if SECRET_NAMES.search(key):
                return f'a field named "{key}" in {path}'
            if key not in ('publicKey', 'proof') and isinstance(value, str) and any(r.match(value.strip()) for r in SECRET_VALUES):
                return f'a value under "{key}" in {path} that looks like a secret'
            found = secret_in(value, f'{path}.{key}')
            if found:
                return found
    elif isinstance(node, list):
        for i, value in enumerate(node):
            found = secret_in(value, f'{path}[{i}]')
            if found:
                return found
    return None


def read_wallets(path):
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except (OSError, ValueError) as error:
        die(f'{path} could not be read as JSON ({error}).')
    found = secret_in(data)
    if found:
        die(f'{path} holds {found}. Only the public file goes onto the server; keep the words and keys offline. '
            'Make the public file again with: python3 tools/wallets/wallets.py show-public')
    if not isinstance(data, dict) or data.get('format') != 'violent-night-wallets/v1' or not data.get('wallets'):
        die(f'{path} is not a violent-night-wallets/v1 file.')
    return data


def run(command, env_extra, dry):
    shown = ' '.join(f'{k}="{v}"' for k, v in env_extra.items() if v) + (' ' if env_extra else '') + ' '.join(command)
    say(f'    $ {shown}')
    if dry:
        return
    env = dict(os.environ)
    env.update({k: v for k, v in env_extra.items() if v})
    done = subprocess.run(command, env=env, cwd=REPO)
    if done.returncode != 0:
        die(f'{command[-1]} stopped (its own words are above). Fix that, then run this again: every step is safe to repeat.')


def set_setting(path, key, value, dry):
    """Update a single game setting without exposing the other lines, even during a rewrite."""
    say(f'    {key} in {path}')
    if dry:
        return
    with open(path, encoding='utf-8') as settings:
        st = os.fstat(settings.fileno())
        lines = settings.read().splitlines()
    out, done = [], False
    for line in lines:
        if line.startswith(key + '='):
            out.append(f'{key}={value}')
            done = True
        else:
            out.append(line)
    if not done:
        out.append(f'{key}={value}')
    # Create privately from the first byte, even when root's umask allows group reads.
    tmp = tempfile.NamedTemporaryFile('w', encoding='utf-8', dir=os.path.dirname(path), delete=False)
    try:
        with tmp:
            tmp.write('\n'.join(out) + '\n')
            os.fchown(tmp.fileno(), st.st_uid, st.st_gid)
            os.fchmod(tmp.fileno(), st.st_mode & 0o600)
        os.replace(tmp.name, path)
    finally:
        if os.path.exists(tmp.name):
            os.unlink(tmp.name)


def install_wallets(source, dry):
    say(f'    {source} -> {WALLETS_TARGET} (owner root, group game, mode 640)')
    if dry:
        return
    shutil.copyfile(source, WALLETS_TARGET + '.new')
    try:
        import grp
        gid = grp.getgrnam('game').gr_gid
    except (ImportError, KeyError):
        gid = 0
    os.chown(WALLETS_TARGET + '.new', 0, gid)
    os.chmod(WALLETS_TARGET + '.new', 0o640)
    os.replace(WALLETS_TARGET + '.new', WALLETS_TARGET)


def wait_for_game(dry, wallets):
    if dry:
        say('    (would wait for http://127.0.0.1:8080/api/chain and /api/dao/wallets)')
        return
    for _ in range(30):
        try:
            with urllib.request.urlopen('http://127.0.0.1:8080/api/chain', timeout=3) as r:
                if r.status == 200:
                    break
        except OSError:
            time.sleep(2)
    else:
        die('The game does not answer on 127.0.0.1:8080. Look with: journalctl -u game -n 50')
    if wallets:
        try:
            with urllib.request.urlopen('http://127.0.0.1:8080/api/dao/wallets', timeout=5) as r:
                count = len(json.load(r).get('wallets', []))
            say(f'    the game publishes {count} public wallets at /api/dao/wallets')
        except urllib.error.HTTPError:
            # The game publishes the file only when its SHA-256 is WALLETS_SHA256 in public/config.js (in the repository).
            say('    the wallets are installed but not published yet: commit the WALLETS_SHA256 line that')
            say('    scripts/check-wallets.mjs printed above, let it deploy, and they appear at /api/dao/wallets.')


def first(names):
    """The main name of a setting: its first name without www."""
    parts = (names or '').replace(',', ' ').lower().split()
    return parts[0][4:] if parts and parts[0].startswith('www.') else (parts[0] if parts else '')


def age_subdomains(domains, a):
    """Each age on its own domain, with the subdomains that lead there. Kids: the kids' domain (malign.me); teenagers:
    the teenagers' (malign.tech); adults and seniors: the game's (gameoflife.digital). The crossroads (malign.io) and
    the shop (malign.shop) get kids., teens., adults. and seniors. names that only forward. A forward never sends a
    kid's name to the adults' site."""
    game, kids, teens = first(domains), first(a.kids), first(a.teens)
    cross, shop = first(a.crossroads), first(a.shop)
    out = {'SHOP_KIDS': f'shop.{kids}' if kids else '', 'SHOP_TEENS': f'shop.{teens}' if teens else '', 'SHOP_ADULTS': f'shop.{game}'}
    targets = {'kids': f'https://{kids}' if kids else '', 'teens': f'https://{teens}' if teens else '',
               'adults': f'https://{game}', 'seniors': f'https://{game}/?slow=1'}
    shops = {'kids': out['SHOP_KIDS'], 'teens': out['SHOP_TEENS'], 'adults': out['SHOP_ADULTS'],
             'seniors': out['SHOP_ADULTS'] + '/?slow=1'}
    links = [f'seniors.{game}>https://{game}/?slow=1']
    for base, where in ((cross, targets), (shop, {k: f'https://{v}' if v else '' for k, v in shops.items()})):
        if base:
            links += [f'{age}.{base}>{to}' for age, to in where.items() if to]
    out['AGE_LINKS'] = ' '.join(links)
    return out


def main(argv=None):
    p = argparse.ArgumentParser(description='One step from a fresh VPS to the whole project running.')
    p.add_argument('--config', help='a JSON file with the settings below (names without the dashes, e.g. "domains")')
    p.add_argument('--domains', help='the game\'s names, e.g. "gameoflife.digital www.gameoflife.digital"')
    for site in ('crossroads', 'kids', 'teens', 'shop', 'redirects'):
        p.add_argument('--' + site, help=f'names of the {site} site (optional)')
    p.add_argument('--forum', help='the forum\'s name, e.g. forum.gameoflife.digital (needs about 4 GB of memory and SMTP)')
    p.add_argument('--wiki', help='the wiki\'s name, e.g. wiki.gameoflife.digital')
    p.add_argument('--wallets', help='the PUBLIC wallet file made offline by tools/wallets/wallets.py')
    p.add_argument('--owner-wallets', help='your back-office wallets, comma-separated (0x… and/or cosmos1…)')
    p.add_argument('--age-subdomains', action='store_true',
                   help='give each age its own subdomains: shop.<kids>, shop.<teens>, shop.<game>, seniors.<game>, and '
                        'kids./teens./adults./seniors. on the crossroads and the shop that forward to each age\'s own site')
    p.add_argument('--harden-ssh', action='store_true', help='allow SSH keys only (once key login works for you)')
    p.add_argument('--dry-run', action='store_true', help='show every step and change nothing')
    p.add_argument('--list-hosts', action='store_true', help='print just the configured DNS names, including all age aliases')
    a = p.parse_args(argv)
    if a.config:
        try:
            with open(a.config, encoding='utf-8') as f:
                given = json.load(f)
        except (OSError, ValueError) as error:
            die(f'{a.config}: {error}')
        found = secret_in(given)
        if found:
            die(f'{a.config} holds {found}. No secret belongs in the setup file.')
        for key, value in given.items():
            name = key.replace('-', '_')
            if hasattr(a, name) and getattr(a, name) in (None, False):
                setattr(a, name, value)
    dry = a.dry_run

    domains = ' '.join((a.domains or '').replace(',', ' ').lower().split())
    if not domains:
        die('--domains is needed, e.g. --domains "gameoflife.digital www.gameoflife.digital".')
    ages = age_subdomains(domains, a) if a.age_subdomains else {}
    names = domains.split() + [host.lower() for host in (a.forum, a.wiki) if host]
    for setting in (a.crossroads, a.kids, a.teens, a.shop, a.redirects):
        names.extend((setting or '').replace(',', ' ').lower().split())
    names.extend(ages[key] for key in ('SHOP_KIDS', 'SHOP_TEENS', 'SHOP_ADULTS') if ages.get(key))
    names.extend(link.split('>', 1)[0] for link in ages.get('AGE_LINKS', '').split())
    for name in names:
        if not SITE_NAME.fullmatch(name):
            die(f'"{name}" is not a site name: plain names, no https:// and no slashes.')
        if names.count(name) != 1:
            die(f'"{name}" has more than one role. Each host needs one destination.')
    if a.list_hosts:
        print('\n'.join(names))
        return
    owners = [w.strip() for w in (a.owner_wallets or '').split(',') if w.strip()]
    for w in owners:
        if not WALLET.match(w):
            die(f'"{w}" is not an 0x… or cosmos1… address.')
    if not dry:
        if os.geteuid() != 0:
            die('Run it as root: sudo python3 deploy/setup.py …  (or add --dry-run to look first).')
        if not os.path.exists('/etc/os-release') or not re.search(r'^ID(_LIKE)?=.*(debian|ubuntu)', open('/etc/os-release').read(), re.M):
            die('This is for Ubuntu and Debian servers.')
    for needed in ('deploy/vps-setup.sh', 'deploy/community-setup.sh', 'scripts/check-wallets.mjs', 'tools/wallets/wallets.py', 'server/server.js'):
        if not os.path.exists(os.path.join(REPO, needed)):
            die(f'{needed} is missing. Run this from a full copy of the repository.')

    say('One step: the game, Pip\'s sites' + (', the forum and the wiki' if (a.forum or a.wiki) else '') + (', the DAO\'s public wallets' if a.wallets else '') + '.'
        + (' DRY RUN: nothing is changed.' if dry else ''))

    step(1, 'The wallet file: public addresses only')
    wallets = None
    if a.wallets:
        wallets = read_wallets(a.wallets)
        say(f'    {len(wallets["wallets"])} public wallets, nothing secret in the file.')
    else:
        say('    none given: the DAO\'s wallets stay unpublished (add --wallets later and run this again).')

    if ages:
        say('    Each age on its own site (add these names in Hostinger\'s DNS zone, see deploy/HOSTINGER.md):')
        for key in ('SHOP_KIDS', 'SHOP_TEENS', 'SHOP_ADULTS'):
            if ages.get(key):
                say(f'      {ages[key]}  (the shop, {key[5:].lower()} only)')
        for link in ages.get('AGE_LINKS', '').split():
            say(f'      {link.replace(">", "  ->  ")}')

    step(2, 'The server, the game and Pip\'s sites (deploy/vps-setup.sh)')
    run(['bash', 'deploy/vps-setup.sh'], {'DOMAINS': domains, 'CROSSROADS': a.crossroads or '', 'KIDS': a.kids or '', 'TEENS': a.teens or '',
                                          'SHOP': a.shop or '', 'REDIRECTS': a.redirects or '', 'HARDEN_SSH': '1' if a.harden_ssh else '',
                                          **ages}, dry)

    step(3, 'The DAO\'s wallets and your back office')
    if wallets:
        # Two separate checks of every address and proof: the offline tool's own (Python) and the server's (Node).
        run(['python3', '-I', 'tools/wallets/wallets.py', 'verify', a.wallets], {}, dry)
        run(['node', 'scripts/check-wallets.mjs', a.wallets], {}, dry)
        install_wallets(a.wallets, dry)
        set_setting(GAME_ENV, 'WALLETS_FILE', WALLETS_TARGET, dry)
    if owners:
        set_setting(GAME_ENV, 'OFFICE_OWNER_WALLETS', ','.join(owners), dry)
        set_setting(GAME_ENV, 'OFFICE_DOMAIN', domains.split()[0], dry)
    if not wallets and not owners:
        say('    nothing to do.')

    step(4, 'The forum and the wiki, one account through the game (deploy/community-setup.sh)')
    if a.forum or a.wiki:
        run(['bash', 'deploy/community-setup.sh'], {'FORUM': a.forum or '', 'WIKI': a.wiki or '', 'GAME': domains.split()[0]}, dry)
    else:
        say('    not asked for (add --forum and --wiki).')

    step(5, 'The game answers')
    if not dry:
        subprocess.run(['systemctl', 'restart', 'game'])
    wait_for_game(dry, bool(wallets))

    say('\nDone. Still yours to do, once:')
    say('  - DNS: every name above points at this server (Caddy then gets the HTTPS certificates by itself).')
    if not owners:
        say('  - The back office: run again with --owner-wallets <your MetaMask address>.')
    say('  - OpenAI: accept its data processing terms, then set OPENAI_API_KEY and OPENAI_MODEL in /etc/game/game.env.')
    say('    Review both model prices and spending limits first. See deploy/HOSTINGER.md, Part 2, for Pip and optional Firebase memory.')
    if a.forum:
        say('  - The forum: the SMTP lines in /etc/game/community.env, then run this again. For Pip\'s other voice, deploy/COMMUNITY.md.')
    say('  - The privacy mailbox privacy@<your domain>, and two real phones to try everything on.')


if __name__ == '__main__':
    main()
