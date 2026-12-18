// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {BikkuriBang} from "../BikkuriBang.sol";
import {IBikkuriBang} from "../IBikkuriBang.sol";
import {MockJPYC} from "../../dev/MockJPYC.sol";

interface Vm {
    function expectEmit(bool, bool, bool, bool, address) external;
}

contract BikkuriBangTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    MockJPYC token = new MockJPYC();
    BikkuriBang bang = new BikkuriBang(address(token));
    address constant author = address(123);
    bytes32 constant key = bytes32(uint256(1));
    bytes32 constant article = bytes32(uint256(2));

    function testTip() public {
        token.approve(address(bang), 30);
        vm.expectEmit(true, true, true, true, address(bang));
        emit IBikkuriBang.Tipped(address(this), author, 30, key, article);
        bang.tip(author, 30, key, article);
        assert(token.balanceOf(author) == 30 && token.balanceOf(address(bang)) == 0);
        assert(token.allowance(address(this), address(bang)) == 0);
        assert(bang.tipCount(article) == 0);
    }

    function testCountsSuccessfulTipsByArticle() public {
        bytes32 otherArticle = bytes32(uint256(3));
        token.approve(address(bang), 61);
        vm.expectEmit(true, true, true, true, address(bang));
        emit IBikkuriBang.TipBatchRecorded(address(this), author, article, 10, 3);
        bang.tipWithCount(author, 10, 3, key, article);
        bang.tipWithCount(author, 7, 4, key, article);
        bang.tipWithCount(author, 3, 1, key, otherArticle);
        assert(bang.tipCount(article) == 7 && bang.tipCount(otherArticle) == 1);
        assert(token.balanceOf(author) == 61 && token.balanceOf(address(bang)) == 0);
        assert(token.allowance(address(this), address(bang)) == 0);
    }

    function testRejectsInvalidCountedTipsWithoutChangingCounts() public {
        token.approve(address(bang), 10);
        rejectCounted(0, 1, key, article);
        rejectCounted(10, 0, key, article);
        rejectCounted(10, 1, 0, article);
        rejectCounted(10, 1, key, 0);
        rejectCounted(10, 2, key, article);
        assert(bang.tipCount(article) == 0 && bang.tipCount(0) == 0);
        assert(token.balanceOf(author) == 0 && token.allowance(address(this), address(bang)) == 10);
    }

    function testPlaceholder() public {
        token.approve(address(bang), 10);
        bang.tip(author, 10, 0, 0);
        assert(token.balanceOf(author) == 10);
    }

    function testInvalidTips() public {
        reject(author, 10, key, article);
        token.approve(address(bang), 10);
        reject(address(0), 10, key, article);
        reject(address(this), 10, key, article);
        reject(author, 0, key, article);
        reject(author, 10, key, 0);
        reject(author, 10, 0, article);
        assert(token.allowance(address(this), address(bang)) == 10);
    }

    function reject(address recipient, uint256 amount, bytes32 pubkey, bytes32 id) private {
        (bool ok,) = address(bang).call(abi.encodeCall(bang.tip, (recipient, amount, pubkey, id)));
        assert(!ok);
    }

    function rejectCounted(uint256 unitAmount, uint256 count, bytes32 pubkey, bytes32 id) private {
        (bool ok,) = address(bang).call(abi.encodeCall(bang.tipWithCount, (author, unitAmount, count, pubkey, id)));
        assert(!ok);
    }
}
