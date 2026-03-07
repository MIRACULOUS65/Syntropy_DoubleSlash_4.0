/**
 * deploy_escrow.js — Deploy ONLY the Escrow contract, wiring it to already-deployed siblings.
 * Run with: npx hardhat run scripts/deploy_escrow.js --network amoy
 */
import hre from "hardhat";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── Already-deployed contract addresses ────────────────────────────────────
const INSURANCE_POOL_ADDRESS = "0x7395FfE6449c7bF9b75dd63E433178b998F47C88";
const NODE_REGISTRY_ADDRESS  = "0xAc95C28b8D50fD5dB46C221aE4DdD202fEe90BEd";
const REPUTATION_ADDRESS     = "0x07bb88295C4475884022652F1d82EA22DD306332";

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);

  console.log("⚙️  SYNTROPY — Deploying Escrow only");
  console.log("━".repeat(50));
  console.log(`📬 Deployer: ${deployer.address}`);
  console.log(`💰 Balance:  ${hre.ethers.formatEther(balance)} MATIC\n`);

  // Deploy Escrow
  console.log("4️⃣  Deploying Escrow...");
  const Escrow = await hre.ethers.getContractFactory("Escrow");
  const escrow = await Escrow.deploy(INSURANCE_POOL_ADDRESS, NODE_REGISTRY_ADDRESS, {
    gasLimit: 3_000_000,  // explicit limit to avoid estimation issues
  });
  await escrow.waitForDeployment();
  const escrowAddress = await escrow.getAddress();
  console.log(`   ✅ Escrow: ${escrowAddress}`);

  // Configure permissions using already-deployed contracts
  console.log("\n⚙️  Configuring permissions...");

  const insurancePool = await hre.ethers.getContractAt("InsurancePool", INSURANCE_POOL_ADDRESS);
  await insurancePool.setAuthorizedContract(escrowAddress, true);
  console.log("   ✅ Escrow authorized on InsurancePool");

  const reputation = await hre.ethers.getContractAt("Reputation", REPUTATION_ADDRESS);
  await reputation.setAuthorizedUpdater(escrowAddress, true);
  console.log("   ✅ Escrow authorized on Reputation");

  // Save full deployment
  const deployments = {
    network: hre.network.name,
    chainId: (await hre.ethers.provider.getNetwork()).chainId.toString(),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      InsurancePool: INSURANCE_POOL_ADDRESS,
      NodeRegistry:  NODE_REGISTRY_ADDRESS,
      Reputation:    REPUTATION_ADDRESS,
      Escrow:        escrowAddress,
    },
  };

  const deploymentsDir = path.join(__dirname, "../deployments");
  if (!fs.existsSync(deploymentsDir)) fs.mkdirSync(deploymentsDir, { recursive: true });

  fs.writeFileSync(path.join(deploymentsDir, "latest.json"), JSON.stringify(deployments, null, 2));
  fs.writeFileSync(path.join(deploymentsDir, `amoy_full_${Date.now()}.json`), JSON.stringify(deployments, null, 2));

  console.log("\n━".repeat(50));
  console.log("✅ ALL CONTRACTS DEPLOYED & CONFIGURED");
  console.log("\n📋 Full Contract Addresses:");
  console.log(JSON.stringify(deployments.contracts, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Failed:", err.message);
    process.exit(1);
  });
