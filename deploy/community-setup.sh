#!/bin/bash
# community-setup: puts the community home of the game on the same Hostinger VPS, next to the game.
#   forum.gameoflife.digital   Discourse, the forum (talk, proposals, polls, flags)
#   wiki.gameoflife.digital    MediaWiki, the wiki (the software Wikipedia runs on): the Charter and the knowledge
# Both are for adults only (18+). The kids' pages (malign.me), the teenagers' page (malign.tech) and Pip's shop
# (malign.shop) never link here.
#
# Run it as root, after deploy/vps-setup.sh (the game, Caddy and the firewall must already be there):
#
#   FORUM="forum.gameoflife.digital" WIKI="wiki.gameoflife.digital" bash /root/game-setup/deploy/community-setup.sh
#
# The guide that goes with it, step by step: deploy/COMMUNITY.md. Read this script before you run it.
#
# Both programs are used exactly as their makers ship them: nothing in their code is changed (no fork, no patch),
# so their security updates keep coming. This script only installs and configures them.
#
# Before every run, verify the approved commit from outside a fresh checkout (deploy/HOSTINGER.md#verified-setup).
# Keep public traffic blocked until the forum's privacy checks have passed.
#
# Settings go in front of the command, like FORUM and WIKI above. Each is remembered after the first time.
#   FORUM       The forum's name. Needs about 4 GB of memory and an e-mail sending (SMTP) account. "off": stop
#               serving it (nothing is deleted).
#   WIKI        The wiki's name. Light: PHP and one SQLite file. "off": stop serving it (nothing is deleted).
#   GAME        The game's name, whose accounts open the forum and the wiki. Default gameoflife.digital.
#   FORCE       1: go on even if the server has less than about 4 GB of memory or little disk space. Not advised.
#   REBUILD     1: rebuild the forum's container even if its settings did not change (takes 10 to 20 minutes).
#   MW_BRANCH   The MediaWiki long-term-support line. Default 1.43 (supported until about December 2027).
#   MW_VERSION  Optional: an exact MediaWiki version, such as 1.43.6. Default: the newest in MW_BRANCH.
#   MW_SHA256   Optional: the SHA-256 of that version's .tar.gz from the release announcement. Checked as well as
#               the signature (which is always checked).
#
# Secrets and e-mail settings: /etc/game/community.env (root only, never in the repository). The example with
# every line explained: deploy/community.env.example
#
# Written for Ubuntu 22.04, 24.04, 26.04 and Debian 12, 13, like vps-setup.sh.

if [ -z "${BASH_VERSION:-}" ]; then
  echo "Please run this with bash:  bash deploy/community-setup.sh" >&2
  exit 1
fi
set -Eeuo pipefail
umask 022

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" # the deploy/ directory this script is in
REPO_DIR="$(dirname "$SRC")"
CONF=/etc/game/community.conf
RAVEN_FORUM=0
RAVEN_WIKI=0
ENV_FILE=/etc/game/community.env
GAME_ENV=/etc/game/game.env # the game's own settings: the forum and the wiki sign in through it
GAME="${GAME:-gameoflife.digital}"
STEPS=9
STEP=0
WARNINGS=()

# The forum's container listens on this port, on this machine only (127.0.0.1). The game uses 8080.
FORUM_PORT=8090
DISCOURSE_DIR=/var/discourse
DISCOURSE_REPO=https://github.com/discourse/discourse_docker
# Less than this in /proc/meminfo is "less than 4 GB": a "4 GB" VPS shows a little under 4 000 000 kB.
MIN_RAM_KB=3500000
MIN_DISK_KB=$((12 * 1024 * 1024))

WIKI_ROOT=/opt/wiki             # MediaWiki's code: root's, readable by all
WIKI_DATA=/var/lib/wiki         # the SQLite database (data/) and caches: the user "wiki"'s, closed to others
WIKI_ETC=/etc/wiki              # LocalSettings.php: root's, readable by the group "wiki"
WIKI_SOCKET=/run/php/wiki-fpm.sock
MW_BRANCH="${MW_BRANCH:-1.43}"
MW_RELEASES=https://releases.wikimedia.org/mediawiki
MW_KEYS=https://www.mediawiki.org/keys/keys.txt
WIKI_LOOK=/opt/wiki/look       # Pip's paper for the wiki (deploy/wiki/Common.css) and R.P.T.P's wolf: root's, readable by all
WOLF_SVG="$REPO_DIR/public/wolf.svg" # R.P.T.P's mark, drawn by scripts/wolf.mjs
CADDY_DIR=/etc/caddy/community.d
CADDY_IMPORT='import /etc/caddy/community.d/*.caddy'
BACKUP_DIR=/var/backups/community

say() { printf '%s\n' "$*"; }
note() { printf '    %s\n' "$*"; }
warn() {
  printf '    WARNING: %s\n' "$*"
  WARNINGS+=("$*")
}
die() {
  printf '\nSTOPPED: %s\n' "$*" >&2
  exit 1
}
step() {
  STEP=$((STEP + 1))
  printf '\n==> Step %s of %s: %s\n' "$STEP" "$STEPS" "$1"
}
# Never echo a failed command or its arguments into administrator logs.
on_error() {
  printf '\nSTOPPED in step %s of %s (line %s of community-setup.sh).\n' "$STEP" "$STEPS" "$1" >&2
  printf 'Nothing is lost. Fix what it complains about, then run this script again: it is safe to run twice.\n' >&2
}

# A plain host name such as wiki.gameoflife.digital. Nothing else may reach the Caddy or Discourse configuration.
valid_domain() {
  [[ "$1" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{2,59})$ ]]
}

# Reads one setting from a file of KEY=VALUE lines, without running the file as a script.
# (The same small reader as in vps-setup.sh: each script is one file that stands alone.)
read_setting() {
  local file="$1" key="$2" line value=""
  [ -r "$file" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line#"${line%%[![:space:]]*}"}"
    case "$line" in "$key="*) value="${line#*=}" ;; esac
  done < "$file"
  value="${value%$'\r'}"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  case "$value" in
    \"*\") value="${value#\"}"; value="${value%\"}" ;;
    \'*\') value="${value#\'}"; value="${value%\'}" ;;
  esac
  printf '%s' "$value"
}

# A value for a double-quoted YAML string: backslashes and quotes escaped. Values with line breaks or other
# control characters are refused before they get here (plain_value).
yaml_quote() {
  local v="$1"
  v="${v//\\/\\\\}"
  v="${v//\"/\\\"}"
  printf '"%s"' "$v"
}

# A value for a single-quoted PHP string: backslashes and single quotes escaped.
php_quote() {
  local v="$1" bs='\' sq="'"
  v="${v//"$bs"/"$bs$bs"}"
  v="${v//"$sq"/"$bs$sq"}"
  printf "'%s'" "$v"
}

# True when a value is one line of printable text (what an e-mail setting may be).
plain_value() {
  [[ "$1" != *[[:cntrl:]]* ]]
}

# True when this much memory (in kB, as /proc/meminfo counts it) is enough for the forum next to the game.
ram_enough() {
  [[ "$1" =~ ^[0-9]+$ ]] && [ "$1" -ge "$MIN_RAM_KB" ]
}

meminfo_kb() {
  awk -v key="$1:" '$1 == key {print $2; found = 1} END {if (!found) print 0}' /proc/meminfo 2> /dev/null || echo 0
}

# ---------- What is written: each piece is a function, so test/community.test.js can check it ----------

# These short links are written only for an installed community service. The
# browser receives a fixed public destination. No account or return URL follows.
render_community_raven() {
  local section
  case "$1:${2:-0}" in
    forum.gameoflife.digital:1) section=community ;;
    wiki.gameoflife.digital:1) section=guide ;;
    *) printf '\theader {\n\t\tReferrer-Policy strict-origin-when-cross-origin\n\t\tdefer\n\t}\n'; return 0 ;;
  esac
  cat << EOF
	@other_pages not path /raven.html
	header @other_pages {
		Referrer-Policy strict-origin-when-cross-origin
		defer
	}
	header /raven.html Referrer-Policy no-referrer
	@raven_large {
		method GET HEAD
		path /raven.html
		query slow=1
	}
	redir @raven_large "https://crypto.gameoflife.digital/#$section" 302
	@raven {
		method GET HEAD
		path /raven.html
	}
	redir @raven "https://raven.gameoflife.digital/#$section" 302
EOF
}

# The Caddy block for the forum: HTTPS here, everything passed to Discourse's container on this machine.
render_forum_caddy() {
  cat << EOF
# The forum (Discourse), adults only. Caddy holds the HTTPS certificate; the forum's container listens on this
# machine only. There is no "log" line on purpose: no visitor's address is written down here.
$1 {
	encode zstd gzip
	# Discourse sends some of these itself. "defer" makes these the ones the browser gets, each only once.
	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options nosniff
		Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
		-Server
		-X-Powered-By
		defer
	}
EOF
  render_community_raven "$1" "${3:-0}"
  cat << EOF
	reverse_proxy 127.0.0.1:$2 {
		lb_try_duration 5s
		lb_try_interval 250ms
	}
}
EOF
}

