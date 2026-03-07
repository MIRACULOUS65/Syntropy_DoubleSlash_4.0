# SYNTROPY — Decentralized Liquidity Routing Protocol

> **"We keep money usable when systems fail."**

SYNTROPY is a decentralized cash↔digital money exchange protocol built on Polygon. Local shops, kiosks, and vendors become liquidity nodes. Users can find them on a map, lock funds in escrow, physically exchange cash, and settle trustlessly on-chain.

---

## Project Structure

```
syntropy/
├── contracts/          ← Solidity smart contracts (Hardhat)
│   ├── contracts/
│   │   ├── NodeRegistry.sol    # Node registration + staking
│   │   ├── Escrow.sol          # Multi-sig escrow
│   │   ├── InsurancePool.sol   # Fraud compensation pool
│   │   └── Reputation.sol      # Node trust scoring
│   ├── scripts/deploy.js       # Deployment script
│   └── test/syntropy.test.js   # Full test suite
│
├── backend/            ← Node.js/Express API
│   ├── app.js                  # Entry point
│   ├── config/
│   │   ├── database.js         # PostgreSQL pool (Supabase)
│   │   └── redis.js            # Redis client (Upstash)
│   ├── controllers/            # nodeController, transactionController, voucherController, qrController
│   ├── routes/                 # Express routes
│   ├── services/ipfsService.js # Pinata IPFS uploads
│   ├── middlewares/            # Auth + error handler
│   └── migrations/001_init.sql # Database schema
│
├── routing-engine/     ← Python FastAPI
│   └── main.py                 # Weighted scoring algorithm
│
├── frontend/           ← Next.js App
│   └── app/
│       ├── page.jsx            # Home (Need Cash / Need UPI)
│       ├── map/page.jsx        # Interactive Leaflet map
│       ├── exchange/page.jsx   # 5-step QR exchange flow
│       └── node-dashboard/    # Node operator panel
│
└── docker-compose.yml
```

---

## Quick Start — Development

### 1. Smart Contracts
```bash
cd contracts
cp .env.example .env
# Add your PRIVATE_KEY to .env
npx hardhat test                              # Run tests
npx hardhat run scripts/deploy.js --network amoy  # Deploy to Polygon Amoy
```

### 2. Backend API
```bash
cd backend
# .env is pre-filled with credentials
node app.js
# → Running on http://localhost:5000
```
Run `backend/migrations/001_init.sql` in your Supabase SQL editor first.

### 3. Routing Engine
```bash
cd routing-engine
python3 -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
./venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 --reload 2>&1
# → Running on http://localhost:8000
```
cd /home/sushovan/Hackathon/DoubleSlash/syntropy/appVersion/user && npx expo start -c 2>&1
### 4. Frontend
```bash
cd frontend
npm run dev
# → Running on http://localhost:3000
```

---

## Key API Endpoints

```
GET  /health                    Backend health check
GET  /nodes/nearby?lat=&lng=   Find nearby nodes
POST /node/register            Register a liquidity node
POST /transaction/create       Create escrow transaction  
POST /transaction/confirm      Confirm exchange (user or node)
POST /voucher/create           Generate signed voucher
GET  /voucher/verify/:id       Verify voucher
POST /qr/generate              Node generates QR nonce
POST /qr/verify                User submits wallet signature
POST /route/find               Routing engine: find best node
```

---

## Full Exchange Flow

```
1. User clicks "Need Cash" → routing engine finds best node
2. User creates escrow → MetaMask signs transaction
3. Backend records transaction → generates voucher
4. User travels to node
5. Node generates QR (nonce + server signature)
6. User scans QR → wallet signs nonce → backend verifies presence
7. User confirms → Node confirms → smart contract releases funds
8. Reputation updated on-chain
```

---

## Blockchain (Polygon Amoy Testnet)

- **Chain ID**: 80002  
- **RPC**: `https://polygon-amoy.g.alchemy.com/v2/w3swWadkNg26uztAHnCFS`
- **Explorer**: https://amoy.polygonscan.com
- **Faucet**: https://faucet.polygon.technology/

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Smart Contracts | Solidity 0.8.20, Hardhat, OpenZeppelin |
| Backend | Node.js, Express.js, PostgreSQL, Redis |
| Routing Engine | Python, FastAPI, Haversine algorithm |
| Frontend | Next.js, TailwindCSS, Leaflet/OpenStreetMap |
| Wallet | MetaMask, ethers.js |
| IPFS | Pinata |
| Blockchain | Polygon Amoy Testnet |