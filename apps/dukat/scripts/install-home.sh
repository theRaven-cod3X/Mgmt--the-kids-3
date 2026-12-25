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
for p in $(pgrep -u "$(id -u)" -x dukat-desktop || true); do
  # The minute's look at the validator is over in a moment, and no window.
  if ! tr '\0' '\n' < "/proc/$p/cmdline" 2> /dev/null | grep -qx -- --watch && [ -e "/proc/$p" ]; then echo "Close the app first." >&2; exit 1; fi
done
case "${1:-install}" in
  install) ;;
  remove)
    systemctl --user disable --quiet --now dukat-watch.timer 2> /dev/null || true
    rm -f "$HOME/.config/systemd/user/dukat-watch.timer" "$HOME/.config/systemd/user/dukat-watch.service"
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