# The Caddy block for the wiki: PHP through its own PHP-FPM pool, and nothing but MediaWiki's entry points.
# Arguments: name, MediaWiki's folder (its "current" link is served), the PHP-FPM socket.
render_wiki_caddy() {
  cat << EOF
# The wiki (MediaWiki), adults only for writing, open to every reader. No "log" line: no visitor's address is kept.
$1 {
	encode zstd gzip
	header Strict-Transport-Security "max-age=31536000"
	header -Server
	header -X-Powered-By
	header X-Content-Type-Options nosniff
	header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
	header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
EOF
  render_community_raven "$1" "${4:-0}"
  cat << EOF
	root * $2/current
	# Never shown: the settings file, the database folder, and MediaWiki's inner folders.
	@hidden path /LocalSettings.php /data /data/* /cache /cache/* /includes/* /maintenance/* /languages/* /tests/* /vendor/* /docs/* /mw-config /mw-config/* /serialized/* /composer.* *.sqlite /.*
	respond @hidden 404
	# PHP runs only for MediaWiki's own entry points, never for any other .php file.
	@otherphp {
		path_regexp \.php(/|$)
		not path /index.php /index.php/* /load.php /api.php /rest.php /rest.php/* /opensearch_desc.php
	}
	respond @otherphp 404
	# Pages live at /wiki/Page_name. MediaWiki reads the original address itself.
	@article path /wiki/*
	rewrite @article /index.php
	php_fastcgi unix/$3
	file_server
}
EOF
}

# containers/app.yml for Discourse's launcher, from its sample standalone.yml with our choices:
# no HTTPS inside (Caddy does it), listening on 127.0.0.1 only, small memory settings, e-mail from community.env.
# Arguments: host port admin_email smtp_address smtp_port smtp_user smtp_password start_tls smtp_domain from docker_manager(0|1)
render_app_yml() {
  local host="$1" port="$2" admin="$3" address="$4" smtp_port="$5" user="$6" password="$7" tls="$8" domain="$9" from="${10}" manager="${11:-1}"
  cat << EOF
## Written by deploy/community-setup.sh (from the launcher's samples/standalone.yml). Running the script again
## writes it again and keeps a copy of a version it did not write. Only root can read it: it holds the SMTP password.
## After a change by hand:  cd /var/discourse && ./launcher rebuild app

templates:
  - "templates/postgres.template.yml"
  - "templates/redis.template.yml"
  - "templates/web.template.yml"
  ## Limits how fast one address may ask (it sees the visitor's real address, see "run" below).
  - "templates/web.ratelimited.template.yml"
  ## No web.ssl or web.letsencrypt template on purpose: Caddy in front holds the HTTPS certificate.

## Only this machine can reach the forum's container. Caddy passes the visitors in.
expose:
  - "127.0.0.1:$port:80"

params:
  db_default_text_search_config: "pg_catalog.english"
  ## Small, to leave room for the game and the wiki on the same server.
  db_shared_buffers: "256MB"

env:
  LC_ALL: en_US.UTF-8
  LANG: en_US.UTF-8
  LANGUAGE: en_US.UTF-8
  UNICORN_WORKERS: 2
  DISCOURSE_HOSTNAME: $(yaml_quote "$host")
  ## The account that signs up with this address becomes the first administrator.
  DISCOURSE_DEVELOPER_EMAILS: $(yaml_quote "$admin")
  DISCOURSE_SMTP_ADDRESS: $(yaml_quote "$address")
  DISCOURSE_SMTP_PORT: $smtp_port
  DISCOURSE_SMTP_USER_NAME: $(yaml_quote "$user")
  DISCOURSE_SMTP_PASSWORD: $(yaml_quote "$password")
  DISCOURSE_SMTP_ENABLE_START_TLS: $tls
  DISCOURSE_SMTP_DOMAIN: $(yaml_quote "$domain")
  DISCOURSE_NOTIFICATION_EMAIL: $(yaml_quote "$from")
  ## No MaxMind key: the forum looks up no visitor's location.

volumes:
  - volume:
      host: /var/discourse/shared/standalone
      guest: /shared
  - volume:
      host: /var/discourse/shared/standalone/log/var-log
      guest: /var/log
EOF
  if [ "$manager" = 1 ]; then
    cat << 'EOF'

## The upgrade page in the forum's admin area (Admin > Upgrade), as in the launcher's own sample.
hooks:
  after_code:
    - exec:
        cd: $home/plugins
        cmd:
          - git clone https://github.com/discourse/docker_manager.git
EOF
  fi
  cat << 'EOF'

run:
  ## Caddy reaches the container through Docker's own network (172.16.0.0/12). Its nginx then takes the
  ## visitor's real address from Caddy, so rate limits and spam checks count each visitor, not Caddy.
  ## Current Docker templates move listen directives to an outlet. Replace
  ## the server's own access log, independent of where the socket is set.
  - replace:
      filename: "/etc/nginx/conf.d/discourse.conf"
      from: access_log /var/log/nginx/access.log log_discourse;
      to: |
        access_log off;
        error_log /dev/null crit;
        set_real_ip_from 172.16.0.0/12;
        real_ip_header X-Forwarded-For;
  - replace:
      filename: "/etc/nginx/nginx.conf"
      global: true
      from: /^[ \t]*access_log[ \t]+[^;]+;/
      to: access_log off;
  - replace:
      filename: "/etc/nginx/nginx.conf"
      global: true
      from: /^[ \t]*error_log[ \t]+[^;]+;/
      to: error_log /dev/null crit;
  - exec:
      cmd:
        - grep -q 'error_log /dev/null crit;' /etc/nginx/conf.d/discourse.conf
EOF
}

# The forum's privacy and adults-only settings, run inside its container with "rails runner".
# Each setting is checked first: a name an older or newer Discourse does not know is skipped, never forced.
render_forum_settings() {
  cat << 'EOF'
# Written by deploy/community-setup.sh. Run again on every run of the script; changes only what differs.
def set(name, value)
  unless SiteSetting.has_setting?(name)
    abort "Missing required privacy setting." if %i[disable_emails log_search_queries keep_old_ip_address_count].include?(name)
    puts "  skipped (this Discourse has no setting #{name})"
    return
  end
  return if SiteSetting.public_send(name) == value
  SiteSetting.set_and_log(name, value)
  puts "  set #{name}"
rescue StandardError
  abort "Could not apply forum setting."
end

# Caddy in front gives every visitor HTTPS.
set(:force_https, true)
# Anyone may read; writing always needs an account (Discourse never lets a visitor without one post).
set(:login_required, false)
# A made-up user name is enough. No real name is asked for (members may use a pseudonym, Charter Part II).
set(:enable_names, false)
set(:full_name_required, false)
# Nothing from Gravatar or other outside services: avatars are made on this server.
set(:automatically_download_gravatars, false)
set(:gravatar_enabled, false)
set(:external_system_avatars_enabled, false)
# No analytics, no tag managers, no statistics sent to anyone.
set(:ga_universal_tracking_code, "")
set(:gtm_container_id, "")
set(:share_anonymized_statistics, false)
set(:include_in_discourse_discover, false)
set(:log_search_queries, false)
set(:keep_old_ip_address_count, 0)
# Administrators and moderators must use a second factor.
set(:enforce_second_factor, "staff")
# Discourse's own backup, every day, the newest 7 kept, in /var/discourse/shared/standalone/backups/default
set(:enable_backups, true)
set(:backup_frequency, 1)
set(:maximum_backups, 7)
set(:allow_user_locale, true)
# Members sign in through the game with an address that is not real (server/oidc.js): the forum e-mails only its staff.
set(:disable_emails, "non-staff")

# Adults only: every member confirms it, once, with a tick box. Existing members are asked too.
label = "I am 18 or older"
unless UserField.where(name: label).exists?
  field = UserField.new(name: label, field_type: "confirm", editable: false,
    description: "This forum is for adults only. Tick to confirm that you are 18 or older.",
    show_on_profile: false, show_on_user_card: false)
  if field.respond_to?(:requirement=)
    field.requirement = "for_all_users"
  else
    field.required = true
  end
  field.save!
  puts "  made the sign-up question: #{label}"
end
EOF
}

# The forum's footer (deploy/forum-theme/common/footer.html) with R.P.T.P's wolf drawn in, inline (no outside address),
# and the link to the wiki's Charter. Arguments: footer template, wolf.svg, the wiki's name (empty: no wiki link).
render_forum_footer() {
  local template="$1" wolf_file="$2" wiki="${3:-}" text wolf mark='<!-- wolf -->' line out=""
  [ -z "$wiki" ] || valid_domain "$wiki" || return 1
  [ -r "$template" ] && [ -r "$wolf_file" ] || return 1
  text="$(cat "$template")"
  wolf="$(tr -d '\n' < "$wolf_file")"
  [[ "$text" == *"$mark"* ]] && [[ "$wolf" == '<svg '* ]] || return 1
  text="${text%%"$mark"*}$wolf${text#*"$mark"}"
  while IFS= read -r line || [ -n "$line" ]; do
    if [[ "$line" == *'class="gol-raven"'* ]] && [ "${4:-0}" != 1 ]; then continue; fi
    if [[ "$line" == *@@WIKI_HOST@@* ]]; then
      [ -n "$wiki" ] || continue
      line="${line//@@WIKI_HOST@@/$wiki}"
    fi
    out+="$line"$'\n'
  done <<< "$text"
  printf '%s' "$out"
}

# Installs the theme "Pip's paper" (deploy/forum-theme) inside the forum's container with "rails runner": the two
# colour schemes from about.json, the land and colours of each scheme, the CSS and the header and footer, and makes it the forum's default theme.
# It reads the files that setup_forum copied to /shared/forum-theme; nothing is fetched from the network.
# Run on every run of the script; it changes only what differs.
render_forum_theme() {
  cat << 'EOF'
# Written by deploy/community-setup.sh. Installs the theme "Pip's paper" from /shared/forum-theme.
require "json"
dir = "/shared/forum-theme"
about = JSON.parse(File.read(File.join(dir, "about.json")))
name = about.fetch("name")

def scheme_for(name, colors)
  scheme = ColorScheme.find_by(name: name)
  if scheme.nil?
    scheme = ColorScheme.create_from_base(name: name, colors: colors)
    puts "  made the colour scheme #{name}"
    return scheme
  end
  changed = false
  colors.each do |key, hex|
    color = scheme.colors.find { |c| c.name == key }
    if color.nil?
      scheme.colors << ColorSchemeColor.new(name: key, hex: hex)
      changed = true
    elsif color.hex.to_s.downcase != hex.downcase
      color.hex = hex
      color.save!
      changed = true
    end
  end
  if changed
    scheme.touch
    scheme.save!
    puts "  updated the colour scheme #{name}"
  end
  scheme
end

schemes = about.fetch("color_schemes")
day = scheme_for("Pip's day", schemes.fetch("Pip's day"))
night = scheme_for("Pip's night", schemes.fetch("Pip's night"))

theme = Theme.find_by(name: name) || Theme.new(name: name, user_id: Discourse::SYSTEM_USER_ID)
theme.user_selectable = true
theme.color_scheme_id = day.id
theme.save! if theme.new_record?
{ "color_definitions" => "common/color_definitions.scss", "scss" => "common/common.scss", "header" => "common/header.html", "footer" => "common/footer.html" }.each do |field, file|
  theme.set_field(target: :common, name: field, value: File.read(File.join(dir, file)))
end
if theme.respond_to?(:dark_color_scheme_id=)
  theme.dark_color_scheme_id = night.id
elsif SiteSetting.has_setting?(:default_dark_mode_color_scheme_id) && SiteSetting.default_dark_mode_color_scheme_id != night.id
  SiteSetting.default_dark_mode_color_scheme_id = night.id
end
theme.save!
errors = theme.theme_fields.select { |f| f.error.present? }
errors.each { |f| puts "  the theme's #{f.name} has an error: #{f.error}" }
unless SiteSetting.default_theme_id == theme.id
  theme.set_default!
  puts "  #{name} is now the forum's default theme"
end
puts "  the theme #{name} is installed"
EOF
}

# The wiki's LocalSettings.php from the template in the repository.
# Arguments: template host secret upgrade forum_url [game_issuer wiki_sign_in_secret] (the last two: sign in through the game)
render_localsettings() {
  local template="$1" host="$2" secret="$3" upgrade="$4" forum="${5:-}" issuer="${6:-}" sign_in="${7:-}"
  valid_domain "$host" || return 1
  [[ "$secret" =~ ^[0-9a-f]{64}$ ]] || return 1
  [[ "$upgrade" =~ ^[0-9a-f]{16,64}$ ]] || return 1
  [ -z "$forum" ] || [[ "$forum" =~ ^https://[a-z0-9.-]+$ ]] || return 1
  [ -z "$issuer" ] || [[ "$issuer" =~ ^https://[a-z0-9.-]+$ ]] || return 1
  [ -z "$sign_in" ] || [[ "$sign_in" =~ ^[0-9a-f]{64}$ ]] || return 1
  local show_map=false
  if [ "${8:-0}" = 1 ] && [ "$host" = wiki.gameoflife.digital ]; then show_map=true; fi
  sed -e "s|@@RAVEN_MAP@@|$show_map|g" -e "s|@@WIKI_HOST@@|$host|g" -e "s|@@SECRET_KEY@@|$secret|g" -e "s|@@UPGRADE_KEY@@|$upgrade|g" \
    -e "s|@@FORUM_URL@@|$forum|g" -e "s|@@GAME_ISSUER@@|$issuer|g" -e "s|@@OIDC_WIKI_SECRET@@|$sign_in|g" "$template"
}

# The forum signs in through the game: Discourse's own OpenID Connect, run inside its container with "rails runner".
# Arguments: the game's host, the forum's client secret.
render_forum_oidc() {
  local game="$1" secret="$2"
  valid_domain "$game" || return 1
  [[ "$secret" =~ ^[0-9a-f]{64}$ ]] || return 1
  cat << RUBY
# Streamed once on stdin by deploy/community-setup.sh. Never save this on a shared volume.
def set(name, value)
  abort "Missing forum sign-in setting." unless SiteSetting.has_setting?(name)
  return if SiteSetting.public_send(name) == value
  SiteSetting.set_and_log(name, value)
  puts "  set #{name}"
rescue StandardError
  abort "Could not configure forum sign-in."
end
set(:openid_connect_enabled, true)
set(:openid_connect_discovery_document, "https://$game/.well-known/openid-configuration")
set(:openid_connect_client_id, "forum")
set(:openid_connect_client_secret, "$secret")
set(:openid_connect_authorize_scope, "openid profile email")
set(:openid_connect_use_pkce, true)
# DAO members who chose to show it come with groups: ["dao-member"]; scripts/forum-rooms.mjs links that to dao_members.
set(:openid_connect_groups_claim, "groups")
RUBY
}

# The game's list of sites that sign in through it (OIDC_CLIENTS in game.env), as one line of JSON.
# Arguments: forum host or "", wiki host or "", forum secret, wiki secret.
render_oidc_clients() {
  local forum="$1" wiki="$2" forum_secret="$3" wiki_secret="$4" parts=()
  if [ -n "$forum" ]; then
    valid_domain "$forum" && [[ "$forum_secret" =~ ^[0-9a-f]{64}$ ]] || return 1
    parts+=("{\"id\":\"forum\",\"secret\":\"$forum_secret\",\"name\":\"The forum\",\"redirects\":[\"https://$forum/auth/oidc/callback\"]}")
  fi
  if [ -n "$wiki" ]; then
    valid_domain "$wiki" && [[ "$wiki_secret" =~ ^[0-9a-f]{64}$ ]] || return 1
    parts+=("{\"id\":\"wiki\",\"secret\":\"$wiki_secret\",\"name\":\"The wiki\",\"redirects\":[\"https://$wiki/wiki/Special:PluggableAuthLogin\",\"https://$wiki/index.php/Special:PluggableAuthLogin\"]}")
  fi
  local IFS=,
  printf '[%s]' "${parts[*]}"
}

# /etc/wiki/email.php: the wiki sends password-reset mail through the same SMTP account as the forum.
render_wiki_email() {
  local address="$1" port="$2" user="$3" password="$4" domain="$5" from="$6"
  cat << EOF
<?php
# Written by deploy/community-setup.sh from /etc/game/community.env. Only root and the group "wiki" can read it.
\$wgEnableEmail = true;
\$wgEnableUserEmail = false;
\$wgPasswordSender = $(php_quote "$from");
\$wgEmergencyContact = $(php_quote "$from");
\$wgSMTP = [
	'host' => $(php_quote "$address"),
	'IDHost' => $(php_quote "$domain"),
	'localhost' => $(php_quote "$domain"),
	'port' => $port,
	'auth' => $([ -n "$user" ] && echo true || echo false),
	'username' => $(php_quote "$user"),
	'password' => $(php_quote "$password"),
];
EOF
}

# The wiki's own PHP-FPM pool: runs as "wiki", only Caddy may talk to it, and it stays small.
render_fpm_pool() {
  cat << EOF
; Written by deploy/community-setup.sh: the wiki's own PHP workers.
[wiki]
user = wiki
group = wiki
listen = $WIKI_SOCKET
listen.owner = caddy
listen.group = caddy
listen.mode = 0660
; Workers start when a request comes and stop when idle: little memory when nobody reads.
pm = ondemand
pm.max_children = 4
pm.process_idle_timeout = 60s
pm.max_requests = 500
php_admin_value[memory_limit] = 256M
php_admin_value[upload_max_filesize] = 1M
php_admin_value[post_max_size] = 8M
EOF
}

# ---------- Step 1 ----------
preflight() {
  step "Checks, before anything is changed"
  [ "$(id -u)" -eq 0 ] || die "This must run as root. Log in as root (the Terminal button in the Hostinger dashboard does) and run it again."

  # Settings: what was given now wins, then what an earlier run wrote down.
  FORUM="${FORUM:-$(read_setting "$CONF" FORUM)}"
  WIKI="${WIKI:-$(read_setting "$CONF" WIKI)}"
  FORUM="$(printf '%s' "$FORUM" | tr 'A-Z' 'a-z' | tr -d ' ')"
  WIKI="$(printf '%s' "$WIKI" | tr 'A-Z' 'a-z' | tr -d ' ')"
  if [ "$(read_setting /etc/game/deploy.conf RAVEN)" = 1 ]; then
    if [ "$FORUM" = forum.gameoflife.digital ]; then RAVEN_FORUM=1; fi
    if [ "$WIKI" = wiki.gameoflife.digital ]; then RAVEN_WIKI=1; fi
  fi
  if { [ -z "$FORUM" ] || [ "$FORUM" = off ]; } && { [ -z "$WIKI" ] || [ "$WIKI" = off ]; }; then
    die 'FORUM and WIKI are not set, so there is nothing to do. Give the two names, like this:
  FORUM="forum.gameoflife.digital" WIKI="wiki.gameoflife.digital" bash '"$SRC"'/community-setup.sh'
  fi
  local name
  for name in "$FORUM" "$WIKI"; do
    [ -z "$name" ] || [ "$name" = off ] || valid_domain "$name" \
      || die "\"$name\" is not a site name. Use one plain name each, no https:// and no slashes: FORUM=\"forum.gameoflife.digital\""
  done
  [ "$FORUM" != "$WIKI" ] || die "FORUM and WIKI are the same name. Each needs its own: forum.… and wiki.…"
  FORCE="${FORCE:-0}"
  REBUILD="${REBUILD:-0}"
  case "$FORCE" in 0 | 1) ;; *) die "FORCE must be 0 or 1." ;; esac
  case "$REBUILD" in 0 | 1) ;; *) die "REBUILD must be 0 or 1." ;; esac
  [[ "$MW_BRANCH" =~ ^1\.[0-9]+$ ]] || die "MW_BRANCH must look like 1.43."
  [ -z "${MW_VERSION:-}" ] || [[ "$MW_VERSION" =~ ^${MW_BRANCH//./\\.}\.[0-9]+$ ]] || die "MW_VERSION must be a version of $MW_BRANCH, like $MW_BRANCH.6."
  [ -z "${MW_SHA256:-}" ] || [[ "$MW_SHA256" =~ ^[0-9a-f]{64}$ ]] || die "MW_SHA256 must be 64 hexadecimal characters."

  # Standalone community setup needs the same second check as the game setup.
  # Source its helpers in a subshell so the game's settings never replace ours.
  local setup_sha
  setup_sha="$(source "$SRC/vps-setup.sh" && verify_setup_checkout "$REPO_DIR" /etc/game)" \
    || die "Community setup needs a verified checkout. See deploy/HOSTINGER.md#verified-setup."
  bash "$SRC/game-deploy.sh" --check-trust || die "Verify both trust lists before community setup."
  [[ "$setup_sha" =~ ^[0-9a-f]{40}$ && "$(readlink -f /opt/game/current)" == "/opt/game/releases/$setup_sha" ]] \
    || die "Community setup must match the approved live game. Confirm the deployment status."
  command -v apt-get > /dev/null 2>&1 || die "This script is for Ubuntu and Debian servers (it uses apt)."
  [ -d /run/systemd/system ] || die "systemd is not running here. Use a normal VPS, not a container."
  command -v caddy > /dev/null 2>&1 && [ -f /etc/caddy/Caddyfile ] \
    || die "Caddy is not set up yet. Run deploy/vps-setup.sh first (deploy/HOSTINGER.md): the forum and the wiki live next to the game."
  [ -f "$SRC/wiki/LocalSettings.template.php" ] || die "$SRC/wiki/LocalSettings.template.php is missing. Run this from a full copy of the repository."

  note "Forum: $( [ -n "$FORUM" ] && [ "$FORUM" != off ] && echo "https://$FORUM (Discourse)" || echo "not on this server")"
  note "Wiki:  $( [ -n "$WIKI" ] && [ "$WIKI" != off ] && echo "https://$WIKI (MediaWiki $MW_BRANCH)" || echo "not on this server")"

  if wants_forum; then
    local ram swap disk
    ram="$(meminfo_kb MemTotal)"
    swap="$(meminfo_kb SwapTotal)"
    note "Memory: $((ram / 1024)) MB, swap: $((swap / 1024)) MB"
    if ! ram_enough "$ram"; then
      if [ "$FORCE" = 1 ]; then
        warn "This server has $((ram / 1024)) MB of memory. Discourse needs about 2 GB of its own, next to the game. FORCE=1: going on anyway. Expect slowness, and add swap."
      else
        die "This server has $((ram / 1024)) MB of memory, less than about 4 GB. Discourse needs about 2 GB of its own, and the game and the wiki need the rest. Choose a plan with more memory in the Hostinger dashboard (8 GB is comfortable), or run only the wiki now (FORUM=off), or, knowing it may be slow, add FORCE=1."
      fi
    fi
    if [ "$swap" -lt 2000000 ]; then
      warn "Little or no swap ($((swap / 1024)) MB). Discourse is much safer with 2 GB of swap. To add it (once): fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab"
    fi
    disk="$(df --output=avail -k /var 2> /dev/null | tail -n 1 | tr -d ' ' || echo 0)"
    [[ "$disk" =~ ^[0-9]+$ ]] || disk=0
    if [ "$disk" -lt "$MIN_DISK_KB" ]; then
      if [ "$FORCE" = 1 ]; then
        warn "Only $((disk / 1024 / 1024)) GB free on /var. Discourse needs about 12 GB for its image, database and backups."
      else
        die "Only $((disk / 1024 / 1024)) GB free on /var. Discourse needs about 12 GB for its image, database and backups. Free some space, or add FORCE=1."
      fi
    fi
  fi
}

wants_forum() { [ -n "$FORUM" ] && [ "$FORUM" != off ]; }
wants_wiki() { [ -n "$WIKI" ] && [ "$WIKI" != off ]; }

# ---------- Step 2 ----------
apt_get() {
  apt-get -y -o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold "$@"
}

download() {
  curl -fsSL --proto '=https' --tlsv1.2 --retry 3 --retry-delay 2 -o "$2" "$1" \
    || die "Could not download $1. Check that the server has internet access, then run this script again."
}

install_packages() {
  step "The packages the forum and the wiki need"
  export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
  apt_get update
  # All from the system's own package sites: their security updates arrive with the automatic updates.
  local packages=(ca-certificates curl gnupg openssl sqlite3)
  if wants_wiki; then
    # PHP and the parts MediaWiki needs. APCu keeps the wiki fast; diffutils shows changes between versions.
    packages+=(php-fpm php-cli php-intl php-mbstring php-xml php-sqlite3 php-apcu php-curl diffutils)
  fi
  if wants_forum; then
    # Discourse runs in Docker, from the official launcher. docker.io is Ubuntu's and Debian's own Docker.
    command -v docker > /dev/null 2>&1 || packages+=(docker.io)
    packages+=(git)
  fi
  apt_get install "${packages[@]}"
  note "Installed: ${packages[*]}"
}

# ---------- Step 3 ----------
make_secrets_file() {
  step "The secrets file $ENV_FILE"
  [ -d /etc/game ] || install -d -m 750 /etc/game
  if [ ! -e "$ENV_FILE" ]; then
    local tmp
    tmp="$(umask 077 && mktemp /etc/game/.community.env.XXXXXX)"
    {
      printf '# Settings and secrets for the forum and the wiki. Only root can read this file. It never goes into the repository.\n'
      printf '# Made by deploy/community-setup.sh on %s. Every line is explained in deploy/community.env.example.\n\n' "$(date -u +%Y-%m-%d)"
      printf '# ---------- The forum needs e-mail: fill these in yourself, then run community-setup.sh again ----------\n'
      printf 'FORUM_ADMIN_EMAIL=\nSMTP_ADDRESS=\nSMTP_PORT=587\nSMTP_USER_NAME=\nSMTP_PASSWORD=\nSMTP_START_TLS=true\n'
      printf 'SMTP_DOMAIN=gameoflife.digital\nSMTP_FROM=noreply@gameoflife.digital\n\n'
      printf '# ---------- The wiki: made by the script ----------\n'
    } > "$tmp"
    chown root:root "$tmp"
    chmod 600 "$tmp"
    mv "$tmp" "$ENV_FILE"
    note "Made it. The e-mail lines are empty, for you to fill in."
  fi
  chown root:root "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  # The wiki's secrets: added once if missing, never changed afterwards.
  local key value added=0
  for key in WIKI_SECRET_KEY WIKI_UPGRADE_KEY WIKI_ADMIN_USER WIKI_ADMIN_PASSWORD OIDC_FORUM_SECRET OIDC_WIKI_SECRET; do
    [ -z "$(read_setting "$ENV_FILE" "$key")" ] || continue
    case "$key" in
      WIKI_SECRET_KEY) value="$(openssl rand -hex 32)" ;;
      WIKI_UPGRADE_KEY) value="$(openssl rand -hex 8)" ;;
      WIKI_ADMIN_USER) value=Admin ;;
      WIKI_ADMIN_PASSWORD) value="$(openssl rand -base64 30 | tr -dc 'A-Za-z0-9' | cut -c1-24)" ;;
      OIDC_FORUM_SECRET | OIDC_WIKI_SECRET) value="$(openssl rand -hex 32)" ;; # the forum's and the wiki's sign-in through the game
    esac
    [ -n "$value" ] || die "openssl did not return a random value, so $key was not made."
    # A key that is there but empty is replaced; otherwise the line is added at the end.
    if grep -q "^$key=" "$ENV_FILE"; then
      sed -i "s|^$key=.*|$key=$value|" "$ENV_FILE"
    else
      printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
    fi
    added=$((added + 1))
  done
  [ "$added" = 0 ] || note "Added $added wiki secret(s). They are not shown here; only root can read the file."
  note "Only root can read it. The script never overwrites a value you wrote."
}

# ---------- Step 4: the wiki ----------
WIKI_READY=0

php_version() { php -r 'echo PHP_MAJOR_VERSION . "." . PHP_MINOR_VERSION;' 2> /dev/null || true; }

# Which MediaWiki version to install: MW_VERSION if given, else the newest of MW_BRANCH on the release site.
mw_version() {
  if [ -n "${MW_VERSION:-}" ]; then
    printf '%s' "$MW_VERSION"
    return 0
  fi
  local list
  list="$(mktemp)"
  download "$MW_RELEASES/$MW_BRANCH/" "$list"
  grep -oE "mediawiki-${MW_BRANCH//./\\.}\.[0-9]+\.tar\.gz\"" "$list" | sed -E 's/^mediawiki-//; s/\.tar\.gz"$//' | sort -V | tail -n 1 || true
  rm -f "$list"
}

# Downloads one MediaWiki release and checks it: the signature of MediaWiki's release team must be good, and
# (if MW_SHA256 is given) the checksum must match. Only then is it unpacked.
fetch_mediawiki() {
  local version="$1" target="$2" tmp sum
  tmp="$(mktemp -d)"
  download "$MW_RELEASES/$MW_BRANCH/mediawiki-$version.tar.gz" "$tmp/mw.tar.gz"
  download "$MW_RELEASES/$MW_BRANCH/mediawiki-$version.tar.gz.sig" "$tmp/mw.tar.gz.sig"
  download "$MW_KEYS" "$tmp/keys.txt"
  install -d -m 700 "$tmp/gnupg"
  GNUPGHOME="$tmp/gnupg" gpg --batch --quiet --import "$tmp/keys.txt" 2> /dev/null || true
  if ! GNUPGHOME="$tmp/gnupg" gpg --batch --verify "$tmp/mw.tar.gz.sig" "$tmp/mw.tar.gz" 2> "$tmp/gpg.log"; then
    cat "$tmp/gpg.log" >&2
    rm -rf "$tmp"
    die "The signature of mediawiki-$version.tar.gz is not good. Nothing was installed. Do not go on: try again later, and if it stays so, ask on mediawiki.org."
  fi
  sum="$(sha256sum "$tmp/mw.tar.gz" | cut -d' ' -f1)"
  if [ -n "${MW_SHA256:-}" ] && [ "$sum" != "$MW_SHA256" ]; then
    rm -rf "$tmp"
    die "mediawiki-$version.tar.gz has SHA-256 $sum, not the MW_SHA256 you gave. Nothing was installed."
  fi
  note "mediawiki-$version.tar.gz: the release team's signature is good. SHA-256 $sum"
  [ -n "${MW_SHA256:-}" ] && note "It also matches MW_SHA256."
  install -d -m 755 "$target.part"
  tar -xzf "$tmp/mw.tar.gz" --no-same-owner --strip-components=1 -C "$target.part"
  chown -R root:root "$target.part"
  chmod -R go-w "$target.part"
  mv "$target.part" "$target"
  rm -rf "$tmp"
}

# Writes /etc/wiki/LocalSettings.php (and email.php) from the template and community.env.
write_wiki_settings() {
  local secret upgrade forum_url new address
  secret="$(read_setting "$ENV_FILE" WIKI_SECRET_KEY)"
  upgrade="$(read_setting "$ENV_FILE" WIKI_UPGRADE_KEY)"
  forum_url=""
  if wants_forum; then forum_url="https://$FORUM"; fi
  install -d -m 750 -o root -g wiki "$WIKI_ETC"
  new="$(mktemp "$WIKI_ETC/.LocalSettings.XXXXXX")"
  local issuer="" sign_in=""
  if [ -f "$GAME_ENV" ]; then issuer="https://$GAME"; sign_in="$(read_setting "$ENV_FILE" OIDC_WIKI_SECRET)"; fi
  render_localsettings "$SRC/wiki/LocalSettings.template.php" "$WIKI" "$secret" "$upgrade" "$forum_url" "$issuer" "$sign_in" "$RAVEN_WIKI" > "$new" \
    || { rm -f "$new"; die "Could not write LocalSettings.php: a wiki secret in $ENV_FILE has the wrong form. Delete that line and run this again."; }
  chown root:wiki "$new"
  chmod 640 "$new"
  if [ -f "$WIKI_ETC/LocalSettings.php" ] && cmp -s "$new" "$WIKI_ETC/LocalSettings.php"; then
    rm -f "$new"
  else
    if [ -f "$WIKI_ETC/LocalSettings.php" ]; then cp -p "$WIKI_ETC/LocalSettings.php" "$WIKI_ETC/LocalSettings.php.before-$(date -u +%Y%m%d-%H%M%S)"; fi
    mv "$new" "$WIKI_ETC/LocalSettings.php"
    note "Wrote $WIKI_ETC/LocalSettings.php"
  fi
  address="$(read_setting "$ENV_FILE" SMTP_ADDRESS)"
  if [ -n "$address" ] && smtp_settings_ok; then
    new="$(mktemp "$WIKI_ETC/.email.XXXXXX")"
    render_wiki_email "$address" "$(read_setting "$ENV_FILE" SMTP_PORT)" "$(read_setting "$ENV_FILE" SMTP_USER_NAME)" \
      "$(read_setting "$ENV_FILE" SMTP_PASSWORD)" "$(read_setting "$ENV_FILE" SMTP_DOMAIN)" "$(read_setting "$ENV_FILE" SMTP_FROM)" > "$new"
    chown root:wiki "$new"
    chmod 640 "$new"
    mv "$new" "$WIKI_ETC/email.php"
    note "The wiki sends password-reset e-mail through your SMTP account."
  else
    rm -f "$WIKI_ETC/email.php"
    note "The wiki sends no e-mail (no SMTP settings yet). A forgotten password is reset by you, on the server."
  fi
}

# Pip's paper for the wiki: deploy/wiki/Common.css and R.P.T.P's wolf, copied to /opt/wiki/look/ (outside what the web
# server shows). LocalSettings.php loads the CSS as a style module; ResourceLoader draws the wolf into it.
install_wiki_look() {
  local file target copied=0
  install -d -m 755 -o root -g root "$WIKI_LOOK"
  for file in "$SRC/wiki/Common.css:Common.css" "$WOLF_SVG:wolf.svg"; do
    target="$WIKI_LOOK/${file##*:}"
    file="${file%:*}"
    if [ ! -r "$file" ]; then
      warn "$file is missing, so the wiki keeps MediaWiki's plain look. Run this from a full copy of the repository."
      continue
    fi
    cmp -s "$file" "$target" 2> /dev/null && continue
    install -m 644 -o root -g root "$file" "$target"
    copied=$((copied + 1))
  done
  if [ "$copied" -gt 0 ]; then note "The wiki's look (Pip's paper) is in $WIKI_LOOK"; fi
}

# MediaWiki's maintenance scripts, as the user "wiki" (who owns the database), from a folder it may read.
wiki_php() { (cd / && runuser -u wiki -- php "$@"); }

# One page on the wiki, made only if it is not there yet: the wiki's own administrators may change it afterwards.
wiki_page_once() {
  local title="$1" summary="$2" text="$3" ip="$WIKI_ROOT/current" admin
  admin="$(read_setting "$ENV_FILE" WIKI_ADMIN_USER)"
  if wiki_php "$ip/maintenance/getText.php" "$title" > /dev/null 2>&1; then return 0; fi
  printf '%s\n' "$text" | wiki_php "$ip/maintenance/edit.php" --user "$admin" --summary "$summary" "$title" > /dev/null \
    && note "Made the page $title" || warn "Could not make the wiki page $title. Make it by hand when logged in as $admin."
}

setup_wiki() {
  step "The wiki (MediaWiki) at https://$WIKI"
  local v
  v="$(php_version)"
  [[ "$v" =~ ^8\.([1-9]|[1-9][0-9])$ ]] || die "PHP $v is installed, but MediaWiki $MW_BRANCH needs PHP 8.1 or newer."
  note "PHP $v"
  if id wiki > /dev/null 2>&1; then :; else
    useradd --system --user-group --home-dir "$WIKI_DATA" --no-create-home --shell /usr/sbin/nologin wiki
    note "Made the user \"wiki\". Nobody can log in as it."
  fi
  install -d -m 755 -o root -g root "$WIKI_ROOT" "$WIKI_ROOT/releases"
  install -d -m 750 -o wiki -g wiki "$WIKI_DATA" "$WIKI_DATA/data" "$WIKI_DATA/cache"

  local version dir fresh=0
  version="$(mw_version)"
  [[ "$version" =~ ^1\.[0-9]+\.[0-9]+$ ]] || die "Could not find a MediaWiki $MW_BRANCH release on $MW_RELEASES/$MW_BRANCH/. Give one with MW_VERSION=$MW_BRANCH.N"
  dir="$WIKI_ROOT/releases/mediawiki-$version"
  if [ -d "$dir" ]; then
    note "MediaWiki $version is already here."
  else
    rm -rf "$dir.part"
    fetch_mediawiki "$version" "$dir"
    note "Unpacked MediaWiki $version into $dir"
  fi

  # The first time: MediaWiki's own installer makes the database and the first administrator.
  if [ ! -f "$WIKI_DATA/data/wiki.sqlite" ]; then
    fresh=1
    local work admin
    admin="$(read_setting "$ENV_FILE" WIKI_ADMIN_USER)"
    work="$(mktemp -d)"
    chown wiki:wiki "$work"
    chmod 700 "$work"
    read_setting "$ENV_FILE" WIKI_ADMIN_PASSWORD > "$work/pass"
    chown wiki:wiki "$work/pass"
    chmod 600 "$work/pass"
    rm -f "$dir/LocalSettings.php"
    note "Running MediaWiki's installer (about a minute)."
    wiki_php "$dir/maintenance/install.php" --dbtype sqlite --dbpath "$WIKI_DATA/data" --dbname wiki \
      --server "https://$WIKI" --scriptpath "" --lang en --passfile "$work/pass" --confpath "$work" \
      "Game of Life wiki" "$admin" > "$work/install.log" 2>&1 \
      || { cat "$work/install.log" >&2; rm -rf "$work"; die "MediaWiki's installer stopped (its own words are above)."; }
    # Its own LocalSettings.php is thrown away: ours comes from the template in the repository.
    rm -rf "$work"
    note "The database is made: $WIKI_DATA/data/wiki.sqlite. Administrator: $admin (password in $ENV_FILE)."
  fi

  write_wiki_settings
  install_wiki_look
  ln -sfn "$WIKI_ETC/LocalSettings.php" "$dir/LocalSettings.php"
  local before=""
  [ -L "$WIKI_ROOT/current" ] && before="$(readlink "$WIKI_ROOT/current")"
  if [ "$before" != "$dir" ] && [ "$fresh" = 0 ] && [ -x /usr/local/sbin/community-backup ]; then
    note "A new MediaWiki version: saving a copy of the wiki first."
    /usr/local/sbin/community-backup || warn "The copy before the update failed. Look in $BACKUP_DIR before you go on."
  fi
  ln -sfn "$dir" "$WIKI_ROOT/current.new"
  mv -T "$WIKI_ROOT/current.new" "$WIKI_ROOT/current"
  # Brings the database up to this version. Safe on every run: nothing to do means nothing done.
  wiki_php "$WIKI_ROOT/current/maintenance/update.php" --quick > /dev/null \
    || die "MediaWiki's update.php failed. Run it by hand to see why: runuser -u wiki -- php $WIKI_ROOT/current/maintenance/update.php --quick"
  note "MediaWiki $version is live (database up to date)."

  # Old versions: the live one and the one before stay.
  local old
  for old in $(ls -1d "$WIKI_ROOT"/releases/mediawiki-* 2> /dev/null | sort -V | head -n -2); do
    [ "$old" = "$dir" ] || [ "$old" = "$before" ] || rm -rf "$old"
  done

  # PHP: the wiki's own pool of workers.
  local pool="/etc/php/$v/fpm/pool.d/wiki.conf" new
  new="$(mktemp)"
  render_fpm_pool > "$new"
  if [ -f "$pool" ] && cmp -s "$new" "$pool"; then rm -f "$new"; else install -m 644 "$new" "$pool"; rm -f "$new"; note "Wrote $pool"; fi
  "php-fpm$v" -t > /dev/null 2>&1 || die "PHP-FPM does not accept its configuration. Look with: php-fpm$v -t"
  systemctl enable "php$v-fpm" > /dev/null 2>&1 || true
  systemctl restart "php$v-fpm"
  WIKI_SOCKET_READY="$WIKI_SOCKET"

  # The pages every visitor should find: the adults-only notice, how to report a problem, and the privacy notice.
  wiki_page_once "MediaWiki:Signupstart" "Adults only" \
"'''This wiki is for adults only (18 and over).''' Anyone may read it. To write, make an account and confirm that you are 18 or older.

Use a made-up user name if you like. Do not write anything here that points to a person: no real names of others, no addresses, no photos.

Reading or writing here is not part of the game for children. The children's pages of the game never link here."
  wiki_page_once "Project:Report" "How to report a problem" \
"== Report a problem ==
If something on this wiki is illegal, hurts someone, or breaks the rules (EU Digital Services Act: notice and action), tell us:

* Say which page (its address) and what is wrong, and why.
* Write to the contact named in the [[Project:Privacy policy|privacy notice]]. ''(The contact is still to be named by the owner.)''
* Members of the forum can also flag a post there.

We look at every report, act on it as quickly as we can, and tell you what we decided and why."
  wiki_page_once "Project:Privacy policy" "Privacy notice (draft)" \
"'''Draft.''' Questions about privacy: '''privacy@gameoflife.digital''' (R.P.T.P, who runs the game, the forum and this wiki).

* Anyone may read without an account. The wiki web server writes no access log. Network addresses are processed to deliver pages and protect the service. The forum has a separate privacy notice.
* You write with your adult game account. This wiki gets its own alias, account number and placeholder email address. Your game name, real email and wallet stay private.
* If you belong to the DAO, tick ''Show that I am a DAO member on this site'' at sign-in to share membership publicly here. Leave it empty at your next wiki sign-in to stop sharing when the group syncs. The forum has its own choice.
* Your wiki username and edits are public. An existing account may keep an earlier name. Your edits stay under your wiki username after erasing your game account. For a rename, write to the address above.
* The address your computer comes from is not shown next to your edits.
* No cookies but the ones that keep you logged in. No analytics, no advertising, nothing loaded from other sites.
* Copies of the wiki (backups) are kept for 14 days."
  WIKI_READY=1
}

# The Charter onto the wiki: one page per Part and an index, made from docs/CHARTER.md of this copy of the
# repository. Imported only when the text changed. The pages are protected: the repository is the source.
import_charter() {
  local ip="$WIKI_ROOT/current" script="$REPO_DIR/scripts/charter-to-wiki.mjs" charter="$REPO_DIR/docs/CHARTER.md"
  local hash old xml admin title
  if ! command -v node > /dev/null 2>&1 || [ ! -f "$script" ] || [ ! -f "$charter" ]; then
    warn "Could not put the Charter on the wiki (Node.js or scripts/charter-to-wiki.mjs is missing). See deploy/COMMUNITY.md, \"The Charter on the wiki\"."
    return 0
  fi
  hash="$(node "$script" --charter "$charter" --hash)"
  old="$(cat "$WIKI_DATA/charter.sha256" 2> /dev/null || true)"
  if [ "$hash" = "$old" ]; then
    note "The Charter on the wiki is the same as docs/CHARTER.md."
    return 0
  fi
  xml="$WIKI_DATA/charter-wiki.xml"
  node "$script" --charter "$charter" --out "$xml" > /dev/null
  chown wiki:wiki "$xml"
  wiki_php "$ip/maintenance/importDump.php" --quiet "$xml" > /dev/null 2>&1 \
    || { warn "Importing the Charter failed. Try by hand: runuser -u wiki -- php $ip/maintenance/importDump.php $xml"; return 0; }
  wiki_php "$ip/maintenance/rebuildrecentchanges.php" > /dev/null 2>&1 || true
  admin="$(read_setting "$ENV_FILE" WIKI_ADMIN_USER)"
  while IFS= read -r title; do
    wiki_php "$ip/maintenance/protect.php" --user "$admin" --reason "Copy of docs/CHARTER.md: changed only by the Charter's own vote, then copied here" "$title" > /dev/null 2>&1 \
      || warn "Could not protect the wiki page $title."
  done < <(node "$script" --charter "$charter" --titles)
  printf '%s\n' "$hash" > "$WIKI_DATA/charter.sha256"
  note "The Charter is on the wiki: https://$WIKI/wiki/Charter (one page per Part, protected)."
}

# The guide onto the wiki (scripts/guide-to-wiki.mjs): the main page, one page per section and the forum's rooms,
# imported when the text changed and protected, like the Charter. Then the members' pages ("Players" and below),
# written only when a page is missing, never protected: after the first run they belong to the people who write them.
import_guide() {
  local ip="$WIKI_ROOT/current" script="$REPO_DIR/scripts/guide-to-wiki.mjs" forum="forum.$GAME"
  local hash old xml admin title dir n
  if wants_forum; then forum="$FORUM"; fi
  if ! command -v node > /dev/null 2>&1 || [ ! -f "$script" ]; then
    warn "Could not put the guide on the wiki (Node.js or scripts/guide-to-wiki.mjs is missing). See deploy/COMMUNITY.md, \"The guide on the wiki\"."
    return 0
  fi
  admin="$(read_setting "$ENV_FILE" WIKI_ADMIN_USER)"
  hash="$(node "$script" --game "$GAME" --forum "$forum" --hash)"
  old="$(cat "$WIKI_DATA/guide.sha256" 2> /dev/null || true)"
  if [ "$hash" = "$old" ]; then
    note "The guide on the wiki is the same as public/wiki.html."
  else
    xml="$WIKI_DATA/guide-wiki.xml"
    node "$script" --game "$GAME" --forum "$forum" --out "$xml" > /dev/null
    chown wiki:wiki "$xml"
    if wiki_php "$ip/maintenance/importDump.php" --quiet "$xml" > /dev/null 2>&1; then
      wiki_php "$ip/maintenance/rebuildrecentchanges.php" > /dev/null 2>&1 || true
      while IFS= read -r title; do
        wiki_php "$ip/maintenance/protect.php" --user "$admin" --reason "Copy of the game's guide (public/wiki.html): changed in the repository, then copied here" "$title" > /dev/null 2>&1 \
          || warn "Could not protect the wiki page $title."
      done < <(node "$script" --game "$GAME" --forum "$forum" --titles)
      printf '%s\n' "$hash" > "$WIKI_DATA/guide.sha256"
      note "The guide is on the wiki: https://$WIKI/wiki/Main_Page (protected)."
    else
      warn "Importing the guide failed. Try by hand: runuser -u wiki -- php $ip/maintenance/importDump.php $xml"
    fi
  fi
  dir="$(mktemp -d)"
  node "$script" --open-out "$dir" > /dev/null
  chmod -R a+rX "$dir"
  n=0
  while IFS= read -r title; do
    n=$((n + 1))
    if ! wiki_php "$ip/maintenance/getText.php" "$title" > /dev/null 2>&1; then
      wiki_php "$ip/maintenance/edit.php" --createonly --user "$admin" --summary "The first words of a members' page (scripts/guide-to-wiki.mjs)" "$title" < "$dir/$n.txt" > /dev/null 2>&1 \
        || warn "Could not write the wiki page $title."
    fi
  done < "$dir/titles"
  rm -rf "$dir"
  note "Check the editable pages at https://$WIKI/wiki/Players and https://$WIKI/wiki/Project"
}

# ---------- Step 5: the forum ----------
FORUM_READY=0
WIKI_SOCKET_READY=""

smtp_settings_ok() {
  local key value
  for key in FORUM_ADMIN_EMAIL SMTP_ADDRESS SMTP_PORT SMTP_USER_NAME SMTP_PASSWORD SMTP_START_TLS SMTP_DOMAIN SMTP_FROM; do
    value="$(read_setting "$ENV_FILE" "$key")"
    plain_value "$value" || return 1
  done
  [[ "$(read_setting "$ENV_FILE" SMTP_ADDRESS)" =~ ^[A-Za-z0-9.-]+$ ]] || return 1
  [[ "$(read_setting "$ENV_FILE" SMTP_PORT)" =~ ^[0-9]{2,5}$ ]] || return 1
  [[ "$(read_setting "$ENV_FILE" SMTP_START_TLS)" =~ ^(true|false)$ ]] || return 1
  [[ "$(read_setting "$ENV_FILE" FORUM_ADMIN_EMAIL)" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || return 1
  [[ "$(read_setting "$ENV_FILE" SMTP_FROM)" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || return 1
}

# Inspect the loaded main config and all includes. Never print nginx -T, which
# can include private configuration. Unknown layouts require manual review.
check_forum_nginx() {
  awk '
    /^# configuration file / {
      main = ($0 == "# configuration file /etc/nginx/nginx.conf:")
      forum = ($0 == "# configuration file /etc/nginx/conf.d/discourse.conf:")
      next
    }
    {
      sub(/#.*/, "")
      sub(/^[[:space:]]+/, "")
      sub(/[[:space:]]+$/, "")
      if ($0 ~ /(^|[;{[:space:]])access_log([[:space:]]|$)/ && $0 != "access_log off;") bad = 1
      if ($0 ~ /(^|[;{[:space:]])error_log([[:space:]]|$)/ && $0 != "error_log /dev/null crit;") bad = 1
      if (main && $0 == "access_log off;") main_off = 1
      if (main && $0 == "error_log /dev/null crit;") main_critical = 1
      if (!forum || !$0) next
      if ($0 == "server {") { servers++; line = 0; next }
      line++
      # These directives replace the first line of the server block.
      # Nested location blocks already contain their own access_log off.
      if (line == 1 && $0 == "access_log off;") off++
      if (line == 2 && $0 == "error_log /dev/null crit;") critical++
      if (line == 3 && $0 == "set_real_ip_from 172.16.0.0/12;") trusted++
      if (line == 4 && $0 == "real_ip_header X-Forwarded-For;") proxy++
    }
    END { exit (bad || !main_off || !main_critical || servers != 1 || off != 1 || critical != 1 || trusted != 1 || proxy != 1) }
  '
}

install_forum_privacy() {
  local script=/usr/local/lib/community-forum-privacy.rb
  # Stream the root-owned file into a non-root Rails process. No writable
  # shared-volume copy or database credentials on the host are needed.
  docker exec -i -u discourse -w /var/www/discourse -e FORUM_IP_CLEANUP=check app bundle exec rails runner - \
    < "$SRC/forum-privacy.rb" > /dev/null 2>&1 || die "Forum privacy preflight failed. Check deploy/COMMUNITY.md before serving the forum."
  install -m 600 -o root -g root "$SRC/forum-privacy.rb" "$script"
  cat > /etc/systemd/system/community-forum-privacy.service << 'EOF'
[Unit]
Description=Minimise old forum address fields
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
StandardInput=file:/usr/local/lib/community-forum-privacy.rb
StandardOutput=null
StandardError=null
TimeoutStartSec=15min
ExecStart=/usr/bin/docker exec -i -u discourse -w /var/www/discourse -e FORUM_IP_CLEANUP=apply app bundle exec rails runner -
EOF
  cat > /etc/systemd/system/community-forum-privacy.timer << 'EOF'
[Unit]
Description=Daily forum IP retention

[Timer]
OnCalendar=*-*-* 02:15:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
EOF
  chmod 644 /etc/systemd/system/community-forum-privacy.{service,timer}
  systemctl daemon-reload
  systemctl --quiet enable --now community-forum-privacy.timer
  systemctl is-active --quiet community-forum-privacy.timer || die "The forum privacy timer did not start."
}

setup_forum() {
  step "The forum (Discourse) at https://$FORUM"
  if [ -z "$(read_setting "$ENV_FILE" SMTP_ADDRESS)" ] || [ -z "$(read_setting "$ENV_FILE" FORUM_ADMIN_EMAIL)" ]; then
    warn "The forum is NOT set up yet: it needs e-mail. Fill in FORUM_ADMIN_EMAIL and the SMTP_ lines in $ENV_FILE (nano $ENV_FILE), then run this script again. deploy/COMMUNITY.md, \"What you provide\", says where to get them."
    return 0
  fi
  smtp_settings_ok || die "The e-mail settings in $ENV_FILE do not look right: SMTP_ADDRESS a plain server name, SMTP_PORT a number, SMTP_START_TLS true or false, FORUM_ADMIN_EMAIL and SMTP_FROM e-mail addresses, nothing on more than one line."

  systemctl enable --now docker > /dev/null 2>&1 || die "Docker did not start. Look with: journalctl -u docker -n 30"
  if [ -d "$DISCOURSE_DIR/.git" ]; then
    git -C "$DISCOURSE_DIR" pull --ff-only --quiet || warn "Could not update the launcher in $DISCOURSE_DIR (git pull). Going on with the one that is there."
  else
    [ ! -e "$DISCOURSE_DIR" ] || die "$DISCOURSE_DIR is there but is not the launcher's git folder. Move it away, then run this again."
    git clone --quiet "$DISCOURSE_REPO" "$DISCOURSE_DIR"
    note "Got Discourse's official launcher: $DISCOURSE_DIR"
  fi
  chmod 700 "$DISCOURSE_DIR/containers" 2> /dev/null || true
  local template
  for template in postgres redis web web.ratelimited; do
    [ -f "$DISCOURSE_DIR/templates/$template.template.yml" ] \
      || die "The launcher has no templates/$template.template.yml any more. Discourse changed its setup: compare $DISCOURSE_DIR/samples/standalone.yml with render_app_yml in this script."
  done
  # The upgrade page (docker_manager): only if the launcher's own sample still adds it.
  local manager=0
  grep -q 'docker_manager' "$DISCOURSE_DIR/samples/standalone.yml" 2> /dev/null && manager=1

  local app="$DISCOURSE_DIR/containers/app.yml" new changed=0
  new="$(umask 077 && mktemp "$DISCOURSE_DIR/containers/.app.yml.XXXXXX")"
  render_app_yml "$FORUM" "$FORUM_PORT" "$(read_setting "$ENV_FILE" FORUM_ADMIN_EMAIL)" "$(read_setting "$ENV_FILE" SMTP_ADDRESS)" \
    "$(read_setting "$ENV_FILE" SMTP_PORT)" "$(read_setting "$ENV_FILE" SMTP_USER_NAME)" "$(read_setting "$ENV_FILE" SMTP_PASSWORD)" \
    "$(read_setting "$ENV_FILE" SMTP_START_TLS)" "$(read_setting "$ENV_FILE" SMTP_DOMAIN)" "$(read_setting "$ENV_FILE" SMTP_FROM)" "$manager" > "$new"
  chmod 600 "$new"
  if [ -f "$app" ] && cmp -s "$new" "$app"; then
    rm -f "$new"
    note "$app is already right."
  else
    if [ -f "$app" ]; then
      cp -p "$app" "$app.before-$(date -u +%Y%m%d-%H%M%S)"
      note "Kept a copy of the earlier $app"
    fi
    mv "$new" "$app"
    changed=1
    note "Wrote $app (only root can read it: it holds the SMTP password)."
  fi

  local running=0
  [ "$(docker inspect -f '{{.State.Running}}' app 2> /dev/null || true)" = true ] && running=1
  if [ "$changed" = 1 ] || [ "$running" = 0 ] || [ "$REBUILD" = 1 ]; then
    note "Building and starting the forum's container. This takes 10 to 20 minutes."
    (cd "$DISCOURSE_DIR" && ./launcher rebuild app) > /dev/null 2>&1 || die "Discourse rebuild failed. Diagnose in a private admin session. Build output can contain secrets."
  else
    note "The forum's container is running and its settings did not change. (REBUILD=1 rebuilds it anyway.)"
  fi

  if ! docker exec app nginx -T 2>/dev/null | check_forum_nginx; then
    die "Unsafe or unknown forum nginx logging configuration. Keep the forum offline and review deploy/COMMUNITY.md."
  fi

  # Wait until it answers, then apply the privacy and adults-only settings.
  local tries=0
  until [ "$(curl -fsS --max-time 5 "http://127.0.0.1:$FORUM_PORT/srv/status" 2> /dev/null || true)" = ok ]; do
    tries=$((tries + 1))
    [ "$tries" -le 60 ] || die "The forum's container does not answer on 127.0.0.1:$FORUM_PORT after 5 minutes. Look with: cd $DISCOURSE_DIR && ./launcher logs app"
    sleep 5
  done
  note "The forum answers on 127.0.0.1:$FORUM_PORT."
  render_forum_settings | docker exec -i -u discourse -w /var/www/discourse app bundle exec rails runner - > /dev/null 2>&1 \
    || die "Could not apply the forum settings. Keep the forum offline and review deploy/COMMUNITY.md."
  install_forum_privacy
  # Signing in through the game, when the game is set up on this server.
  if [ -f "$GAME_ENV" ]; then
    render_forum_oidc "$GAME" "$(read_setting "$ENV_FILE" OIDC_FORUM_SECRET)" | \
      docker exec -i -u discourse -w /var/www/discourse app bundle exec rails runner - > /dev/null 2>&1 \
      || die "Could not configure the forum's sign-in through the game. See deploy/COMMUNITY.md."
  fi
  install_forum_theme
  install_forum_rooms
  FORUM_READY=1
}

# The forum's rooms (one per Senate seat, and Charter, Proposals, Ideas, Help), Pip's first post in each seat's room,
# and the DAO members' group, filled from the sign-in. Made by scripts/forum-rooms.mjs; it only adds what is missing.
install_forum_rooms() {
  local script="$REPO_DIR/scripts/forum-rooms.mjs" out="$DISCOURSE_DIR/shared/standalone/forum-rooms.rb" wiki="wiki.$GAME"
  if wants_wiki; then wiki="$WIKI"; fi
  if ! command -v node > /dev/null 2>&1 || [ ! -f "$script" ]; then
    warn "Could not make the forum's rooms (Node.js or scripts/forum-rooms.mjs is missing). Make them by hand (deploy/COMMUNITY.md, \"The rooms\")."
    return 0
  fi
  node "$script" --wiki "$wiki" --out "$out" || { warn "Could not write the forum's rooms."; return 0; }
  chmod 644 "$out"
  if docker exec app rails runner /shared/forum-rooms.rb; then
    note "The forum's rooms and the DAO members' group are there."
  else
    warn "Could not make the forum's rooms automatically (deploy/COMMUNITY.md, \"The rooms\")."
  fi
  rm -f "$out"
}

# ---------- One account: the forum and the wiki sign in through the game ----------
# The game keeps the sign-in key (/etc/game/oidc-key.pem) and the list of sites (OIDC_CLIENTS) in its own settings.
link_sign_in() {
  step "One account for the game, the forum and the wiki ($GAME)"
  valid_domain "$GAME" || die "GAME=\"$GAME\" is not a domain name."
  if [ ! -f "$GAME_ENV" ]; then
    warn "There is no $GAME_ENV (the game is not set up on this server), so the forum and the wiki keep their own sign-in."
    return 0
  fi
  local key=/etc/game/oidc-key.pem clients tmp forum="" wiki=""
  if [ ! -f "$key" ]; then
    tmp="$(umask 077 && mktemp /etc/game/.oidc-key.XXXXXX)"
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$tmp" 2> /dev/null || { rm -f "$tmp"; die "openssl could not make the sign-in key."; }
    chown root:game "$tmp" 2> /dev/null || chown root:root "$tmp"
    chmod 640 "$tmp"
    mv "$tmp" "$key"
    note "Made the game's sign-in key $key. Only root and the game can read it."
  fi
  if wants_forum; then forum="$FORUM"; fi
  if wants_wiki; then wiki="$WIKI"; fi
  clients="$(render_oidc_clients "$forum" "$wiki" "$(read_setting "$ENV_FILE" OIDC_FORUM_SECRET)" "$(read_setting "$ENV_FILE" OIDC_WIKI_SECRET)")" \
    || die "The sign-in secrets in $ENV_FILE have the wrong form. Delete the OIDC_ lines there and run this again."
  set_game_setting OIDC_KEY_FILE "$key"
  set_game_setting OIDC_ISSUER "https://$GAME"
  set_game_setting OIDC_CLIENTS "'$clients'"
  systemctl try-restart game.service 2> /dev/null || true
  note "The game now signs players in for ${forum:+the forum }${wiki:+the wiki}. It restarted to read that."
}
# Sets one line of the game's settings file, keeping every other line as it was. Arguments: key value
set_game_setting() {
  local key="$1" value="$2" tmp
  tmp="$(umask 077 && mktemp /etc/game/.game.env.XXXXXX)"
  awk -v k="$key" -v v="$value" 'BEGIN { done = 0 } index($0, k "=") == 1 { print k "=" v; done = 1; next } { print } END { if (!done) print k "=" v }' "$GAME_ENV" > "$tmp"
  chown --reference="$GAME_ENV" "$tmp"
  chmod --reference="$GAME_ENV" "$tmp"
  mv "$tmp" "$GAME_ENV"
}

# The forum's look: the theme "Pip's paper" (deploy/forum-theme), copied into the container's shared folder and
# installed by rails runner. No network: the theme is read from those files.
install_forum_theme() {
  local theme="$SRC/forum-theme" stage="$DISCOURSE_DIR/shared/standalone/forum-theme" wiki="" file
  for file in about.json common/color_definitions.scss common/common.scss common/header.html common/footer.html; do
    [ -r "$theme/$file" ] || { warn "$theme/$file is missing, so the forum keeps Discourse's own look."; return 0; }
  done
  if wants_wiki; then wiki="$WIKI"; fi
  rm -rf "$stage"
  install -d -m 755 "$stage" "$stage/common"
  install -m 644 "$theme/about.json" "$stage/about.json"
  install -m 644 "$theme/common/color_definitions.scss" "$stage/common/color_definitions.scss"
  install -m 644 "$theme/common/common.scss" "$stage/common/common.scss"
  install -m 644 "$theme/common/header.html" "$stage/common/header.html"
  render_forum_footer "$theme/common/footer.html" "$WOLF_SVG" "$wiki" "$RAVEN_FORUM" > "$stage/common/footer.html" \
    || { warn "Could not draw the forum's footer (is $WOLF_SVG there?). The forum keeps Discourse's own look."; return 0; }
  chmod 644 "$stage/common/footer.html"
  render_forum_theme > "$DISCOURSE_DIR/shared/standalone/community-theme.rb"
  chmod 644 "$DISCOURSE_DIR/shared/standalone/community-theme.rb"
  if docker exec app rails runner /shared/community-theme.rb; then
    note "The forum's look (Pip's paper) is installed and is the default theme."
  else
    warn "Could not install the forum's theme automatically. By hand: Admin > Customize > Themes > Install > From your device, with the files of deploy/forum-theme (deploy/COMMUNITY.md, \"How it looks\")."
  fi
}

# ---------- Step 6 ----------
configure_caddy() {
  step "The Caddy configuration for the forum and the wiki"
  install -d -m 755 "$CADDY_DIR"
  local file="$CADDY_DIR/community.caddy" new copy log
  new="$(mktemp)"
  log="$(mktemp)"
  {
    printf '# Written by deploy/community-setup.sh. Running it again writes this file again. Read by /etc/caddy/Caddyfile (import).\n'
    if [ "$FORUM_READY" = 1 ]; then printf '\n'; render_forum_caddy "$FORUM" "$FORUM_PORT" "$RAVEN_FORUM"; fi
    if [ "$WIKI_READY" = 1 ]; then printf '\n'; render_wiki_caddy "$WIKI" "$WIKI_ROOT" "$WIKI_SOCKET_READY" "$RAVEN_WIKI"; fi
  } > "$new"
  chmod 644 "$new"
  # Older Caddyfiles (written before vps-setup.sh knew about the community) lack the one line that reads this.
  if ! grep -qxF "$CADDY_IMPORT" /etc/caddy/Caddyfile; then
    cp -p /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.before-$(date -u +%Y%m%d-%H%M%S)"
    printf '\n# The forum and the wiki (adults only), written by deploy/community-setup.sh. No such file: nothing happens.\n%s\n' "$CADDY_IMPORT" >> /etc/caddy/Caddyfile
    note "Added the line that reads $CADDY_DIR to /etc/caddy/Caddyfile (vps-setup.sh writes the same line)."
  fi
  if [ -f "$file" ] && cmp -s "$new" "$file"; then
    rm -f "$new" "$log"
    note "$file is already right."
    return 0
  fi
  copy=""
  if [ -f "$file" ]; then copy="$(mktemp)"; cp -p "$file" "$copy"; fi
  mv "$new" "$file"
  # Caddy checks the whole configuration; a mistake puts the old file back and never reaches the live site.
  if ! caddy validate --config /etc/caddy/Caddyfile > "$log" 2>&1; then
    cat "$log" >&2
    if [ -n "$copy" ]; then mv "$copy" "$file"; else rm -f "$file"; fi
    rm -f "$log"
    die "Caddy does not accept the new configuration (its own words are above). The old one was put back."
  fi
  rm -f "$log" "$copy"
  systemctl reload caddy || systemctl restart caddy || die "Caddy did not reload. Look with: journalctl -u caddy -n 30"
  note "Wrote $file. Caddy checked it and is using it."
}

# ---------- Step 7 ----------
install_backup() {
  step "Nightly backups of the wiki, and a watch on the forum's own backups"
  install -d -m 700 -o root -g root "$BACKUP_DIR"
  local tool=/usr/local/sbin/community-backup new
  new="$(mktemp)"
  cat > "$new" << 'EOF'
#!/bin/bash
# community-backup: a copy of the wiki's database every night, and a check that the forum made its own.
# Installed by deploy/community-setup.sh. By hand:  community-backup    What it did:  journalctl -u community-backup
set -euo pipefail
umask 077
BACKUP_DIR=/var/backups/community
WIKI_DB_DIR=/var/lib/wiki/data
FORUM_BACKUPS=/var/discourse/shared/standalone/backups/default
day="$(date -u +%F)"
status=0
mkdir -p "$BACKUP_DIR"
# The wiki: every SQLite file, copied correctly even while the wiki writes, kept 14 days (like the game's).
for db in "$WIKI_DB_DIR"/*.sqlite; do
  [ -f "$db" ] || continue
  name="$(basename "$db" .sqlite)"
  part="$BACKUP_DIR/.$name-$day.part"
  if sqlite3 -readonly "$db" ".timeout 10000" ".backup '$part'" && [ -s "$part" ]; then
    gzip -c "$part" > "$part.gz" && mv "$part.gz" "$BACKUP_DIR/$name-$day.sqlite.gz"
    echo "Wiki backup saved: $BACKUP_DIR/$name-$day.sqlite.gz"
  else
    echo "Could not copy $db. No wiki backup was made today." >&2
    status=1
  fi
  rm -f "$part" "$part.gz"
done
find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.sqlite.gz' -mtime +13 -delete
# The forum backs itself up every day (Admin > Backups). Say so loudly if the newest copy is old.
if [ -d "$FORUM_BACKUPS" ]; then
  newest="$(find "$FORUM_BACKUPS" -maxdepth 1 -type f -name '*.tar.gz' -mtime -2 | head -n 1)"
  if [ -n "$newest" ]; then
    echo "Forum backup found: $newest"
  else
    echo "WARNING: the forum has made no backup in the last 2 days. Look in its Admin > Backups." >&2
    status=1
  fi
fi
exit "$status"
EOF
  install -m 755 -o root -g root "$new" "$tool"
  rm -f "$new"
  cat > /etc/systemd/system/community-backup.service << 'EOF'
# Runs community-backup once. community-backup.timer starts it every night. Written by deploy/community-setup.sh.
[Unit]
Description=Game of Life community: copy the wiki, check the forum's backup

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/community-backup
Nice=10
EOF
  cat > /etc/systemd/system/community-backup.timer << 'EOF'
# Starts community-backup every night, after the game's own backup. Written by deploy/community-setup.sh.
[Unit]
Description=Game of Life community: nightly backup

[Timer]
OnCalendar=*-*-* 03:50:00
RandomizedDelaySec=10min
Persistent=true

[Install]
WantedBy=timers.target
EOF
  chmod 644 /etc/systemd/system/community-backup.service /etc/systemd/system/community-backup.timer
  systemctl daemon-reload
  systemctl --quiet enable --now community-backup.timer
  note "Every night: the wiki to $BACKUP_DIR (14 days kept); the forum keeps its own 7 in $DISCOURSE_DIR/shared/standalone/backups/default."
}

# ---------- Step 8 ----------
remember_settings() {
  step "Remember the settings"
  cat > "$CONF.new" << EOF
# Settings for deploy/community-setup.sh, remembered for its next run. "off": not served from this server.
FORUM=$FORUM
WIKI=$WIKI
EOF
  chmod 644 "$CONF.new"
  mv "$CONF.new" "$CONF"
  note "Wrote $CONF"
}

summary() {
  local warning
  printf '\n============================================================\n'
  say "The community setup is done."
  printf '============================================================\n\n'
  if [ "$WIKI_READY" = 1 ]; then
    say "Wiki:   https://$WIKI/wiki/Charter"
    say "        Use the wiki administrator settings in $ENV_FILE (only root can read it)."
  fi
  if [ "$FORUM_READY" = 1 ]; then
    say "Forum:  https://$FORUM"
    say "        Sign up with the address in FORUM_ADMIN_EMAIL: that account becomes the administrator."
  elif wants_forum; then
    say "Forum:  not yet. Fill in the e-mail lines in $ENV_FILE, then run this again."
  fi
  say ""
  say "The HTTPS certificates arrive by themselves once the names point at this server (DNS, an A record each)."
  say "Backups: $BACKUP_DIR (the wiki) and the forum's own, in $DISCOURSE_DIR/shared/standalone/backups/default."
  say "Verify the forum's privacy settings and the cleanup job before allowing public traffic."
  say "Repeat these checks after updates. See deploy/COMMUNITY.md."
  if [ "${#WARNINGS[@]}" -gt 0 ]; then
    say ""
    say "Warnings from this run (please read):"
    for warning in "${WARNINGS[@]}"; do say "  - $warning"; done
  fi
  say ""
  say "The full guide: deploy/COMMUNITY.md"
}

usage() {
  cat << 'EOF'
community-setup: the forum (Discourse) and the wiki (MediaWiki) next to the game. Adults only. Run it as root:

  FORUM="forum.gameoflife.digital" WIKI="wiki.gameoflife.digital" bash deploy/community-setup.sh

Settings, written in front of the command (remembered after the first run):
  FORUM, WIKI   The two names. "off" stops serving one (nothing is deleted).
  FORCE=1       Go on with less than about 4 GB of memory or 12 GB of free disk. Not advised.
  REBUILD=1     Rebuild the forum's container even if nothing changed.
  MW_BRANCH     MediaWiki's long-term-support line (default 1.43). MW_VERSION, MW_SHA256: pin one exact release.

It is safe to run again. The guide: deploy/COMMUNITY.md
EOF
}

main() {
  case "${1:-}" in
    "") ;;
    --help | -h)
      usage
      exit 0
      ;;
    *) die "This script takes no options, only settings in front of it. Example: FORUM=\"forum.gameoflife.digital\" WIKI=\"wiki.gameoflife.digital\" bash $SRC/community-setup.sh" ;;
  esac
  trap 'on_error "$LINENO"' ERR
  preflight
  install_packages
  make_secrets_file
  if wants_wiki; then
    setup_wiki
    import_charter
    import_guide
  else
    step "The wiki: not on this server (WIKI is not set, or off)"
  fi
  if wants_forum; then
    setup_forum
  else
    step "The forum: not on this server (FORUM is not set, or off)"
  fi
  if wants_forum || wants_wiki; then link_sign_in; fi
  configure_caddy
  install_backup
  remember_settings
  trap - ERR
  summary
}

# Run only when this file is started, not when it is read in by another script
# (test/community.test.js reads it in to check the pieces it writes).
if [ "${BASH_SOURCE[0]}" = "$0" ]; then main "$@"; fi
