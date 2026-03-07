const { query } = require("../config/database");

// ─── Get All Users ────────────────────────────────────────────────────────────
const getUsers = async (req, res) => {
    try {
        const result = await query(
            `SELECT u.*, ws.role, ws.last_seen
             FROM users u
             LEFT JOIN wallet_sessions ws ON u.wallet_address = ws.wallet_address
             ORDER BY u.created_at DESC`
        );
        return res.json({ success: true, data: result.rows });
    } catch (err) {
        console.error("Admin getUsers error:", err.message);
        return res.status(500).json({ success: false, error: "Failed to fetch users" });
    }
};

// ─── Get All Nodes ────────────────────────────────────────────────────────────
const getNodes = async (req, res) => {
    try {
        const result = await query(
            `SELECT * FROM nodes ORDER BY created_at DESC`
        );
        return res.json({ success: true, data: result.rows });
    } catch (err) {
        console.error("Admin getNodes error:", err.message);
        return res.status(500).json({ success: false, error: "Failed to fetch nodes" });
    }
};

// ─── Get All Transactions ─────────────────────────────────────────────────────
const getTransactions = async (req, res) => {
    try {
        const { status } = req.query;
        let sql = `SELECT t.*, n.name as node_name
                    FROM transactions t
                    LEFT JOIN nodes n ON t.node_id::text = n.id::text
                    ORDER BY t.created_at DESC`;
        const params = [];

        if (status) {
            sql = `SELECT t.*, n.name as node_name
                   FROM transactions t
                   LEFT JOIN nodes n ON t.node_id::text = n.id::text
                   WHERE t.status = $1
                   ORDER BY t.created_at DESC`;
            params.push(status);
        }

        const result = await query(sql, params);
        return res.json({ success: true, data: result.rows });
    } catch (err) {
        console.error("Admin getTransactions error:", err.message);
        return res.status(500).json({ success: false, error: "Failed to fetch transactions" });
    }
};

// ─── Get Dashboard Stats ──────────────────────────────────────────────────────
const getStats = async (req, res) => {
    try {
        const [users, nodes, txns, pending, completed, disputed] = await Promise.all([
            query("SELECT COUNT(*) as count FROM users"),
            query("SELECT COUNT(*) as count FROM nodes WHERE is_active = true"),
            query("SELECT COUNT(*) as count FROM transactions"),
            query("SELECT COUNT(*) as count FROM transactions WHERE status = 'pending'"),
            query("SELECT COUNT(*) as count FROM transactions WHERE status = 'completed'"),
            query("SELECT COUNT(*) as count FROM transactions WHERE status = 'disputed'"),
        ]);

        return res.json({
            success: true,
            data: {
                total_users: parseInt(users.rows[0].count),
                total_nodes: parseInt(nodes.rows[0].count),
                total_transactions: parseInt(txns.rows[0].count),
                pending_transactions: parseInt(pending.rows[0].count),
                completed_transactions: parseInt(completed.rows[0].count),
                disputed_transactions: parseInt(disputed.rows[0].count),
            },
        });
    } catch (err) {
        console.error("Admin getStats error:", err.message);
        return res.status(500).json({ success: false, error: "Failed to fetch stats" });
    }
};

module.exports = { getUsers, getNodes, getTransactions, getStats };
