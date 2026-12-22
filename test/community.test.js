// The community home: deploy/community-setup.sh (Discourse and MediaWiki next to the game) and
// scripts/charter-to-wiki.mjs (the Charter as wiki pages). Nothing here installs anything: the script's pieces are
// read in and called one by one, the way test/deploy.test.js checks vps-setup.sh. No root, no network, no Docker.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { charterPages, inline, markdownToWikitext, pagesHash, splitCharter, toImportXml, partTitle } from '../scripts/charter-to-wiki.mjs';
import { PLACES } from '../scripts/lands.mjs';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SETUP = path.join(REPO, 'deploy', 'community-setup.sh');
const VPS = path.join(REPO, 'deploy', 'vps-setup.sh');
const TEMPLATE = path.join(REPO, 'deploy', 'wiki', 'LocalSettings.template.php');
const CHARTER = readFileSync(path.join(REPO, 'docs', 'CHARTER.md'), 'utf8');

const has = (tool) => process.platform !== 'win32' && spawnSync('bash', ['-c', `command -v ${tool}`], { stdio: 'ignore' }).status === 0;
const newBash = process.platform !== 'win32' && spawnSync('bash', ['-c', '(( BASH_VERSINFO[0] > 4 || (BASH_VERSINFO[0] == 4 && BASH_VERSINFO[1] >= 4) ))'], { stdio: 'ignore' }).status === 0;
const noBash = newBash ? false : 'needs bash 4.4 or newer';
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
const cleanEnv = () => {
  const env = { ...process.env };
  for (const name of ['FORUM', 'WIKI', 'FORCE', 'REBUILD', 'MW_BRANCH', 'MW_VERSION', 'MW_SHA256']) delete env[name];
  return env;
};
// Reads the script in without running it, then calls one of its functions with the given arguments (never through
// a shell string, so a value with quotes in it reaches the function as it is).
const call = (fn, ...args) => spawnSync('bash', ['-c', 'source "$1"; shift; "$@"', 'helper', SETUP, fn, ...args], { encoding: 'utf8', env: cleanEnv() });
const run = (args = [], env = {}) => {
  const done = spawnSync('bash', [SETUP, ...args], { encoding: 'utf8', env: { ...cleanEnv(), ...env }, timeout: 30_000 });
  return { code: done.status, out: `${done.stdout}${done.stderr}` };
};
const HEX64 = 'ab'.repeat(32);

