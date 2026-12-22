#!/bin/sh
# Rewrites dukat/dukat.pb.go after a change to the .proto file. Needs protoc and, from this module,
#   go build -o /tmp/protoc-gen-gocosmos github.com/cosmos/gogoproto/protoc-gen-gocosmos
set -eu
cd "$(dirname "$0")"
sdk="$(go list -m -f '{{.Dir}}' github.com/cosmos/cosmos-sdk)"
gogo="$(go list -m -f '{{.Dir}}' github.com/cosmos/gogoproto)"
${PROTOC:-protoc} --plugin=/tmp/protoc-gen-gocosmos -I proto -I "$sdk/proto" -I "$gogo" -I "$gogo/protobuf" \
  --gocosmos_out=plugins=grpc,Mgoogle/protobuf/any.proto=github.com/cosmos/gogoproto/types/any:. \
  proto/pip/dukat/v1/dukat.proto
mv github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat/dukat.pb.go dukat/
rm -r github.com
