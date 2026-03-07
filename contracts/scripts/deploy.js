import hre from "hardhat";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


async function main() {
  console.log("🚀 Deploying SYNTROPY Contracts to", hre.network.name);
  console.log("━".repeat(50));

  const [deployer] = await hre.ethers.getSigners();
  console.log(`📬 Deployer: ${deployer.address}`);

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`💰 Balance: ${hre.ethers.formatEther(balance)} MATIC\n`);

  // 1. Deploy InsurancePool first (needed by NodeRegistry and Escrow)
  console.log("1️⃣  Deploying InsurancePool...");
  const InsurancePool = await hre.ethers.getContractFactory("InsurancePool");
  const insurancePool = await InsurancePool.deploy();
  await insurancePool.waitForDeployment();
  const insurancePoolAddress = await insurancePool.getAddress();
  console.log(`   ✅ InsurancePool: ${insurancePoolAddress}`);

  // 2. Deploy NodeRegistry
  console.log("2️⃣  Deploying NodeRegistry...");
  const NodeRegistry = await hre.ethers.getContractFactory("NodeRegistry");
  const nodeRegistry = await NodeRegistry.deploy(insurancePoolAddress);
  await nodeRegistry.waitForDeployment();
  const nodeRegistryAddress = await nodeRegistry.getAddress();
  console.log(`   ✅ NodeRegistry: ${nodeRegistryAddress}`);

  // 3. Deploy Reputation
  console.log("3️⃣  Deploying Reputation...");
  const Reputation = await hre.ethers.getContractFactory("Reputation");
  const reputation = await Reputation.deploy();
  await reputation.waitForDeployment();
  const reputationAddress = await reputation.getAddress();
  console.log(`   ✅ Reputation: ${reputationAddress}`);

  // 4. Deploy Escrow
  console.log("4️⃣  Deploying Escrow...");
  const Escrow = await hre.ethers.getContractFactory("Escrow");
  const escrow = await Escrow.deploy(insurancePoolAddress, nodeRegistryAddress);
  await escrow.waitForDeployment();
  const escrowAddress = await escrow.getAddress();
  console.log(`   ✅ Escrow: ${escrowAddress}`);

  // 5. Configure permissions
  console.log("\n⚙️  Configuring contract permissions...");

  // Authorize Escrow to call compensateUser on InsurancePool
  await insurancePool.setAuthorizedContract(escrowAddress, true);
  console.log("   ✅ Escrow authorized on InsurancePool");

  // Authorize Escrow to update reputations
  await reputation.setAuthorizedUpdater(escrowAddress, true);
  console.log("   ✅ Escrow authorized on Reputation");

  // Seed InsurancePool with 0.01 MATIC
  const seedAmount = hre.ethers.parseEther("0.01");
  await insurancePool.depositPool({ value: seedAmount });
  console.log(`   ✅ InsurancePool seeded with 0.01 MATIC`);

  // 6. Save deployment addresses
  const deployments = {
    network: hre.network.name,
    chainId: (await hre.ethers.provider.getNetwork()).chainId.toString(),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      InsurancePool: insurancePoolAddress,
      NodeRegistry: nodeRegistryAddress,
      Reputation: reputationAddress,
      Escrow: escrowAddress,
    },
  };

  const deploymentsDir = path.join(__dirname, "../deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const filename = `${hre.network.name}_${Date.now()}.json`;
  fs.writeFileSync(
    path.join(deploymentsDir, filename),
    JSON.stringify(deployments, null, 2)
  );

  // Also write latest.json for easy access
  fs.writeFileSync(
    path.join(deploymentsDir, "latest.json"),
    JSON.stringify(deployments, null, 2)
  );

  console.log("\n━".repeat(50));
  console.log("✅ All contracts deployed successfully!");
  console.log(`📄 Addresses saved to deployments/${filename}`);
  console.log("\nContract Addresses:");
  console.log(JSON.stringify(deployments.contracts, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  });