describe('community-setup.sh', { skip: noBash }, () => {
  test('is valid bash, and explains itself', () => {
    const syntax = spawnSync('bash', ['-n', SETUP], { encoding: 'utf8' });
    assert.equal(syntax.status, 0, syntax.stderr);
    const help = run(['--help']);
    assert.equal(help.code, 0, help.out);
    assert.match(help.out, /FORUM="forum\.gameoflife\.digital" WIKI="wiki\.gameoflife\.digital"/);
    assert.notEqual(run(['--nonsense']).code, 0);
  });

  test('refuses to run without root', { skip: !isRoot || has('setpriv') ? false : 'needs setpriv to drop root' }, () => {
    // As root (a test machine), run it as the user "nobody", from a copy that user can read.
    let script = SETUP;
    let wrap = [];
    let dir = null;
    if (isRoot) {
      dir = mkdtempSync(path.join(tmpdir(), 'vn-community-'));
      chmodSync(dir, 0o755);
      script = path.join(dir, 'community-setup.sh');
      copyFileSync(SETUP, script);
      chmodSync(script, 0o755);
      wrap = ['setpriv', '--reuid=65534', '--regid=65534', '--clear-groups'];
    }
    try {
      const done = spawnSync(wrap[0] ?? 'bash', [...wrap.slice(1), ...(wrap.length ? ['bash'] : []), script], {
        encoding: 'utf8', env: { ...cleanEnv(), FORUM: 'forum.gameoflife.digital', WIKI: 'wiki.gameoflife.digital' }, cwd: tmpdir() });
      assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
      assert.match(done.stderr, /must run as root/);
    } finally {
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  // Only where nothing is remembered yet and the test runs as root: then the settings check is the first refusal.
  const settingsSkip = !isRoot ? 'needs root (the root check comes first)' : existsSync('/etc/game/community.conf') ? 'this machine already has community settings' : false;
  test('refuses without FORUM and WIKI, and refuses names that are not plain site names', { skip: settingsSkip }, () => {
    const none = run();
    assert.equal(none.code, 1, none.out);
    assert.match(none.out, /FORUM and WIKI are not set/);
    const off = run([], { FORUM: 'off', WIKI: 'off' });
    assert.match(off.out, /FORUM and WIKI are not set/);
    for (const bad of ['https://forum.gameoflife.digital', 'forum.gameoflife.digital {', 'localhost']) {
      const done = run([], { FORUM: bad });
      assert.equal(done.code, 1, done.out);
      assert.match(done.out, /is not a site name/, bad);
    }
    const same = run([], { FORUM: 'x.gameoflife.digital', WIKI: 'x.gameoflife.digital' });
    assert.match(same.out, /the same name/);
    assert.equal(existsSync('/etc/game/community.conf'), false); // a refusal changes nothing
  });

  test('the forum needs about 4 GB of memory', () => {
    const enough = (kb) => call('ram_enough', String(kb)).status === 0;
    assert.equal(enough(4_015_000), true); // a "4 GB" server
    assert.equal(enough(8_000_000), true);
    assert.equal(enough(2_000_000), false);
    assert.equal(enough(0), false);
    assert.equal(enough('lots'), false);
  });

  test('the Raven shortcut is optional on each installed service and limited to the two Pip hosts', () => {
    for (const [fn, site, args, section] of [['render_forum_caddy','forum.gameoflife.digital',['8090'],'community'],
        ['render_wiki_caddy','wiki.gameoflife.digital',['/opt/wiki','/run/php/wiki-fpm.sock'],'guide']]) {
      assert.doesNotMatch(call(fn,site,...args).stdout, /raven|crypto\.gameoflife\.digital/);
      assert.doesNotMatch(call(fn,'other.example',...args,'1').stdout, /raven|crypto\.gameoflife\.digital/);
      const on = call(fn,site,...args,'1');
      assert.equal(on.status,0,on.stderr);
      for (const prefix of ['raven', 'crypto']) assert.ok(on.stdout.includes('"https://' + prefix + '.gameoflife.digital/#' + section + '" 302'));
    }
    const args = [TEMPLATE,'wiki.gameoflife.digital',HEX64,'0123456789abcdef','','',''];
    const enabled = call('render_localsettings',...args,'1');
    assert.equal(enabled.status,0);
    assert.ok(enabled.stdout.includes("if ( 'true' === 'true' )"));
    assert.ok(enabled.stdout.includes("'href' => '/raven.html', 'rel' => 'noreferrer'"));
    assert.ok(call('render_localsettings',...args).stdout.includes("if ( 'false' === 'true' )"));
  });

  test('the Caddy blocks carry the same security headers as the rest, keep no log, and hide the wiki\'s insides', () => {
    const forum = call('render_forum_caddy', 'forum.gameoflife.digital', '8090');
    assert.equal(forum.status, 0, forum.stderr);
    const wiki = call('render_wiki_caddy', 'wiki.gameoflife.digital', '/opt/wiki', '/run/php/wiki-fpm.sock');
    assert.equal(wiki.status, 0, wiki.stderr);
    for (const block of [forum.stdout, wiki.stdout]) {
      assert.match(block, /Strict-Transport-Security "max-age=31536000"/);
      assert.match(block, /-Server/);
      assert.match(block, /X-Content-Type-Options nosniff/);
      assert.match(block, /Referrer-Policy /);
      assert.match(block, /Permissions-Policy "camera=\(\), microphone=\(\), geolocation=\(\), payment=\(\)"/);
      assert.match(block, /encode zstd gzip/);
      assert.doesNotMatch(block, /^\s*log\b/m); // no access log: no visitor's address is written down
      // the braces are balanced, so Caddy reads it as one block
      assert.equal((block.match(/\{/g) ?? []).length, (block.match(/\}/g) ?? []).length);
    }
    assert.match(forum.stdout, /^forum\.gameoflife\.digital \{$/m);
    assert.match(forum.stdout, /reverse_proxy 127\.0\.0\.1:8090 \{/); // the container is reached on this machine only
    assert.match(forum.stdout, /^\t\tdefer$/m);
    assert.match(wiki.stdout, /^wiki\.gameoflife\.digital \{$/m);
    assert.match(wiki.stdout, /Content-Security-Policy "default-src 'self';[^"]*frame-ancestors 'none'/);
    assert.doesNotMatch(wiki.stdout, /Content-Security-Policy "[^"]*https?:/); // nothing from another site
    const hidden = /@hidden path ([^\n]+)/.exec(wiki.stdout)?.[1].split(' ') ?? [];
    for (const path of ['/LocalSettings.php', '/data', '/data/*', '/maintenance/*', '/includes/*', '/vendor/*', '*.sqlite', '/mw-config/*']) assert.ok(hidden.includes(path), path);
    assert.match(wiki.stdout, /respond @hidden 404/);
    assert.match(wiki.stdout, /not path \/index\.php \/index\.php\/\* \/load\.php \/api\.php/);
    assert.match(wiki.stdout, /root \* \/opt\/wiki\/current/);
    assert.match(wiki.stdout, /php_fastcgi unix\/\/run\/php\/wiki-fpm\.sock/);
  });

  test('the game\'s Caddyfile reads the community blocks with the same line the community script checks for', () => {
    const rendered = spawnSync('bash', ['-c', 'source "$1" && render_caddyfile gameoflife.digital 8080', 'helper', VPS], { encoding: 'utf8' });
    assert.equal(rendered.status, 0, rendered.stderr);
    const line = spawnSync('bash', ['-c', 'source "$1" && printf %s "$CADDY_IMPORT"', 'helper', SETUP], { encoding: 'utf8' }).stdout;
    assert.equal(line, 'import /etc/caddy/community.d/*.caddy');
    assert.ok(rendered.stdout.split('\n').includes(line));
    assert.ok(readFileSync(path.join(REPO, 'deploy', 'Caddyfile'), 'utf8').split('\n').includes(line));
  });

  test('the forum\'s app.yml: behind Caddy, on 127.0.0.1 only, no certificate of its own, e-mail quoted safely', () => {
    const args = ['forum.gameoflife.digital', '8090', 'owner@example.invalid', 'smtp.example.invalid', '587', 'apikey', 'pa"ss\\word $x', 'true', 'gameoflife.digital', 'noreply@gameoflife.digital'];
    const yml = call('render_app_yml', ...args, '1');
    assert.equal(yml.status, 0, yml.stderr);
    assert.match(yml.stdout, /^ {2}- "127\.0\.0\.1:8090:80"$/m);
    assert.doesNotMatch(yml.stdout, /^ {2}- "(?:80|443):/m); // never the public ports: Caddy has them
    assert.doesNotMatch(yml.stdout, /^ {2}- "templates\/web\.(?:ssl|letsencrypt)/m);
    assert.doesNotMatch(yml.stdout, /LETSENCRYPT/);
    assert.match(yml.stdout, /DISCOURSE_HOSTNAME: "forum\.gameoflife\.digital"/);
    assert.match(yml.stdout, /DISCOURSE_DEVELOPER_EMAILS: "owner@example\.invalid"/);
    assert.match(yml.stdout, /DISCOURSE_SMTP_PASSWORD: "pa\\"ss\\\\word \$x"/);
    assert.doesNotMatch(yml.stdout, /DISCOURSE_MAXMIND/); // no lookups of where a visitor is
    assert.match(yml.stdout, /set_real_ip_from 172\.16\.0\.0\/12;/);
    for (const rendered of [yml.stdout, call('render_app_yml', ...args, '0').stdout]) {
      assert.ok(rendered.includes('filename: "/etc/nginx/conf.d/discourse.conf"'));
      assert.ok(rendered.includes('from: access_log /var/log/nginx/access.log log_discourse;'));
      assert.match(rendered, /^ +access_log off;$/m);
      assert.match(rendered, /^ +error_log \/dev\/null crit;$/m);
      assert.ok(rendered.includes('filename: "/etc/nginx/nginx.conf"'));
    }
    assert.match(yml.stdout, /docker_manager\.git/);
    assert.doesNotMatch(call('render_app_yml', ...args, '0').stdout, /docker_manager|hooks:/);
  });

  test('forum nginx checks the server block and every include, without replaying the dump', () => {
    const safe = [
      '# configuration file /etc/nginx/nginx.conf:', 'error_log /dev/null crit;', 'http {', '  access_log off;', '}',
      '# configuration file /etc/nginx/conf.d/discourse.conf:', 'server {', '  access_log off; # server',
      '  error_log /dev/null crit;', '  set_real_ip_from 172.16.0.0/12;', '  real_ip_header X-Forwarded-For;',
      '  location /srv/status {', '    access_log off;', '  }', '}', '# configuration file /etc/nginx/extra.conf:'
    ].join('\n');
    const check = (input) => {
      const result = spawnSync('bash', ['-c', 'source "$1"; check_forum_nginx', 'helper', SETUP], { encoding: 'utf8', env: cleanEnv(), input });
      assert.equal(result.stdout + result.stderr, '');
      return result.status;
    };
    assert.equal(check(safe), 0);
    for (const bad of ['', safe.replace('access_log off; # server', ''), safe.replace('real_ip_header', '# removed'),
      safe.replace('access_log off;', ''), safe.replace('error_log /dev/null crit;', ''),
      safe.replace('discourse.conf', 'moved.conf'), safe.replace('crit;', 'warn;'),
      safe + '\naccess_log /var/log/example;', safe + '\nerror_log stderr crit;', safe + '\nlocation / { access_log /tmp/test; }']) {
      assert.notEqual(check(bad), 0);
    }
  });

  test('forum address cleanup requires a successful preflight before scheduling bounded updates', () => {
    const source = readFileSync(SETUP, 'utf8');
    assert.ok(source.includes('verify_setup_checkout "$REPO_DIR" /etc/game'));
    assert.ok(source.includes('"$(readlink -f /opt/game/current)" == "/opt/game/releases/$setup_sha"'));
    assert.match(source, /if ! docker exec app nginx -T 2>\/dev\/null \| check_forum_nginx; then\n +die/);
    assert.match(source, /FORUM_IP_CLEANUP=check .*runner -[\s\S]*?\|\| die [\s\S]*?enable --now community-forum-privacy\.timer/);
    assert.ok(source.includes('OnCalendar=*-*-* 02:15:00 UTC'));
    assert.ok(source.includes('StandardInput=file:/usr/local/lib/community-forum-privacy.rb'));
    assert.ok(source.includes('docker exec -i -u discourse -w /var/www/discourse -e FORUM_IP_CLEANUP=apply app bundle exec rails runner -'));
    assert.ok(call('render_forum_settings').stdout.includes('set(:keep_old_ip_address_count, 0)'));
    const job = readFileSync(path.join(REPO, 'deploy', 'forum-privacy.rb'), 'utf8');
    for (const field of ['registration_ip_address', 'COALESCE(last_seen_at, created_at)', 'user_auth_tokens', 'rotated_at',
      'user_auth_token_logs', 'user_histories', 'topic_link_clicks', 'user_ip_address_histories']) assert.ok(job.includes(field), field);
    assert.ok(job.includes('field.type == type && field.null'));
    assert.ok(job.includes('return unless ENV["FORUM_IP_CLEANUP"] == "apply"'));
    assert.ok(job.includes('Time.now.utc - 86_400'));
    assert.ok(job.includes('eligible = rows.where("#{clock} < ?", cutoff)'));
    assert.ok(job.includes('limit(BATCH).pluck(:id)'));
    assert.ok(job.includes('eligible.where(id: ids).update_all(name => nil)'));
    assert.doesNotMatch(job.replace(/# .*$/gm, ""), /delete_all|destroy_all|TRUNCATE|UPDATE |DELETE FROM|DROP TABLE/i);
  });

  test('the sign-in secret stays off shared volumes and private runner output stays out of setup logs', () => {
    const source = readFileSync(SETUP, 'utf8');
    assert.doesNotMatch(source, /community-oidc\.rb|#\{e\.message\}|\$BASH_COMMAND/);
    const setup = source.slice(source.indexOf('setup_forum()'), source.indexOf('install_forum_rooms()'));
    for (const name of ['render_forum_settings', 'render_forum_oidc']) {
      assert.match(setup.slice(setup.indexOf(name)), /^[^|]+\|[^|]*rails runner - > \/dev\/null 2>&1 [^|]+\|\| die/);
    }
  });

  test('the forum\'s settings: adults-only question, no trackers, no Gravatar', () => {
    const rb = call('render_forum_settings').stdout;
    assert.match(rb, /label = "I am 18 or older"/);
    assert.match(rb, /field_type: "confirm"/);
    assert.match(rb, /for_all_users/);
    for (const line of ['set(:automatically_download_gravatars, false)', 'set(:external_system_avatars_enabled, false)', 'set(:ga_universal_tracking_code, "")',
      'set(:gtm_container_id, "")', 'set(:share_anonymized_statistics, false)', 'set(:login_required, false)', 'set(:force_https, true)', 'set(:enable_names, false)']) {
      assert.ok(rb.includes(line), line);
    }
    // a setting that this Discourse does not know is skipped, never forced
    assert.match(rb, /unless SiteSetting\.has_setting\?\(name\)/);
  });

  test('the wiki\'s LocalSettings.php: secrets filled in on the server only, readers welcome, writers need an account', () => {
    const template = readFileSync(TEMPLATE, 'utf8');
    assert.doesNotMatch(template, /\$wgSecretKey = '[0-9a-f]{16,}'/); // the template in the repository holds no secret
    const done = call('render_localsettings', TEMPLATE, 'wiki.gameoflife.digital', HEX64, '0123456789abcdef', 'https://forum.gameoflife.digital');
    assert.equal(done.status, 0, done.stderr);
    const php = done.stdout;
    assert.doesNotMatch(php.replace(/^#.*$/gm, ''), /@@/); // every place was filled in
    assert.match(php, new RegExp(`\\$wgSecretKey = '${HEX64}';`));
    assert.match(php, /\$wgServer = 'https:\/\/wiki\.gameoflife\.digital';/);
    assert.match(php, /\$golForumUrl = 'https:\/\/forum\.gameoflife\.digital';/);
    for (const line of ["$wgGroupPermissions['*']['read'] = true;", "$wgGroupPermissions['*']['edit'] = false;", "$wgGroupPermissions['*']['createpage'] = false;",
      "$wgGroupPermissions['user']['edit'] = true;", '$wgEnableUploads = false;', '$wgAllowExternalImages = false;', '$wgUseInstantCommons = false;',
      '$wgPingback = false;', "$wgDBtype = 'sqlite';", "$wgSQLiteDataDir = '/var/lib/wiki/data';", "$wgCaptchaTriggers['createaccount'] = true;"]) {
      assert.ok(php.includes(line), line);
    }
    assert.match(php, /I am 18 or older/);
    // a secret of the wrong form, or a name that is not a site name, writes nothing
    assert.notEqual(call('render_localsettings', TEMPLATE, 'wiki.gameoflife.digital', 'short', '0123456789abcdef', '').status, 0);
    assert.notEqual(call('render_localsettings', TEMPLATE, "wiki.example'; evil", HEX64, '0123456789abcdef', '').status, 0);
    assert.match(call('render_localsettings', TEMPLATE, 'wiki.gameoflife.digital', HEX64, '0123456789abcdef', '').stdout, /\$golForumUrl = '';/);
  });

  test('PHP accepts the wiki\'s settings files', { skip: has('php') ? false : 'needs php' }, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'vn-wiki-'));
    try {
      const files = {
        'LocalSettings.php': call('render_localsettings', TEMPLATE, 'wiki.gameoflife.digital', HEX64, '0123456789abcdef', 'https://forum.gameoflife.digital').stdout,
        'email.php': call('render_wiki_email', 'smtp.example.invalid', '587', 'user', "it's \\ tricky", 'gameoflife.digital', 'noreply@gameoflife.digital').stdout,
      };
      for (const [name, text] of Object.entries(files)) {
        writeFileSync(path.join(dir, name), text);
        const lint = spawnSync('php', ['-l', path.join(dir, name)], { encoding: 'utf8' });
        assert.equal(lint.status, 0, `${name}: ${lint.stdout}${lint.stderr}`);
      }
      // the password reaches PHP exactly as it was written
      const read = spawnSync('php', ['-r', `require '${path.join(dir, 'email.php')}'; echo $wgSMTP['password'];`], { encoding: 'utf8' });
      assert.equal(read.stdout, "it's \\ tricky");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('no secret is ever printed: the script only says where the secrets are', () => {
    const text = readFileSync(SETUP, 'utf8');
    for (const line of text.split('\n').filter((l) => /\b(say|note|warn|die|echo|printf)\b/.test(l))) {
      assert.doesNotMatch(line, /read_setting "\$ENV_FILE" (?:SMTP_PASSWORD|WIKI_ADMIN_PASSWORD|WIKI_SECRET_KEY|WIKI_UPGRADE_KEY)/, line);
    }
  });
});

describe('one account: the forum and the wiki sign in through the game', { skip: noBash }, () => {
  test('the list of sites, the forum\'s settings and the wiki\'s block are filled in, and odd values are refused', () => {
    const clients = call('render_oidc_clients', 'forum.gameoflife.digital', 'wiki.gameoflife.digital', HEX64, 'cd'.repeat(32));
    assert.equal(clients.status, 0, clients.stderr);
    const list = JSON.parse(clients.stdout);
    assert.deepEqual(list.map((c) => c.id), ['forum', 'wiki']);
    assert.equal(list[0].redirects[0], 'https://forum.gameoflife.digital/auth/oidc/callback');
    assert.equal(list[1].redirects[0], 'https://wiki.gameoflife.digital/wiki/Special:PluggableAuthLogin');
    assert.deepEqual(JSON.parse(call('render_oidc_clients', '', 'wiki.gameoflife.digital', '', 'cd'.repeat(32)).stdout).map((c) => c.id), ['wiki']);
    assert.notEqual(call('render_oidc_clients', 'forum.gameoflife.digital', '', 'short', '').status, 0);
    assert.notEqual(call('render_oidc_clients', 'forum"; evil', '', HEX64, '').status, 0);
    const ruby = call('render_forum_oidc', 'gameoflife.digital', HEX64);
    assert.equal(ruby.status, 0);
    for (const must of ['set(:openid_connect_enabled, true)', 'https://gameoflife.digital/.well-known/openid-configuration', 'set(:openid_connect_client_id, "forum")', 'set(:openid_connect_use_pkce, true)', 'set(:openid_connect_groups_claim, "groups")']) assert.ok(ruby.stdout.includes(must), must);
    assert.notEqual(call('render_forum_oidc', 'gameoflife.digital', 'nope').status, 0);
    const on = call('render_localsettings', TEMPLATE, 'wiki.gameoflife.digital', HEX64, '0123456789abcdef', '', 'https://gameoflife.digital', 'cd'.repeat(32)).stdout;
    assert.match(on, /\$golGameIssuer = 'https:\/\/gameoflife\.digital';/);
    assert.match(on, /'clientID' => 'wiki'/);
    assert.match(on, /'groupsyncs' => \[\s*\[ 'type' => 'mapped', 'map' => \[ 'dao-member' => \[ 'groups' => \[ 'dao-member' \] \] \] \]/, 'DAO members come into the wiki\'s group from the sign-in');
    const off = call('render_localsettings', TEMPLATE, 'wiki.gameoflife.digital', HEX64, '0123456789abcdef', '').stdout;
    assert.match(off, /\$golGameIssuer = '';/);
    assert.doesNotMatch(off.replace(/^#.*$/gm, ''), /@@/);
    assert.notEqual(call('render_localsettings', TEMPLATE, 'wiki.gameoflife.digital', HEX64, '0123456789abcdef', '', 'http://plain', '').status, 0);
  });
});

describe('no secrets in the repository', () => {
  test('the examples and templates have every secret empty', () => {
    const example = readFileSync(path.join(REPO, 'deploy', 'community.env.example'), 'utf8');
    for (const key of ['SMTP_PASSWORD', 'SMTP_USER_NAME', 'SMTP_ADDRESS', 'FORUM_ADMIN_EMAIL', 'WIKI_SECRET_KEY', 'WIKI_UPGRADE_KEY', 'WIKI_ADMIN_PASSWORD']) {
      assert.match(example, new RegExp(`^${key}=$`, 'm'), key);
    }
    // Nothing in deploy/ or scripts/ looks like a filled-in secret.
    const files = ['deploy', 'deploy/wiki', 'scripts'].flatMap((dir) => readdirSync(path.join(REPO, dir)).map((f) => path.join(REPO, dir, f)))
      .filter((f) => statSync(f).isFile());
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      assert.doesNotMatch(text, /^(?:SMTP_PASSWORD|WIKI_SECRET_KEY|WIKI_ADMIN_PASSWORD|WIKI_UPGRADE_KEY|DISCOURSE_SMTP_PASSWORD)=\S/m, file);
      assert.doesNotMatch(text, /\$wg(?:SecretKey|UpgradeKey) = '[0-9a-f]{16,}'/, file);
      assert.doesNotMatch(text, /DISCOURSE_SMTP_PASSWORD: "[^"$]/, file);
    }
  });
});

describe('the kids\', teenagers\' and shop pages never link to the community', () => {
  const COMMUNITY = /\b(?:forum|wiki)\.gameoflife\.digital|SITES\.(?:forum|wiki)\b/;
  // (owner, 15 Dec: every site has a page called Community.) On Pip's places the doors sit behind a guardian's
  // question in community.js; nothing else there, nor Pip's help card, points at the forum or the wiki.
  test('nothing in playground/ but the guardian\'s gate, nor any copy of Pip\'s help card, points at the forum or the wiki', () => {
    const files = readdirSync(path.join(REPO, 'playground')).filter((f) => f !== 'community.js').map((f) => path.join(REPO, 'playground', f))
      .concat(['crossroads', 'public'].flatMap((dir) => ['pip-help.js', 'pip-help.css'].map((f) => path.join(REPO, dir, f))))
      .filter((f) => existsSync(f) && statSync(f).isFile());
    assert.ok(files.some((f) => f.endsWith('kids.html')) && files.some((f) => f.endsWith('teens.html')) && files.some((f) => f.endsWith('shop.html')));
    for (const file of files) assert.doesNotMatch(readFileSync(file, 'utf8'), COMMUNITY, file);
  });

  test('the adults\' game shows the community only to a player who said they are an adult', () => {
    const app = readFileSync(path.join(REPO, 'public', 'app.js'), 'utf8');
    const uses = [...app.matchAll(/SITES\.(?:forum|wiki)\b/g)];
    assert.ok(uses.length >= 2);
    for (const use of uses) {
      const before = app.slice(Math.max(0, (use.index ?? 0) - 400), use.index);
      assert.match(before, /me && isAdult\(me\) \? card\(/);
    }
  });
});

describe('charter-to-wiki.mjs', () => {
  const pages = charterPages(CHARTER);
  const split = splitCharter(CHARTER);

  test('one page per Part, and the index first', () => {
    const numerals = [...CHARTER.matchAll(/^## Part ([IVXLC]+)\./gm)].map((m) => m[1]);
    assert.ok(numerals.length >= 10);
    assert.deepEqual(pages.map((p) => p.title), ['Charter', ...numerals.map(partTitle)]);
    assert.equal(split.parts.length, numerals.length);
    // the index lists every Part, in order
    const listed = [...pages[0].text.matchAll(/^# \[\[(Charter\/Part [IVXLC]+)\|/gm)].map((m) => m[1]);
    assert.deepEqual(listed, numerals.map(partTitle));
    for (const page of pages) assert.match(page.text, /docs\/CHARTER\.md/); // every page says it is a copy
  });

  test('every heading comes through, as a wiki heading on the right page', () => {
    /** @param {string} text */
    const plain = (text) => text.replace(/\*\*|`/g, '');
    for (const [n, part] of split.parts.entries()) {
      const page = pages[n + 1].text;
      assert.match(page, new RegExp(`^= ${part.heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} =$`, 'm'), part.heading);
      for (const line of part.body) {
        const h = /^(#{3,6})\s+(.*)$/.exec(line);
        if (!h) continue;
        const marks = '='.repeat(h[1].length - 1);
        assert.ok(page.includes(`\n${marks} ${plain(h[2])} ${marks}\n`), `${part.heading}: ${h[2]}`);
      }
    }
    for (const section of [...split.before, ...split.after]) assert.ok(pages[0].text.includes(`== ${section.heading} ==`), section.heading);
  });

  test('Markdown becomes wikitext: emphasis, lists, tables, links, and Part references', () => {
    assert.equal(inline('**One member, one vote.** *Draft*'), "'''One member, one vote.''' ''Draft''");
    assert.equal(inline('See [`public/governance.js`](../public/governance.js).'),
      'See [https://github.com/theRaven-cod3X/mgmt--the-kids-3/blob/main/public/governance.js <code>public/governance.js</code>].');
    assert.equal(inline('an emergency pause (Part XII)', { parts: new Set(['XII']) }), 'an emergency pause ([[Charter/Part XII|Part XII]])');
    assert.equal(inline('Part XII', { parts: new Set(['XII']), self: 'XII' }), 'Part XII'); // never a link to itself
    assert.equal(inline('a <b> [[x]] {{y}} ~~~~ | z'), 'a &lt;b> &#91;&#91;x]] &#123;&#123;y}} &#126;~~~ &#124; z'); // reader's text, not markup
    assert.equal(markdownToWikitext(['- one', '  - inner', '1. first', '2. second']), '* one\n** inner\n# first\n# second');
    assert.equal(markdownToWikitext(['| | Seat |', '|---:|---|', '| 1 | Mathematics |']),
      '{| class="wikitable"\n! style="text-align:right" |  !! Seat\n|-\n| style="text-align:right" | 1 || Mathematics\n|}');
    assert.equal(markdownToWikitext(['## A', '### B', 'text'], { shift: 1 }), '= A =\n== B ==\ntext');
    const seats = pages.find((p) => p.title === 'Charter/Part III')?.text ?? '';
    assert.match(seats, /^\| style="text-align:right" \| 2 \|\| Physics and astronomy \|\| Urania$/m);
  });

  test('the import file is well-formed XML, holds every page exactly, and only the date changes its bytes', () => {
    const xml = toImportXml(pages, { timestamp: '2026-12-15T12:00:00Z' });
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<mediawiki xmlns="http:\/\/www\.mediawiki\.org\/xml\/export-0\.11\/"/);
    // well-formed: every tag closes in order, and the text between tags holds no bare < or stray &
    const stack = [];
    const body = xml.replace(/^<\?xml[^>]*\?>/, '');
    let last = 0;
    for (const m of body.matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g)) {
      const between = body.slice(last, m.index);
      assert.doesNotMatch(between, /[<>]|&(?!(?:amp|lt|gt|quot|apos|#\d+);)/, between.slice(0, 80));
      last = (m.index ?? 0) + m[0].length;
      if (m[4]) continue;
      if (m[1]) assert.equal(stack.pop(), m[2]);
      else stack.push(m[2]);
    }
    assert.deepEqual(stack, []);
    assert.equal((xml.match(/<page>/g) ?? []).length, pages.length);
    assert.match(xml, /<timestamp>2026-12-15T12:00:00Z<\/timestamp>/);
    // each page's text comes back exactly, and its byte count is right
    const texts = [...xml.matchAll(/<text xml:space="preserve" bytes="(\d+)">([^<]*)<\/text>/g)];
    assert.equal(texts.length, pages.length);
    texts.forEach((m, i) => {
      const back = m[2].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
      assert.equal(back, pages[i].text);
      assert.equal(Number(m[1]), Buffer.byteLength(pages[i].text, 'utf8'));
    });
    assert.equal(pagesHash(charterPages(CHARTER)), pagesHash(pages)); // the same Charter, the same fingerprint
    assert.throws(() => toImportXml(pages, { timestamp: 'yesterday' }));
  });

  test('xmllint accepts the file the command line writes', { skip: has('xmllint') ? false : 'needs xmllint' }, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'vn-charter-'));
    try {
      const out = path.join(dir, 'charter.xml');
      const done = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'charter-to-wiki.mjs'), '--out', out], { encoding: 'utf8' });
      assert.equal(done.status, 0, done.stderr);
      const lint = spawnSync('xmllint', ['--noout', out], { encoding: 'utf8' });
      assert.equal(lint.status, 0, lint.stderr);
      const titles = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'charter-to-wiki.mjs'), '--titles'], { encoding: 'utf8' });
      assert.deepEqual(titles.stdout.trim().split('\n'), pages.map((p) => p.title));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Pip's paper: the forum's theme (deploy/forum-theme) and the wiki's look (deploy/wiki/Common.css), dressed like the
// rest of Pip's pages. Configuration only: nothing of Discourse's or MediaWiki's code is changed.
describe('the community looks like Pip\'s pages', () => {
  const THEME = path.join(REPO, 'deploy', 'forum-theme');
  const WIKI_CSS = path.join(REPO, 'deploy', 'wiki', 'Common.css');
  const themeFiles = ['about.json', 'common/color_definitions.scss', 'common/common.scss', 'common/header.html', 'common/footer.html'].map((f) => path.join(THEME, f));
  const read = (/** @type {string} */ f) => readFileSync(f, 'utf8');
  /** @param {string} hex */
  const luminance = (hex) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  /** @param {string} a @param {string} b */
  const contrast = (a, b) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  test('the theme\'s files and the wiki\'s CSS are there', () => {
    for (const file of [...themeFiles, WIKI_CSS]) assert.ok(existsSync(file), file);
    const about = JSON.parse(read(path.join(THEME, 'about.json')));
    assert.equal(about.name, 'Pip\'s paper');
    assert.equal(about.component, false);
    assert.deepEqual(Object.keys(about.color_schemes), ['Pip\'s day', 'Pip\'s night']);
  });

  test('nothing is loaded from another site: no outside address, no @import, and only pictures and letters that travel inside', () => {
    for (const file of [...themeFiles, WIKI_CSS]) {
      const text = read(file)
        .replace(/url\("data:(?:image\/png|font\/woff2);base64,[A-Za-z0-9+/=]+"\)/g, 'inside') // a land or the title's letters (scripts/lands.mjs)
        .replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '') // the SVG's name space is a name, not a request
        .replace(/https:\/\/@@WIKI_HOST@@\//g, ''); // the link to this project's own wiki
      assert.doesNotMatch(text, /https?:\/\/|\/\/[a-z0-9-]+\.[a-z]/i, file);
      assert.doesNotMatch(text, /@import|src: (?!inside)|fonts\.googleapis|<script|<link|<img/i, file);
    }
    // the only file the wiki's CSS asks for is the wolf next to it, put into the CSS by ResourceLoader
    assert.deepEqual([...read(WIKI_CSS).matchAll(/url\(\s*([^)\s"]+)\s*\)/g)].map((m) => m[1]), ['wolf.svg']);
    assert.match(read(WIKI_CSS), /\/\* @embed \*\/\s*background-image: url\( wolf\.svg \)/);
  });

  test('the same fonts as the game: the rounded stacks with the device\'s own fonts behind them', () => {
    for (const text of [read(path.join(THEME, 'common', 'common.scss')), read(WIKI_CSS)]) {
      assert.ok(text.includes('\'Nunito\', ui-rounded, \'Segoe UI\', system-ui, sans-serif') || text.includes('"Nunito", ui-rounded, "Segoe UI", system-ui, sans-serif'));
      assert.match(text, /['"]Berkshire Swash['"], ['"]Nunito['"], ui-rounded/);
      assert.match(text, /@font-face \{ font-family: 'Berkshire Swash'; src: url\("data:font\/woff2;base64,/);
    }
  });

  test('the owner\'s button colours: continue is solid green, leaving is wine with a dark red edge, both with white words', () => {
    const scss = read(path.join(THEME, 'common', 'common.scss'));
    const css = read(WIKI_CSS);
    for (const text of [scss, css]) {
      assert.match(text, /#1F7A45/);
      assert.match(text, /#145A32/);
      assert.match(text, /#7A1F3D/);
      assert.match(text, /#4A0E22/);
    }
    // The rule blocks for the forum's main and danger buttons
    const block = (/** @type {string} */ text, /** @type {RegExp} */ head) => {
      const at = text.search(head);
      assert.ok(at >= 0, String(head));
      return text.slice(at, text.indexOf('}', at));
    };
    const go = block(scss, /\.btn\.btn-primary,/);
    assert.match(go, /background: var\(--gol-go\) !important/);
    assert.match(go, /color: #fff !important/);
    const wine = block(scss, /\.btn\.btn-danger,/);
    assert.match(wine, /background: var\(--gol-wine\) !important/);
    assert.match(wine, /border: 3px solid var\(--gol-wine-edge\) !important/);
    assert.match(wine, /color: #fff !important/);
    const wikiGo = block(css, /\.skin-vector-2022 \.cdx-button\.cdx-button--action-progressive/);
    assert.match(wikiGo, /background: var\( --gol-go \) !important/);
    assert.match(wikiGo, /color: #fff !important/);
    const wikiWine = block(css, /\.skin-vector-2022 \.cdx-button\.cdx-button--action-destructive/);
    assert.match(wikiWine, /background: var\( --gol-wine \) !important/);
    assert.match(wikiWine, /border: 3px solid var\( --gol-wine-edge \) !important/);
    assert.match(wikiWine, /color: #fff !important/);
    assert.ok(contrast('#FFFFFF', '#1F7A45') >= 4.5 && contrast('#FFFFFF', '#7A1F3D') >= 4.5);
  });

  test('the colour schemes are the game\'s day and night, and every text colour reads well (WCAG AA)', () => {
    const { color_schemes: schemes } = JSON.parse(read(path.join(THEME, 'about.json')));
    const day = schemes['Pip\'s day'];
    const night = schemes['Pip\'s night'];
    for (const scheme of [day, night]) {
      for (const key of ['primary', 'secondary', 'tertiary', 'quaternary', 'header_background', 'header_primary', 'highlight', 'danger', 'success', 'love']) {
        assert.match(scheme[key], /^[0-9A-F]{6}$/, key);
      }
      assert.ok(contrast(scheme.primary, scheme.secondary) >= 4.5);
      assert.ok(contrast(scheme.primary, scheme.header_background) >= 4.5); // the ink on a card
      assert.ok(contrast(scheme.header_primary, scheme.header_background) >= 4.5);
      assert.ok(contrast(scheme.tertiary, scheme.secondary) >= 4.5); // links
      assert.ok(contrast(scheme.tertiary, scheme.header_background) >= 3); // the focus ring around a card
      assert.ok(contrast(scheme.primary, scheme.highlight) >= 4.5);
    }
    // the forum stands in the village of Pip's lands (scripts/lands.mjs)
    for (const [scheme, look] of /** @type {const} */ ([[day, PLACES.village.day], [night, PLACES.village.night]])) {
      assert.equal('#' + scheme.secondary, look.ground);
      assert.equal('#' + scheme.header_background, look.raise);
      assert.equal('#' + scheme.tertiary, look.hue);
    }
  });

  test('3px focus rings, and no motion for a reader who asked for less', () => {
    for (const text of [read(path.join(THEME, 'common', 'common.scss')), read(WIKI_CSS)]) {
      assert.match(text, /:focus-visible[^{]*\{\s*outline: 3px solid/);
      assert.match(text, /@media \(\s*prefers-reduced-motion: reduce\s*\)/);
      assert.doesNotMatch(text, /@keyframes|animation:\s*[a-z]/); // no motion of its own
    }
  });

  test('the title stands over the village, hidden from screen readers, and the footer gets R.P.T.P\'s own wolf, inline', { skip: noBash }, () => {
    const header = read(path.join(THEME, 'common', 'header.html'));
    assert.match(header, /<span class="gol-strip-name">The community's forum<\/span>/);
    assert.match(header, /For grown-ups \(18\+\)/);
    assert.match(header, /<div class="gol-land" aria-hidden="true"><\/div>/);
    // both schemes bring their own village: Discourse compiles this file once for each
    const colours = read(path.join(THEME, 'common', 'color_definitions.scss'));
    assert.match(colours, /^@if schemeType\(\) == "dark" \{$/m);
    assert.equal(colours.match(/--pl-land: url\("data:image\/png;base64,/g)?.length, 2);
    const wolf = read(path.join(REPO, 'public', 'wolf.svg')).replace(/\n/g, '');
    const template = path.join(THEME, 'common', 'footer.html');
    const footer = call('render_forum_footer', template, path.join(REPO, 'public', 'wolf.svg'), 'wiki.gameoflife.digital');
    assert.equal(footer.status, 0, footer.stderr);
    assert.ok(footer.stdout.includes(`<span class="gol-sign">${wolf} R.P.T.P 🙏❤️</span>`));
    assert.match(footer.stdout, /href="https:\/\/wiki\.gameoflife\.digital\/wiki\/Charter"/);
    assert.doesNotMatch(footer.stdout, /@@|<!-- wolf -->/);
    const noWiki = call('render_forum_footer', template, path.join(REPO, 'public', 'wolf.svg'), '');
    assert.equal(noWiki.status, 0, noWiki.stderr);
    assert.doesNotMatch(noWiki.stdout, /gol-wiki|gol-raven|@@/);
    const raven = call('render_forum_footer',template,path.join(REPO,'public','wolf.svg'),'','1');
    assert.equal(raven.status,0);
    assert.ok(raven.stdout.includes('href="/raven.html" rel="noreferrer"'));
    assert.notEqual(call('render_forum_footer', template, path.join(REPO, 'public', 'wolf.svg'), 'wiki.example"><script>').status, 0);
    assert.notEqual(call('render_forum_footer', template, path.join(REPO, 'nothing.svg'), '').status, 0);
  });

  test('the setup script installs both looks on every run, from these files, without the network', { skip: noBash }, () => {
    const text = readFileSync(SETUP, 'utf8');
    // the forum: the files go into the container's shared folder, then rails runner makes the theme the default
    const forum = text.slice(text.indexOf('install_forum_theme() {'), text.indexOf('\n}\n', text.indexOf('install_forum_theme() {')));
    for (const file of ['about.json', 'common/color_definitions.scss', 'common/common.scss', 'common/header.html', 'common/footer.html']) assert.ok(forum.includes(file), file);
    assert.match(forum, /docker exec app rails runner \/shared\/community-theme\.rb/);
    assert.doesNotMatch(forum, /curl|git |wget|https?:/);
    assert.match(text, /^ {2}install_forum_theme$/m);
    const rb = call('render_forum_theme').stdout;
    assert.match(rb, /File\.read\(File\.join\(dir, "about\.json"\)\)/);
    assert.match(rb, /ColorScheme\.create_from_base/);
    assert.match(rb, /theme\.set_field\(target: :common/);
    assert.match(rb, /"color_definitions" => "common\/color_definitions\.scss", "scss" => "common\/common\.scss", "header" => "common\/header\.html", "footer" => "common\/footer\.html"/);
    assert.match(rb, /theme\.set_default!/);
    assert.match(rb, /dark_color_scheme_id|default_dark_mode_color_scheme_id/);
    assert.match(rb, /Theme\.find_by\(name: name\) \|\|/); // found again on the next run, never made twice
    assert.doesNotMatch(rb, /https?:|RemoteTheme|import_remote/);
    // the wiki: Common.css and the wolf copied next to MediaWiki, loaded as a style module on every page
    assert.match(text, /^WIKI_LOOK=\/opt\/wiki\/look\b/m);
    assert.match(text, /^ {2}install_wiki_look$/m);
    const look = text.slice(text.indexOf('install_wiki_look() {'), text.indexOf('\n}\n', text.indexOf('install_wiki_look() {')));
    assert.match(look, /\$SRC\/wiki\/Common\.css:Common\.css/);
    assert.match(look, /\$WOLF_SVG:wolf\.svg/);
    assert.match(look, /cmp -s/); // copied only when it changed
    const php = call('render_localsettings', TEMPLATE, 'wiki.gameoflife.digital', HEX64, '0123456789abcdef', '').stdout;
    assert.match(php, /'localBasePath' => '\/opt\/wiki\/look'/);
    assert.match(php, /'styles' => \[ 'Common\.css' \]/);
    assert.match(php, /\$out->addModuleStyles\( \[ 'ext\.golLook' \] \)/);
    assert.match(php, /'class' => 'gol-sign' \], 'R\.P\.T\.P 🙏❤️'/);
    // the wolf reaches the wiki as a data: picture inside the CSS, which the wiki's Content-Security-Policy allows
    const caddy = call('render_wiki_caddy', 'wiki.gameoflife.digital', '/opt/wiki', '/run/php/wiki-fpm.sock').stdout;
    assert.match(caddy, /img-src 'self' data:/);
    assert.match(caddy, /font-src 'self' data:;/); // the title's letters, inside the same CSS
  });
});
