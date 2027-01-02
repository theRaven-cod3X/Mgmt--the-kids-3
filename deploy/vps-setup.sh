#!/bin/bash
# Start with deploy/HOSTINGER.md#verified-setup. Before any repository script runs as root, verify the
# exact reviewed commit from outside the checkout with the independently installed SSH trust list.
#
#   DOMAINS="gameoflife.digital www.gameoflife.digital" bash /root/game-setup/deploy/vps-setup.sh
#
# The guide that goes with it, step by step, is deploy/HOSTINGER.md. Read this script before you run it.
# It, and the two tools it installs (game-deploy and game-backup), are the only things from the repository
# that ever run as root, and only in the version you started by hand: a push to GitHub never updates them.
#
# It is safe to run again: every step first looks at what is already there. Run it again after the files in
# deploy/ changed, to bring the new versions onto the server.
#
# Settings go in front of the command, like DOMAINS above:
#   DOMAINS       The site's names, with spaces between them. Needed the first time; remembered after that.
#   CROSSROADS    Optional. Names of the crossroads site (malign.io), served from the same server: only the
#                 crossroads/ folder of the live release, plain files, no backend. Remembered after that.
#   KIDS          Optional. Names of the kids' page (malign.me): Pip's garden, plain files from playground/.
#   TEENS         Optional. Names of the teenagers' page (malign.tech): Pip's workshop, plain files from playground/.
#   SHOP          Optional. Names of Pip's shop (malign.shop): kids bring ideas, never money. Plain files from playground/.
#                 Both pages keep nothing and send nothing, and the server tells the browser to allow no sending.
#   REDIRECTS     Optional. Extra names that send every visitor on to the first CROSSROADS name (malign.io).
#   SHOP_KIDS, SHOP_TEENS, SHOP_ADULTS  Optional. The shop on each age's own site (shop.malign.me, shop.malign.tech,
#                 shop.gameoflife.digital): the idea box on youth sites and the catalogue on the adult site.
#   AGE_LINKS     Optional. name>https://address pairs: short names that forward each age to its own site,
#                 e.g. "kids.malign.io>https://malign.me adults.malign.shop>https://shop.gameoflife.digital".
#   RAVEN         Optional. 1 adds Pip’s six fixed Raven editions. Off by default. See deploy/HOSTINGER.md.
#   DAO_ALIAS     Optional. 1 enables the adult DAO shortcut on dao.gameoflife.digital. Off by default.
#   REPO_URL      Where the game's code is. Default: the public repository on GitHub.
#   BRANCH        The branch that goes live. Default: main.
#   AUTO_DEPLOY   1 (default): look at GitHub every 5 minutes and make new commits live.
#                 0: only when you run "game-deploy" yourself. Not given on a later run: it stays as it is.
#   HARDEN_SSH    Default 1 with a usable personal SSH key, otherwise 0. Test a new login first.
#                 0: keep current SSH settings. 1: allow only key login if a personal key is installed.
#
# Written for Ubuntu 22.04, 24.04, 26.04 and Debian 12, 13.

if [ -z "${BASH_VERSION:-}" ]; then
  echo "Please run this with bash:  bash deploy/vps-setup.sh" >&2
  exit 1
fi
set -Eeuo pipefail
# New files can be read by everyone unless a line below says otherwise. Some servers make root's files
# private by default, and then apt could not read the keys this script saves for it.
umask 022

DEFAULT_REPO_URL="https://github.com/theRaven-cod3X/mgmt--the-kids-3"
# The game needs Node 22.13 or newer for the built-in SQLite, and the build of apps/web 22.17. Node 22 is the "maintenance LTS" line:
# it gets security fixes until the end of April 2027. Before then the game has to move to Node 24.
NODE_MIN="22.17.0" # what SvelteKit asks for (apps/web)
NODE_MAJOR=22
STEPS=12
STEP=0
WARNINGS=()
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" # the deploy/ directory this script is in
CONF=/etc/game/deploy.conf
ENV_FILE=/etc/game/game.env

say() { printf '%s\n' "$*"; }
note() { printf '    %s\n' "$*"; }
# A warning is shown at once and again in the summary at the end, where it is not lost in the scroll.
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
# Says where the script stopped. The command is shown as it is written in this file, so a value such as a
# secret is never printed, only its name.
on_error() {
  printf '\nSTOPPED in step %s of %s. This command failed (line %s of vps-setup.sh):\n    %s\n' "$STEP" "$STEPS" "$2" "$1" >&2
  printf 'Nothing is lost. Fix what it complains about, then run this script again: it is safe to run twice.\n' >&2
}

# version_ge A B: true when version A is the same as B, or newer. Only the first three numbers count, so
# "v22.13.1" and Debian's "22.22.0+dfsg-1" both work. Anything that is not a version counts as too old.
version_ge() {
  local a b i
  local -a x=() y=()
  a="$(printf '%s' "$1" | sed -E 's/^v//; s/[^0-9.].*$//')"
  b="$(printf '%s' "$2" | sed -E 's/^v//; s/[^0-9.].*$//')"
  [[ "$a" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] || return 1
  IFS=. read -r -a x <<< "$a"
  IFS=. read -r -a y <<< "$b"
  for i in 0 1 2; do
    if [ "$((10#${x[i]:-0}))" -gt "$((10#${y[i]:-0}))" ]; then return 0; fi
    if [ "$((10#${x[i]:-0}))" -lt "$((10#${y[i]:-0}))" ]; then return 1; fi
  done
  return 0
}

# A plain host name such as gameoflife.digital. Nothing else may reach the Caddy configuration.
valid_domain() {
  [[ "$1" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{2,59})$ ]]
}

# Validate both new and remembered forwards against the currently configured roles.
# Custom non-age names can still point to a specific HTTPS page.
valid_age_link() {
  local source="${1%%>*}" target="${1#*>}" host age base sites shops
  valid_domain "$source" || return 1
  [[ "$target" =~ ^https://([A-Za-z0-9.-]+)([/?][A-Za-z0-9./?=_-]*)?$ ]] || return 1
  host="${BASH_REMATCH[1],,}"
  valid_domain "$host" || return 1
  source="${source#www.}"
  age="${source%%.*}"
  base="${source#*.}"
  case "$age" in
    kids) sites="${KIDS:-}"; shops="${SHOP_KIDS:-}" ;;
    teens) sites="${TEENS:-}"; shops="${SHOP_TEENS:-}" ;;
    adults|seniors) sites="${DOMAINS:-}"; shops="${SHOP_ADULTS:-}" ;;
    # Pip's passport: one page, on the kids' domain, whichever site's name was typed.
    passport) [[ " ${KIDS:-} " = *" $host "* && "$target" = "https://$host/makers/passport.html?from=mars" ]]; return ;;
    *) return 0 ;;
  esac
  # Age shortcuts point at a site root. A server set up before December 2026 may still have ?slow=1 on its
  # seniors links; render_caddyfile leaves it out.
  [[ "$age" = seniors && "$target" = "https://$host/?slow=1" ]] || [[ "${target%/}" = "https://$host" ]] || return 1
  if [[ " ${SHOP:-} " = *" $base "* ]]; then
    [[ " $shops " = *" $host "* ]]
  elif [[ " ${CROSSROADS:-} ${DOMAINS:-} " = *" $base "* ]]; then
    [[ " $sites " = *" $host "* ]]
  else
    [[ " $sites $shops " = *" $host "* ]]
  fi
}

read_age_links() {
  AGE_LINKS="${AGE_LINKS:-$(read_setting "$CONF" AGE_LINKS)}"
  AGE_LINKS="$(printf '%s' "$AGE_LINKS" | tr -s ' ' | sed 's/^ //; s/ $//')"
  AGE_LINK_NAMES=""
  local link
  for link in $AGE_LINKS; do
    valid_age_link "$link" || die 'Invalid AGE_LINKS. Use name>https://address. Each age must lead to its configured site or shop, and passport. to the passport page.'
    AGE_LINK_NAMES="$AGE_LINK_NAMES ${link%%>*}"
  done
  AGE_LINK_NAMES="${AGE_LINK_NAMES# }"
}

# Reads one setting from a file of KEY=VALUE lines, without running the file as a script.
# (The same small reader as in game-deploy.sh: each script is one file that stands alone.)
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

