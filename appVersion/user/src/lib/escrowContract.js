// ─── Escrow Contract Interaction (React Native port) ─────────────────────────
// Mirrors frontend/lib/escrowContract.js

import { ethers } from 'ethers';
import { ESCROW_ADDRESS, POLYGON_AMOY_CHAIN_ID, POLYGON_AMOY_RPC, INR_TO_MATIC } from './constants';

// ─── Minimal Escrow ABI ──────────────────────────────────────────────────────
const ESCROW_ABI = [
  'function createEscrow(address _nodeWallet, uint256 _nodeFeePercent, string calldata _voucherId) external payable returns (bytes32)',
  'function confirmUser(bytes32 _escrowId) external',
  'function getEscrow(bytes32 _escrowId) external view returns (tuple(bytes32 escrowId, address user, address nodeWallet, uint256 amount, uint256 fee, uint8 status, bool userConfirmed, bool nodeConfirmed, uint256 createdAt, uint256 expiresAt, string voucherId, bytes32 presenceNonce))',
  'event EscrowCreated(bytes32 indexed escrowId, address indexed user, address indexed nodeWallet, uint256 amount, uint256 expiresAt)',
  'event UserConfirmed(bytes32 indexed escrowId, address indexed user)',
];

/**
 * Convert INR amount to MATIC wei value for the contract.
 */
export function inrToMatic(inrAmount) {
  const matic = parseFloat(inrAmount) * INR_TO_MATIC;
  const safeAmount = Math.max(matic, 0.0001);
  return ethers.parseEther(safeAmount.toFixed(18));
}

/**
 * Ensure the connected wallet is on Polygon Amoy network.
 * Uses MetaMask SDK's ethereum provider.
 */
export async function ensureAmoyNetwork(ethereum) {
  const chainIdHex = await ethereum.request({ method: 'eth_chainId' });
  const currentChainId = parseInt(chainIdHex, 16);

  if (currentChainId !== POLYGON_AMOY_CHAIN_ID) {
    try {
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${POLYGON_AMOY_CHAIN_ID.toString(16)}` }],
      });
    } catch (switchError) {
      if (switchError.code === 4902) {
        await ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: `0x${POLYGON_AMOY_CHAIN_ID.toString(16)}`,
            chainName: 'Polygon Amoy Testnet',
            nativeCurrency: { name: 'MATIC', symbol: 'MATIC', decimals: 18 },
            rpcUrls: [POLYGON_AMOY_RPC],
            blockExplorerUrls: ['https://amoy.polygonscan.com'],
          }],
        });
      } else {
        throw new Error('Please switch to Polygon Amoy testnet in MetaMask.');
      }
    }
  }
}

/**
 * Get gas price overrides for Polygon Amoy.
 */
export async function getGasOverrides(provider) {
  const minTip = ethers.parseUnits('30', 'gwei');

  let feeData = null;
  try {
    feeData = await provider.getFeeData();
  } catch {
    // RPC doesn't support EIP-1559 — use hardcoded values
  }

  const safeTip =
    feeData?.maxPriorityFeePerGas && feeData.maxPriorityFeePerGas > minTip
      ? feeData.maxPriorityFeePerGas
      : minTip;
  const safeMaxFee =
    feeData?.maxFeePerGas && feeData.maxFeePerGas > safeTip * 2n
      ? feeData.maxFeePerGas
      : safeTip * 2n;

  return {
    maxPriorityFeePerGas: safeTip,
    maxFeePerGas: safeMaxFee,
  };
}

/**
 * Get ethers Contract instance for the Escrow contract.
 */
export function getEscrowContract(signer) {
  return new ethers.Contract(ESCROW_ADDRESS, ESCROW_ABI, signer);
}

export { ESCROW_ADDRESS, ESCROW_ABI, POLYGON_AMOY_CHAIN_ID };
