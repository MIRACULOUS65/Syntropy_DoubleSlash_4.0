const express = require("express");
const { createTransaction, confirmTransaction, triggerDispute, getTransaction, getUserTransactions } = require("../controllers/transactionController");

const router = express.Router();

// POST /transaction/create — Create a new escrow transaction
router.post("/create", createTransaction);

// POST /transaction/confirm — Confirm by user or node
router.post("/confirm", confirmTransaction);

// POST /transaction/dispute — Trigger a dispute
router.post("/dispute", triggerDispute);

// GET /transaction/:id — Get transaction details
router.get("/:id", getTransaction);

// GET /transaction/user/:wallet — Get all transactions by user wallet
router.get("/user/:wallet", getUserTransactions);

module.exports = router;
