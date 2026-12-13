// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface IBikkuriBang {
    event Tipped(
        address indexed sender,
        address indexed recipient,
        uint256 amount,
        bytes32 senderPubkey,
        bytes32 indexed articleEventId
    );

    function token() external view returns (address);

    /// @notice 送金者の公開鍵と記事 ID は自己申告。未連携の場合は両方をゼロにする。
    function tip(address recipient, uint256 amount, bytes32 senderPubkey, bytes32 articleEventId) external;
}
