// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IBikkuriBang} from "./IBikkuriBang.sol";

interface IJPYC {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

contract BikkuriBang is IBikkuriBang {
    address public immutable token;
    mapping(bytes32 articleEventId => uint256 count) public tipCount;

    constructor(address jpyc) {
        require(jpyc.code.length > 0, "invalid token");
        token = jpyc;
    }

    function tip(address recipient, uint256 amount, bytes32 senderPubkey, bytes32 articleEventId) external {
        sendTip(recipient, amount, senderPubkey, articleEventId);
    }

    function tipWithCount(
        address recipient,
        uint256 unitAmount,
        uint256 count,
        bytes32 senderPubkey,
        bytes32 articleEventId
    ) external {
        require(articleEventId != 0, "incomplete metadata");
        tipCount[articleEventId] += count;
        sendTip(recipient, unitAmount * count, senderPubkey, articleEventId);
        emit TipBatchRecorded(msg.sender, recipient, articleEventId, unitAmount, count);
    }

    function sendTip(address recipient, uint256 amount, bytes32 senderPubkey, bytes32 articleEventId) private {
        require(recipient != address(0) && recipient != msg.sender, "invalid recipient");
        require(amount > 0, "invalid amount");
        require((senderPubkey == 0) == (articleEventId == 0), "incomplete metadata");
        require(IJPYC(token).transferFrom(msg.sender, recipient, amount), "transfer failed");
        emit Tipped(msg.sender, recipient, amount, senderPubkey, articleEventId);
    }
}
