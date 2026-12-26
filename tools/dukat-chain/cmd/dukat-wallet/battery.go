package main

import (
	"os"
	"path/filepath"
	"strings"
)

// onBattery says that this computer runs on its battery now. Where nobody can tell, it does not.
func onBattery() bool { return drains("/sys/class/power_supply") }

func drains(dir string) bool {
	all, _ := filepath.Glob(filepath.Join(dir, "*", "status"))
	for _, at := range all {
		kind, _ := os.ReadFile(filepath.Join(filepath.Dir(at), "type"))
		scope, _ := os.ReadFile(filepath.Join(filepath.Dir(at), "scope")) // a mouse has a battery too
		status, _ := os.ReadFile(at)
		if strings.TrimSpace(string(kind)) == "Battery" && strings.TrimSpace(string(scope)) != "Device" && strings.TrimSpace(string(status)) == "Discharging" {
			return true
		}
	}
	return false
}
