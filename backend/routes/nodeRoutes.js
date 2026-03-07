const express = require("express");
const { registerNode, updateLiquidity, getNearbyNodes, getNode, getNodeByWallet, getAllNodes, verifyNode } = require("../controllers/nodeController");

const router = express.Router();

// POST /node/register — Register a new liquidity node
router.post("/register", registerNode);

// POST /node/update-liquidity — Update node liquidity
router.post("/update-liquidity", updateLiquidity);

// GET /node/:id — Get specific node
router.get("/:id", getNode);

// GET /node/wallet/:wallet — Get specific node by wallet address
router.get("/wallet/:wallet", getNodeByWallet);

// PUT /node/:id/verify — Verify a node (admin)
router.put("/:id/verify", verifyNode);

module.exports = router;