# The installer also runs from a standalone copy of deploy/. The deploy tests compare these
# exact, case-sensitive names with tools/library/published.json. Never infer them from the cache.
# Pip's books for readers of 18 and over (server/adult-books.json) are never on this list: only the game hands them out.
render_library_route() {
  local IFS='|'
  local -a books=(
    Billiyon-aur-Kutton-ke-liye-Pip-ki-Chhoti-Kitab-HI
    Biral-ar-Kukurer-Jonno-Piper-Chhotto-Boi-BN
    Buku-Kecil-Pip-untuk-Kucing-dan-Anjing-ID
    Carticica-lui-Pip-pentru-pisici-si-caini-RO
    Cuon-sach-nho-cua-Pip-danh-cho-meo-va-cho-VI
    Das-kleine-Buch-von-Pip-fur-Katzen-und-Hunde-DE
    Den-lilla-boken-om-Pip-for-katter-och-hundar-SV
    El-pequeno-libro-de-Pip-para-gatos-y-perros-ES
    Goyangi-wa-Gangaji-reul-wihan-Pip-ui-Jageun-Chaek-KO
    HaSefer-HaKatan-shel-Pip-leChatulim-uliChlavim-HE
    Het-kleine-boek-van-Pip-voor-katten-en-honden-NL
    Il-piccolo-libro-di-Pip-per-gatti-e-cani-IT
    Kediler-ve-Kopekler-icin-Pipin-Kucuk-Kitabi-TR
    Ketab-e-Kuchak-e-Pip-baraye-Gorbeha-va-Sagha-FA
    Kitab-Pip-al-Saghir-lil-Qitat-wal-Kilab-AR
    Kitabu-Kidogo-cha-Pip-kwa-Paka-na-Mbwa-SW
    Le-petit-livre-de-Pip-pour-les-chats-et-les-chiens-FR
    Mala-knizka-o-Pipovi-pre-macky-a-psy-SK
    Mala-knizka-o-Pipovi-pro-kocky-a-psy-CS
    Mala-ksiazeczka-o-Pipie-dla-kotow-i-psow-PL
    Malenka-knyzhka-pro-Pipa-dlia-kotiv-i-sobak-UK
    Malenkaya-knizhka-pro-Pipa-dlya-koshek-i-sobak-RU
    Mazoji-Pipo-knygele-katems-ir-sunims-LT
    Nangsue-Lem-Lek-khong-Pip-samrap-Maeo-lae-Ma-TH
    Neko-to-Inu-no-tame-no-Pippu-no-Chiisana-Hon-JA
    O-Pip-e-a-IA-que-nao-mete-tanto-medo-PT
    O-Pip-kai-i-ochi-kai-toso-tromaktiki-TN-EL
    O-pequeno-livro-do-Pip-para-gatos-e-caes-PT
    Pip-Dreams-3-to-5-AR
    Pip-Dreams-3-to-5-BN
    Pip-Dreams-3-to-5-CAT
    Pip-Dreams-3-to-5-CS
    Pip-Dreams-3-to-5-DE
    Pip-Dreams-3-to-5-DOG
    Pip-Dreams-3-to-5-EL
    Pip-Dreams-3-to-5-EN
    Pip-Dreams-3-to-5-ES
    Pip-Dreams-3-to-5-FA
    Pip-Dreams-3-to-5-FI
    Pip-Dreams-3-to-5-FR
    Pip-Dreams-3-to-5-HE
    Pip-Dreams-3-to-5-HI
    Pip-Dreams-3-to-5-HU
    Pip-Dreams-3-to-5-ID
    Pip-Dreams-3-to-5-IT
    Pip-Dreams-3-to-5-JA
    Pip-Dreams-3-to-5-KO
    Pip-Dreams-3-to-5-LT
    Pip-Dreams-3-to-5-NL
    Pip-Dreams-3-to-5-PL
    Pip-Dreams-3-to-5-PT
    Pip-Dreams-3-to-5-RO
    Pip-Dreams-3-to-5-RU
    Pip-Dreams-3-to-5-SK
    Pip-Dreams-3-to-5-SV
    Pip-Dreams-3-to-5-SW
    Pip-Dreams-3-to-5-TA
    Pip-Dreams-3-to-5-TH
    Pip-Dreams-3-to-5-TR
    Pip-Dreams-3-to-5-UK
    Pip-Dreams-3-to-5-VI
    Pip-Dreams-3-to-5-ZH
    Pip-a-ne-tak-strasidelna-AI-CS
    Pip-a-nie-az-taka-strasidelna-AI-SK
    Pip-and-the-Not-So-Scary-AI-CAT
    Pip-and-the-Not-So-Scary-AI-DOG
    Pip-and-the-Not-So-Scary-AI-EN
    Pip-and-the-Weather-Inside-6-to-8-AR
    Pip-and-the-Weather-Inside-6-to-8-BN
    Pip-and-the-Weather-Inside-6-to-8-CAT
    Pip-and-the-Weather-Inside-6-to-8-CS
    Pip-and-the-Weather-Inside-6-to-8-DE
    Pip-and-the-Weather-Inside-6-to-8-DOG
    Pip-and-the-Weather-Inside-6-to-8-EL
    Pip-and-the-Weather-Inside-6-to-8-EN
    Pip-and-the-Weather-Inside-6-to-8-ES
    Pip-and-the-Weather-Inside-6-to-8-FA
    Pip-and-the-Weather-Inside-6-to-8-FI
    Pip-and-the-Weather-Inside-6-to-8-FR
    Pip-and-the-Weather-Inside-6-to-8-HE
    Pip-and-the-Weather-Inside-6-to-8-HI
    Pip-and-the-Weather-Inside-6-to-8-HU
    Pip-and-the-Weather-Inside-6-to-8-ID
    Pip-and-the-Weather-Inside-6-to-8-IT
    Pip-and-the-Weather-Inside-6-to-8-JA
    Pip-and-the-Weather-Inside-6-to-8-KO
    Pip-and-the-Weather-Inside-6-to-8-LT
    Pip-and-the-Weather-Inside-6-to-8-NL
    Pip-and-the-Weather-Inside-6-to-8-PL
    Pip-and-the-Weather-Inside-6-to-8-PT
    Pip-and-the-Weather-Inside-6-to-8-RO
    Pip-and-the-Weather-Inside-6-to-8-RU
    Pip-and-the-Weather-Inside-6-to-8-SK
    Pip-and-the-Weather-Inside-6-to-8-SV
    Pip-and-the-Weather-Inside-6-to-8-SW
    Pip-and-the-Weather-Inside-6-to-8-TA
    Pip-and-the-Weather-Inside-6-to-8-TH
    Pip-and-the-Weather-Inside-6-to-8-TR
    Pip-and-the-Weather-Inside-6-to-8-UK
    Pip-and-the-Weather-Inside-6-to-8-VI
    Pip-and-the-Weather-Inside-6-to-8-ZH
    Pip-ar-Toto-Bhoyer-Noy-Emon-AI-BN
    Pip-aur-AI-jo-Utna-Daravna-Nahin-HI
    Pip-dan-AI-yang-Tidak-Terlalu-Menakutkan-ID
    Pip-e-l-IA-che-non-fa-cosi-paura-IT
    Pip-en-de-niet-zo-enge-AI-NL
    Pip-es-a-nem-is-olyan-ijeszto-MI-HU
    Pip-et-l-IA-qui-ne-fait-pas-si-peur-FR
    Pip-for-Cats-and-Dogs-EN
    Pip-gwa-Geureoke-Museopji-Aneun-Ingongjineung-KO
    Pip-i-ne-takoy-uzh-strashny-II-RU
    Pip-i-ne-takyi-uzhe-i-strashnyi-ShI-UK
    Pip-i-nie-taka-straszna-AI-PL
    Pip-ja-ei-niin-pelottava-tekoaly-FI
    Pip-kap-AI-thi-Mai-Na-Klua-Khanat-Nan-TH
    Pip-kis-konyve-macskaknak-es-kutyaknak-HU
    Pip-na-AI-Isiyoogopesha-Sana-SW
    Pip-och-den-inte-sa-laskiga-AI-n-SV
    Pip-si-AI-ul-nu-chiar-asa-de-infricosator-RO
    Pip-und-die-gar-nicht-so-gruselige-KI-DE
    Pip-va-AI-khong-dang-so-lam-dau-VI
    Pip-va-Hush-e-Masnui-ye-Na-Chandan-Tarsnak-FA
    Pip-ve-O-Kadar-da-Korkunc-Olmayan-Yapay-Zeka-TR
    Pip-veHaBina-HaMelachutit-HaLo-Kol-Kach-Mafchida-HE
    Pip-wal-Dhaka-al-Istinai-Ghayr-al-Mukhif-Jiddan-AR
    Pip-y-la-IA-que-no-da-tanto-miedo-ES
    Pipas-ir-ne-toks-jau-baisus-DI-LT
    Pipin-pieni-kirja-kissoille-ja-koirille-FI
    Pippu-to-Sonnani-Kowakunai-AI-JA
    Pippum-Avvalavu-Bayamillatha-AI-yum-TA
    Pips-Map-of-Brave-9-to-12-AR
    Pips-Map-of-Brave-9-to-12-BN
    Pips-Map-of-Brave-9-to-12-CAT
    Pips-Map-of-Brave-9-to-12-CS
    Pips-Map-of-Brave-9-to-12-DE
    Pips-Map-of-Brave-9-to-12-DOG
    Pips-Map-of-Brave-9-to-12-EL
    Pips-Map-of-Brave-9-to-12-EN
    Pips-Map-of-Brave-9-to-12-ES
    Pips-Map-of-Brave-9-to-12-FA
    Pips-Map-of-Brave-9-to-12-FI
    Pips-Map-of-Brave-9-to-12-FR
    Pips-Map-of-Brave-9-to-12-HE
    Pips-Map-of-Brave-9-to-12-HI
    Pips-Map-of-Brave-9-to-12-HU
    Pips-Map-of-Brave-9-to-12-ID
    Pips-Map-of-Brave-9-to-12-IT
    Pips-Map-of-Brave-9-to-12-JA
    Pips-Map-of-Brave-9-to-12-KO
    Pips-Map-of-Brave-9-to-12-LT
    Pips-Map-of-Brave-9-to-12-NL
    Pips-Map-of-Brave-9-to-12-PL
    Pips-Map-of-Brave-9-to-12-PT
    Pips-Map-of-Brave-9-to-12-RO
    Pips-Map-of-Brave-9-to-12-RU
    Pips-Map-of-Brave-9-to-12-SK
    Pips-Map-of-Brave-9-to-12-SV
    Pips-Map-of-Brave-9-to-12-SW
    Pips-Map-of-Brave-9-to-12-TA
    Pips-Map-of-Brave-9-to-12-TH
    Pips-Map-of-Brave-9-to-12-TR
    Pips-Map-of-Brave-9-to-12-UK
    Pips-Map-of-Brave-9-to-12-VI
    Pips-Map-of-Brave-9-to-12-ZH
    Pipu-de-Xiaoshu-Maogou-Ban-ZH
    Pipu-he-Mei-Name-Kepa-de-Rengong-Zhineng-ZH
    Poonaigalukkum-Naaigalukkum-Pippin-Kuttip-Puthagam-TA
    Still-Dreaming-13-to-17-AR
    Still-Dreaming-13-to-17-BN
    Still-Dreaming-13-to-17-CAT
    Still-Dreaming-13-to-17-CS
    Still-Dreaming-13-to-17-DE
    Still-Dreaming-13-to-17-DOG
    Still-Dreaming-13-to-17-EL
    Still-Dreaming-13-to-17-EN
    Still-Dreaming-13-to-17-ES
    Still-Dreaming-13-to-17-FA
    Still-Dreaming-13-to-17-FI
    Still-Dreaming-13-to-17-FR
    Still-Dreaming-13-to-17-HE
    Still-Dreaming-13-to-17-HI
    Still-Dreaming-13-to-17-HU
    Still-Dreaming-13-to-17-ID
    Still-Dreaming-13-to-17-IT
    Still-Dreaming-13-to-17-JA
    Still-Dreaming-13-to-17-KO
    Still-Dreaming-13-to-17-LT
    Still-Dreaming-13-to-17-NL
    Still-Dreaming-13-to-17-PL
    Still-Dreaming-13-to-17-PT
    Still-Dreaming-13-to-17-RO
    Still-Dreaming-13-to-17-RU
    Still-Dreaming-13-to-17-SK
    Still-Dreaming-13-to-17-SV
    Still-Dreaming-13-to-17-SW
    Still-Dreaming-13-to-17-TA
    Still-Dreaming-13-to-17-TH
    Still-Dreaming-13-to-17-TR
    Still-Dreaming-13-to-17-UK
    Still-Dreaming-13-to-17-VI
    Still-Dreaming-13-to-17-ZH
    The-Little-Book-of-Pip-for-Cats-and-Dogs-CAT
    The-Little-Book-of-Pip-for-Cats-and-Dogs-DOG
    To-mikro-vivlio-tou-Pip-gia-gates-kai-skylous-EL
  )
  cat << EOF
	@library path_regexp library ^/books/(${books[*]})[.]pdf$
	handle @library {
		root * /var/lib/game-library/published
		file_server
	}
EOF
}

# A fixed page can open a matching destination on another host. Keep redirects
# read-only. Only the larger reading mode may change an adult destination.
render_stop() {
  local key="$1" standard="$2" large="${3:-}"
  if [ -n "$large" ]; then
    cat << EOF_SLOW
	@${key}_large {
		method GET HEAD
		path /$key.html
		query slow=1
	}
	redir @${key}_large "$large" 302
EOF_SLOW
  fi
  cat << EOF_STOP
	@go_${key} {
		method GET HEAD
		path /$key.html
	}
	redir @go_${key} "$standard" 302
EOF_STOP
}

# These pages live only on the crossroads. A shortcut first resolves to its
# own host, so a child's URL cannot select an adult view via a query or hash.
render_shared_stops() {
  local cross="$1" age="$2" makers="${3:-}" key tag large
  [ -n "$cross" ] || return 0
  for key in map music artists roadmap heroes muses; do
    tag=""; large=""
    if [ -n "$age" ]; then
      if [ "$key" = map ]; then tag="#$age"; else tag="#view-$age"; fi
    fi
    if [ "$age" = adults ]; then large="https://$cross/$key.html?slow=1$tag"; fi
    if [ "$key" = muses ] && [ -n "$makers" ]; then
      if [ -n "$large" ]; then large="https://$makers/makers/muses.html?slow=1$tag"; fi
      render_stop muses "https://$makers/makers/muses.html$tag" "$large"
      continue
    fi
    render_stop "$key" "https://$cross/$key.html$tag" "$large"
  done
}

# The makers' pages moved from the crossroads to one folder of the kids' domain (malign.me/makers/). Old addresses
# forward there. A browser keeps the # part by itself, and only ?slow=1 is carried on: nothing else a visitor typed.
# The passport and the pages whose stamps it holds live there too. from=mars tells them that the visitor was on malign.io a
# moment ago, so the passport kept there is fetched first (crossroads/passport-trip.js, on the device alone). A release
# from before the move cannot fetch it, so without that file these pages stay on malign.io.
render_makers_moved() {
  cat << EOF_MOVED
	@makers_large {
		method GET HEAD
		path_regexp makers ^/(muses|muse-[a-z]+)\.html$
		query slow=1
	}
	redir @makers_large https://$1/makers/{re.makers.1}.html?slow=1 302
	@makers_moved {
		method GET HEAD
		path_regexp makers ^/(muses|muse-[a-z]+)\.html$
	}
	redir @makers_moved https://$1/makers/{re.makers.1}.html 302
	@home_large {
		method GET HEAD
		path_regexp home ^/(passport|music|artists|heroes|hero-[a-z]+|bazi)\.html$
		file {
			root /opt/game/current/crossroads
			try_files /passport-trip.html
		}
		query slow=1
	}
	redir @home_large https://$1/makers/{re.home.1}.html?slow=1&from=mars 302
	@home_moved {
		method GET HEAD
		path_regexp home ^/(passport|music|artists|heroes|hero-[a-z]+|bazi)\.html$
		file {
			root /opt/game/current/crossroads
			try_files /passport-trip.html
		}
	}
	redir @home_moved https://$1/makers/{re.home.1}.html?from=mars 302
EOF_MOVED
}

