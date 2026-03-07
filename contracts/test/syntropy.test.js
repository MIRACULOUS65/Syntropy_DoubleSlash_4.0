import { expect } from "chai";
import hre from "hardhat";
const { ethers } = hre;


describe("SYNTROPY Smart Contracts", function () {
  let insurancePool, nodeRegistry, reputation, escrow;
  let owner, node1, node2, user1;

  const MINIMUM_STAKE = ethers.parseEther("0.001");
  const NODE_FEE_BP = 100; // 1%

  beforeEach(async function () {
    [owner, node1, node2, user1] = await ethers.getSigners();

    // Deploy InsurancePool
    const InsurancePool = await ethers.getContractFactory("InsurancePool");
    insurancePool = await InsurancePool.deploy();

    // Deploy NodeRegistry
    const NodeRegistry = await ethers.getContractFactory("NodeRegistry");
    nodeRegistry = await NodeRegistry.deploy(await insurancePool.getAddress());

    // Deploy Reputation
    const Reputation = await ethers.getContractFactory("Reputation");
    reputation = await Reputation.deploy();

    // Deploy Escrow
    const Escrow = await ethers.getContractFactory("Escrow");
    escrow = await Escrow.deploy(
      await insurancePool.getAddress(),
      await nodeRegistry.getAddress()
    );

    // Setup permissions
    await insurancePool.setAuthorizedContract(await escrow.getAddress(), true);
    await reputation.setAuthorizedUpdater(await escrow.getAddress(), true);

    // Seed insurance pool
    await insurancePool.depositPool({ value: ethers.parseEther("0.1") });
  });

  // ─── InsurancePool Tests ─────────────────────────────────────────────────

  describe("InsurancePool", function () {
    it("should accept deposits", async function () {
      const depositAmount = ethers.parseEther("0.05");
      await insurancePool.connect(user1).depositPool({ value: depositAmount });
      expect(await insurancePool.getPoolBalance()).to.be.gte(depositAmount);
    });

    it("should compensate users when authorized", async function () {
      const compensation = ethers.parseEther("0.01");
      const userBalanceBefore = await ethers.provider.getBalance(user1.address);

      await insurancePool.connect(owner).compensateUser(
        user1.address,
        compensation,
        "Fraud compensation test"
      );

      const userBalanceAfter = await ethers.provider.getBalance(user1.address);
      expect(userBalanceAfter - userBalanceBefore).to.equal(compensation);
    });

    it("should reject unauthorized compensation", async function () {
      await expect(
        insurancePool.connect(user1).compensateUser(
          user1.address,
          ethers.parseEther("0.01"),
          "Unauthorized"
        )
      ).to.be.revertedWith("InsurancePool: not authorized");
    });
  });

  // ─── NodeRegistry Tests ───────────────────────────────────────────────────

  describe("NodeRegistry", function () {
    it("should register a node with sufficient stake", async function () {
      await expect(
        nodeRegistry.connect(node1).registerNode(
          "Test Shop",
          225726000,  // 22.5726 * 1e6
          883639000,  // 88.3639 * 1e6
          NODE_FEE_BP,
          { value: MINIMUM_STAKE }
        )
      ).to.emit(nodeRegistry, "NodeRegistered");

      const nodeData = await nodeRegistry.getNode(node1.address);
      expect(nodeData.name).to.equal("Test Shop");
      expect(nodeData.isActive).to.be.true;
      expect(nodeData.stake).to.equal(MINIMUM_STAKE);
    });

    it("should reject registration with insufficient stake", async function () {
      await expect(
        nodeRegistry.connect(node1).registerNode(
          "Test Shop", 225726000, 883639000, NODE_FEE_BP,
          { value: ethers.parseEther("0.0001") }
        )
      ).to.be.revertedWith("NodeRegistry: insufficient stake");
    });

    it("should reject duplicate registration", async function () {
      await nodeRegistry.connect(node1).registerNode(
        "Test Shop", 225726000, 883639000, NODE_FEE_BP,
        { value: MINIMUM_STAKE }
      );
      await expect(
        nodeRegistry.connect(node1).registerNode(
          "Test Shop 2", 225726000, 883639000, NODE_FEE_BP,
          { value: MINIMUM_STAKE }
        )
      ).to.be.revertedWith("NodeRegistry: already registered");
    });

    it("should update liquidity", async function () {
      await nodeRegistry.connect(node1).registerNode(
        "Test Shop", 225726000, 883639000, NODE_FEE_BP,
        { value: MINIMUM_STAKE }
      );
      await nodeRegistry.connect(node1).updateLiquidity(50000);

      const nodeData = await nodeRegistry.getNode(node1.address);
      expect(nodeData.liquidityAmount).to.equal(50000);
    });

    it("should allow additional staking", async function () {
      await nodeRegistry.connect(node1).registerNode(
        "Test Shop", 225726000, 883639000, NODE_FEE_BP,
        { value: MINIMUM_STAKE }
      );
      await nodeRegistry.connect(node1).stakeTokens({ value: ethers.parseEther("0.01") });

      const nodeData = await nodeRegistry.getNode(node1.address);
      expect(nodeData.stake).to.equal(MINIMUM_STAKE + ethers.parseEther("0.01"));
    });

    it("should slash a node and transfer to insurance pool", async function () {
      await nodeRegistry.connect(node1).registerNode(
        "Test Shop", 225726000, 883639000, NODE_FEE_BP,
        { value: ethers.parseEther("0.01") }
      );

      const slashAmount = ethers.parseEther("0.005");
      const poolBalanceBefore = await insurancePool.getPoolBalance();

      await nodeRegistry.connect(owner).slashNode(node1.address, slashAmount);

      const poolBalanceAfter = await insurancePool.getPoolBalance();
      expect(poolBalanceAfter - poolBalanceBefore).to.equal(slashAmount);
    });
  });

  // ─── Reputation Tests ─────────────────────────────────────────────────────

  describe("Reputation", function () {
    it("should initialize with default reputation", async function () {
      const rep = await reputation.getReputation(node1.address);
      expect(rep).to.equal(50); // INITIAL_REPUTATION
    });

    it("should update reputation positively", async function () {
      await reputation.connect(owner).initializeNode(node1.address);
      await reputation.connect(owner).updateReputation(
        node1.address, 5, "Successful trade", true, false
      );
      expect(await reputation.getReputation(node1.address)).to.equal(55);
    });

    it("should clamp reputation at max", async function () {
      await reputation.connect(owner).initializeNode(node1.address);
      // Try to push above 100
      await reputation.connect(owner).updateReputation(
        node1.address, 100, "Many successes", true, false
      );
      expect(await reputation.getReputation(node1.address)).to.equal(100);
    });

    it("should clamp reputation at min", async function () {
      await reputation.connect(owner).initializeNode(node1.address);
      await reputation.connect(owner).updateReputation(
        node1.address, -200, "Many disputes", false, true
      );
      expect(await reputation.getReputation(node1.address)).to.equal(-100);
    });
  });

  // ─── Escrow Tests ─────────────────────────────────────────────────────────

  describe("Escrow", function () {
    const escrowAmount = ethers.parseEther("0.1");

    it("should create escrow and lock funds", async function () {
      const tx = await escrow.connect(user1).createEscrow(
        node1.address,
        NODE_FEE_BP,
        "voucher-001",
        { value: escrowAmount }
      );
      const receipt = await tx.wait();

      // Check event emitted
      const event = receipt.logs.find(
        (l) => l.fragment && l.fragment.name === "EscrowCreated"
      );
      expect(event).to.not.be.undefined;

      // Check ETH is locked
      const escrowBalance = await ethers.provider.getBalance(await escrow.getAddress());
      expect(escrowBalance).to.be.gt(0);

      // Get escrow ID from event
      const escrowId = event.args[0];
      const record = await escrow.getEscrow(escrowId);
      expect(record.user).to.equal(user1.address);
      expect(record.nodeWallet).to.equal(node1.address);
    });

    it("should release funds after both confirmations", async function () {
      const tx = await escrow.connect(user1).createEscrow(
        node1.address,
        NODE_FEE_BP,
        "voucher-002",
        { value: escrowAmount }
      );
      const receipt = await tx.wait();
      const event = receipt.logs.find(
        (l) => l.fragment && l.fragment.name === "EscrowCreated"
      );
      const escrowId = event.args[0];

      // Record presence (done by backend after QR verify)
      const fakeNonce = ethers.keccak256(ethers.toUtf8Bytes("test-nonce"));
      await escrow.connect(owner).recordPresence(escrowId, fakeNonce);

      // User confirms
      await escrow.connect(user1).confirmUser(escrowId);

      // Node confirms → triggers release
      const nodeBalBefore = await ethers.provider.getBalance(node1.address);
      await escrow.connect(node1).confirmNode(escrowId);
      const nodeBalAfter = await ethers.provider.getBalance(node1.address);

      // Node should receive net amount (minus gas)
      expect(nodeBalAfter).to.be.gt(nodeBalBefore);

      const record = await escrow.getEscrow(escrowId);
      expect(record.status).to.equal(3); // COMPLETED
    });

    it("should allow dispute to freeze escrow", async function () {
      const tx = await escrow.connect(user1).createEscrow(
        node1.address,
        NODE_FEE_BP,
        "voucher-003",
        { value: escrowAmount }
      );
      const receipt = await tx.wait();
      const escrowId = receipt.logs.find(
        (l) => l.fragment && l.fragment.name === "EscrowCreated"
      ).args[0];

      await escrow.connect(user1).triggerDispute(escrowId);

      const record = await escrow.getEscrow(escrowId);
      expect(record.status).to.equal(4); // DISPUTED
    });

    it("should refund on expired escrow", async function () {
      const tx = await escrow.connect(user1).createEscrow(
        node1.address,
        NODE_FEE_BP,
        "voucher-004",
        { value: escrowAmount }
      );
      const receipt = await tx.wait();
      const escrowId = receipt.logs.find(
        (l) => l.fragment && l.fragment.name === "EscrowCreated"
      ).args[0];

      // Fast-forward time past 1 hour
      await ethers.provider.send("evm_increaseTime", [3700]);
      await ethers.provider.send("evm_mine");

      const userBalBefore = await ethers.provider.getBalance(user1.address);
      const claimTx = await escrow.connect(user1).claimExpiredRefund(escrowId);
      const claimReceipt = await claimTx.wait();
      const gasUsed = claimReceipt.gasUsed * claimTx.gasPrice;
      const userBalAfter = await ethers.provider.getBalance(user1.address);

      // User gets back approximately what they sent
      expect(userBalAfter + gasUsed).to.be.gte(userBalBefore);
    });
  });
});
