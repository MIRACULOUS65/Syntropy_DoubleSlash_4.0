import { ethers } from "ethers";

// ─── Deployed Contract Address (Polygon Amoy Testnet) ────────────────────────
const ESCROW_ADDRESS =
    process.env.NEXT_PUBLIC_ESCROW_ADDRESS ||
    "0xE9F565A92aeA4043EeB3fe9Cd1531C59E9c0b1e3";

const POLYGON_AMOY_CHAIN_ID = parseInt(process.env.NEXT_PUBLIC_CHAIN_ID || "80002");

// ─── Minimal Escrow ABI (only the functions we need) ─────────────────────────
const ESCROW_ABI = [
    // createEscrow — payable, locks funds
    "function createEscrow(address _nodeWallet, uint256 _nodeFeePercent, string calldata _voucherId) external payable returns (bytes32)",
    // confirmUser — user confirms cash received
    "function confirmUser(bytes32 _escrowId) external",
    // getEscrow — read escrow state
    "function getEscrow(bytes32 _escrowId) external view returns (tuple(bytes32 escrowId, address user, address nodeWallet, uint256 amount, uint256 fee, uint8 status, bool userConfirmed, bool nodeConfirmed, uint256 createdAt, uint256 expiresAt, string voucherId, bytes32 presenceNonce))",
    // Events
    "event EscrowCreated(bytes32 indexed escrowId, address indexed user, address indexed nodeWallet, uint256 amount, uint256 expiresAt)",
    "event UserConfirmed(bytes32 indexed escrowId, address indexed user)",
];

// ─── Demo conversion rate: 1 INR ≈ 0.000045 MATIC (hackathon demo) ──────────
const INR_TO_MATIC = 0.000045;

/**
 * Convert INR amount to MATIC wei value for the contract.
 * Uses a fixed demo rate — a real production system would use an oracle.
 */
export function inrToMatic(inrAmount) {
    const matic = parseFloat(inrAmount) * INR_TO_MATIC;
    // Ensure minimum value for testnet (at least 0.0001 MATIC)
    const safeAmount = Math.max(matic, 0.0001);
    return ethers.parseEther(safeAmount.toFixed(18));
}

/**
 * Ensure MetaMask is on the Polygon Amoy network.
 * Prompts user to switch/add the chain if not.
 */
export async function ensureAmoyNetwork(provider) {
    const network = await provider.getNetwork();
    if (Number(network.chainId) !== POLYGON_AMOY_CHAIN_ID) {
        try {
            await window.ethereum.request({
                method: "wallet_switchEthereumChain",
                params: [{ chainId: `0x${POLYGON_AMOY_CHAIN_ID.toString(16)}` }],
            });
        } catch (switchError) {
            // Chain not added yet — add it
            if (switchError.code === 4902) {
                await window.ethereum.request({
                    method: "wallet_addEthereumChain",
                    params: [{
                        chainId: `0x${POLYGON_AMOY_CHAIN_ID.toString(16)}`,
                        chainName: "Polygon Amoy Testnet",
                        nativeCurrency: { name: "MATIC", symbol: "MATIC", decimals: 18 },
                        rpcUrls: [process.env.NEXT_PUBLIC_POLYGON_AMOY_RPC || "https://rpc-amoy.polygon.technology"],
                        blockExplorerUrls: ["https://amoy.polygonscan.com"],
                    }],
                });
            } else {
                throw new Error("Please switch to Polygon Amoy testnet in MetaMask.");
            }
        }
    }
}

/**
 * Get gas price overrides for Polygon Amoy.
 * Amoy requires minimum 25 gwei gas tip — ethers.js defaults are too low.
 * Some RPC providers don't support eth_maxPriorityFeePerGas, so we handle that.
 */
export async function getGasOverrides(provider) {
    const minTip = ethers.parseUnits("30", "gwei");

    let feeData = null;
    try {
        feeData = await provider.getFeeData();
    } catch {
        // RPC doesn't support EIP-1559 fee methods — use hardcoded values
    }

    const safeTip = feeData?.maxPriorityFeePerGas && feeData.maxPriorityFeePerGas > minTip
        ? feeData.maxPriorityFeePerGas
        : minTip;
    const safeMaxFee = feeData?.maxFeePerGas && feeData.maxFeePerGas > safeTip * 2n
        ? feeData.maxFeePerGas
        : safeTip * 2n;
    return {
        maxPriorityFeePerGas: safeTip,
        maxFeePerGas: safeMaxFee,
    };
}

/**
 * Get an ethers Contract instance for the Escrow contract.
 * @param {ethers.Signer} signer — connected signer from MetaMask
 */
export function getEscrowContract(signer) {
    return new ethers.Contract(ESCROW_ADDRESS, ESCROW_ABI, signer);
}

export { ESCROW_ADDRESS, ESCROW_ABI, POLYGON_AMOY_CHAIN_ID };
