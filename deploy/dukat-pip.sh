#!/bin/bash
# Runs Pip on a validator's own Linux computer, beside the chain and never inside it: a small local model that points at
# Pip's reviewed answers. No administrator password, nothing to pay, and no other computer can reach it.
# The guide is docs/PIP-NODE.md.
#
#   bash deploy/dukat-pip.sh check                  look only, change nothing
#   bash deploy/dukat-pip.sh install ENGINE MODEL   copy Pip, llama.cpp's server and a model file, start nothing
#   bash deploy/dukat-pip.sh update                 bring this version of Pip, and keep the engine, the models and the lessons
#
# After "install" the same commands work from any folder as "dukat-pip":
#
#   dukat-pip start | stop | status | logs
#   dukat-pip ask "QUESTION" [LANGUAGE]    LANGUAGE is a short code, such as en, sk or cs
#   dukat-pip exam                         let the model choose for 81 questions in English, Slovak and Czech, and count
#   dukat-pip model MODEL [LESSON]         change to another model. If it does not start, the one before comes back.
#                                          LESSON is the folder a learning phase left (pip-lora.gguf and taught.json)
#   dukat-pip back                         change back to the model before, and once more to return
#   dukat-pip teach on PYTHON              teach Pip's model in the background, a few minutes at a time. PYTHON has torch,
#                                          numpy and gguf (tools/pip-learn). It waits whenever the computer is needed
#   dukat-pip teach off | status
#   dukat-pip lesson NUMBER                learn the chain's small lesson of the day and print its diary (dukat-wallet work)
#   dukat-pip remove                       take the service and its copies away. The files you installed from stay
#
# ENGINE is the program llama-server, or the unpacked folder it lies in. MODEL is a .gguf file. This script downloads nothing.

if [ -z "${BASH_VERSION:-}" ]; then echo "Please run this with bash." >&2; exit 1; fi
set -Eeuo pipefail
umask 077

SELF="$(realpath "${BASH_SOURCE[0]}")"
SOURCE="$(dirname "$SELF")/.." # only "install" needs the repository
SHARE="${HOME:?}/.local/share"
BASE="$SHARE/dukat-pip"
COMMAND="$HOME/.local/bin/dukat-pip"
UNITS="$HOME/.config/systemd/user"
PIP=dukat-pip.service
MODEL=dukat-pip-model.service
TEACHER=dukat-pip-teacher
LESSON=dukat-pip-lesson.service
SOCKET="$BASE/run/model.sock"
MEMORY=4096 # MB, the most the model may take

say() { printf '%s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
trap 'printf "\nSTOPPED at line %s.\n" "$LINENO" >&2' ERR

[ "$(id -u)" != 0 ] || die "Run this as yourself, without sudo."

running() { systemctl --user is-active --quiet "$1"; }
installed() { [ -f "$BASE/node" ] && [ -f "$BASE/name" ] || die "Install Pip first: bash deploy/dukat-pip.sh install ENGINE MODEL"; }
pip() { "$(cat "$BASE/node")" "$BASE/app/scripts/pip-node.mjs" "$@"; }

find_node() {
  local node
  for node in "$(command -v node || true)" "$HOME"/.local/opt/node*/bin/node; do
    if [ -x "$node" ] && "$node" -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 13) ? 0 : 1)' 2> /dev/null; then realpath "$node"; return; fi
  done
  return 1
}

# A model takes about the size of its file and a gigabyte to work with, and never more than its service allows.
memory_for() { # MODEL
  local need=$(($(stat -L -c %s "$1") / 1048576 + 1000))
  echo $((need < MEMORY ? need : MEMORY))
}

