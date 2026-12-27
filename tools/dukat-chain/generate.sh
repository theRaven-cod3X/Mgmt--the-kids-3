#!/bin/sh
# Rewrites the .pb.go files of dukat, mining, envelope, realm, daily, puzzle and ballot after a change to a .proto file. Needs protoc and, from this module,
#   go build -o /tmp/protoc-gen-gocosmos github.com/cosmos/gogoproto/protoc-gen-gocosmos
set -eu
cd "$(dirname "$0")"
sdk="$(go list -m -f '{{.Dir}}' github.com/cosmos/cosmos-sdk)"
gogo="$(go list -m -f '{{.Dir}}' github.com/cosmos/gogoproto)"
for name in dukat mining envelope realm daily puzzle ballot; do
  ${PROTOC:-protoc} --plugin=/tmp/protoc-gen-gocosmos -I proto -I "$sdk/proto" -I "$gogo" -I "$gogo/protobuf" \
    --gocosmos_out=plugins=grpc,Mgoogle/protobuf/any.proto=github.com/cosmos/gogoproto/types/any:. \
    "proto/pip/$name/v1/$name.proto"
  mv "github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/$name/$name.pb.go" "$name/"
done
rm -r github.com
