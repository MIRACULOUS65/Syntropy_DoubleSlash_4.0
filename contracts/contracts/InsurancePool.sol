// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title InsurancePool
 * @notice Community insurance pool for fraud compensation in SYNTROPY.
 * @dev Funded by protocol fees and voluntary deposits.
 */
contract InsurancePool is Ownable, ReentrancyGuard {
    // ─── State ────────────────────────────────────────────────────────────────
    uint256 public totalPoolBalance;
    uint256 public totalCompensated;
    uint256 public compensationCount;

    mapping(address => uint256) public deposits;
    mapping(address => uint256) public compensations;

    // Authorized callers (Escrow, NodeRegistry contracts)
    mapping(address => bool) public authorizedContracts;

    // ─── Events ───────────────────────────────────────────────────────────────
    event PoolDeposit(address indexed depositor, uint256 amount);
    event UserCompensated(address indexed user, uint256 amount, string reason);
    event ContractAuthorized(address indexed contractAddress, bool authorized);
    event EmergencyWithdraw(address indexed owner, uint256 amount);

    // ─── Constructor ──────────────────────────────────────────────────────────
    constructor() Ownable(msg.sender) {}

    // ─── External Functions ───────────────────────────────────────────────────

    /**
     * @notice Deposit funds into the insurance pool.
     */
    function depositPool() external payable {
        require(msg.value > 0, "InsurancePool: must send value");
        deposits[msg.sender] += msg.value;
        totalPoolBalance += msg.value;
        emit PoolDeposit(msg.sender, msg.value);
    }

    /**
     * @notice Accept ETH sent directly (e.g., from Escrow fees).
     */
    receive() external payable {
        totalPoolBalance += msg.value;
        emit PoolDeposit(msg.sender, msg.value);
    }

    /**
     * @notice Compensate a fraud victim.
     * @param _user Address of the user to compensate
     * @param _amount Amount to send
     * @param _reason Human-readable reason for compensation
     */
    function compensateUser(
        address _user,
        uint256 _amount,
        string calldata _reason
    ) external nonReentrant {
        require(
            msg.sender == owner() || authorizedContracts[msg.sender],
            "InsurancePool: not authorized"
        );
        require(_user != address(0), "InsurancePool: invalid user");
        require(_amount > 0, "InsurancePool: amount must be > 0");
        require(address(this).balance >= _amount, "InsurancePool: insufficient funds");

        totalPoolBalance -= _amount;
        totalCompensated += _amount;
        compensationCount++;
        compensations[_user] += _amount;

        (bool sent, ) = _user.call{value: _amount}("");
        require(sent, "InsurancePool: transfer failed");

        emit UserCompensated(_user, _amount, _reason);
    }

    /**
     * @notice Authorize a contract to call compensateUser.
     */
    function setAuthorizedContract(address _contract, bool _authorized) external onlyOwner {
        require(_contract != address(0), "InsurancePool: invalid address");
        authorizedContracts[_contract] = _authorized;
        emit ContractAuthorized(_contract, _authorized);
    }

    /**
     * @notice Emergency withdrawal by owner if needed.
     */
    function emergencyWithdraw(uint256 _amount) external onlyOwner nonReentrant {
        require(address(this).balance >= _amount, "InsurancePool: insufficient balance");
        totalPoolBalance = address(this).balance - _amount;
        (bool sent, ) = owner().call{value: _amount}("");
        require(sent, "InsurancePool: withdraw failed");
        emit EmergencyWithdraw(owner(), _amount);
    }

    // ─── View Functions ───────────────────────────────────────────────────────

    function getPoolBalance() external view returns (uint256) {
        return address(this).balance;
    }

    function getStats() external view returns (
        uint256 balance,
        uint256 compensated,
        uint256 count
    ) {
        return (address(this).balance, totalCompensated, compensationCount);
    }
}
