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
forge create dev/MockJPYC.sol:MockJPYC --root . --unlocked \
  --from 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266 --broadcast
forge create contracts/BikkuriBang.sol:BikkuriBang --root . --unlocked \
  --from 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266 --broadcast \
  --constructor-args 0x5FbDB2315678afecb367f032d93F642f64180aa3
echo "Anvil と模擬 JPYC の準備ができました。"
wait "$pid"
