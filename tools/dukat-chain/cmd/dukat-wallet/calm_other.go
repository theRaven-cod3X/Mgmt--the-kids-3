//go:build !linux

package main

// calm does nothing where a thread has no rank of its own that Go can set. Half of the processors stay free there too.
func calm() {}
