// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title Reputation
 * @notice On-chain reputation tracking for liquidity nodes in SYNTROPY.
 * @dev Reputation affects routing priority; nodes with higher scores get more traffic.
 */
contract Reputation is Ownable {
    // ─── Constants ────────────────────────────────────────────────────────────
    int256 public constant MAX_REPUTATION = 100;
    int256 public constant MIN_REPUTATION = -100;
    int256 public constant INITIAL_REPUTATION = 50;

    // ─── State ────────────────────────────────────────────────────────────────
    struct ReputationRecord {
        int256  score;
        uint256 totalTransactions;
        uint256 successfulTransactions;
        uint256 disputedTransactions;
        uint256 lastUpdated;
    }

    mapping(address => ReputationRecord) public reputations;
    mapping(address => bool) public initialized;

    // Authorized callers (Escrow, NodeRegistry)
    mapping(address => bool) public authorizedUpdaters;

    // ─── Events ───────────────────────────────────────────────────────────────
    event ReputationUpdated(address indexed node, int256 delta, int256 newScore, string reason);
    event NodeInitialized(address indexed node, int256 initialScore);
    event UpdaterAuthorized(address indexed updater, bool authorized);

    // ─── Modifiers ────────────────────────────────────────────────────────────
    modifier onlyAuthorized() {
        require(
            msg.sender == owner() || authorizedUpdaters[msg.sender],
            "Reputation: not authorized"
        );
        _;
    }

    // ─── Constructor ──────────────────────────────────────────────────────────
    constructor() Ownable(msg.sender) {}

    // ─── External Functions ───────────────────────────────────────────────────

    /**
     * @notice Initialize reputation for a newly registered node.
     * @param _node Node wallet address
     */
    function initializeNode(address _node) external onlyAuthorized {
        require(!initialized[_node], "Reputation: already initialized");
        reputations[_node] = ReputationRecord({
            score:                  INITIAL_REPUTATION,
            totalTransactions:      0,
            successfulTransactions: 0,
            disputedTransactions:   0,
            lastUpdated:            block.timestamp
        });
        initialized[_node] = true;
        emit NodeInitialized(_node, INITIAL_REPUTATION);
    }

    /**
     * @notice Update node reputation after a transaction.
     * @param _node Node wallet address
     * @param _delta Change amount (positive = good, negative = bad)
     * @param _reason Human-readable reason
     * @param _wasSuccessful Whether the transaction was successful
     * @param _wasDisputed Whether a dispute was raised
     */
    function updateReputation(
        address _node,
        int256 _delta,
        string calldata _reason,
        bool _wasSuccessful,
        bool _wasDisputed
    ) external onlyAuthorized {
        require(_node != address(0), "Reputation: invalid node");

        if (!initialized[_node]) {
            reputations[_node] = ReputationRecord({
                score:                  INITIAL_REPUTATION,
                totalTransactions:      0,
                successfulTransactions: 0,
                disputedTransactions:   0,
                lastUpdated:            block.timestamp
            });
            initialized[_node] = true;
        }

        ReputationRecord storage rep = reputations[_node];

        // Apply delta with clamping
        int256 newScore = rep.score + _delta;
        if (newScore > MAX_REPUTATION) newScore = MAX_REPUTATION;
        if (newScore < MIN_REPUTATION) newScore = MIN_REPUTATION;

        rep.score = newScore;
        rep.totalTransactions++;
        rep.lastUpdated = block.timestamp;

        if (_wasSuccessful) rep.successfulTransactions++;
        if (_wasDisputed) rep.disputedTransactions++;

        emit ReputationUpdated(_node, _delta, newScore, _reason);
    }

    /**
     * @notice Set authorized updater (Escrow or NodeRegistry contract).
     */
    function setAuthorizedUpdater(address _updater, bool _authorized) external onlyOwner {
        require(_updater != address(0), "Reputation: invalid address");
        authorizedUpdaters[_updater] = _authorized;
        emit UpdaterAuthorized(_updater, _authorized);
    }

    // ─── View Functions ───────────────────────────────────────────────────────

    function getReputation(address _node) external view returns (int256) {
        if (!initialized[_node]) return INITIAL_REPUTATION;
        return reputations[_node].score;
    }

    function getReputationRecord(address _node) external view returns (ReputationRecord memory) {
        return reputations[_node];
    }

    function getSuccessRate(address _node) external view returns (uint256) {
        ReputationRecord storage rep = reputations[_node];
        if (rep.totalTransactions == 0) return 100;
        return (rep.successfulTransactions * 100) / rep.totalTransactions;
    }
}