# malign.me/makers/: pages about who and what is behind the game, for every age, and Pip's passport with the music, the
# artists and the heroes. They are files of the crossroads, in a
# folder of their own, because their words and Christmas look differ from the garden's files of the same name.
render_makers_pages() {
  cat << 'EOF_MAKERS'
	@makers path /makers/muses.html /makers/muse-*.html /makers/journey.css /makers/heroes.css /makers/cream.css /makers/christmas.css /makers/shell.js /makers/install.js /makers/passport.webmanifest /makers/app-passport-192.png /makers/app-passport-512.png /makers/shell.css /makers/navigation.js /makers/flags.js /makers/pip-help.js /makers/pip-help.css /makers/screens.js /makers/season.js /makers/read-aloud.js /makers/site-words.js /makers/words-*.js /makers/ring.svg /makers/wolf.svg /makers/fredoka.woff2 /makers/nunito.woff2 /makers/berkshire.woff2 /makers/passport.html /makers/home-print.js /makers/star-animal.js /makers/home-print.css /makers/cabin.js /makers/cabin.css /makers/passport-move.js /makers/knock.js /makers/picture.js /makers/bazi.html /makers/bazi.js /makers/bazi.css /makers/bazi-*.js /makers/music.html /makers/artists.html /makers/heroes.html /makers/hero-*.html /makers/passport-trip.html /makers/artists.css /makers/artists.js /makers/beat.js /makers/film-art.js /makers/flight.svg /makers/heroes.js /makers/music.css /makers/music.js /makers/offline.js /makers/passport-badges.js /makers/passport-core.js /makers/passport-desk.js /makers/passport-menu.js /makers/passport-pattern.js /makers/passport-steps.css /makers/passport-steps.js /makers/passport-store.js /makers/passport-trip-page.js /makers/passport-trip.js /makers/passport.css /makers/passport.js /makers/tour-kit.js /makers/zodiac-calendar.js /makers/zodiac-wheel.js /makers/bedtime.js /makers/heart-post.js /makers/muse-light.js
	handle @makers {
		# Their drawings time each cell with a style attribute, so these pages keep the crossroads' own policy.
		header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
		uri strip_prefix /makers
		root * /opt/game/current/crossroads
		file_server
	}
	# The worker that keeps the passport's pages for offline use, under the same rules as malign.io's own. Pages with a
	# language in front (/de/makers/) are outside its folder, so it may answer for the site; it leaves every other page alone.
	@makers_worker path /makers/sw.js
	handle @makers_worker {
		header Content-Security-Policy "default-src 'none'; connect-src 'self'"
		header Cache-Control no-cache
		header Service-Worker-Allowed /
		uri strip_prefix /makers
		root * /opt/game/current/crossroads
		file_server
	}
	# Their neighbours that stay on Mars.
	@makers_mars {
		method GET HEAD
		path_regexp mars ^/makers/(index|family|map|roadmap|rooftop|community)\.html$
	}
	redir @makers_mars https://malign.io/{re.mars.1}.html 302
	@makers_home {
		method GET HEAD
		path /makers /makers/ /muses
	}
	redir @makers_home /makers/muses.html 302
EOF_MAKERS
  if [ "$1" = 1 ]; then
    cat << 'EOF_AUTHOR'
	@author {
		method GET HEAD
		path /author /author/ /author.html
	}
	redir @author https://raven.malign.me/author.html 302
EOF_AUTHOR
  fi
}

# malign.tech/garden/: Pip's garden for kids, in a folder of the domain that holds every game. $1 lists its files as they
# are named in playground/. The pages that stay on the kids' own domain are not among them.
render_garden() {
  local name list=""
  for name in $1 /kids.js /garden-move.js; do
    case "$name" in *.html|/pip-riddle.*) ;; *) list+=" /garden$name" ;; esac
  done
  cat << EOF_GARDEN
	@garden_bare {
		method GET HEAD
		path /garden /garden/index.html /garden/kids.html
	}
	redir @garden_bare /garden/ 302
	@garden path /garden/
	handle @garden {
		rewrite * /kids.html
		root * /opt/game/current/playground
		file_server
	}
	@garden_files path$list
	handle @garden_files {
		uri strip_prefix /garden
		root * /opt/game/current/playground
		file_server
	}
	@garden_arcade path /garden/arcade-falling.js /garden/arcade-falling.css /garden/arcade-beat.js /garden/arcade-beat.css /garden/arcade-mail.js /garden/arcade-mail.css /garden/arcade-comet.js /garden/arcade-comet.css /garden/arcade-seed.js /garden/arcade-seed.css
	handle @garden_arcade {
		uri strip_prefix /garden
		root * /opt/game/current/public
		file_server
	}
EOF_GARDEN
}

# malign.tech/games/: the full games that every age shares, and the page that names every game. They are files of the
# crossroads in a folder of their own, for the same reason as the makers' pages. Old addresses on malign.io forward there.
# A release from before the move has no games.html, and then these pages stay on malign.io.
render_games_moved() {
  cat << EOF_PLAYED
	@games_front {
		method GET HEAD
		path /games.html
		file {
			root /opt/game/current/crossroads
			try_files /games.html
		}
	}
	redir @games_front https://$1/games/ 302
	@games_large {
		method GET HEAD
		path_regexp play ^/(family|game-night|party)\.html$
		file {
			root /opt/game/current/crossroads
			try_files /games.html
		}
		query slow=1
	}
	redir @games_large https://$1/games/{re.play.1}.html?slow=1 302
	@games_moved {
		method GET HEAD
		path_regexp play ^/(family|game-night|party)\.html$
		file {
			root /opt/game/current/crossroads
			try_files /games.html
		}
	}
	redir @games_moved https://$1/games/{re.play.1}.html 302
EOF_PLAYED
}
render_games_pages() {
  cat << 'EOF_GAMES'
	@games_bare {
		method GET HEAD
		path /games /games/index.html /games/games.html
	}
	redir @games_bare /games/ 302
	@games_front path /games/
	handle @games_front {
		header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
		rewrite * /games.html
		root * /opt/game/current/crossroads
		file_server
	}
	@games path /games/berkshire.woff2 /games/christmas.css /games/cream.css /games/family-balance.js /games/family.css /games/family.html /games/family.js /games/film-art.css /games/film-art.js /games/flags.js /games/flight.svg /games/fredoka.woff2 /games/game-night.css /games/game-night.html /games/game-night.js /games/games.js /games/homecoming-art.js /games/install.js /games/journey.css /games/map.css /games/navigation.js /games/night-games.js /games/nunito.woff2 /games/offline.js /games/party-cake.js /games/party.css /games/party.html /games/party.js /games/passport-badges.js /games/passport-core.js /games/passport-menu.js /games/passport-store.js /games/passport-trip.js /games/picture.js /games/pip-help.js /games/read-aloud.js /games/ring.svg /games/rocket-paint.js /games/screens.js /games/shell.css /games/shell.js /games/site-words.js /games/tour-kit.js /games/wolf.svg /games/zodiac-calendar.js /games/words-*.js
	handle @games {
		# Their drawings time each cell with a style attribute, so these pages keep the crossroads' own policy.
		header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
		uri strip_prefix /games
		root * /opt/game/current/crossroads
		file_server
	}
	# The worker that keeps the games for offline use, under the same rules as malign.io's own.
	@games_worker path /games/sw.js
	handle @games_worker {
		header Content-Security-Policy "default-src 'none'; connect-src 'self'"
		header Cache-Control no-cache
		header Service-Worker-Allowed /
		uri strip_prefix /games
		root * /opt/game/current/crossroads
		file_server
	}
EOF_GAMES
}

read_dao_alias() {
  DAO_ALIAS="${DAO_ALIAS:-$(read_setting "$CONF" DAO_ALIAS)}"
  DAO_ALIAS="${DAO_ALIAS:-0}"
  DAO_ALIAS_NAME=""
  case "$DAO_ALIAS" in
    0) return 0 ;;
    1) ;;
    *) die 'DAO_ALIAS must be 0 or 1.' ;;
  esac
  [[ "${DOMAINS%% *}" = gameoflife.digital ]] || die 'DAO_ALIAS=1 requires gameoflife.digital as the primary game domain.'
  DAO_ALIAS_NAME=dao.gameoflife.digital
}

# Keep sign-in and the adult checks on one origin. No caller-supplied path or query is copied.
render_dao_alias() {
  cat << 'EOF_DAO'

dao.gameoflife.digital {
	header -Server
	header Strict-Transport-Security "max-age=31536000"
	header Referrer-Policy no-referrer
	@large {
		method GET HEAD
		path / /index.html /dao.html
		query slow=1
	}
	redir @large https://gameoflife.digital/dao.html?slow=1 302
	@visit {
		method GET HEAD
		path / /index.html /dao.html
	}
	redir @visit https://gameoflife.digital/dao.html 302
	respond 404
}
EOF_DAO
}

# Raven is six small sites. The host chooses the edition before any JavaScript
# runs. Only these public pages and shared assets live under their document roots.
RAVEN_SITES=(
  raven.malign.io:crossroads raven.malign.me:garden raven.malign.tech:workshop
  raven.malign.shop:ideas raven.gameoflife.digital:adults crypto.gameoflife.digital:seniors
)

read_raven() {
  RAVEN="${RAVEN:-$(read_setting "$CONF" RAVEN)}"
  RAVEN="${RAVEN:-0}"
  RAVEN_NAMES=""
  case "$RAVEN" in
    0) return 0 ;;
    1) ;;
    *) die 'RAVEN must be 0 or 1.' ;;
  esac
  # The public letters use fixed home and shop addresses. A different installation
  # must choose its own destinations before publishing its own edition.
  [[ "${DOMAINS%% *} ${CROSSROADS%% *} ${KIDS%% *} ${TEENS%% *} ${SHOP%% *}" = "gameoflife.digital malign.io malign.me malign.tech malign.shop" &&
     "${SHOP_KIDS%% *} ${SHOP_TEENS%% *} ${SHOP_ADULTS%% *}" = "shop.malign.me shop.malign.tech shop.gameoflife.digital" ]] \
    || die 'RAVEN=1 needs Pip’s five primary sites and age shops. See deploy/hosting.json.'
  local site
  for site in "${RAVEN_SITES[@]}"; do RAVEN_NAMES+=" ${site%:*}"; done
}

# Safe to print in isolation. No global options, server credentials, or site edits.
render_raven_hosts() {
  local pair edition host
  for pair in "${RAVEN_SITES[@]}"; do
    host="${pair%:*}"; edition="${pair#*:}"
    cat << EOF_RAVEN

# Raven · $edition
$host {
	encode zstd gzip
	header -Server
	header Strict-Transport-Security "max-age=31536000"
	header X-Content-Type-Options nosniff
	header Referrer-Policy no-referrer
	header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
	header Content-Security-Policy "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
EOF_RAVEN
    if [ "$edition" = adults ]; then
      cat << 'EOF_SENIORS'
	@large {
		method GET HEAD
		path / /index.html /author.html /roadmap.html /author /author/ /about /about/ /about.html /about-the-author /about-the-author/ /roadmap /roadmap/ /map /map/ /map.html /project-map /project-map/
		query slow=1
	}
	redir @large https://crypto.gameoflife.digital{path} 302
	# Candidate home of the large-print edition (the navigation handover, 21 Dec 2026): the same three
	# static pages and shared art under /large/. crypto.gameoflife.digital keeps serving them, and
	# no link points here until a release is verified and approved.
	@large-home {
		method GET HEAD
		path /large
	}
	redir @large-home /large/ 302
	@large-author {
		method GET HEAD
		path /large/author /large/author/ /large/about /large/about/ /large/about.html /large/about-the-author /large/about-the-author/
	}
	redir @large-author /large/author.html 302
	@large-roadmap {
		method GET HEAD
		path /large/roadmap /large/roadmap/
	}
	redir @large-roadmap /large/roadmap.html 302
	@large-map {
		method GET HEAD
		path /large/map /large/map/ /large/map.html /large/project-map /large/project-map/
	}
	redir @large-map /large/ 302
	@large-pages {
		method GET HEAD
		path /large/ /large/index.html /large/author.html /large/roadmap.html
	}
	handle @large-pages {
		uri strip_prefix /large
		root * /opt/game/current/raven/seniors
		file_server
	}
	@large-art {
		method GET HEAD
		path /large/raven.css /large/index.css /large/author.css /large/roadmap.css /large/raven.js /large/raven.svg /large/pip.svg /large/orbit.svg /large/winter.svg /large/berkshire.woff2 /large/nunito.woff2 /large/land-temple.png
	}
	handle @large-art {
		uri strip_prefix /large
		root * /opt/game/current/raven/common
		file_server
	}
EOF_SENIORS
    fi
    cat << EOF_RAVEN
	@author {
		method GET HEAD
		path /author /author/ /about /about/ /about.html /about-the-author /about-the-author/
	}
	redir @author /author.html 302
	@roadmap {
		method GET HEAD
		path /roadmap /roadmap/
	}
	redir @roadmap /roadmap.html 302
	@map {
		method GET HEAD
		path /map /map/ /map.html /project-map /project-map/
	}
	redir @map / 302
	@pages {
		method GET HEAD
		path / /index.html /author.html /roadmap.html
	}
	handle @pages {
		root * /opt/game/current/raven/$edition
		file_server
	}
	@art {
		method GET HEAD
		path /raven.css /index.css /author.css /roadmap.css /raven.js /raven.svg /pip.svg /orbit.svg /winter.svg /berkshire.woff2 /nunito.woff2 /land-mars.png /land-garden.png /land-workshop.png /land-ideas.png /land-temple.png
	}
	handle @art {
		root * /opt/game/current/raven/common
		file_server
	}
EOF_RAVEN
    render_lost_files
    render_lost "raven-$edition" '\t'
    cat << 'EOF_RAVEN'
	handle {
		respond 404
	}
}
EOF_RAVEN
  done
}

