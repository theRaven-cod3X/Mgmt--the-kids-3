//go:build android

package main

// An app on Android may not list the phone's networks, and there is no /etc/resolv.conf. This finds both another way.
import _ "tailscale.com/feature/androidbin"
