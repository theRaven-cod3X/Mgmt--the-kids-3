package main

import (
	"errors"
	"os"
	"syscall"
)

var errTaken = errors.New("another program has it")

// sharing is what Windows says when another program has the file open.
const sharing = syscall.Errno(32)

// alone takes a file for this program alone, until it ends: Windows opens it for nobody else meanwhile.
// errTaken means that another has it.
func alone(path string) (*os.File, error) {
	name, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return nil, err
	}
	h, err := syscall.CreateFile(name, syscall.GENERIC_READ|syscall.GENERIC_WRITE, 0, nil, syscall.OPEN_ALWAYS, syscall.FILE_ATTRIBUTE_NORMAL, 0)
	if errors.Is(err, sharing) {
		return nil, errTaken
	}
	if err != nil {
		return nil, err
	}
	return os.NewFile(uintptr(h), path), nil
}
