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

    event TipBatchRecorded(
        address indexed sender,
        address indexed recipient,
        bytes32 indexed articleEventId,
        uint256 unitAmount,
        uint256 count
    );

    function token() external view returns (address);
    function tipCount(bytes32 articleEventId) external view returns (uint256);

    /// @notice 送金者の公開鍵と記事 ID は自己申告。未連携の場合は両方をゼロにする。
    function tip(address recipient, uint256 amount, bytes32 senderPubkey, bytes32 articleEventId) external;

    /// @notice 単価は JPYC の最小単位。単価と回数の積を送金し、記事の個数を加算する。
    function tipWithCount(
        address recipient,
        uint256 unitAmount,
        uint256 count,
        bytes32 senderPubkey,
        bytes32 articleEventId
    ) external;
}
