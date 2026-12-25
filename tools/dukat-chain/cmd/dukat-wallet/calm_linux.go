package main

import "syscall"

// calm puts this thread behind everything else that wants a processor. Linux gives each thread a rank of its own, and only
// upwards is a right that programs lack, so the thread has to end with its work.
func calm() { _ = syscall.Setpriority(syscall.PRIO_PROCESS, 0, 19) }
