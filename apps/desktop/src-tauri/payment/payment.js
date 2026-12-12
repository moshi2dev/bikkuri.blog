(() => {
  const params = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname);
  const recipient = params.get("recipient") || "";
  const token = params.get("token") || "";
  const amount = params.get("amount") || "";
  const details = document.querySelector("#details");
  const select = document.querySelector("#wallet");
  const send = document.querySelector("#send");
  const status = document.querySelector("#status");
  const transaction = document.querySelector("#transaction");
  const wallets = new Map();
  const dialog = document.querySelector("#qr-dialog");
  document.querySelector("#open-qr").addEventListener("click", () => dialog.showModal());
  document.querySelector("#close-qr").addEventListener("click", () => dialog.close());
  const validAddress = (value) => /^0x[0-9a-fA-F]{40}$/.test(value) && !/^0x0{40}$/i.test(value);
  const valid =
    validAddress(recipient) &&
    validAddress(token) &&
    /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount) &&
    amount.length <= 80;
  if (!valid) {
    status.textContent = "送金の設定を確認してください。";
    return;
  }
  details.textContent = `Polygon で ${amount} JPYC を ${recipient} に送金します。コントラクト: ${token}`;
  document.querySelector("#qr-details").textContent = details.textContent;
  window.addEventListener("eip6963:announceProvider", (event) => {
    const { info, provider } = event.detail || {};
    if (
      !info ||
      typeof info.uuid !== "string" ||
      typeof info.name !== "string" ||
      !provider ||
      typeof provider.request !== "function" ||
      wallets.has(info.uuid)
    )
      return;
    wallets.set(info.uuid, provider);
    const option = document.createElement("option");
    option.value = info.uuid;
    option.textContent = info.name;
    select.append(option);
  });
  status.textContent = "EIP-6963 対応のブラウザー拡張ウォレットを選択してください。";
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  select.addEventListener("change", () => {
    send.disabled = !wallets.has(select.value);
  });
  send.addEventListener("click", async () => {
    const provider = wallets.get(select.value);
    if (!provider) return;
    send.disabled = true;
    select.disabled = true;
    status.textContent = "ウォレットで接続と送金を承認してください。";
    transaction.textContent = "";
    let hash = "";
    try {
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      if (!Array.isArray(accounts) || !validAddress(accounts[0] || ""))
        throw new Error("ウォレットのアカウントを選択してください。");
      let chain = await provider.request({ method: "eth_chainId" });
      if (chain !== "0x89") {
        await provider.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: "0x89" }],
        });
        chain = await provider.request({ method: "eth_chainId" });
        if (chain !== "0x89") throw new Error("Polygon に切り替えてください。");
      }
      const rawDecimals = await provider.request({
        method: "eth_call",
        params: [{ to: token, data: "0x313ce567" }, "latest"],
      });
      if (typeof rawDecimals !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(rawDecimals))
        throw new Error("JPYC コントラクトを確認できませんでした。");
      const decimals = Number(BigInt(rawDecimals));
      if (!Number.isSafeInteger(decimals) || decimals > 77)
        throw new Error("トークンの桁数が不正です。");
      const [whole, fraction = ""] = amount.split(".");
      if (fraction.length > decimals) throw new Error("金額の小数桁数が多すぎます。");
      const value =
        BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, "0") || "0");
      if (value <= 0n || value >= 2n ** 256n) throw new Error("金額が不正です。");
      const data = `0xa9059cbb${recipient.slice(2).toLowerCase().padStart(64, "0")}${value.toString(16).padStart(64, "0")}`;
      hash = await provider.request({
        method: "eth_sendTransaction",
        params: [{ from: accounts[0], to: token, data }],
      });
      if (typeof hash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hash))
        throw new Error("トランザクションを確認できませんでした。");
      transaction.textContent = `トランザクション: ${hash}`;
      status.textContent = "送金の確定を待っています。";
      for (let attempt = 0; attempt < 120; attempt++) {
        const receipt = await provider.request({
          method: "eth_getTransactionReceipt",
          params: [hash],
        });
        if (receipt) {
          const transferTopic =
            "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
          const expectedRecipient = `0x${recipient.slice(2).toLowerCase().padStart(64, "0")}`;
          const transferred =
            Array.isArray(receipt.logs) &&
            receipt.logs.some((log) => {
              try {
                return (
                  log.address?.toLowerCase() === token.toLowerCase() &&
                  log.topics?.[0]?.toLowerCase() === transferTopic &&
                  log.topics?.[2]?.toLowerCase() === expectedRecipient &&
                  BigInt(log.data) === value
                );
              } catch {
                return false;
              }
            });
          status.textContent =
            receipt.status !== "0x1"
              ? "送金に失敗しました。"
              : transferred
                ? "びっくりバンを送金しました。"
                : "送金を確認できませんでした。トランザクションを確認してください。";
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      status.textContent = "送金の確定を確認できませんでした。トランザクションを確認してください。";
    } catch (error) {
      status.textContent = hash
        ? "送金の状態を確認してください。"
        : error instanceof Error
          ? error.message
          : "送金できませんでした。";
    } finally {
      send.disabled = false;
      select.disabled = false;
    }
  });
})();
