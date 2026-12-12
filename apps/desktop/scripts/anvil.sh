#!/bin/sh
set -eu

# コントラクトだけを標準入力で渡し、コンパイルもコンテナ内で行う。
exec podman run --rm --init -i --name bikkuri-anvil \
  -p 127.0.0.1:8545:8545 --entrypoint /bin/sh \
  ghcr.io/foundry-rs/foundry:v1.10.1 -ec '
    cd /tmp
    cat > MockJPYC.sol
    anvil --host 0.0.0.0 --port 8545 --chain-id 31337 --silent \
      --allow-origin http://127.0.0.1:5174 &
    pid=$!
    trap "exit 130" INT TERM
    export ETH_RPC_URL=http://127.0.0.1:8545
    for attempt in 1 2 3 4 5; do
      cast chain-id >/dev/null 2>&1 && break
      kill -0 "$pid"
      sleep 1
    done
    forge create MockJPYC.sol:MockJPYC --root . --unlocked \
      --from 0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266 --broadcast
    echo "Anvil と模擬 JPYC の準備ができました。"
    wait "$pid"
  ' < dev/MockJPYC.sol
