<p align="center">
  <img src="https://img.shields.io/badge/Solidity-0.8.20-363636?style=for-the-badge&logo=solidity" />
  <img src="https://img.shields.io/badge/Polygon_Amoy-Testnet-7B3FE4?style=for-the-badge&logo=polygon" />
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs" />
  <img src="https://img.shields.io/badge/FastAPI-Python-009688?style=for-the-badge&logo=fastapi" />
  <img src="https://img.shields.io/badge/Express-Node.js-339933?style=for-the-badge&logo=nodedotjs" />
</p>

<h1 align="center">🔀 SYNTROPY</h1>
<h3 align="center">Decentralized Liquidity Routing Network for Physical–Digital Money</h3>

## 🎥 Syntropy Demo

[![Syntropy Demo Video](./frontend/WhatsApp%20Image%202026-04-11%20at%203.05.12%20PM.jpeg)](https://youtu.be/wgBZpwgBURS)

▶️ **[Watch Demo Video on Youtube](https://youtu.be/wgBZpwgbURs)**

<p align="center">
  <em>"We keep money usable when systems fail"</em>
</p>

<p align="center">
  Convert digital money to cash (and back) through a decentralized network of verified local nodes.<br/>
  Trustless settlement via smart contract escrow · QR proof-of-presence · Intelligent routing.
</p>

---

## 🧭 What is SYNTROPY?

SYNTROPY replaces centralized ATMs with a **distributed network of liquidity nodes** — shops, kiosks, and vendors — enabling instant cash↔digital conversion.

Users discover nearby nodes on a live map, lock funds in on-chain escrow, physically exchange cash with QR-verified presence, and settle trustlessly. The protocol solves **local liquidity accessibility failures**, not payments.

### End-to-End Flow

```
User opens SYNTROPY → clicks "Need Cash" → routing engine scores + ranks nearby nodes
→ escrow locks funds on Polygon → user travels to node → QR challenge verifies presence
→ cash exchanged → both parties confirm → smart contract releases funds → reputation updated
```

---

## 🏗️ The 5 Pillars

| # | Pillar | Tech | Role |
|---|--------|------|------|
| 1 | [Smart Contracts](#-pillar-1--smart-contracts) | Solidity · Hardhat · OpenZeppelin | On-chain trust: escrow, staking, slashing, reputation, insurance |
| 2 | [Backend API](#-pillar-2--backend-api) | Node.js · Express · PostgreSQL · Redis | Off-chain orchestration: auth, nodes, transactions, vouchers, QR |
| 3 | [Routing Engine](#-pillar-3--routing-engine) | Python · FastAPI · Haversine | Intelligent node scoring & selection |
| 4 | [Frontend](#-pillar-4--frontend) | Next.js · TailwindCSS · Leaflet · ethers.js | User/node interfaces, wallet auth, interactive map, exchange flow |
| 5 | [QR & Voucher System](#-pillar-5--qr--voucher-system) | HMAC signatures · Redis TTL · Wallet signing | Physical presence verification & offline-capable exchange receipts |

---

### 📜 Pillar 1 — Smart Contracts

> On-chain backbone deployed on **Polygon Amoy Testnet** (Chain ID `80002`).

| Contract | Address | Purpose |
|----------|---------|---------|
| `Escrow.sol` | `0xE9F565...0b1e3` | Multi-sig escrow with auto-expiry, dispute resolution, and protocol fee routing. |
| `NodeRegistry.sol` | `0xAc95C2...90BEd` | Node registration, staking (min 0.001 ETH), geo-location, KYC verification, slashing. |
| `InsurancePool.sol` | `0x7395Ff...47C88` | Community insurance pool funded by protocol fees + voluntary deposits. |
| `Reputation.sol` | `0x07bb88...06332` | On-chain reputation scoring (-100 to +100) with success/dispute tracking. |

**Key Mechanisms:**
- **Multi-sig settlement** — funds release only when both user + node confirm
- **Dispute resolution** — either party can freeze escrow; owner arbitrates
- **Auto-refund** — unclaimed escrows refund after 1-hour expiry
- **Slashing** — fraudulent nodes lose stake, which flows to the insurance pool
- **Reputation clamping** — scores bounded [-100, +100], affect routing priority
- **ReentrancyGuard** on all fund-moving functions via OpenZeppelin

**Built With:** Solidity 0.8.20 · Hardhat · OpenZeppelin Contracts v5 · Optimizer (runs=1 for minimal bytecode)

---

### ⚙️ Pillar 2 — Backend API

> Express.js server handling all off-chain coordination, database persistence, and service orchestration.

| Module | Key Functions | Description |
|--------|--------------|-------------|
| **Auth** | `getNonce` · `verifySignature` · `adminLogin` | Wallet-based auth via MetaMask message signing + JWT sessions |
| **Nodes** | `registerNode` · `getNearbyNodes` · `updateLiquidity` · `verifyNode` | CRUD + geospatial queries with Haversine distance filtering |
| **Transactions** | `createTransaction` · `confirmTransaction` · `triggerDispute` | Full lifecycle management with escrow contract integration |
| **Vouchers** | `createVoucher` · `verifyVoucher` · `redeemVoucher` | HMAC-signed offline receipts stored in Redis with 2h TTL |
| **QR** | `generateQR` · `verifyQR` | Nonce challenge-response with on-chain presence recording |
| **Admin** | `getStats` · `getUsers` · `getNodes` · `getTransactions` | Dashboard analytics and network management |

**Infrastructure:**
- **PostgreSQL** (Supabase) — persistent storage for users, nodes, transactions, sessions
- **Redis** (Upstash) — voucher storage, QR nonces, routing cache
- **Pinata** — IPFS document uploads
- **Security** — Helmet, CORS, rate limiting (500 req/15min), JWT auth middleware

**All 22+ API endpoints** documented at `GET /` with self-describing JSON.

---

### 🧠 Pillar 3 — Routing Engine

> Python microservice that scores and ranks liquidity nodes using a weighted composite algorithm.

**Scoring Formula:**

```
score = W_distance × distance_score
      + W_liquidity × liquidity_score
      + W_reputation × (reputation_score × 0.7 + fee_score × 0.3)
      + verified_bonus
```

**Dynamic Weights (by urgency):**

| Urgency | Distance | Liquidity | Reputation |
|---------|----------|-----------|------------|
| 🔴 High | 0.55 | 0.30 | 0.15 |
| 🟡 Normal | 0.40 | 0.35 | 0.25 |
| 🟢 Low | 0.25 | 0.40 | 0.35 |

**Features:**
- Haversine great-circle distance calculation
- Configurable search radius (up to 50 km)
- Insufficient liquidity penalty
- Verified node bonus (+0.05)
- Fee-aware scoring (lower fee → higher score)
- Redis-cached results (60s TTL)
- Estimated travel time calculation
- Returns best node + up to 4 alternatives

**Endpoints:** `POST /route/find` · `POST /route/score-nodes` · `GET /health`

---

### 🎨 Pillar 4 — Frontend

> Next.js 16 app with wallet-first authentication, interactive map, and a guided exchange experience.

| Page | Route | Description |
|------|-------|-------------|
| **Landing** | `/` | Glassmorphic hero with animated gradient, stats row, partner strip |
| **Home** | `/home` | "Need Cash" / "Need UPI" selection → triggers routing |
| **Map** | `/user/map` | Leaflet map with color-coded node markers, search radius circle, popup details |
| **Exchange** | `/user/exchange` | Multi-step exchange flow: select node → create escrow → scan QR → confirm |
| **Node Dashboard** | `/node-dashboard` | Operator panel: register, update liquidity, manage transactions |
| **Admin** | `/admin` | Platform analytics, user/node management, transaction monitoring |

**Key Components:**
- `AuthContext` — full MetaMask login flow: connect → nonce → sign → JWT
- `LiquidityMap` — Leaflet with custom SVG markers (green=verified+high rep, indigo=verified, amber=unverified)
- `WalletAuthButton` — role-based wallet connection (user vs node)
- `SyntropyHeroBanner` — premium landing page with animated grid, glowing orbs, glassmorphism
- `escrowContract.js` — ethers.js integration with Polygon Amoy chain switching, gas overrides, INR→MATIC conversion

**Built With:** React 19 · TailwindCSS · Framer Motion · Leaflet · ethers.js v6 · shadcn/ui · Radix UI

---

### 📲 Pillar 5 — QR & Voucher System

> Two-layer physical presence verification preventing remote fraud.

**QR Proof-of-Presence:**
```
1. Node generates cryptographic nonce (HMAC-signed, 10 min TTL)
2. QR payload = { nonce, node_signature, node_id, timestamp }
3. User scans QR at physical location
4. User's wallet signs the nonce (personal_sign)
5. Backend verifies: signature recovery → nonce lookup → on-chain recordPresence()
6. Escrow unlocks for confirmation
```

**Voucher System:**
- HMAC-SHA256 signed receipts: `voucherId:transactionId:amount:expiry`
- Stored in Redis with 2-hour TTL
- QR-ready base64 payload for scanning
- Supports create → verify → redeem lifecycle
- Works even if internet temporarily fails (offline-first design)

**Security:** Server-side HMAC signing · one-time nonce consumption · expiry enforcement · node authorization check on redemption

---

## 📂 Project Structure

```
syntropy/
├── contracts/                  ← Solidity (Hardhat)
│   ├── contracts/
│   │   ├── Escrow.sol              Multi-sig escrow + auto-refund + disputes
│   │   ├── NodeRegistry.sol        Registration + staking + slashing + KYC
│   │   ├── InsurancePool.sol       Community fraud compensation
│   │   └── Reputation.sol          On-chain trust scoring
│   ├── scripts/
│   │   ├── deploy.js               Full deployment script
│   │   └── deploy_escrow.js        Targeted escrow deployment
│   ├── deployments/latest.json     Live contract addresses
│   └── hardhat.config.js           Amoy network config
│
├── backend/                    ← Node.js / Express
│   ├── app.js                      Server entry (6 route modules)
│   ├── config/
│   │   ├── database.js             PostgreSQL pool (Supabase)
│   │   └── redis.js                Redis client (Upstash)
│   ├── controllers/
│   │   ├── authController.js       Wallet auth + JWT + admin login
│   │   ├── nodeController.js       Node CRUD + geospatial queries
│   │   ├── transactionController   Escrow lifecycle management
│   │   ├── voucherController.js    Signed voucher create/verify/redeem
│   │   ├── qrController.js         QR nonce generation + presence verify
│   │   └── adminController.js      Dashboard stats + management
│   ├── routes/                     Express route bindings
│   ├── middlewares/                Auth guard + error handler
│   └── migrations/001_init.sql     Database schema
│
├── routing-engine/             ← Python / FastAPI
│   ├── main.py                     Weighted scoring algorithm
│   ├── requirements.txt            FastAPI + httpx + redis
│   └── Dockerfile
│
├── frontend/                   ← Next.js 16
│   ├── app/
│   │   ├── page.jsx                Landing page
│   │   ├── home/                   Need Cash / Need UPI
│   │   ├── user/map/               Interactive Leaflet map
│   │   ├── user/exchange/          Multi-step exchange flow
│   │   ├── node-dashboard/         Node operator panel
│   │   └── admin/                  Admin dashboard
│   ├── components/
│   │   ├── AuthContext.jsx         MetaMask auth provider
│   │   ├── LiquidityMap.jsx        Map with custom markers
│   │   ├── WalletAuthButton.jsx    Role-based wallet connect
│   │   └── SyntropyHeroBanner.jsx  Animated landing hero
│   └── lib/
│       ├── api.js                  Full API client (all endpoints)
│       └── escrowContract.js       ethers.js contract bindings
│
└── docker-compose.yml          ← Backend + routing engine orchestration
```

---

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ · Python 3.10+ · MetaMask browser extension
- PostgreSQL database (or Supabase) · Redis instance (or Upstash)

### 1. Smart Contracts

```bash
cd contracts
cp .env.example .env          # add PRIVATE_KEY + POLYGON_RPC_URL
npx hardhat test              # run test suite
npx hardhat run scripts/deploy.js --network amoy
```

### 2. Backend

```bash
cd backend
# configure .env with DATABASE_URL, REDIS_URL, JWT_SECRET, POLYGON_RPC_URL
node app.js                   # → http://localhost:5000
```

> Run `migrations/001_init.sql` in your database first.

### 3. Routing Engine

```bash
cd routing-engine
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload   # → http://localhost:8000
```

### 4. Frontend

```bash
cd frontend
npm install
npm run dev                   # → http://localhost:3000
```

### Docker (Backend + Routing Engine)

```bash
docker compose up --build     # spins up both services
```

---

## 🔗 Deployed Contracts (Polygon Amoy)

| Contract | Address |
|----------|---------|
| InsurancePool | [`0x7395FfE6449c7bF9b75dd63E433178b998F47C88`](https://amoy.polygonscan.com/address/0x7395FfE6449c7bF9b75dd63E433178b998F47C88) |
| NodeRegistry | [`0xAc95C28b8D50fD5dB46C221aE4DdD202fEe90BEd`](https://amoy.polygonscan.com/address/0xAc95C28b8D50fD5dB46C221aE4DdD202fEe90BEd) |
| Reputation | [`0x07bb88295C4475884022652F1d82EA22DD306332`](https://amoy.polygonscan.com/address/0x07bb88295C4475884022652F1d82EA22DD306332) |
| Escrow | [`0xE9F565A92aeA4043EeB3fe9Cd1531C59E9c0b1e3`](https://amoy.polygonscan.com/address/0xE9F565A92aeA4043EeB3fe9Cd1531C59E9c0b1e3) |

**Network:** Polygon Amoy Testnet · Chain ID `80002` · [Faucet](https://faucet.polygon.technology/)

---

## 🛡️ Security Model

| Layer | Mechanism |
|-------|-----------|
| **Identity** | Wallet-based auth (MetaMask sign + JWT) — no passwords, no KYC for users |
| **Escrow** | Funds locked on-chain; dual confirmation or auto-refund after 1h |
| **Fraud** | Staking requirement + slashing + insurance pool compensation |
| **Presence** | QR nonce challenge-response with on-chain recording |
| **Reputation** | Weighted scoring affects routing priority; bad actors get less traffic |
| **Backend** | Helmet · CORS · rate limiting · HMAC-signed vouchers · JWT middleware |

---

## 📊 API Reference

<details>
<summary><strong>Click to expand all endpoints</strong></summary>

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Backend health check |
| `POST` | `/auth/nonce` | Get signing nonce for wallet |
| `POST` | `/auth/verify` | Verify signature + issue JWT |
| `GET` | `/auth/me` | Get current session |
| `POST` | `/auth/admin-login` | Admin email/password login |
| `POST` | `/node/register` | Register liquidity node |
| `POST` | `/node/update-liquidity` | Update available liquidity |
| `GET` | `/node/:id` | Get node by ID |
| `GET` | `/node/wallet/:wallet` | Get node by wallet address |
| `PUT` | `/node/:id/verify` | Admin: verify a node |
| `GET` | `/nodes/nearby?lat=&lng=&radius=` | Find nearby nodes (Haversine) |
| `GET` | `/nodes` | Get all active nodes |
| `POST` | `/transaction/create` | Create escrow transaction |
| `POST` | `/transaction/confirm` | Confirm exchange |
| `POST` | `/transaction/dispute` | Trigger dispute |
| `GET` | `/transaction/:id` | Get transaction details |
| `GET` | `/transaction/user/:wallet` | Get user's transactions |
| `POST` | `/voucher/create` | Generate signed voucher |
| `GET` | `/voucher/verify/:id` | Verify voucher validity |
| `POST` | `/voucher/redeem` | Node redeems voucher |
| `POST` | `/qr/generate` | Generate QR nonce payload |
| `POST` | `/qr/verify` | Verify presence via wallet signature |
| `POST` | `/route/find` | Routing engine: find optimal node |
| `POST` | `/route/score-nodes` | Score specific node set |
| `GET` | `/admin/stats` | Dashboard statistics |
| `GET` | `/admin/users` | All registered users |
| `GET` | `/admin/nodes` | All registered nodes |
| `GET` | `/admin/transactions` | All transactions (filterable) |

</details>

---

## 🧪 Tech Stack

| Layer | Technologies |
|-------|-------------|
| **Smart Contracts** | Solidity 0.8.20 · Hardhat · OpenZeppelin v5 · Polygon Amoy |
| **Backend** | Node.js · Express 5 · PostgreSQL (Supabase) · Redis (Upstash) · JWT · ethers.js |
| **Routing Engine** | Python · FastAPI · Pydantic v2 · httpx · async Redis |
| **Frontend** | Next.js 16 · React 19 · TailwindCSS · Leaflet · Framer Motion · shadcn/ui |
| **Wallet** | MetaMask · ethers.js v6 · EIP-191 message signing |
| **Storage** | Pinata (IPFS) · Redis (vouchers/cache) · PostgreSQL (state) |
| **DevOps** | Docker Compose · Dockerfiles · Vercel · Render |

---

<p align="center">
  <strong>SYNTROPY</strong> — Liquidity, wherever you are.<br/>
  <sub>Built for DoubleSlash Hackathon 2026</sub>
</p>
