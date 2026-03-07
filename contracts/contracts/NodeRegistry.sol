// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title NodeRegistry
 * @notice Manages liquidity node registration, staking, and slashing in SYNTROPY.
 * @dev Each node operator must stake tokens and declare available liquidity.
 */
contract NodeRegistry is Ownable, ReentrancyGuard {
    // ─── Constants ────────────────────────────────────────────────────────────
    uint256 public constant MINIMUM_STAKE = 0.001 ether;

    // ─── State ────────────────────────────────────────────────────────────────
    address public insurancePool;

    struct Node {
        address wallet;
        string  name;
        int256  latitude;   // stored as value * 1e6 (6 decimal places)
        int256  longitude;
        uint256 stake;
        uint256 liquidityAmount; // declared cash in smallest unit (INR paise or wei-equivalent)
        uint256 fee;         // basis points (100 = 1%)
        int256  reputation;  // -100 to +100
        bool    isActive;
        bool    isVerified;
        uint256 registeredAt;
    }

    mapping(address => Node) public nodes;
    mapping(address => bool) public registeredNodes;
    address[] public nodeList;

    // ─── Events ───────────────────────────────────────────────────────────────
    event NodeRegistered(address indexed wallet, string name, uint256 stake);
    event NodeStaked(address indexed wallet, uint256 amount);
    event LiquidityUpdated(address indexed wallet, uint256 newAmount);
    event NodeSlashed(address indexed wallet, uint256 slashedAmount, address indexed reporter);
    event NodeVerified(address indexed wallet);
    event NodeDeactivated(address indexed wallet);

    // ─── Modifiers ────────────────────────────────────────────────────────────
    modifier onlyRegistered() {
        require(registeredNodes[msg.sender], "NodeRegistry: not registered");
        _;
    }

    modifier nodeExists(address _wallet) {
        require(registeredNodes[_wallet], "NodeRegistry: node does not exist");
        _;
    }

    // ─── Constructor ──────────────────────────────────────────────────────────
    constructor(address _insurancePool) Ownable(msg.sender) {
        require(_insurancePool != address(0), "NodeRegistry: invalid insurance pool");
        insurancePool = _insurancePool;
    }

    // ─── External Functions ───────────────────────────────────────────────────

    /**
     * @notice Register a new liquidity node. Must send minimum stake.
     * @param _name Human-readable node name
     * @param _latitude Location latitude * 1e6
     * @param _longitude Location longitude * 1e6
     * @param _fee Fee in basis points (e.g. 100 = 1%)
     */
    function registerNode(
        string calldata _name,
        int256 _latitude,
        int256 _longitude,
        uint256 _fee
    ) external payable nonReentrant {
        require(!registeredNodes[msg.sender], "NodeRegistry: already registered");
        require(msg.value >= MINIMUM_STAKE, "NodeRegistry: insufficient stake");
        require(bytes(_name).length > 0, "NodeRegistry: name required");
        require(_fee <= 1000, "NodeRegistry: fee too high (max 10%)");

        nodes[msg.sender] = Node({
            wallet:          msg.sender,
            name:            _name,
            latitude:        _latitude,
            longitude:       _longitude,
            stake:           msg.value,
            liquidityAmount: 0,
            fee:             _fee,
            reputation:      50,
            isActive:        true,
            isVerified:      false,
            registeredAt:    block.timestamp
        });

        registeredNodes[msg.sender] = true;
        nodeList.push(msg.sender);

        emit NodeRegistered(msg.sender, _name, msg.value);
    }

    /**
     * @notice Add more stake tokens to an existing node.
     */
    function stakeTokens() external payable onlyRegistered nonReentrant {
        require(msg.value > 0, "NodeRegistry: must send value");
        nodes[msg.sender].stake += msg.value;
        emit NodeStaked(msg.sender, msg.value);
    }

    /**
     * @notice Update declared liquidity availability.
     * @param _amount New liquidity amount in smallest denomination
     */
    function updateLiquidity(uint256 _amount) external onlyRegistered {
        nodes[msg.sender].liquidityAmount = _amount;
        emit LiquidityUpdated(msg.sender, _amount);
    }

    /**
     * @notice Update node location.
     */
    function updateLocation(int256 _latitude, int256 _longitude) external onlyRegistered {
        nodes[msg.sender].latitude = _latitude;
        nodes[msg.sender].longitude = _longitude;
    }

    /**
     * @notice Slash a fraudulent node's stake. Owner/dispute resolver only.
     * @param _nodeWallet Address of the node to slash
     * @param _amount Amount to slash from stake
     */
    function slashNode(address _nodeWallet, uint256 _amount)
        external
        onlyOwner
        nodeExists(_nodeWallet)
        nonReentrant
    {
        Node storage node = nodes[_nodeWallet];
        require(node.stake >= _amount, "NodeRegistry: slash exceeds stake");

        node.stake -= _amount;
        node.reputation -= 20;
        if (node.stake < MINIMUM_STAKE) {
            node.isActive = false;
            emit NodeDeactivated(_nodeWallet);
        }

        // Transfer slashed amount to insurance pool
        (bool sent, ) = insurancePool.call{value: _amount}("");
        require(sent, "NodeRegistry: slash transfer failed");

        emit NodeSlashed(_nodeWallet, _amount, msg.sender);
    }

    /**
     * @notice Mark a node as KYC verified (off-chain credential issued).
     */
    function verifyNode(address _nodeWallet) external onlyOwner nodeExists(_nodeWallet) {
        nodes[_nodeWallet].isVerified = true;
        emit NodeVerified(_nodeWallet);
    }

    /**
     * @notice Update node reputation score. Called by Escrow contract.
     * @param _nodeWallet Node address
     * @param _delta Reputation change (+/-)
     */
    function updateReputation(address _nodeWallet, int256 _delta) external nodeExists(_nodeWallet) {
        // Only owner or escrow contract can update reputation
        // In production: use access control to allow Escrow contract
        Node storage node = nodes[_nodeWallet];
        int256 newRep = node.reputation + _delta;
        // Clamp between -100 and 100
        if (newRep > 100) newRep = 100;
        if (newRep < -100) newRep = -100;
        node.reputation = newRep;
    }

    // ─── View Functions ───────────────────────────────────────────────────────

    function getNode(address _wallet) external view returns (Node memory) {
        return nodes[_wallet];
    }

    function getAllNodes() external view returns (address[] memory) {
        return nodeList;
    }

    function getNodeCount() external view returns (uint256) {
        return nodeList.length;
    }

    function isNodeActive(address _wallet) external view returns (bool) {
        return registeredNodes[_wallet] && nodes[_wallet].isActive;
    }

    /**
     * @notice Update insurance pool address.
     */
    function setInsurancePool(address _newPool) external onlyOwner {
        require(_newPool != address(0), "NodeRegistry: invalid address");
        insurancePool = _newPool;
    }
}
