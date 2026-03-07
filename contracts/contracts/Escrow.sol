// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title Escrow
 * @notice Multi-signature escrow for SYNTROPY cash↔digital exchange transactions.
 * @dev Funds are locked until both user and node confirm, or dispute is raised.
 */
contract Escrow is Ownable, ReentrancyGuard {
    // ─── Enums ────────────────────────────────────────────────────────────────
    enum EscrowStatus {
        PENDING,     // Funds locked, awaiting confirmation
        USER_CONFIRMED,   // User confirmed presence
        NODE_CONFIRMED,   // Node confirmed cash handover
        COMPLETED,   // Both confirmed, funds released
        DISPUTED,    // Dispute raised, frozen
        REFUNDED     // Dispute resolved, user refunded
    }

    // ─── Structs ──────────────────────────────────────────────────────────────
    struct EscrowRecord {
        bytes32     escrowId;
        address     user;
        address     nodeWallet;
        uint256     amount;
        uint256     fee;            // Fee deducted from amount for node
        EscrowStatus status;
        bool        userConfirmed;
        bool        nodeConfirmed;
        uint256     createdAt;
        uint256     expiresAt;      // Auto-refund after expiry
        string      voucherId;      // Reference to Redis voucher
        bytes32     presenceNonce;  // QR nonce for proof-of-presence
    }

    // ─── State ────────────────────────────────────────────────────────────────
    mapping(bytes32 => EscrowRecord) public escrows;
    mapping(address => bytes32[]) public userEscrows;
    mapping(address => bytes32[]) public nodeEscrows;

    uint256 public constant ESCROW_DURATION = 1 hours;
    uint256 public protocolFeePercent = 50; // 0.5% in basis points (10000 = 100%)

    address public insurancePool;
    address public nodeRegistry;

    // ─── Events ───────────────────────────────────────────────────────────────
    event EscrowCreated(
        bytes32 indexed escrowId,
        address indexed user,
        address indexed nodeWallet,
        uint256 amount,
        uint256 expiresAt
    );
    event UserConfirmed(bytes32 indexed escrowId, address indexed user);
    event NodeConfirmed(bytes32 indexed escrowId, address indexed nodeWallet);
    event FundsReleased(bytes32 indexed escrowId, address indexed nodeWallet, uint256 amount);
    event DisputeTriggered(bytes32 indexed escrowId, address indexed initiator);
    event EscrowRefunded(bytes32 indexed escrowId, address indexed user, uint256 amount);
    event PresenceVerified(bytes32 indexed escrowId, bytes32 nonce);

    // ─── Modifiers ────────────────────────────────────────────────────────────
    modifier escrowExists(bytes32 _escrowId) {
        require(escrows[_escrowId].user != address(0), "Escrow: does not exist");
        _;
    }

    modifier notExpired(bytes32 _escrowId) {
        require(
            block.timestamp <= escrows[_escrowId].expiresAt,
            "Escrow: expired"
        );
        _;
    }

    modifier onlyParticipant(bytes32 _escrowId) {
        EscrowRecord storage e = escrows[_escrowId];
        require(
            msg.sender == e.user || msg.sender == e.nodeWallet || msg.sender == owner(),
            "Escrow: not a participant"
        );
        _;
    }

    // ─── Constructor ──────────────────────────────────────────────────────────
    constructor(address _insurancePool, address _nodeRegistry) Ownable(msg.sender) {
        require(_insurancePool != address(0), "Escrow: invalid insurance pool");
        require(_nodeRegistry != address(0), "Escrow: invalid node registry");
        insurancePool = _insurancePool;
        nodeRegistry = _nodeRegistry;
    }

    // ─── External Functions ───────────────────────────────────────────────────

    /**
     * @notice Create an escrow for a cash exchange. Caller is the user.
     * @param _nodeWallet Address of the chosen liquidity node
     * @param _nodeFeePercent Node's fee in basis points
     * @param _voucherId Off-chain voucher ID reference
     */
    function createEscrow(
        address _nodeWallet,
        uint256 _nodeFeePercent,
        string calldata _voucherId
    ) external payable nonReentrant returns (bytes32) {
        require(msg.value > 0, "Escrow: must send value");
        require(_nodeWallet != address(0), "Escrow: invalid node");
        require(_nodeWallet != msg.sender, "Escrow: user cannot be node");
        require(_nodeFeePercent <= 1000, "Escrow: fee too high");

        bytes32 escrowId = keccak256(
            abi.encodePacked(msg.sender, _nodeWallet, msg.value, block.timestamp, block.prevrandao)
        );
        require(escrows[escrowId].user == address(0), "Escrow: ID collision");

        uint256 nodeFee = (msg.value * _nodeFeePercent) / 10000;
        uint256 protocolFee = (msg.value * protocolFeePercent) / 10000;
        uint256 netAmount = msg.value - nodeFee - protocolFee;

        escrows[escrowId] = EscrowRecord({
            escrowId:       escrowId,
            user:           msg.sender,
            nodeWallet:     _nodeWallet,
            amount:         netAmount,
            fee:            nodeFee + protocolFee,
            status:         EscrowStatus.PENDING,
            userConfirmed:  false,
            nodeConfirmed:  false,
            createdAt:      block.timestamp,
            expiresAt:      block.timestamp + ESCROW_DURATION,
            voucherId:      _voucherId,
            presenceNonce:  bytes32(0)
        });

        userEscrows[msg.sender].push(escrowId);
        nodeEscrows[_nodeWallet].push(escrowId);

        emit EscrowCreated(escrowId, msg.sender, _nodeWallet, msg.value, block.timestamp + ESCROW_DURATION);
        return escrowId;
    }

    /**
     * @notice Record QR-verified presence. Called by backend after nonce verification.
     * @param _escrowId Escrow ID
     * @param _nonce The signed nonce from QR challenge
     */
    function recordPresence(bytes32 _escrowId, bytes32 _nonce)
        external
        onlyOwner
        escrowExists(_escrowId)
        notExpired(_escrowId)
    {
        EscrowRecord storage e = escrows[_escrowId];
        require(e.status == EscrowStatus.PENDING, "Escrow: wrong status");
        e.presenceNonce = _nonce;
        emit PresenceVerified(_escrowId, _nonce);
    }

    /**
     * @notice User confirms physical presence and cash receipt request.
     */
    function confirmUser(bytes32 _escrowId)
        external
        escrowExists(_escrowId)
        notExpired(_escrowId)
    {
        EscrowRecord storage e = escrows[_escrowId];
        require(msg.sender == e.user, "Escrow: caller is not user");
        require(e.status == EscrowStatus.PENDING, "Escrow: wrong status");
        require(!e.userConfirmed, "Escrow: already confirmed");
        require(e.presenceNonce != bytes32(0), "Escrow: presence not verified");

        e.userConfirmed = true;
        e.status = EscrowStatus.USER_CONFIRMED;
        emit UserConfirmed(_escrowId, msg.sender);

        if (e.nodeConfirmed) {
            _releaseFunds(_escrowId);
        }
    }

    /**
     * @notice Node confirms cash has been handed to user.
     */
    function confirmNode(bytes32 _escrowId)
        external
        escrowExists(_escrowId)
        notExpired(_escrowId)
    {
        EscrowRecord storage e = escrows[_escrowId];
        require(msg.sender == e.nodeWallet, "Escrow: caller is not node");
        require(
            e.status == EscrowStatus.PENDING || e.status == EscrowStatus.USER_CONFIRMED,
            "Escrow: wrong status"
        );
        require(!e.nodeConfirmed, "Escrow: already confirmed");

        e.nodeConfirmed = true;
        e.status = EscrowStatus.NODE_CONFIRMED;
        emit NodeConfirmed(_escrowId, msg.sender);

        if (e.userConfirmed) {
            _releaseFunds(_escrowId);
        }
    }

    /**
     * @notice Trigger a dispute, freezing the escrow.
     */
    function triggerDispute(bytes32 _escrowId)
        external
        escrowExists(_escrowId)
        onlyParticipant(_escrowId)
    {
        EscrowRecord storage e = escrows[_escrowId];
        require(
            e.status == EscrowStatus.PENDING ||
            e.status == EscrowStatus.USER_CONFIRMED ||
            e.status == EscrowStatus.NODE_CONFIRMED,
            "Escrow: cannot dispute in current status"
        );

        e.status = EscrowStatus.DISPUTED;
        emit DisputeTriggered(_escrowId, msg.sender);
    }

    /**
     * @notice Owner resolves dispute and refunds user.
     */
    function resolveDisputeRefundUser(bytes32 _escrowId)
        external
        onlyOwner
        escrowExists(_escrowId)
        nonReentrant
    {
        EscrowRecord storage e = escrows[_escrowId];
        require(e.status == EscrowStatus.DISPUTED, "Escrow: not disputed");

        e.status = EscrowStatus.REFUNDED;
        uint256 totalAmount = e.amount + e.fee;

        (bool sent, ) = e.user.call{value: totalAmount}("");
        require(sent, "Escrow: refund failed");

        emit EscrowRefunded(_escrowId, e.user, totalAmount);
    }

    /**
     * @notice Claim refund on expired escrow.
     */
    function claimExpiredRefund(bytes32 _escrowId)
        external
        escrowExists(_escrowId)
        nonReentrant
    {
        EscrowRecord storage e = escrows[_escrowId];
        require(msg.sender == e.user, "Escrow: caller is not user");
        require(block.timestamp > e.expiresAt, "Escrow: not expired");
        require(e.status == EscrowStatus.PENDING, "Escrow: not pending");

        e.status = EscrowStatus.REFUNDED;
        uint256 totalAmount = e.amount + e.fee;

        (bool sent, ) = e.user.call{value: totalAmount}("");
        require(sent, "Escrow: refund failed");

        emit EscrowRefunded(_escrowId, e.user, totalAmount);
    }

    // ─── Internal Functions ───────────────────────────────────────────────────

    function _releaseFunds(bytes32 _escrowId) internal {
        EscrowRecord storage e = escrows[_escrowId];
        require(e.userConfirmed && e.nodeConfirmed, "Escrow: not fully confirmed");

        e.status = EscrowStatus.COMPLETED;

        // Release net amount to node
        (bool sent, ) = e.nodeWallet.call{value: e.amount}("");
        require(sent, "Escrow: transfer to node failed");

        // Send protocol fee to insurance pool
        if (e.fee > 0) {
            (bool feeSent, ) = insurancePool.call{value: e.fee}("");
            require(feeSent, "Escrow: fee transfer failed");
        }

        emit FundsReleased(_escrowId, e.nodeWallet, e.amount);
    }

    // ─── View Functions ───────────────────────────────────────────────────────

    function getEscrow(bytes32 _escrowId) external view returns (EscrowRecord memory) {
        return escrows[_escrowId];
    }

    function getUserEscrows(address _user) external view returns (bytes32[] memory) {
        return userEscrows[_user];
    }

    function getNodeEscrows(address _nodeWallet) external view returns (bytes32[] memory) {
        return nodeEscrows[_nodeWallet];
    }

    function setProtocolFee(uint256 _feePercent) external onlyOwner {
        require(_feePercent <= 500, "Escrow: protocol fee too high");
        protocolFeePercent = _feePercent;
    }

    function setInsurancePool(address _pool) external onlyOwner {
        require(_pool != address(0), "Escrow: invalid address");
        insurancePool = _pool;
    }
}