check() { # [MODEL]
  local free memory node need=$MEMORY ok=1
  if [ -n "${1:-}" ]; then need="$(memory_for "$1")"; elif [ -f "$BASE/model.gguf" ]; then need="$(memory_for "$BASE/model.gguf")"; fi
  free=$(($(df --output=avail -k "$HOME" | tail -n 1) / 1048576))
  memory=$(($(awk '/^MemAvailable/ {print $2}' /proc/meminfo) / 1024))
  if [ "$free" -ge 20 ]; then say "  yes  $free GB of disk free"; else say "  no   $free GB of disk free, 20 needed to leave room for the chain"; ok=0; fi
  if running "$MODEL" || [ "$memory" -ge "$need" ]; then say "  yes  $memory MB of memory free"; else say "  no   $memory MB of memory free, $need needed"; ok=0; fi
  if node="$(find_node)"; then say "  yes  Node $("$node" --version)"; else say "  no   Node 22.13 or newer is missing. Unpacked into ~/.local/opt/node it needs no installation: https://nodejs.org/en/download"; ok=0; fi
  if systemctl --user show-environment > /dev/null 2>&1; then say "  yes  background services work for this user"; else say "  no   systemd does not run services for this user"; ok=0; fi
  if ! running "$PIP"; then
    if [ -n "$(ss -Hltn "sport = :26680")" ]; then say "  no   port 26680 is taken"; ok=0; else say "  yes  port 26680 is free"; fi
  fi
  [ "$ok" = 1 ] || die "Something above says no."
}

write_units() { # NODE
  local cores threads shared lora="" see="" taught=""
  if [ -d "$BASE/lesson" ]; then
    lora=" --lora %h/.local/share/dukat-pip/lesson/pip-lora.gguf" see=" %h/.local/share/dukat-pip/lesson"
    taught=" 26680 %h/.local/share/dukat-pip/lesson/taught.json"
  fi
  cores="$(nproc)"
  threads=$((cores / 2 > 0 ? cores / 2 : 1))
  mkdir -p "$UNITS"
  # The settings both share. Each program sees its own folder and nothing else of yours.
  shared="Restart=on-failure
RestartSec=10
UMask=0077
CPUWeight=10
MemorySwapMax=0
PrivateUsers=true
ProtectSystem=strict
ProtectHome=tmpfs
PrivateTmp=true
PrivateDevices=true
NoNewPrivileges=true
RestrictRealtime=true
RestrictSUIDSGID=true
LockPersonality=true
SystemCallArchitectures=native
SystemCallFilter=@system-service"
  cat > "$UNITS/$MODEL" << UNIT
[Unit]
Description=The local model that points at Pip's reviewed answers
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
# After a crash the socket file is left behind, and the server cannot open it again. It goes here and not in an
# ExecStartPre: with one, a user's systemd could not take the network away (seen on a laptop, 25 December 2026).
ExecStart=/bin/sh -c 'rm -f "\$\$0"; exec "\$\$@"' %h/.local/share/dukat-pip/run/model.sock %h/.local/share/dukat-pip/engine/llama-server --model %h/.local/share/dukat-pip/model.gguf$lora --host %h/.local/share/dukat-pip/run/model.sock --ctx-size 4096 --parallel 1 --threads $threads --threads-batch $threads --log-verbosity 1
Environment=LD_LIBRARY_PATH=%h/.local/share/dukat-pip/engine
# The chain and your own work come first.
Nice=15
CPUQuota=$((threads * 100))%
MemoryMax=${MEMORY}M
BindReadOnlyPaths=%h/.local/share/dukat-pip/engine %h/.local/share/dukat-pip/model.gguf$see
BindPaths=%h/.local/share/dukat-pip/run
# No network at all, not even to this computer: only the socket file.
PrivateNetwork=true
RestrictAddressFamilies=AF_UNIX
$shared

[Install]
WantedBy=default.target
UNIT
  cat > "$UNITS/$PIP" << UNIT
[Unit]
Description=Pip's reviewed answers, for this computer only
Wants=$MODEL
After=$MODEL
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
ExecStart="$1" %h/.local/share/dukat-pip/app/scripts/pip-node.mjs serve %h/.local/share/dukat-pip/run/model.sock "$(cat "$BASE/name")"$taught
Nice=10
CPUQuota=50%
MemoryMax=512M
BindReadOnlyPaths="$1" %h/.local/share/dukat-pip/app$see
BindPaths=%h/.local/share/dukat-pip/run
RestrictAddressFamilies=AF_INET AF_UNIX
$shared

[Install]
WantedBy=default.target
UNIT
  systemctl --user daemon-reload
}

is_model() { [ "$(head -c 4 "$1" 2> /dev/null | tr -d '\0')" = GGUF ] || die "$1 is not a .gguf model file."; }
name_of() { # FILE, and the copy of it to weigh
  printf '%s\n' "$(basename "$1" .gguf | tr -cd 'A-Za-z0-9._-' | cut -c 1-60) sha256 $(sha256sum "$2" | cut -c 1-16)"
}

