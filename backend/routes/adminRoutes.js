const express = require("express");
const router = express.Router();
const { authMiddleware, requireRole } = require("../middlewares/auth");
const { getUsers, getNodes, getTransactions, getStats } = require("../controllers/adminController");

// All admin routes require JWT + admin role
router.use(authMiddleware);
router.use(requireRole("admin"));

router.get("/users", getUsers);
router.get("/nodes", getNodes);
router.get("/transactions", getTransactions);
router.get("/stats", getStats);

module.exports = router;
