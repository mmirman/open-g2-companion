#!/usr/bin/env sh
set -eu

test_dir=$(mktemp -d)
cleanup() {
  if [ -n "$test_dir" ] && [ -d "$test_dir" ]; then
    rm -r -- "$test_dir"
  fi
}
trap cleanup EXIT INT TERM

lc3_dir="modules/ffs-ble/ios/ThirdParty/LC3"

cc -std=c11 -O2 \
  -I"$lc3_dir" \
  tests/lc3_roundtrip.c \
  "$lc3_dir"/attdet.c \
  "$lc3_dir"/bits.c \
  "$lc3_dir"/bwdet.c \
  "$lc3_dir"/energy.c \
  "$lc3_dir"/lc3.c \
  "$lc3_dir"/ltpf.c \
  "$lc3_dir"/mdct.c \
  "$lc3_dir"/plc.c \
  "$lc3_dir"/sns.c \
  "$lc3_dir"/spec.c \
  "$lc3_dir"/tables.c \
  "$lc3_dir"/tns.c \
  -lm \
  -o "$test_dir/lc3-roundtrip"

"$test_dir/lc3-roundtrip"
