import math
import json
import time
from typing import Any, Dict, List, Optional

import httpx
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator, model_validator
import redis.asyncio as aioredis
import os
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(
    title="SYNTROPY Routing Engine",
    description="Weighted liquidity node routing algorithm for SYNTROPY protocol",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Redis Setup ──────────────────────────────────────────────────────────────
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:5000")
CACHE_TTL = 60  # seconds

redis_client: Optional[aioredis.Redis] = None  # type: ignore[type-arg]


async def get_redis() -> aioredis.Redis:  # type: ignore[type-arg]
    global redis_client
    if redis_client is None:
        redis_client = aioredis.from_url(REDIS_URL, decode_responses=True)
    return redis_client  # type: ignore[return-value]


# ─── Pydantic Models (Pydantic v2 compatible) ─────────────────────────────────

class RouteRequest(BaseModel):
    lat: float = Field(..., ge=-90, le=90, description="User latitude")
    lng: float = Field(..., ge=-180, le=180, description="User longitude")
    amount: float = Field(..., gt=0, description="Amount to exchange (INR paise)")
    urgency: str = Field("normal", description="urgency level: low|normal|high")
    direction: str = Field("digital_to_cash", description="digital_to_cash|cash_to_digital")
    radius_km: float = Field(10.0, gt=0, le=50, description="Search radius in km")

    @field_validator("urgency")
    @classmethod
    def validate_urgency(cls, v: str) -> str:
        if v not in ("low", "normal", "high"):
            raise ValueError("urgency must be low, normal, or high")
        return v

    @field_validator("direction")
    @classmethod
    def validate_direction(cls, v: str) -> str:
        if v not in ("digital_to_cash", "cash_to_digital"):
            raise ValueError("Invalid direction; use digital_to_cash or cash_to_digital")
        return v


class NodeScore(BaseModel):
    node_id: str
    name: str
    latitude: float
    longitude: float
    distance_km: float
    liquidity: int
    fee: float
    reputation: int
    is_verified: bool
    score: float
    estimated_time_minutes: float


class RouteResponse(BaseModel):
    success: bool
    best_node: Optional[NodeScore] = None
    alternatives: List[NodeScore] = []
    algorithm_version: str = "weighted_v1"
    computed_at: str


# ─── Haversine Distance ───────────────────────────────────────────────────────

def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two points (Haversine formula)."""
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


# ─── Scoring Algorithm ────────────────────────────────────────────────────────

def compute_score(
    node: Dict[str, Any],
    user_lat: float,
    user_lng: float,
    amount: float,
    urgency: str,
    max_liquidity: float,
    max_distance: float,
) -> float:
    """
    Weighted composite score for a liquidity node.

    Weights (must sum to 1.0):
      High urgency:   distance=0.55, liquidity=0.30, reputation=0.15
      Normal:         distance=0.40, liquidity=0.35, reputation=0.25
      Low urgency:    distance=0.25, liquidity=0.40, reputation=0.35
    """
    weights: Dict[str, Dict[str, float]] = {
        "high":   {"distance": 0.55, "liquidity": 0.30, "reputation": 0.15},
        "normal": {"distance": 0.40, "liquidity": 0.35, "reputation": 0.25},
        "low":    {"distance": 0.25, "liquidity": 0.40, "reputation": 0.35},
    }
    w = weights.get(urgency, weights["normal"])

    dist_km = haversine_km(user_lat, user_lng, float(node["latitude"]), float(node["longitude"]))
    if dist_km > max_distance:
        return -1.0  # Exclude out-of-range nodes

    # Normalize scores 0→1 (higher is better)
    distance_score = 1.0 - (dist_km / max(max_distance, 0.001))

    liquidity = float(node.get("liquidity", 0))
    # Penalize if insufficient liquidity for amount
    if liquidity < amount:
        liquidity_score = 0.1
    else:
        liquidity_score = min(1.0, liquidity / max(max_liquidity, 1.0))

    reputation = float(node.get("reputation", 50))
    # Reputation -100..100 → 0..1
    reputation_score = (reputation + 100.0) / 200.0

    # Verified node bonus
    verified_bonus = 0.05 if node.get("is_verified") else 0.0

    # Fee penalty: lower fee → higher score (0%=1.0, 5%=0.0)
    fee = float(node.get("fee", 1.0))
    fee_score = max(0.0, 1.0 - (fee / 5.0))

    final_score = (
        w["distance"] * distance_score
        + w["liquidity"] * liquidity_score
        + w["reputation"] * (reputation_score * 0.7 + fee_score * 0.3)
        + verified_bonus
    )

    return float(round(final_score, 4))


# ─── Fetch Nodes from Backend ─────────────────────────────────────────────────

async def fetch_nodes(lat: float, lng: float, radius_km: float) -> List[Dict[str, Any]]:
    """Fetch nearby nodes from the backend API."""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                f"{BACKEND_URL}/nodes/nearby",
                params={"lat": lat, "lng": lng, "radius": radius_km, "limit": 50},
            )
            resp.raise_for_status()
            data: Dict[str, Any] = resp.json()
            result: List[Dict[str, Any]] = data.get("data", [])
            return result
    except httpx.RequestError as e:
        raise HTTPException(status_code=503, detail=f"Backend unavailable: {str(e)}")
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=502, detail=f"Backend error: {e.response.status_code}")


# ─── Routes ───────────────────────────────────────────────────────────────────

@app.get("/health")
async def health() -> Dict[str, str]:
    return {
        "success": "true",
        "service": "SYNTROPY Routing Engine",
        "version": "1.0.0",
        "status": "operational",
    }


@app.post("/route/find", response_model=RouteResponse)
async def find_route(
    req: RouteRequest,
    redis: aioredis.Redis = Depends(get_redis),  # type: ignore[type-arg]
) -> RouteResponse:
    """
    Find the optimal liquidity node for a user request.
    Uses weighted scoring: distance + liquidity + reputation + fee.
    Results are Redis-cached for 60 seconds.
    """
    cache_key = (
        f"route:{req.lat:.3f}:{req.lng:.3f}:{req.amount}:{req.urgency}"
        f":{req.direction}:{req.radius_km}"
    )

    # Try Redis cache first
    try:
        cached_str = await redis.get(cache_key)
        if cached_str:
            cached_data: Dict[str, Any] = json.loads(cached_str)
            return RouteResponse(**cached_data)
    except Exception:
        pass

    # Fetch nodes from backend
    nodes = await fetch_nodes(req.lat, req.lng, req.radius_km)

    if not nodes:
        return RouteResponse(
            success=False,
            best_node=None,
            alternatives=[],
            computed_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        )

    # Precompute distances for normalization
    for node in nodes:
        node["_dist_km"] = haversine_km(req.lat, req.lng, float(node["latitude"]), float(node["longitude"]))

    max_liquidity = float(max((n.get("liquidity", 0) for n in nodes), default=1))
    max_distance = req.radius_km

    # Score and filter nodes
    scored: List[NodeScore] = []
    for node in nodes:
        score = compute_score(
            node, req.lat, req.lng, req.amount,
            req.urgency, max_liquidity, max_distance,
        )
        if score < 0:
            continue  # Out-of-range

        dist_km = float(node["_dist_km"])
        estimated_minutes = float(round((dist_km / 5.0) * 60, 1))

        scored.append(NodeScore(
            node_id=str(node["id"]),
            name=str(node["name"]),
            latitude=float(node["latitude"]),
            longitude=float(node["longitude"]),
            distance_km=float(round(dist_km, 2)),
            liquidity=int(node.get("liquidity", 0)),
            fee=float(node.get("fee", 1.0)),
            reputation=int(node.get("reputation", 50)),
            is_verified=bool(node.get("is_verified", False)),
            score=score,
            estimated_time_minutes=estimated_minutes,
        ))

    # Sort by score descending
    scored.sort(key=lambda n: n.score, reverse=True)

    best_node: Optional[NodeScore] = scored[0] if scored else None
    alternatives: List[NodeScore] = list(scored[1:5])

    response = RouteResponse(
        success=True,
        best_node=best_node,
        alternatives=alternatives,
        computed_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    )

    # Cache result
    try:
        await redis.setex(cache_key, CACHE_TTL, response.model_dump_json())
    except Exception:
        pass

    return response


@app.post("/route/score-nodes")
async def score_multiple_nodes(
    req: RouteRequest,
    node_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Score a specific set of nodes (for re-ranking after partial data refresh)."""
    nodes = await fetch_nodes(req.lat, req.lng, req.radius_km)

    if node_ids:
        nodes = [n for n in nodes if str(n.get("id")) in node_ids]

    max_liquidity = float(max((n.get("liquidity", 0) for n in nodes), default=1))

    scored_list: List[Dict[str, Any]] = []
    for node in nodes:
        score = compute_score(
            node, req.lat, req.lng, req.amount,
            req.urgency, max_liquidity, req.radius_km,
        )
        dist = haversine_km(req.lat, req.lng, float(node["latitude"]), float(node["longitude"]))
        scored_list.append({
            "node_id": str(node["id"]),
            "name": str(node["name"]),
            "score": score,
            "distance_km": float(round(dist, 2)),
        })

    scored_list.sort(key=lambda n: float(n["score"]), reverse=True)
    return {"success": True, "data": scored_list}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
