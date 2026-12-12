#!/bin/sh
set -eu

anvil --host 0.0.0.0 --port 8545 --chain-id 31337 --silent \
  --allow-origin http://127.0.0.1:5174 &
pid=$!
trap "exit 0" INT TERM
for attempt in 1 2 3 4 5; do
  cast chain-id >/dev/null 2>&1 && break
  kill -0 "$pid"
  sleep 1
done
forge create MockJPYC.sol:MockJPYC --root . --unlocked \
  --from 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266 --broadcast
echo "Anvil と模擬 JPYC の準備ができました。"
wait "$pid"