copy_app() { # TO
  mkdir -p "$1/scripts" "$1/tools/pip-learn" "$1/server" "$1/public"
  # Pip reads the game's own reviewed answers, translations and word filters. They come along as they are.
  cp "$SOURCE/package.json" "$1/"
  cp "$SOURCE/scripts/pip-node.mjs" "$1/scripts/"
  cp "$SOURCE/tools/pip-learn/learn.py" "$1/tools/pip-learn/"
  cp -r "$SOURCE/server/pip-node" "$1/server/"
  cp "$SOURCE"/public/*.js "$1/public/"
}

update() {
  local was=0
  installed
  [ -f "$SOURCE/scripts/pip-node.mjs" ] || die "Run \"update\" from the repository: bash deploy/dukat-pip.sh update"
  ! running "$TEACHER.timer" || die "Stop the teacher first: dukat-pip teach off"
  rm -rf "${BASE:?}/app.new" "${BASE:?}/app.old"
  copy_app "$BASE/app.new"
  if running "$PIP" || running "$MODEL"; then was=1; stop; fi
  mv "$BASE/app" "$BASE/app.old"
  mv "$BASE/app.new" "$BASE/app"
  # The new version counts only once it has started here.
  if [ "$was" = 0 ] || "$BASH" "$SELF" start; then
    install -m 0755 "$SELF" "$COMMAND"
    rm -rf "${BASE:?}/app.old"
    say "Pip is up to date and still uses $(cat "$BASE/name")."
  else
    rm -rf "${BASE:?}/app"
    mv "$BASE/app.old" "$BASE/app"
    "$BASH" "$COMMAND" start || true
    die "The new version did not start, so Pip keeps the one before."
  fi
}

install_pip() { # ENGINE MODEL
  local engine model node new="$SHARE/dukat-pip.new"
  [ -f "$SOURCE/scripts/pip-node.mjs" ] || die "Run \"install\" from the repository: bash deploy/dukat-pip.sh install ENGINE MODEL"
  engine="$(realpath "$1")" model="$(realpath "$2")"
  if [ -f "$engine" ]; then engine="$(dirname "$engine")"; fi
  [ -x "$engine/llama-server" ] || die "There is no program llama-server in $engine."
  is_model "$model"
  if running "$PIP" || running "$MODEL"; then die "Stop Pip first: dukat-pip stop"; fi
  ! running "$TEACHER.timer" || die "Stop the teacher first: dukat-pip teach off"
  check "$model"
  node="$(find_node)"
  rm -rf "${SHARE:?}/dukat-pip.new"
  mkdir -p "$new/engine" "$new/run"
  copy_app "$new/app"
  cp "$engine/llama-server" "$new/engine/"
  find "$engine" -maxdepth 1 -name '*.so*' -exec cp -P {} "$new/engine/" \;
  LD_LIBRARY_PATH="$new/engine" "$new/engine/llama-server" --version > /dev/null 2>&1 || { rm -rf "${SHARE:?}/dukat-pip.new"; die "llama-server does not run on this computer. Nothing was installed."; }
  cp --reflink=auto "$model" "$new/model.gguf"
  name_of "$model" "$new/model.gguf" > "$new/name"
  printf '%s\n' "$node" > "$new/node"
  # What the teacher has learned so far moves along.
  if [ -d "$BASE/teacher" ]; then mv "$BASE/teacher" "$new/teacher"; fi
  rm -rf "${SHARE:?}/dukat-pip"
  mv "$new" "$BASE"
  mkdir -p "$(dirname "$COMMAND")"
  install -m 0755 "$SELF" "$COMMAND"
  say "Pip is installed with $(cat "$BASE/name")."
  say "Nothing is running yet. To start: dukat-pip start"
}

start() {
  installed
  if running "$PIP" && running "$MODEL"; then status; return; fi
  check
  write_units "$(cat "$BASE/node")"
  systemctl --user reset-failed "$PIP" "$MODEL" 2> /dev/null || true
  systemctl --user enable --quiet "$PIP" "$MODEL"
  systemctl --user start "$MODEL" "$PIP" || true
  say "Waiting for the model."
  for _ in $(seq 1 45); do
    sleep 2
    if systemctl --user is-failed --quiet "$PIP" || systemctl --user is-failed --quiet "$MODEL"; then break; fi
    if [[ "$(pip status 2> /dev/null)" =~ model\ +(ready|resting) ]]; then status; return; fi
  done
  logs
  stop
  die "Pip did not become ready, so he is stopped again."
}

# The model in use is model.gguf, name and, if it was taught, lesson. The one before has the same names with .old.
PARTS="model.gguf name lesson"
swap() { # the model in use and the one before change places
  local part
  for part in $PARTS; do
    rm -rf "${BASE:?}/$part.swap"
    if [ -e "$BASE/$part" ]; then mv "$BASE/$part" "$BASE/$part.swap"; fi
    if [ -e "$BASE/$part.old" ]; then mv "$BASE/$part.old" "$BASE/$part"; fi
    if [ -e "$BASE/$part.swap" ]; then mv "$BASE/$part.swap" "$BASE/$part.old"; fi
  done
}

use_other() { # [new], after the files of the other model lie there as .old
  local was=0 part
  if running "$PIP" || running "$MODEL"; then was=1; stop; fi
  swap
  # A model counts only once it has started here.
  if "$BASH" "$SELF" start; then
    [ "$was" = 1 ] || stop
    say "Pip now uses $(cat "$BASE/name"). Let it sit the exam: dukat-pip exam"
    for part in $PARTS; do rm -rf "${BASE:?}/$part.older"; done
    say "The model before is kept. To change back: dukat-pip back"
  else
    swap
    # A new model that does not start leaves nothing behind, and the one kept before it stays.
    for part in $([ "${1:-}" != new ] || echo "$PARTS"); do
      rm -rf "${BASE:?}/$part.old"
      if [ -e "$BASE/$part.older" ]; then mv "$BASE/$part.older" "$BASE/$part.old"; fi
    done
    [ "$was" = 0 ] || "$BASH" "$SELF" start || true
    die "The new model did not start, so Pip keeps $(cat "$BASE/name")."
  fi
}

change_model() { # MODEL [LESSON]
  local model lesson="" part
  installed
  model="$(realpath "$1")"
  is_model "$model"
  if [ -n "$2" ]; then
    lesson="$(realpath "$2")"
    [ -f "$lesson/taught.json" ] && [ -f "$lesson/pip-lora.gguf" ] || die "$2 holds no pip-lora.gguf and taught.json."
    is_model "$lesson/pip-lora.gguf"
  fi
  for part in $PARTS; do
    rm -rf "${BASE:?}/$part.older"
    if [ -e "$BASE/$part.old" ]; then mv "$BASE/$part.old" "$BASE/$part.older"; fi
  done
  cp --reflink=auto "$model" "$BASE/model.gguf.old"
  name_of "$model" "$BASE/model.gguf.old" > "$BASE/name.old"
  if [ -n "$lesson" ]; then
    mkdir "$BASE/lesson.old"
    cp "$lesson/pip-lora.gguf" "$lesson/taught.json" "$BASE/lesson.old/"
    printf '%s\n' "$(cat "$BASE/name.old") lesson $(cat "$lesson/pip-lora.gguf" "$lesson/taught.json" | sha256sum | cut -c 1-16)" > "$BASE/name.old"
  fi
  use_other new
}

back() {
  installed
  [ -f "$BASE/model.gguf.old" ] || die "No model before this one is kept here."
  use_other
}

memory_of() {
  local bytes
  bytes="$(systemctl --user show -p MemoryCurrent --value "$1")"
  [[ "$bytes" =~ ^[0-9]+$ ]] || bytes=0
  printf %s $((bytes / 1048576))
}

status() {
  installed
  if ! running "$PIP"; then say "Pip is not running."; return; fi
  say "Pip is running."
  pip status
  if running "$TEACHER.timer"; then say "  teacher  on"; fi
  say "  memory   $(memory_of "$PIP") MB for Pip, $(memory_of "$MODEL") MB of $MEMORY for the model"
}

stop() {
  if [ -f "$UNITS/$PIP" ]; then systemctl --user disable --quiet --now "$PIP" "$MODEL"; fi
  say "Pip is stopped. The chain is not touched."
}

logs() { journalctl --user -u "$PIP" -u "$MODEL" -n 30 --no-pager; }

exam() {
  installed
  running "$MODEL" || die "Start Pip first: dukat-pip start"
  if [ -d "$BASE/lesson" ]; then pip exam "$SOCKET" "$BASE/lesson/taught.json" || exit 1; else pip exam "$SOCKET" || exit 1; fi
}

# The teacher learns only the reviewed lessons that came with Pip, with fixed settings, so that other computers can do the
# same piece and compare. What comes out changes nothing by itself.
teach_on() { # PYTHON
  local python course see p rules
  installed
  running "$MODEL" || die "Start Pip first: dukat-pip start"
  python="$(realpath -s "$1")"
  see="$("$python" -c 'import sys, torch, numpy, gguf; print("\n".join(sorted({sys.prefix, sys.base_prefix})))' 2> /dev/null)" || die "$1 is no Python with torch, numpy and gguf. See tools/pip-learn/README.md."
  # Other lessons or another model begin another course, in a folder of its own.
  course="$(cat "$BASE/model.gguf" "$BASE"/app/server/pip-node/lessons/*.txt "$BASE/app/tools/pip-learn/learn.py" | sha256sum | cut -c 1-12)"
  mkdir -p "$BASE/teacher/$course"
  printf '%s\n' "$course" > "$BASE/teacher/now"
  p="$(printf '%s\n' "$see" | grep "^$HOME/" | tr '\n' ' ' || true)"
  # It gets only what nobody else wants, and is the first to go when memory runs out.
  rules="CPUSchedulingPolicy=idle
IOSchedulingClass=idle
Nice=19
CPUWeight=1
CPUQuota=200%
MemoryMax=2G
MemorySwapMax=0
OOMScoreAdjust=1000
BindReadOnlyPaths=%h/.local/share/dukat-pip/app %h/.local/share/dukat-pip/model.gguf %h/.local/share/dukat-pip/run $p
RestrictAddressFamilies=AF_INET AF_UNIX
UMask=0077
PrivateUsers=true
ProtectSystem=strict
ProtectHome=tmpfs
PrivateTmp=true
PrivateDevices=true
NoNewPrivileges=true
RestrictRealtime=true
RestrictSUIDSGID=true
LockPersonality=true
SystemCallArchitectures=native
SystemCallFilter=@system-service"
  cat > "$UNITS/$LESSON" << UNIT
[Unit]
Description=Learns the chain's small lesson of the day

[Service]
Type=oneshot
# 75 means that the computer was needed. dukat-wallet work tries again.
SuccessExitStatus=75
TimeoutStartSec=50min
EnvironmentFile=%h/.local/share/dukat-pip/lesson.env
ExecStart="$python" %h/.local/share/dukat-pip/app/tools/pip-learn/learn.py %h/.local/share/dukat-pip/model.gguf %h/.local/share/dukat-pip/run/model.sock %h/.local/share/dukat-pip/app/server/pip-node/lessons /tmp/none --threads 2 --pieces 1 --room 1500 --node http://127.0.0.1:26657 --lesson \${NUMBER}
StandardOutput=truncate:%h/.local/share/dukat-pip/lesson.diary
# Otherwise what it says along the way would go into the diary too.
StandardError=journal
$rules
UNIT
  cat > "$UNITS/$TEACHER.service" << UNIT
[Unit]
Description=Teaches Pip's model a few pieces of its lessons

[Service]
Type=oneshot
# A finished course costs nothing: neither Python nor the model file is opened again.
ExecCondition=/bin/sh -c '[ ! -e "\$\$0" ]' %h/.local/share/dukat-pip/teacher/$course/finished
ExecStart="$python" %h/.local/share/dukat-pip/app/tools/pip-learn/learn.py %h/.local/share/dukat-pip/model.gguf %h/.local/share/dukat-pip/run/model.sock %h/.local/share/dukat-pip/app/server/pip-node/lessons %h/.local/share/dukat-pip/teacher/$course --threads 2 --soft 0.02 --pieces 5 --room 1500 --node http://127.0.0.1:26657
# 75 means that the computer was needed. The timer tries again. A lesson of the day stops it with SIGTERM.
SuccessExitStatus=75 SIGTERM
TimeoutStartSec=1h
BindPaths=%h/.local/share/dukat-pip/teacher
$rules
UNIT
  cat > "$UNITS/$TEACHER.timer" << UNIT
[Unit]
Description=Lets Pip's model learn a little, again and again

[Timer]
OnActiveSec=1min
OnUnitInactiveSec=5min

[Install]
WantedBy=timers.target
UNIT
  systemctl --user daemon-reload
  systemctl --user enable --quiet --now "$TEACHER.timer"
  say "Pip's model now learns in the background, whenever the computer has room. To look: dukat-pip teach status"
}

lesson() { # NUMBER
  local diary="$BASE/lesson.diary"
  [[ "$1" =~ ^[0-9a-f]{64}$ ]] || die "The number of the day has 64 signs from 0 to f."
  [ -f "$UNITS/$LESSON" ] || die "Turn the teacher on first: dukat-pip teach on PYTHON"
  # Two of them would need twice the memory. The other one goes on afterwards from its last whole piece.
  if systemctl --user is-active --quiet "$TEACHER.timer"; then
    trap 'systemctl --user start "$TEACHER.timer"' EXIT
    systemctl --user stop "$TEACHER.timer"
  fi
  systemctl --user stop "$TEACHER.service"
  printf 'NUMBER=%s\n' "$1" > "$BASE/lesson.env"
  rm -f "$diary"
  systemctl --user start "$LESSON" || die "The lesson of the day failed. Look with: journalctl --user -u $LESSON"
  [[ "$(cat "$diary" 2> /dev/null)" =~ ^[0-9a-z]{32}$ ]] || die "The computer was needed for something else. Try again later."
  cat "$diary"
}

teach_off() {
  if [ -f "$UNITS/$TEACHER.timer" ]; then systemctl --user disable --quiet --now "$TEACHER.timer"; systemctl --user stop "$TEACHER.service"; fi
  say "The teacher is off. What was learned so far is kept."
}

teach_status() {
  local folder
  installed
  if running "$TEACHER.timer"; then say "The teacher is on."; else say "The teacher is off."; fi
  [ -f "$BASE/teacher/now" ] || return 0
  folder="$BASE/teacher/$(cat "$BASE/teacher/now")"
  if [ -e "$folder/finished" ]; then say "This course is finished. The teacher rests until there are new lessons."
  else journalctl --user -u "$TEACHER.service" -n 6 --no-pager -o cat 2> /dev/null || true; fi
  if [ -f "$folder/taught.json" ]; then
    say "The best lesson so far: $folder"
    say "Pip does not use it by himself. To try it: dukat-pip model $BASE/model.gguf $folder"
  fi
}

remove() {
  if [ -f "$UNITS/$TEACHER.timer" ]; then teach_off; rm -f "${UNITS:?}/dukat-pip-teacher.service" "${UNITS:?}/dukat-pip-teacher.timer" "${UNITS:?}/dukat-pip-lesson.service"; fi
  if [ -f "$UNITS/$PIP" ]; then
    stop
    rm -f "${UNITS:?}/dukat-pip.service" "${UNITS:?}/dukat-pip-model.service"
    systemctl --user daemon-reload
  fi
  rm -rf "${SHARE:?}/dukat-pip"
  rm -f "${COMMAND:?}"
  say "Pip and his copies are gone. The files you installed from are still where they were."
}

case "${1:-}:$#" in
  check:1) check; say "This computer is ready." ;;
  install:3) install_pip "$2" "$3" ;;
  start:1) start ;;
  stop:1) stop ;;
  status:1) status ;;
  logs:1) logs ;;
  ask:2) installed; pip ask en "$2" || exit 1 ;;
  ask:3) installed; pip ask "$3" "$2" || exit 1 ;;
  exam:1) exam ;;
  model:2 | model:3) change_model "$2" "${3:-}" ;;
  update:1) update ;;
  back:1) back ;;
  teach:3) [ "$2" = on ] || exit 2; teach_on "$3" ;;
  teach:2) case "$2" in off) teach_off ;; status) teach_status ;; *) exit 2 ;; esac ;;
  lesson:2) lesson "$2" ;;
  remove:1) remove ;;
  *) sed -n '2,24p' "$SELF" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