# A short /raven.html link belongs to the site that serves it. No arbitrary
# hostname, return URL, age or visitor data is accepted from a request.
render_raven_stop() {
  case "$1" in
    adults|shop-adults) render_stop raven https://raven.gameoflife.digital/ https://crypto.gameoflife.digital/ ;;
    crossroads) render_stop raven https://raven.malign.io/ ;;
    shop) render_stop raven https://raven.malign.shop/ ;;
    kids) render_stop raven https://raven.malign.me/ ;;
    teens) render_stop raven https://raven.malign.tech/ ;;
    shop-kids) render_stop raven 'https://raven.malign.me/#ideas' ;;
    shop-teens) render_stop raven 'https://raven.malign.tech/#ideas' ;;
  esac
}

# The page behind an address that leads nowhere (not-found/, written by scripts/not-found.mjs), with status 404. Only an
# address that looks like a page gets it. A missing script, picture or API answer keeps its short plain 404.
# $1 is the page, $2 the tabs in front of each line. The page's style and words need render_lost_files on the same host.
render_lost() {
  local protection=''
  # The game sends its protection itself, on its own 404. The other sites set theirs in Caddy.
  if [ "$1" = game ]; then
    protection=$'\n\tcopy_response_headers {\n\t\texclude Content-Type Content-Length Content-Encoding Cache-Control Etag\n\t}'
  fi
  sed "s/^/${2:-}/" << EOF_LOST
@lost {
	method GET HEAD
	path_regexp (?:^|/)[^/.]*(?:[.]html?)?$
	not path /api/* /_app/* /.well-known/*
}
handle @lost {
	root * /opt/game/current/not-found
	rewrite * /$1.html
	# Asked for again on every visit and always whole: the page behind this address may appear any day.
	request_header -If-None-Match
	request_header -If-Modified-Since
	request_header -Range$protection
	header Cache-Control no-cache
	file_server {
		status 404
	}
}
EOF_LOST
}
render_lost_files() {
  cat << 'EOF_LOST'
	@lost_files path /not-found.css /not-found.js
	handle @lost_files {
		root * /opt/game/current/not-found
		header X-Content-Type-Options nosniff
		header Cache-Control no-cache
		file_server
	}
EOF_LOST
}

# Prints the Caddy configuration for the given names ("a.example www.a.example") and the game's port.
# Keep it the same as the example in deploy/Caddyfile: test/deploy.test.js compares the two.
render_caddyfile() {
  local raven="${12:-0}" dao_alias="${13:-0}"
  local names game="${1%% *}" hub="${3:-}" entrance="${7:-}" catalogue="${10:-}" makers="${5:-}"
  hub="${hub%% *}"; entrance="${entrance%% *}"; catalogue="${catalogue%% *}"
  names="$(printf '%s' "$1" | tr -s ' ' | sed 's/^ //; s/ $//; s/ /, /g')"
  cat << EOF
# Caddy in front of the game: it gets the HTTPS certificate by itself and passes every request to the Node server.
#
# Written by deploy/vps-setup.sh from DOMAINS. Running that script again writes this file again
# (it keeps a copy of a file it did not write). After a change by hand:
#   caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
{
	# Caddy keeps no access log (see below). But when a request fails, Caddy would still write that one request
	# down as an error, with the visitor's address in it. This turns those lines off as well.
	log {
		exclude http.log.error
	}
	# The language comes off an address before anything else looks at it (the snippet below).
	order uri before redir
}

# An address may start with a language: /de/, /en/#games. The page behind it is the same file, and it reads its language
# from the address. The codes are those of public/flags.js (test/flags.test.js compares them).
(languages) {
	@language path_regexp ^/(?:en|de|nl|da|sv|no|cs|sk|pl|uk|ru|es|fr|it|pt|ro|hu|fi|el|tr|ar|he|fa|ur|hi|bn|zh|ja|ko|vi|th|id|ms|tl|sw)$
	redir @language {path}/ 302
	@plain_page not vars web_screen yes
	uri @plain_page path_regexp ^/(?:en|de|nl|da|sv|no|cs|sk|pl|uk|ru|es|fr|it|pt|ro|hu|fi|el|tr|ar|he|fa|ur|hi|bn|zh|ja|ko|vi|th|id|ms|tl|sw)/+ /
}

# There is no "log" line on purpose: Caddy then keeps no access log, so no visitor's address is written down.
$names {
	encode zstd gzip
	# Browsers remember for a year to come here over HTTPS only.
	header Strict-Transport-Security "max-age=31536000"
	# Do not tell the world which web server this is.
	header -Server
	# The new screens (apps/web). game-deploy puts the finished ones in .web, and deploy/web-screens.txt says which.
	# A file there wins. Every other address keeps the plain pages, with or without a language in front.
	@web_page {
		path */
		file {
			root /opt/game/current/.web
			try_files {path}index.html
		}
	}
	@web_file {
		not path */
		file {
			root /opt/game/current/.web
			try_files {path}
		}
	}
	@web_bare {
		not path */
		file {
			root /opt/game/current/.web
			try_files {path}/index.html
		}
	}
	# A page opened before a release may still ask for a script of that release. Their names never repeat.
	@web_before {
		path /_app/immutable/*
		not file {
			root /opt/game/current/.web
			try_files {path}
		}
		file {
			root /opt/game/previous/.web
			try_files {path}
		}
	}
	vars web_root /opt/game/current/.web
	vars @web_page web_screen yes
	vars @web_file web_screen yes
	vars @web_bare web_screen yes
	vars @web_before {
		web_screen yes
		web_root /opt/game/previous/.web
	}
	@web_screen vars web_screen yes
	redir @web_bare {path}/ 302
	import languages
	handle @web_screen {
		root * {vars.web_root}
		# The same protection as the plain pages get from server/server.js. The build leaves no code inside a page
		# (apps/web/scripts/strict-pages.mjs), so scripts come only from files.
		header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
		header X-Content-Type-Options nosniff
		header Referrer-Policy no-referrer
		header X-Frame-Options DENY
		header Cross-Origin-Opener-Policy same-origin-allow-popups
		header Cross-Origin-Resource-Policy same-origin
		header Permissions-Policy "accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=()"
		# A file in "immutable" has its checksum in its name. Everything else is asked for again on every visit.
		@web_fixed path /_app/immutable/*
		@web_fresh not path /_app/immutable/*
		header @web_fixed Cache-Control "public, max-age=31536000, immutable"
		header @web_fresh Cache-Control no-cache
		file_server
	}
EOF
  if [ "$raven" = 1 ]; then render_raven_stop adults; fi
  if [ -n "$hub$catalogue" ]; then
    printf '\theader Referrer-Policy no-referrer\n'
    render_shared_stops "$hub" adults "${makers%% *}"
    if [ -n "$catalogue" ]; then
      render_stop shop "https://$catalogue/" "https://$catalogue/?slow=1"
    fi
  fi
  render_lost_files
  cat << EOF
	# The game listens on this machine only. While it restarts after a deploy (about a second), Caddy holds
	# the request and tries again for up to 5 seconds, instead of showing the visitor an error.
	reverse_proxy 127.0.0.1:$2 {
		lb_try_duration 5s
		lb_try_interval 250ms
		# The game says that a page is not there. The visitor gets a page that says so, under the game's own protection.
		@missing status 404
		handle_response @missing {
EOF
  render_lost game '\t\t\t'
  cat << 'EOF'
			handle {
				copy_response
			}
		}
	}
}
EOF
  if [ -n "${3:-}" ]; then
    local cross
    cross="$(printf '%s' "$3" | tr -s ' ' | sed 's/^ //; s/ $//; s/ /, /g')"
    cat << EOF

# The crossroads: plain files only (Pip on Mars, four flight paths). No backend, no cookies.
$cross {
	encode zstd gzip
	header Strict-Transport-Security "max-age=31536000"
	header -Server
	header X-Content-Type-Options nosniff
	header Referrer-Policy no-referrer
	header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
	# No page here may send anything. Only the worker that keeps the passport's pages for offline use (crossroads/sw.js)
	# may ask, and only this site, for the files it keeps.
	@page not path /sw.js
	@worker path /sw.js
	header @page Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self'; style-src-attr 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
	header @worker Content-Security-Policy "default-src 'none'; connect-src 'self'"
	header @worker Cache-Control no-cache
	import languages
EOF
    if [ "$raven" = 1 ]; then render_raven_stop crossroads; fi
    if [ -n "$entrance" ]; then render_stop shop "https://$entrance/"; fi
    if [ -n "$makers" ]; then render_makers_moved "${makers%% *}"; fi
    if [ -n "${6:-}" ]; then render_games_moved "${6%% *}"; fi
    render_stop books "https://$hub/#books"
    render_stop forum "https://$hub/community.html"
    render_stop wiki "https://$hub/map.html"
    render_lost_files
    cat << EOF
	root * /opt/game/current/crossroads
	route {
		# A file that is not there goes on to the next lines.
		file_server {
			pass_thru
		}
EOF
    render_lost crossroads '\t\t'
    cat << 'EOF'
		respond 404
	}
}
EOF
    if [ -n "${4:-}" ]; then
      local forward
      forward="$(printf '%s' "$4" | tr -s ' ' | sed 's/^ //; s/ $//; s/ /, /g')"
      cat << EOF

# Spare names: forward to the crossroads, nothing else.
$forward {
	header -Server
	header Strict-Transport-Security "max-age=31536000"
	header Referrer-Policy no-referrer
	@visit {
		method GET HEAD
		# Only forward published path characters. Caddy decodes the path before substitution.
		path_regexp ^/[A-Za-z0-9._/-]*$
	}
	redir @visit https://$hub{path} 302
	respond 404
}
EOF
    fi
  fi
  # Only the listed files are public on each host. A path or fragment never chooses an age.
  local page site file extra home shop_target permitted age school key garden_files="" workshop="${6:-}"
  workshop="${workshop%% *}"
  local shared="/playground.css /night.css /christmas.css /shell.js /install.js /shell.css /navigation.js /flags.js /pip-help.js /pip-help.css /screens.js /ring.svg /wolf.svg /flight.svg /season.js /life-toy.js /read-aloud.js /site-words.js /fredoka.woff2 /nunito.woff2 /berkshire.woff2 /book-covers.webp /words-*.js"
  local community="/community.html /community.js /community-page.js"
  for page in kids teens shop shop-kids shop-teens shop-adults; do
    home="/ /index.html"
    shop_target=""
    case "$page" in
      kids)
        names="${5:-}"; file=kids; shop_target="${8:-}"
        extra="/og-kids.jpg /garden.webmanifest /app-garden-192.png /app-garden-512.png /our-world.js /board-tools.js /board-tools.css /shared-world.js /shared-world.css /world-rules.js /world-seed.js /planet-map.js /planet-atlas.js /planet-cube.js /planet-room.js /saved-planets.js /nickname.js /handle.js /life.js /duel.js /kids-talk.html /pip-books.html /my-book.js /my-book.css /pip-riddle.js /pip-riddle.css /animals.js /world.js /garden-board.js /garden-saves.js /welcome.js /youth-arcade.js /youth-arcade.css /hunt.js /qr.js"
        # Every game lives on the teenagers' domain, so the garden does too (malign.tech/garden/). This front door carries
        # the worlds kept here over once. Without that domain the garden stays here.
        if [ -n "$workshop" ]; then file=garden-moved; home+=" /kids.html"; garden_files="$extra"; fi ;;
      teens)
        names="${6:-}"; file=teens; shop_target="${9:-}"
        extra="/og-teens.jpg /workshop.webmanifest /app-workshop-192.png /app-workshop-512.png /our-world.js /board-tools.js /board-tools.css /shared-world.js /shared-world.css /world-rules.js /world-seed.js /planet-map.js /planet-atlas.js /planet-cube.js /planet-room.js /saved-planets.js /nickname.js /handle.js /life.js /duel.js /teens-talk.html /garden-saves.js /stations.js /welcome.js /youth-arcade.js /youth-arcade.css /friend-puzzle.js" ;;
      shop) names="${7:-}"; file=shop; extra="/og-shop.jpg" ;;
      shop-kids|shop-teens)
        if [ "$page" = shop-kids ]; then names="${8:-}"; else names="${9:-}"; fi
        file=ideas; extra="/animals.js"; home+=" /shop.html" ;;
      shop-adults) names="${10:-}"; file=catalogue; extra=""; home+=" /shop.html" ;;
    esac
    [ -n "$names" ] || continue
    site="$(printf '%s' "$names" | tr -s ' ' | sed 's/^ //; s/ $//; s/ /, /g')"
    cat << EOF

# The $page page: plain files only. No backend, and the browser is told to allow no sending (connect-src 'none').
$site {
	encode zstd gzip
	header Strict-Transport-Security "max-age=31536000"
	header -Server
	header X-Content-Type-Options nosniff
	header Referrer-Policy no-referrer
	header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
	header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
	import languages
	@home path $home
	rewrite @home /$file.html
EOF
    if [ "$raven" = 1 ]; then render_raven_stop "$page"; fi
    age="${page#shop-}"
    if [ "$page" = shop ]; then
      age=""
      if [ -n "$hub" ]; then
        render_stop books "https://$hub/#books"
        render_stop forum "https://$hub/community.html"
        render_stop wiki "https://$hub/map.html"
      fi
    fi
    render_shared_stops "$hub" "$age" "${makers%% *}"
    if [ "$age" = kids ] || [ "$age" = teens ]; then
      if [ "$age" = kids ]; then school="${5:-}"; else school="${6:-}"; fi
      school="${school%% *}"
      if [ -n "$school" ]; then
        render_stop forum "https://$school/$age-talk.html"
        if [ "$age" = kids ]; then render_stop books "https://$school/pip-books.html"
        else render_stop books "https://$school/"; fi
      fi
      if [ -n "$hub" ]; then render_stop wiki "https://$hub/map.html#$age"; fi
    fi
    # The previous Caddy configuration exposed the entire playground directory. Even during an
    # out-of-order upgrade, these two files must be outside every one of its static roots.
    permitted="/$file.html /$file.js $shared $community${extra:+ $extra}"
    if [ "$page" = shop-adults ]; then
      # The catalogue uses the game's adult pages. Neither the live community
      # services nor the playground's community template are served on this host.
      for key in community books forum wiki; do
        render_stop "$key" "https://$game/$key.html" "https://$game/$key.html?slow=1"
      done
      # Its page text in other languages comes from its own folder too (scripts/page-words.mjs).
      permitted="/shop.js ${shared% /words-\*.js}"
      cat << 'EOF'
	@catalogue path /catalogue.html /catalogue.js /dao-cover.jpg /words-*.js
	handle @catalogue {
		root * /opt/game/current/shop-adults
		file_server
	}
EOF
    fi
    cat << EOF
	@permitted path $permitted
	handle @permitted {
		root * /opt/game/current/playground
		file_server
	}
EOF
    # Only the garden and the workshop share games 8 to 12: ten plain files with no imports and
    # no requests. Nothing else of the adult game is reachable here, not its entry, account client or service worker.
    if [ "$page" = kids ] || [ "$page" = teens ]; then
      cat << 'EOF'
	@arcade path /arcade-falling.js /arcade-falling.css /arcade-beat.js /arcade-beat.css /arcade-mail.js /arcade-mail.css /arcade-comet.js /arcade-comet.css /arcade-seed.js /arcade-seed.css
	handle @arcade {
		root * /opt/game/current/public
		file_server
	}
EOF
    fi
    if [ "$page" = teens ]; then render_garden "$shared ${garden_files:-}"; render_games_pages; fi
    if [ "$page" = kids ]; then
      render_makers_pages "$raven"
      render_library_route
    fi
    if [ -n "$shop_target" ]; then
      # Old bookmarks on a child's site stay on the corresponding idea box.
      render_stop shop "https://${shop_target%% *}"
    fi
    render_lost_files
    render_lost "$page" '\t'
    cat << 'EOF'
	handle {
		respond 404
	}
}
EOF
  done
  # Each short name lands on its own host. Keep deep links, discard query data. Seniors are adults now: their old
  # names open the adults' site, without the larger and slower view that once came with them.
  local link to
  for link in ${11:-}; do
    to="${link#*>}"
    if [[ "${link%%>*}" =~ ^(www\.)?seniors\. ]]; then to="${to%/?slow=1}"; fi
    if [[ "$to" =~ ^(https://[a-z0-9.-]+)/\?slow=1$ ]]; then
      to="${BASH_REMATCH[1]}{path}?slow=1"
    elif [[ "$to" =~ ^https://[a-z0-9.-]+/?$ ]]; then
      to="${to%/}{path}"
    fi
    cat << EOF

${link%%>*} {
	header -Server
	header Strict-Transport-Security "max-age=31536000"
	header Referrer-Policy no-referrer
	@visit {
		method GET HEAD
		# Only forward published path characters. Caddy decodes the path before substitution.
		path_regexp ^/[A-Za-z0-9._/-]*$
	}
	redir @visit $to 302
	respond 404
}
EOF
  done
  if [ "$dao_alias" = 1 ]; then render_dao_alias; fi
  if [ "$raven" = 1 ]; then render_raven_hosts; fi
  cat << 'EOF'

# The forum and the wiki (adults only), written by deploy/community-setup.sh. No such file: nothing happens.
import /etc/caddy/community.d/*.caddy
EOF
}

# Copies a file into place. "Yes" (0) only when a file was already there and was different, so the caller
# knows that something already running has to be started again to notice.
install_updated() {
  local was_there=0
  if [ -f "$3" ]; then
    if cmp -s "$2" "$3"; then return 1; fi
    was_there=1
  fi
  install -m "$1" -o root -g root "$2" "$3"
  [ "$was_there" = 1 ]
}

# apt, without questions: keep existing configuration files, and wait if another apt is busy
# (a fresh server often installs its own updates in its first minutes).
apt_get() {
  apt-get -y -o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold "$@"
}

# Downloads a file over HTTPS, or stops. Used for the two signing keys and one package list.
download() {
  curl -fsSL --proto '=https' --tlsv1.2 --retry 3 --retry-delay 2 -o "$2" "$1" \
    || die "Could not download $1. Check that the server has internet access, then run this script again."
}

# How many SSH keys of your own root has. Not counted: the short-lived keys Hostinger's browser terminal adds
# (marked "hostinger-managed-key"), and keys tied to one fixed command. Neither lets you log in from your computer.
own_ssh_keys() {
  local file="${1:-/root/.ssh/authorized_keys}"
  local parent
  parent="$(dirname "$file")"
  if [[ ! -f "$file" || ! -r "$file" || ! -O "$file" || ! -O "$parent" || -L "$file" || -L "$parent" ]] ||
     [[ ! "$(stat -c %a "$file")" =~ ^[0-7]*[0145][0145]$ || ! "$(stat -c %a "$parent")" =~ ^[0-7]*[0145][0145]$ ]]; then
    echo 0
    return 0
  fi
  # Be conservative about lockout. Ignore restricted entries, comments and malformed public keys.
  local line count=0
  while IFS= read -r line || [ -n "$line" ]; do
    [[ "$line" != *hostinger-managed-key* ]] || continue
    [[ "$line" =~ ^[[:space:]]*(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com)[[:space:]] ]] || continue
    if ssh-keygen -lf - <<< "$line" >/dev/null 2>&1; then count=$((count + 1)); fi
  done < "$file"
  echo "$count"
}

ssh_default() {
  if [ "$(own_ssh_keys "$@")" -gt 0 ]; then echo 1; else echo 0; fi
}

# A Tailscale login or a key in a different account does not establish a working root OpenSSH path.
root_key_login_enabled() {
  grep -Eqi '^permitrootlogin (yes|without-password|prohibit-password)$' <<< "$1" &&
    grep -qi '^pubkeyauthentication yes$' <<< "$1" &&
    grep -Eqi '^authenticationmethods (any|publickey)$' <<< "$1" &&
    grep -Eqi '^authorizedkeysfile (.* )?(\.ssh|/root/\.ssh|%h/\.ssh)/authorized_keys( |$)' <<< "$1"
}

# A second check for a stale or edited setup tree. The first MUST be external. A script cannot
# authenticate itself once it is executing as root. No signing key or trust file comes from Git.
verify_setup_checkout() (
  local repo="$1" trust="$2" item head tmp
  [[ -d "$repo/.git" && ! -L "$repo/.git" && -f "$trust/allowed_signers" && -f "$trust/dao_approvers" ]] || return 1
  for item in "$repo" "$trust" "$trust/allowed_signers" "$trust/dao_approvers"; do
    [[ ! -L "$item" && -O "$item" && -r "$item" ]] || return 1
    [[ "$(stat -c %a "$item")" =~ ^[0-7]*[0145][0145]$ ]] || return 1
  done
  # The checkout must remain private throughout setup, including the Git directory and service files.
  local unsafe
  unsafe="$(find "$repo" \( ! -uid "$EUID" -o -perm /022 -o ! \( -type f -o -type d \) \) -print -quit)" || return 1
  [[ -z "$unsafe" ]] || return 1
  grep -Eq '^[[:space:]]*[^#[:space:]]+[[:space:]]+namespaces="git"[[:space:]]+' "$trust/dao_approvers" || return 1
  local -a git=(env -i PATH=/usr/bin:/bin HOME=/nonexistent GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
    GIT_NO_REPLACE_OBJECTS=1 /usr/bin/git -C "$repo" -c core.hooksPath=/dev/null -c core.fsmonitor=false
    -c core.fileMode=true -c core.ignoreStat=false -c core.sparseCheckout=false)
  head="$("${git[@]}" rev-parse --verify HEAD)" || return 1
  "${git[@]}" -c gpg.format=ssh -c gpg.ssh.program=/usr/bin/ssh-keygen \
    -c gpg.openpgp.program=/bin/false -c gpg.x509.program=/bin/false \
    -c gpg.ssh.allowedSignersFile="$trust/allowed_signers" verify-commit "$head" >/dev/null 2>&1 || return 1
  "${git[@]}" diff-index --quiet --cached "$head" -- || return 1
  # Rebuild from the signed tree. Even assume-unchanged or skip-worktree bits in the local index
  # cannot conceal edits. Include all extra files, even those hidden by .gitignore.
  tmp="$(mktemp -d)" || return 1
  trap 'rm -f -- "$tmp/index" "$tmp/index.lock" "$tmp/extra"; rmdir "$tmp"' EXIT
  local -a fresh=("${git[@]:0:2}" "GIT_INDEX_FILE=$tmp/index" "${git[@]:2}")
  "${fresh[@]}" read-tree "$head" || return 1
  "${fresh[@]}" update-index --really-refresh >/dev/null || return 1
  "${fresh[@]}" diff-files --quiet --no-ext-diff -- || return 1
  "${fresh[@]}" ls-files --others -z > "$tmp/extra" || return 1
  [[ ! -s "$tmp/extra" ]] || return 1
  printf '%s\n' "$head"
)

usage() {
  cat << 'EOF'
vps-setup: turns a fresh Ubuntu or Debian server into the home of the game. Run it as root:

  DOMAINS="gameoflife.digital www.gameoflife.digital" bash deploy/vps-setup.sh

Settings, written in front of the command:
  DOMAINS       The site's names, with spaces between them. Needed the first time; remembered after that.
  REPO_URL      Where the game's code is. Default: the public repository on GitHub.
  BRANCH        The branch that goes live. Default: main.
  AUTO_DEPLOY   1 (default): make new commits live by themselves. 0: only when you run game-deploy.
  HARDEN_SSH    1: keys only (default with a personal key). 0: leave SSH as it is (default otherwise).

It is safe to run again. The guide: deploy/HOSTINGER.md
EOF
}

# ---------- Step 1 ----------
preflight() {
  step "Checks, before anything is changed"
  [ "$(id -u)" -eq 0 ] || die "This must run as root. Log in as root (the Terminal button in the Hostinger dashboard does) and run it again."
  SETUP_SHA="$(verify_setup_checkout "$(dirname "$SRC")" /etc/game)" \
    || die "Setup blocked. Verify the signed checkout, both trust lists and file permissions per deploy/HOSTINGER.md#verified-setup."
  [[ "$SETUP_SHA" =~ ^[0-9a-f]{40}$ ]] || die "Setup blocked. Could not identify the signed release."
  # Only run a second repository tool after the entire checkout has passed verification.
  bash "$SRC/game-deploy.sh" --check-trust || die "Fix the administrator's trust lists before setup."
  command -v apt-get > /dev/null 2>&1 || die "This script is for Ubuntu and Debian servers (it uses apt). This server has no apt, so it did nothing."
  [ -r /etc/os-release ] || die "Cannot tell which system this is (/etc/os-release is missing). It did nothing."
  local os_id os_version os_name
  os_id="$(. /etc/os-release && printf '%s' "${ID:-}")"
  os_version="$(. /etc/os-release && printf '%s' "${VERSION_ID:-}")"
  os_name="$(. /etc/os-release && printf '%s' "${PRETTY_NAME:-$os_id $os_version}")"
  case "$os_id" in
    ubuntu | debian) ;;
    *) die "This script is for Ubuntu and Debian. This server runs $os_name, so it did nothing. In the Hostinger dashboard, choose a plain Ubuntu 24.04 template." ;;
  esac
  [ -d /run/systemd/system ] || die "systemd is not running here, and the game needs it to stay up. Use a normal VPS, not a container."
  note "System: $os_name"
  case "$os_id $os_version" in
    "ubuntu 22.04" | "ubuntu 24.04" | "ubuntu 26.04" | "debian 12" | "debian 13") ;;
    *) warn "This script was written for Ubuntu 22.04, 24.04, 26.04 and Debian 12, 13. $os_name may work, but nobody has tried." ;;
  esac
  local file
  for file in game-deploy.sh game-backup.sh game.service game-deploy.service game-deploy.timer game-backup.service game-backup.timer; do
    [ -f "$SRC/$file" ] || die "$SRC/$file is missing. Follow deploy/HOSTINGER.md#verified-setup for a fresh verified copy."
  done

  # Settings: what was given now wins, then what an earlier run wrote down, then the default.
  DOMAINS="${DOMAINS:-$(read_setting "$CONF" DOMAINS)}"
  DOMAINS="$(printf '%s' "$DOMAINS" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  CROSSROADS="${CROSSROADS:-$(read_setting "$CONF" CROSSROADS)}"
  CROSSROADS="$(printf '%s' "$CROSSROADS" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  REDIRECTS="${REDIRECTS:-$(read_setting "$CONF" REDIRECTS)}"
  REDIRECTS="$(printf '%s' "$REDIRECTS" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  [ -z "$REDIRECTS" ] || [ -n "$CROSSROADS" ] || die 'REDIRECTS needs CROSSROADS: they send visitors to the first crossroads name.'
  KIDS="${KIDS:-$(read_setting "$CONF" KIDS)}"
  KIDS="$(printf '%s' "$KIDS" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  TEENS="${TEENS:-$(read_setting "$CONF" TEENS)}"
  TEENS="$(printf '%s' "$TEENS" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  SHOP="${SHOP:-$(read_setting "$CONF" SHOP)}"
  SHOP="$(printf '%s' "$SHOP" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  SHOP_KIDS="${SHOP_KIDS:-$(read_setting "$CONF" SHOP_KIDS)}"
  SHOP_KIDS="$(printf '%s' "$SHOP_KIDS" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  SHOP_TEENS="${SHOP_TEENS:-$(read_setting "$CONF" SHOP_TEENS)}"
  SHOP_TEENS="$(printf '%s' "$SHOP_TEENS" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  SHOP_ADULTS="${SHOP_ADULTS:-$(read_setting "$CONF" SHOP_ADULTS)}"
  SHOP_ADULTS="$(printf '%s' "$SHOP_ADULTS" | tr 'A-Z,' 'a-z ' | tr -s ' ' | sed 's/^ //; s/ $//')"
  read_age_links
  read_raven
  read_dao_alias
  for name in $CROSSROADS $REDIRECTS $KIDS $TEENS $SHOP $SHOP_KIDS $SHOP_TEENS $SHOP_ADULTS $AGE_LINK_NAMES $RAVEN_NAMES $DAO_ALIAS_NAME; do
    valid_domain "$name" || die "\"$name\" in CROSSROADS, REDIRECTS, KIDS, TEENS or SHOP is not a site name. Use plain names with spaces between them, no https:// and no slashes."
  done
  # One name, one job: a name cannot both forward and serve a page.
  local seen_names=" "
  for name in $DOMAINS $CROSSROADS $REDIRECTS $KIDS $TEENS $SHOP $SHOP_KIDS $SHOP_TEENS $SHOP_ADULTS $AGE_LINK_NAMES $RAVEN_NAMES $DAO_ALIAS_NAME; do
    case "$seen_names" in *" $name "*) die "\"$name\" is listed twice. Each site name goes in one setting only (DOMAINS, CROSSROADS, KIDS, TEENS, SHOP or REDIRECTS).";; esac
    seen_names="$seen_names$name "
  done
  [ -n "$DOMAINS" ] || die 'DOMAINS is not set. Give the names of your site, like this:
  DOMAINS="gameoflife.digital www.gameoflife.digital" bash '"$SRC"'/vps-setup.sh'
  local name
  for name in $DOMAINS; do
    valid_domain "$name" || die "\"$name\" in DOMAINS is not a site name. Use plain names with spaces between them, no https:// and no slashes: DOMAINS=\"gameoflife.digital www.gameoflife.digital\""
  done
  REPO_URL="${REPO_URL:-$(read_setting "$CONF" REPO_URL)}"
  REPO_URL="${REPO_URL:-$DEFAULT_REPO_URL}"
  # A web address without a name or password in it: this file is not a place for secrets.
  [[ "$REPO_URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?/[A-Za-z0-9._~/-]+$ ]] \
    || die "REPO_URL must be a plain https:// address of a public repository, like $DEFAULT_REPO_URL"
  BRANCH="${BRANCH:-$(read_setting "$CONF" BRANCH)}"
  BRANCH="${BRANCH:-main}"
  [[ "$BRANCH" =~ ^[A-Za-z0-9][A-Za-z0-9._/-]*$ ]] || die "BRANCH \"$BRANCH\" is not a branch name."
  # Not said this time? Then auto-deploy stays as it is: off if you switched its timer off, otherwise on.
  if [ -z "${AUTO_DEPLOY:-}" ]; then
    if [ -f /etc/systemd/system/game-deploy.timer ] && ! systemctl --quiet is-enabled game-deploy.timer 2> /dev/null; then
      AUTO_DEPLOY=0
    else
      AUTO_DEPLOY=1
    fi
  fi
  HARDEN_SSH="${HARDEN_SSH:-$(ssh_default)}"
  case "$AUTO_DEPLOY" in 0 | 1) ;; *) die "AUTO_DEPLOY must be 0 or 1." ;; esac
  case "$HARDEN_SSH" in 0 | 1) ;; *) die "HARDEN_SSH must be 0 or 1." ;; esac
  note "Site names:  $DOMAINS"
  note "Code from:   $REPO_URL (branch $BRANCH)"
  note "Auto-deploy: $([ "$AUTO_DEPLOY" = 1 ] && echo "on, every 5 minutes" || echo "off, only when you run game-deploy")"
  note "SSH keys only: $([ "$HARDEN_SSH" = 1 ] && echo "yes, if you have a key" || echo "not changed")"
}

# ---------- Step 2 ----------
update_system() {
  step "Update the system and install the basic tools (this can take a few minutes)"
  export DEBIAN_FRONTEND=noninteractive
  # Ubuntu's "which services should be restarted?" screen: restart them without asking.
  export NEEDRESTART_MODE=a
  apt_get update
  # --with-new-pkgs lets a new kernel in, and still never removes anything.
  apt_get --with-new-pkgs upgrade
  # git fetches the code, curl asks the game if it is well, sqlite3 copies the database, ufw is the firewall, fail2ban stops password guessers,
  # gnupg and ca-certificates check downloads, openssl makes the secrets, nano is the editor the guide uses.
  apt_get install ca-certificates curl gnupg git ufw fail2ban unattended-upgrades sqlite3 openssl nano ffmpeg  # ffmpeg: the guardian's fresh copy of kids' postcards
}

# ---------- Step 3 ----------
node_version() { /usr/bin/node --version 2> /dev/null | sed 's/^v//' || true; }

install_node() {
  step "Node.js $NODE_MIN or newer"
  local have candidate key
  have="$(node_version)"
  # It has to be /usr/bin/node, because that is the path the game's service starts.
  if [ -n "$have" ] && version_ge "$have" "$NODE_MIN"; then
    note "Node.js $have is already installed. Keeping it."
  else
    candidate="$(LC_ALL=C apt-cache policy nodejs 2> /dev/null | awk '/Candidate:/ && !seen {print $2; seen = 1}' || true)"
    if version_ge "$candidate" "$NODE_MIN"; then
      note "This system's own packages have Node.js $candidate. Installing that."
      apt_get install nodejs
    else
      note "This system's own Node.js (${candidate:-none}) is too old. Adding the NodeSource package site for Node $NODE_MAJOR."
      # No script is piped into a shell here. Only a signing key and one line that names the package site;
      # apt then checks every package against that key.
      install -d -m 755 /etc/apt/keyrings
      key="$(mktemp)"
      download https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key "$key"
      gpg --batch --yes --dearmor -o /etc/apt/keyrings/nodesource.gpg "$key"
      rm -f "$key"
      chmod 644 /etc/apt/keyrings/nodesource.gpg
      printf '%s\n' "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
      chmod 644 /etc/apt/sources.list.d/nodesource.list
      apt_get update
      apt_get install nodejs
    fi
  fi
  have="$(node_version)"
  [ -n "$have" ] || die "Node.js did not install: /usr/bin/node is missing. Read the messages above."
  version_ge "$have" "$NODE_MIN" || die "Node.js is $have, but the game needs $NODE_MIN or newer. Read the messages above."
  /usr/bin/node -e "require('node:sqlite')" 2> /dev/null \
    || die "Node.js $have is installed, but its built-in SQLite does not load. The game cannot store anything without it."
  note "Node.js $have is ready, and its built-in SQLite loads."
  # npm builds the new screens (apps/web). NodeSource puts it in the same package; Ubuntu and Debian keep it apart.
  [ -x /usr/bin/npm ] || apt_get install npm
  [ -x /usr/bin/npm ] || die "npm did not install: /usr/bin/npm is missing. Read the messages above."
}

# ---------- Step 4 ----------
# Is the downloaded package list what it should be? Every line must be a comment, empty, or a "deb" line that
# names Caddy's package site, and there must be at least one. An error page saved as a package list would
# break apt for the whole system.
caddy_list_ok() {
  awk '
    /^[ \t]*(#|$)/ { next }
    /^deb(-src)? / && index($0, "https://dl.cloudsmith.io/public/caddy/stable/") { if ($1 == "deb") good = 1; next }
    { bad = 1 }
    END { exit (good && !bad) ? 0 : 1 }
  ' "$1"
}

install_caddy() {
  step "Caddy, the web server that provides HTTPS"
  if command -v caddy > /dev/null 2>&1; then
    note "Caddy is already installed. Keeping it."
    return 0
  fi
  # The steps from caddyserver.com/docs/install, for Debian and Ubuntu.
  local package key list
  for package in debian-keyring debian-archive-keyring apt-transport-https; do
    # Helpers the Caddy guide lists. Newer systems no longer have all of them, and Caddy installs without them.
    apt_get install "$package" > /dev/null 2>&1 || true
  done
  key="$(mktemp)"
  list="$(mktemp)"
  download https://dl.cloudsmith.io/public/caddy/stable/gpg.key "$key"
  download https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt "$list"
  if ! caddy_list_ok "$list"; then
    rm -f "$key" "$list"
    die "The Caddy package list from dl.cloudsmith.io does not look as expected. Nothing was installed. See caddyserver.com/docs/install"
  fi
  gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg "$key"
  install -m 644 -o root -g root "$list" /etc/apt/sources.list.d/caddy-stable.list
  rm -f "$key" "$list"
  # Readable by everyone: apt reads these as its own unprivileged user. (The Caddy guide says "chmod o+r".)
  chmod 644 /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt_get update
  apt_get install caddy
  command -v caddy > /dev/null 2>&1 || die "Caddy did not install. Read the messages above."
  note "Caddy is installed."
}

# ---------- Step 5 ----------
make_user_and_dirs() {
  step "The user \"game\" and its directories"
  if id game > /dev/null 2>&1; then
    note "The user \"game\" is already there."
  elif getent group game > /dev/null 2>&1; then
    useradd --system --gid game --home-dir /var/lib/game --no-create-home --shell /usr/sbin/nologin game
    note "Made the user \"game\". Nobody can log in as it."
  else
    useradd --system --user-group --home-dir /var/lib/game --no-create-home --shell /usr/sbin/nologin game
    note "Made the user \"game\". Nobody can log in as it."
  fi
  # The code: root's, readable by all. The game can read its code and never change it.
  install -d -m 755 -o root -g root /opt/game /opt/game/releases
  # The database: the game's, closed to other users.
  install -d -m 750 -o game -g game /var/lib/game
  # The books' own files (BOOKS_DIR): the owner copies them in by hand; the game only reads them.
  install -d -m 750 -o root -g game /var/lib/game/books
  # Settings: root's. The group "game" may enter, so the game can read a key file put here for it
  # (mode 640, owner root, group game). The secrets file itself stays root-only.
  install -d -m 750 -o root -g game /etc/game
  # What the deploys did, and copies of the database: root only, because the copies hold players' games.
  install -d -m 700 -o root -g root /var/lib/game-deploy /var/backups/game
  note "/opt/game (code), /var/lib/game (database), /etc/game (settings), /var/backups/game (backups)"
}

# ---------- Step 6 ----------
make_secrets_file() {
  step "The secrets file $ENV_FILE"
  if [ -e "$ENV_FILE" ]; then
    chown root:root "$ENV_FILE"
    chmod 600 "$ENV_FILE"
    note "It is already there. Left exactly as it is: this script never overwrites it."
    if [ -z "$(read_setting "$ENV_FILE" ACCOUNT_SECRET)" ]; then
      warn "$ENV_FILE has no ACCOUNT_SECRET. Add one before you switch on Google sign-in, and never change it afterwards. Make one with: openssl rand -hex 32"
    fi
    return 0
  fi
  local admin nickname account secret tmp
  admin="$(openssl rand -hex 32)"
  nickname="$(openssl rand -hex 32)"
  account="$(openssl rand -hex 32)"
  for secret in "$admin" "$nickname" "$account"; do
    [[ "$secret" =~ ^[0-9a-f]{64}$ ]] || die "openssl did not return a random value, so no secrets file was made."
  done
  tmp="$(umask 077 && mktemp /etc/game/.game.env.XXXXXX)"
  cat > "$tmp" << EOF
# Settings and secrets for the game server. Only root can read this file. It never goes into the repository.
# Made by deploy/vps-setup.sh on $(date -u +%Y-%m-%d). After a change:  systemctl restart game
# Every setting is explained in deploy/game.env.example in the repository.

PORT=8080
TRUST_PROXY=1

# Where games are kept: one SQLite file on this server.
STORAGE=sqlite
SQLITE_PATH=/var/lib/game/life.db

# The three secrets below were made for this server by the setup script. Nobody else has seen them.
# Opens the owner's totals at /api/stats and the review of reports at /api/reports.
ADMIN_TOKEN=$admin
# Signs nickname approvals so they survive a restart.
NICKNAME_SECRET=$nickname
# Keys the hash of Google account numbers. NEVER change it: registered players could no longer be recognised.
# Keep a copy of it somewhere safe outside this server (see deploy/HOSTINGER.md, Backups).
ACCOUNT_SECRET=$account

# ---------- Optional: remove the "# " in front of a line and fill it in ----------
# Pip's AI replies. Read deploy/HOSTINGER.md, Part 2, before enabling paid calls.
# OPENAI_API_KEY=
# OPENAI_MODEL=
# PIP_REVIEW_MODEL=
# PIP_MEMORY_MODEL=
# OPENAI_PRICES=
# PIP_VOICE_MONTHLY_USD=20
# PIP_FIREBASE_DAILY_ANSWERS=3
# PIP_REGISTERED_DAILY_ANSWERS=1
# PIP_DAILY_CAP=500
# PIP_CHAT_DAILY_CAP=1000
# PIP_CHAT_VISITOR_CAP=100
# Approved FAQ entries only. Configure all three together for the separate Firestore database.
# PIP_MEMORY_PROJECT_ID=
# PIP_MEMORY_DATABASE=pip-memory
# PIP_MEMORY_CREDENTIALS=/etc/game/pip-memory.json

# Google sign-in. Client ID from Google Cloud console > Credentials.
# GOOGLE_CLIENT_ID=

# Cloudflare Turnstile, the bot check for new players (Cloudflare dashboard > Turnstile).
# TURNSTILE_SITE_KEY=
# TURNSTILE_SECRET_KEY=
EOF
  chown root:root "$tmp"
  chmod 600 "$tmp"
  mv "$tmp" "$ENV_FILE"
  note "Made it, with three fresh secrets. They are not shown here; only root can read the file."
}

# ---------- Step 7 ----------
GAME_UNIT_CHANGED=0
CHANGED_TIMERS=()

install_tools() {
  step "The deploy tools and the services"
  install -m 755 -o root -g root "$SRC/game-deploy.sh" /usr/local/sbin/game-deploy
  install -m 755 -o root -g root "$SRC/game-backup.sh" /usr/local/sbin/game-backup
  note "Installed: game-deploy and game-backup (in /usr/local/sbin)"
  local unit
  for unit in game.service game-deploy.service game-deploy.timer game-backup.service game-backup.timer; do
    if install_updated 644 "$SRC/$unit" "/etc/systemd/system/$unit"; then
      case "$unit" in
        game.service) GAME_UNIT_CHANGED=1 ;;
        *.timer) CHANGED_TIMERS+=("$unit") ;;
      esac
    fi
  done
  note "Installed: game.service, game-deploy (service and timer), game-backup (service and timer)"

  # What to deploy. Numbers you changed by hand in this file are kept.
  local keep tests owner
  keep="$(read_setting "$CONF" KEEP_RELEASES)"
  tests="$(read_setting "$CONF" RUN_TESTS)"
  # Owner releases before the DAO is live: kept as the administrator wrote it, never taken from the environment.
  owner="$(read_setting "$CONF" OWNER_RELEASES)"
  [[ "$owner" == 1 ]] || owner=0
  [[ "$keep" =~ ^[0-9]+$ ]] || keep=5
  [[ "$tests" =~ ^[01]$ ]] || tests=1
  cat > "$CONF.new" << EOF
# Settings for game-deploy. Written by deploy/vps-setup.sh; you may change the values.
# Where the game's code is, and which branch goes live.
REPO_URL=$REPO_URL
BRANCH=$BRANCH
# How many old releases to keep in /opt/game/releases. The live one and the one before it always stay.
KEEP_RELEASES=$keep
# 1: a commit goes live only if its tests pass on this server. 0: no tests (not recommended).
RUN_TESTS=$tests
# 1: before the DAO is live, a signed commit that says DAO_LIVE = false goes live without a vote (deploy/HOSTINGER.md).
OWNER_RELEASES=$owner
# The site's names. Only vps-setup.sh reads this line, to remember them when it is run again.
DOMAINS=$DOMAINS
# The crossroads site's names (malign.io). Empty: no crossroads site on this server.
CROSSROADS=$CROSSROADS
# Extra names that forward to the crossroads (malign.me, malign.shop, malign.tech).
REDIRECTS=$REDIRECTS
# The kids' page (malign.me) and the teenagers' page (malign.tech). Empty: not served from this server.
KIDS=$KIDS
TEENS=$TEENS
# Pip's shop (malign.shop). Empty: not served from this server.
SHOP=$SHOP
# The shop on each age's own site: shop.malign.me (kids), shop.malign.tech (teenagers), shop.gameoflife.digital (adults).
SHOP_KIDS=$SHOP_KIDS
SHOP_TEENS=$SHOP_TEENS
SHOP_ADULTS=$SHOP_ADULTS
# Short names that send each age on to its own site: name>https://address, with spaces between them.
AGE_LINKS=$AGE_LINKS
# Fixed Raven sites with an age-specific map, roadmap and author letter.
RAVEN=${RAVEN:-0}
# Adult DAO shortcut to the game's canonical page.
DAO_ALIAS=${DAO_ALIAS:-0}
EOF
  chmod 644 "$CONF.new"
  mv "$CONF.new" "$CONF"
  note "Wrote $CONF"

  systemctl daemon-reload
  if [ "$GAME_UNIT_CHANGED" = 1 ] && systemctl is-active --quiet game; then
    note "The game's service file changed. Restarting the game so the new settings apply."
    systemctl restart game
  fi
}

# ---------- Step 8 ----------
# True when /etc/caddy/Caddyfile is still the one that came with the Caddy package.
caddyfile_is_package_default() {
  local want have
  want="$(dpkg-query -W -f='${Conffiles}\n' caddy 2> /dev/null | awk '$1 == "/etc/caddy/Caddyfile" {print $2}' || true)"
  have="$(md5sum /etc/caddy/Caddyfile 2> /dev/null | cut -d' ' -f1 || true)"
  [ -n "$want" ] && [ "$want" = "$have" ]
}

configure_caddy() {
  step "The Caddy configuration for: $DOMAINS"
  local port new log copy
  port="$(read_setting "$ENV_FILE" PORT)"
  [[ "$port" =~ ^[0-9]+$ ]] || port=8080
  install -d -m 755 /etc/caddy
  new="$(mktemp /etc/caddy/Caddyfile.new.XXXXXX)"
  log="$(mktemp)"
  render_caddyfile "$DOMAINS" "$port" "$CROSSROADS" "$REDIRECTS" "$KIDS" "$TEENS" "$SHOP" "$SHOP_KIDS" "$SHOP_TEENS" "$SHOP_ADULTS" "$AGE_LINKS" "${RAVEN:-0}" "${DAO_ALIAS:-0}" > "$new"
  chmod 644 "$new"
  # Caddy checks the new file before it replaces the old one. A mistake never reaches the live site.
  if ! caddy validate --config "$new" --adapter caddyfile > "$log" 2>&1; then
    cat "$log" >&2
    rm -f "$new" "$log"
    die "Caddy does not accept the new configuration (its own words are above). The old one was left in place."
  fi
  if [ -f /etc/caddy/Caddyfile ] && cmp -s "$new" /etc/caddy/Caddyfile; then
    rm -f "$new"
    note "/etc/caddy/Caddyfile is already right."
  else
    if [ -f /etc/caddy/Caddyfile ] && ! caddyfile_is_package_default; then
      copy="/etc/caddy/Caddyfile.before-$(date -u +%Y%m%d-%H%M%S)"
      cp -p /etc/caddy/Caddyfile "$copy"
      note "There was a configuration this script did not write. Kept a copy: $copy"
    fi
    mv "$new" /etc/caddy/Caddyfile
    note "Wrote /etc/caddy/Caddyfile"
  fi
  if ! caddy validate --config /etc/caddy/Caddyfile > "$log" 2>&1; then
    cat "$log" >&2
    rm -f "$log"
    die "Caddy does not accept /etc/caddy/Caddyfile (its own words are above)."
  fi
  rm -f "$log"
  systemctl enable caddy > /dev/null 2>&1 || true
  # "reload" keeps open connections. If Caddy is not running yet, start it.
  systemctl reload caddy 2> /dev/null || systemctl restart caddy \
    || die "Caddy did not start. Often another web server (Apache or nginx) already uses ports 80 and 443. Look with:  ss -ltnp | grep -E ':(80|443) '   and:  journalctl -u caddy -n 30"
  note "Caddy checked the configuration and is using it."
}

# ---------- Step 9 ----------
configure_firewall() {
  step "The firewall: only SSH and the web get in"
  # SSH is opened first, and only then is the firewall switched on. Otherwise this very session, and you
  # with it, would be locked out. Port 22 always, plus any other port SSH turns out to use here.
  local port ports
  ports="$({
    echo 22
    sshd -T 2> /dev/null | awk '$1 == "port" {print $2}' || true
    printf '%s\n' "${SSH_CONNECTION:-}" | awk 'NF >= 4 {print $4}'
  } | grep -E '^[0-9]+$' | sort -un | tr '\n' ' ')"
  for port in $ports; do
    # "limit" lets SSH in, but shuts out an address that tries more than 6 times in 30 seconds: password guessers.
    if [ "$port" = 22 ] && ufw app info OpenSSH > /dev/null 2>&1; then
      ufw limit OpenSSH > /dev/null
    else
      ufw limit "$port/tcp" > /dev/null
    fi
  done
  ufw allow 80/tcp > /dev/null  # HTTP: Caddy uses it to get the certificate and to send visitors on to HTTPS
  ufw allow 443/tcp > /dev/null # HTTPS
  ufw allow 443/udp > /dev/null # HTTP/3, the faster HTTPS that newer browsers use
  ufw default deny incoming > /dev/null
  ufw default allow outgoing > /dev/null
  ufw --force enable > /dev/null
  note "On. Open: SSH (port ${ports% }), 80 and 443. Everything else is closed."
  configure_fail2ban "$ports"
}

# Bans an address for an hour after 5 failed SSH logins in 10 minutes, longer each time it comes back.
# It matters most while SSH still accepts passwords. It changes no SSH setting and no key.
render_fail2ban() {
  cat << EOF
# Written by deploy/vps-setup.sh. See who is banned:  fail2ban-client status sshd
# Let an address back in:  fail2ban-client set sshd unbanip ADDRESS
[sshd]
enabled = true
backend = systemd
port = $1
maxretry = 5
findtime = 10m
bantime = 1h
bantime.increment = true
bantime.maxtime = 1d
EOF
}

configure_fail2ban() {
  local ports file=/etc/fail2ban/jail.d/zz-game-sshd.local
  ports="$(printf '%s' "$1" | tr -s ' ' ',' | sed 's/^,//; s/,$//')"
  render_fail2ban "$ports" > "$file.new"
  chmod 644 "$file.new"
  mv "$file.new" "$file"
  if fail2ban-client -t > /dev/null 2>&1 && systemctl --quiet enable fail2ban && systemctl restart fail2ban; then
    note "fail2ban: on. Five failed SSH logins in ten minutes shut an address out for an hour."
  else
    rm -f "$file"
    systemctl restart fail2ban > /dev/null 2>&1 || true
    warn "fail2ban did not accept its settings, so they were taken out again. SSH still has the firewall's own limit."
  fi
}

# ---------- Step 10 ----------
configure_updates() {
  step "Automatic security updates"
  cat > /etc/apt/apt.conf.d/20auto-upgrades << 'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
  # The system's own list of what may update by itself covers Ubuntu or Debian packages only.
  # Node.js from NodeSource and Caddy come from their makers' own package sites, so they are named here.
  cat > /etc/apt/apt.conf.d/52game-unattended-upgrades << 'EOF'
// Written by deploy/vps-setup.sh for the game.
// Also install updates for Node.js (from NodeSource) and Caddy by themselves.
Unattended-Upgrade::Origins-Pattern {
        "site=deb.nodesource.com";
        "site=dl.cloudsmith.io";
};
EOF
  chmod 644 /etc/apt/apt.conf.d/20auto-upgrades /etc/apt/apt.conf.d/52game-unattended-upgrades
  systemctl enable --now apt-daily.timer apt-daily-upgrade.timer > /dev/null 2>&1 || true
  # Ask apt what it ends up with, all its settings files taken together: another file can still say "off".
  local effective
  effective="$(apt-config dump 2> /dev/null || true)"
  if grep -q '^APT::Periodic::Enable "0";' <<< "$effective" || ! grep -q '^APT::Periodic::Unattended-Upgrade "1";' <<< "$effective"; then
    warn "Automatic updates were switched on, but another file in /etc/apt/apt.conf.d switches them off again. Look with: grep -r Periodic /etc/apt/apt.conf.d/"
  else
    note "On: the system, Node.js and Caddy install their security updates by themselves, once a day."
  fi
  note "Some updates only take effect after a restart of the server. \"game-deploy --status\" tells you when one is due."
}

# ---------- Step 11 ----------
SSH_RESULT="current SSH settings preserved"

harden_ssh() {
  step "SSH login"
  local file=/etc/ssh/sshd_config.d/00-game-hardening.conf keys effective
  keys="$(own_ssh_keys)"
  [[ "$keys" =~ ^[0-9]+$ ]] || keys=0
  if [ "$HARDEN_SSH" != 1 ] || [ -e "$file" ] || [ -L "$file" ]; then
    note "Existing SSH settings preserved. Confirm key access separately before changing login methods."
    return 0
  fi
  if [ "$keys" -lt 1 ]; then
    SSH_RESULT="not changed: root has no SSH key of yours yet"
    warn "HARDEN_SSH=1 was asked for, but root has no SSH key of yours yet. Switching passwords off now would lock you out, so nothing was changed. Add a key in the Hostinger dashboard (VPS > Manage > Settings > SSH keys > Add SSH key), check that \"ssh root@your-server\" logs in without asking for the password, then run this again with HARDEN_SSH=1."
    return 0
  fi
  if ! grep -Eiq '^[[:space:]]*Include[[:space:]]+/etc/ssh/sshd_config\.d/\*\.conf' /etc/ssh/sshd_config 2> /dev/null; then
    SSH_RESULT="not changed: this server's sshd_config does not read /etc/ssh/sshd_config.d"
    warn "This server's /etc/ssh/sshd_config does not include /etc/ssh/sshd_config.d/*.conf, so the SSH settings were not changed."
    return 0
  fi
  if ! effective="$(sshd -T 2>/dev/null)" || ! root_key_login_enabled "$effective"; then
    warn "Could not confirm a standard root key login in the existing OpenSSH policy. SSH settings preserved."
    return 0
  fi
  install -d -m 755 /etc/ssh/sshd_config.d
  # sshd keeps the FIRST value it reads for each setting. The name starts with 00 so this file is read
  # before 50-cloud-init.conf, which on many servers says "passwords: yes".
  cat > "$file" << 'EOF'
# Written by deploy/vps-setup.sh (HARDEN_SSH=1): log in with an SSH key only, never with a password.
# To undo:  rm /etc/ssh/sshd_config.d/00-game-hardening.conf && systemctl reload ssh
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
  chmod 644 "$file"
  mkdir -p /run/sshd # sshd's self-check wants this directory, and it is missing until sshd has run once
  if ! sshd -t || ! effective="$(sshd -T 2>/dev/null)" || ! root_key_login_enabled "$effective" ||
     ! grep -qi '^passwordauthentication no$' <<< "$effective" ||
     ! grep -qi '^kbdinteractiveauthentication no$' <<< "$effective" ||
     ! grep -Eqi '^permitrootlogin (without-password|prohibit-password)$' <<< "$effective"; then
    rm -f "$file"
    SSH_RESULT="not changed: sshd did not accept the new settings"
    warn "sshd did not accept the new settings (its own words are above), so they were taken out again. SSH login is unchanged."
    return 0
  fi
  if { systemctl reload ssh || systemctl reload sshd; } 2> /dev/null; then
    SSH_RESULT="keys only, no passwords"
    note "Done: login with an SSH key only ($keys key(s) of yours found). Passwords no longer work."
    note "Keep this window open and try a new login from your computer now, to be sure."
  else
    rm -f "$file"
    SSH_RESULT="SSH reload failed, check the running service"
    warn "The new drop-in was removed. Keep the existing session open and verify access before continuing."
  fi
}

# ---------- Step 12 ----------
DEPLOY_OK=1

first_deploy() {
  step "Make the game live, and switch everything on"
  systemctl --quiet enable game.service
  note "Running game-deploy. The first time it downloads the code and runs all the tests: about a minute or two."
  # Its own lines are shown as they come. A failure here does not stop the setup: the rest is still switched on,
  # and the summary says what to do.
  if /usr/local/sbin/game-deploy "--expect=$SETUP_SHA"; then
    if [[ "$(readlink -f /opt/game/current)" != "/opt/game/releases/$SETUP_SHA" ]] || ! systemctl is-active --quiet game; then
      DEPLOY_OK=0
      warn "The requested release is not live. Check signatures, the DAO approval and the wait with game-deploy --status."
    fi
  else
    DEPLOY_OK=0
    warn "The first deploy did not succeed (its own words are above). See \"If something is wrong\" in deploy/HOSTINGER.md."
  fi
  systemctl --quiet enable --now game-backup.timer
  local timer
  if [ "$AUTO_DEPLOY" = 1 ]; then
    systemctl --quiet enable --now game-deploy.timer
  else
    systemctl disable --now game-deploy.timer > /dev/null 2>&1 || true
  fi
  # A timer whose file changed keeps its old times until it is started again.
  for timer in "${CHANGED_TIMERS[@]}"; do
    if systemctl is-active --quiet "$timer"; then systemctl restart "$timer"; fi
  done
  note "Nightly backup: on. Auto-deploy: $([ "$AUTO_DEPLOY" = 1 ] && echo on || echo off)."
}

# Which of the names do not lead to this server yet. Only a hint for the summary: it changes nothing.
dns_hints() {
  local name theirs mine address hit
  mine=" $(ip -o addr show scope global 2> /dev/null | awk '{print $4}' | cut -d/ -f1 | tr '\n' ' ' || true)"
  for name in $DOMAINS $CROSSROADS $KIDS $TEENS $SHOP $SHOP_KIDS $SHOP_TEENS $SHOP_ADULTS $REDIRECTS $AGE_LINK_NAMES $RAVEN_NAMES $DAO_ALIAS_NAME; do
    theirs="$(getent ahosts "$name" 2> /dev/null | awk '{print $1}' | sort -u | tr '\n' ' ' || true)"
    if [ -z "$theirs" ]; then
      say "  - $name has no DNS record yet (or it has not spread yet)."
      continue
    fi
    hit=0
    for address in $theirs; do
      case "$mine" in *" $address "*) hit=1 ;; esac
    done
    if [ "$hit" = 0 ]; then say "  - $name points at ${theirs% }, which does not look like this server (${mine# })."; fi
  done
}

summary() {
  local name hints warning
  printf '\n============================================================\n'
  if [ "$DEPLOY_OK" = 1 ]; then
    say "The setup is done and the game is running on this server."
  else
    say "The setup is done. The requested release could not be confirmed live."
    say "Why: read what game-deploy said in step 12 above, and:  game-deploy --status"
    say "If the game started and fell over:  journalctl -u game -n 50"
    say "Keep the deployment timer paused during recovery. Follow deploy/HOSTINGER.md for a held release."
  fi
  printf '============================================================\n\n'
  say "Your site:"
  for name in $DOMAINS $CROSSROADS $KIDS $TEENS $SHOP $SHOP_KIDS $SHOP_TEENS $SHOP_ADULTS $REDIRECTS $AGE_LINK_NAMES $RAVEN_NAMES $DAO_ALIAS_NAME; do say "  https://$name"; done
  say ""
  say "The HTTPS certificate arrives by itself, but only once the names above point at this server (DNS)."
  hints="$(dns_hints)"
  if [ -n "$hints" ]; then
    say "Right now:"
    say "$hints"
    say "Fix the DNS records where you manage the domain, wait a few minutes, then run: systemctl restart caddy"
  fi
  say ""
  say "Day to day:"
  say "  game-deploy --status          what is live, and is it well"
  say "  game-deploy                   make the newest commit live now"
  say "  game-deploy --rollback        go back to the release before"
  say "  journalctl -u game -n 50      what the game said"
  say "  journalctl -u game-deploy -n 50   what the deploys did"
  say ""
  if [ "$AUTO_DEPLOY" = 1 ]; then
    say "Auto-deploy is ON: checking '$BRANCH' every 5 minutes. Signatures, DAO approval and the wait are required."
    say "  Turn it off:  systemctl disable --now game-deploy.timer"
  else
    say "Auto-deploy is OFF: after a push, run game-deploy yourself."
    say "  Turn it on:   systemctl enable --now game-deploy.timer"
  fi
  say ""
  say "Secrets: $ENV_FILE (only root can read it; it is not shown here)."
  say "  Add the OpenAI, Google and Turnstile keys there:  nano $ENV_FILE   then:  systemctl restart game"
  say "  Save a copy of that file somewhere safe outside this server. Without its ACCOUNT_SECRET, a restored"
  say "  database could no longer recognise its registered players."
  say "Backups: /var/backups/game, one each night, two weeks kept. Make one now with: game-backup"
  say "SSH login: $SSH_RESULT"
  if [ -e /var/run/reboot-required ]; then
    say ""
    say "The updates want a restart of the server to finish. When you are ready, run: reboot"
  fi
  if [ "${#WARNINGS[@]}" -gt 0 ]; then
    say ""
    say "Warnings from this run (please read):"
    for warning in "${WARNINGS[@]}"; do say "  - $warning"; done
  fi
  say ""
  say "The full guide: deploy/HOSTINGER.md"
}

main() {
  case "${1:-}" in
    "") ;;
    --help | -h)
      usage
      exit 0
      ;;
    *) die "This script takes no options, only settings in front of it. Example: DOMAINS=\"gameoflife.digital www.gameoflife.digital\" bash $SRC/vps-setup.sh" ;;
  esac
  trap 'on_error "$BASH_COMMAND" "$LINENO"' ERR
  preflight
  update_system
  install_node
  install_caddy
  make_user_and_dirs
  make_secrets_file
  install_tools
  configure_caddy
  configure_firewall
  configure_updates
  harden_ssh
  first_deploy
  trap - ERR
  summary
  if [ "$DEPLOY_OK" = 1 ]; then exit 0; else exit 1; fi
}

# Run only when this file is started, not when it is read in by another script
# (test/deploy.test.js reads it in to check the small helpers above).
if [ "${BASH_SOURCE[0]}" = "$0" ]; then main "$@"; fi
