#!/usr/bin/env bash
# Puts the dukát app into your own folder and into the list of programs. No administrator password, and nothing outside
# your home. Your wallets (~/.dukat-wallet) and your chain (~/.local/share/dukat-laptop) are not touched.
#
#   bash install.sh           install, or replace an older version
#   bash install.sh remove    take the app away again
set -euo pipefail
here="$(dirname "$(realpath "$0")")"
app="$HOME/.local/opt/dukat-desktop"
entry="$HOME/.local/share/applications/dukat-desktop.desktop"
# One that only stays in the background ends for this. One whose window is open does not.
hidden=
for door in "${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/dukat-desktop.sock" "$HOME/.local/share/digital.gameoflife.dukat/dukat-desktop.sock"; do
  if [ -S "$door" ] && [ -x "$app/bin/dukat-desktop" ] && [ -z "$hidden" ]; then
    if pgrep -u "$(id -u)" -x dukat-desktop > /dev/null && "$app/bin/dukat-desktop" --leave; then hidden=yes; sleep 1; else hidden=no; fi
  fi
done
for p in $(pgrep -u "$(id -u)" -x dukat-desktop || true); do
  # The minute's look at the validator is over in a moment, and no window.
  if ! tr '\0' '\n' < "/proc/$p/cmdline" 2> /dev/null | grep -qx -- --watch && [ -e "/proc/$p" ]; then echo "Close the app first." >&2; exit 1; fi
done
case "${1:-install}" in
  install) ;;
  remove)
    systemctl --user disable --quiet --now dukat-watch.timer 2> /dev/null || true
    rm -f "$HOME/.config/systemd/user/dukat-watch.timer" "$HOME/.config/systemd/user/dukat-watch.service"
    rm -f "${XDG_CONFIG_HOME:-$HOME/.config}/autostart/dukat-desktop.desktop"
    rm -rf "$app" "$entry"; echo "The app is gone. Your wallets and your chain are still here."; exit ;;
  *) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
missing="$(ldd "$here/bin/dukat-desktop" | awk '/not found/ { print $1 }')"
if [ -n "$missing" ]; then
  printf 'This computer lacks a library the window needs:\n%s\nOn Debian and Ubuntu it comes with the package libwebkit2gtk-4.1-0. Nothing was installed.\n' "$missing" >&2
  exit 1
fi
(cd "$here/lib/Dukat/tools/dukat-chain" && sha256sum --check --quiet dukatd.sha256)
rm -rf "$app.new"
mkdir -p "$app.new" "$(dirname "$entry")"
cp -r "$here/bin" "$here/lib" "$here/icon.png" "$app.new/"
rm -rf "$app"
mv "$app.new" "$app"
cat > "$entry" << ENTRY
[Desktop Entry]
Type=Application
Name=Dukát
Comment=Wallet and validator for the dukát practice chain (test coins)
Exec="$app/bin/dukat-desktop"
Icon=$app/icon.png
Categories=Finance;
Terminal=false
StartupWMClass=dukat-desktop
ENTRY
echo "Installed. Open “Dukát” from your list of programs, or run: $app/bin/dukat-desktop"
if [ "$hidden" = yes ]; then
  setsid "$app/bin/dukat-desktop" --hidden > /dev/null 2>&1 < /dev/null &
  echo "It was in the background, and the new version is there again now."
fi
