# ForexFlow Deployment & API Reference Guide

This guide covers environment configuration, production deployment (**Render** for the Node.js + SQLite backend and **Vercel** for the React + Vite frontend), verification, and the full **REST + SSE API Contract** for web and Android SDK clients.

---

## 1. Repository & Local Setup

1. Clone the repository and open a terminal in the project root (`Forexflow/`):

```bash
git clone <your-repo-url>
cd Forexflow
```

2. Configure environment files from the templates:

```bash
cp forexflow-backend/.env.example forexflow-backend/.env
cp forexflow-frontend/.env.example forexflow-frontend/.env
```

3. Install dependencies and run the backend verification suite:

```bash
cd forexflow-backend
npm install
npm run verify
```

4. Start local development servers:

```bash
# Terminal 1: Backend API (default http://localhost:3001)
cd forexflow-backend && npm run dev

# Terminal 2: Frontend Vite dev server (default http://localhost:5173)
cd forexflow-frontend && npm run dev
```

---

## 2. Environment Variables

### Backend (`forexflow-backend/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `3001` | HTTP port the Express server binds to (overridden automatically by Render). |
| `JWT_SECRET` | **Yes** | — | Strong random secret used to sign and verify 24h JWT bearer tokens. Backend refuses to start if unset. |
| `TWELVE_DATA_API_KEY` | No | `""` | Twelve Data API key for live quotes and OHLCV candles. When empty or rate-limited, the backend falls back cleanly to deterministic simulated market data. |
| `ALLOWED_ORIGINS` | No | `""` | Comma-separated list of additional allowed CORS origins (e.g. `https://your-app.vercel.app`). Default built-in origins include `http://localhost:5173`, `http://localhost:4173`, `capacitor://localhost`, and `http://localhost`. |
| `NODE_ENV` | No | `development` | Set to `production` in deployed environments to sanitize 5xx error responses. |

### Frontend (`forexflow-frontend/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | Yes | `http://localhost:3001` | Base URL of the ForexFlow backend API (e.g. `https://forexflow-api.onrender.com`). |

---

## 3. Deploying the Node.js Backend (Render)

1. Sign up / log in to [Render](https://render.com/) and click **New +** > **Web Service**.
2. Connect your GitHub repository.
3. Configure the service:
   - **Name**: `forexflow-api`
   - **Root Directory**: `forexflow-backend`
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Under **Environment**, set:
   - `PORT`: `3001`
   - `JWT_SECRET`: `<generate-strong-random-secret>` (e.g. `openssl rand -hex 32`)
   - `TWELVE_DATA_API_KEY`: `<your-twelvedata-api-key>` (optional; leave blank for simulated feed)
   - `ALLOWED_ORIGINS`: `https://<your-frontend-domain>.vercel.app`
   - `NODE_ENV`: `production`
5. **SQLite Persistence**: Attach a Render Persistent Disk mounted to `forexflow-backend/data` (where `forexflow.db` is stored) on paid plans so user accounts, trades, automation rules, and logs persist across redeploys.

---

## 4. Deploying the React Frontend (Vercel)

1. Sign up / log in to [Vercel](https://vercel.com/) and click **Add New Project**.
2. Import your repository and configure:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `forexflow-frontend`
   - **Build Command**: `npm run build` (`dist` output)
3. Add environment variable:
   - `VITE_API_URL`: `https://forexflow-api.onrender.com` *(your live Render backend URL)*
4. Deploy and verify `GET <VITE_API_URL>/api/health` returns `{"status":"ok"}` and the frontend loads without CORS errors.

---

## 5. REST + SSE API Contract (Android SDK Ready)

- **Base URL**: `<VITE_API_URL>` (local: `http://localhost:3001`)
- **Content-Type**: `application/json`
- **Authentication Header**: `Authorization: Bearer <jwt_token>` (required on all `/api/auth/me`, `/api/users/*`, `/api/trades/*`, `/api/automation/*`, and `/api/market/stream` endpoints).
- **Idempotency Header**: `X-Idempotency-Key: <client-generated-uuid>` (recommended on `POST /api/trades` and `PUT /api/trades/:id/close` so mobile/Android network retries never double-execute orders).
- **Error Envelope**: Non-2xx responses return `{ "error": "<human-readable message>" }`.

### Common Data Models

```json
// UserObject
{
  "id": 1,
  "username": "trader1",
  "balance": 100000.0,
  "realized_pnl": 0.0,
  "leverage": 500,
  "active_base": "EUR",
  "active_target": "USD",
  "activeSymbol": { "base": "EUR", "target": "USD" },
  "created_at": "2026-12-05 10:00:00"
}

// TradeObject
{
  "id": "uuid-v4",
  "user_id": 1,
  "pair": "BTC/USD",
  "type": "BUY",
  "entry": 95007.5,
  "exit_price": null,
  "lots": 0.1,
  "margin": 19.0,
  "stop_loss": 94500.0,
  "take_profit": 96500.0,
  "status": "OPEN",
  "pnl": 0.0,
  "date": "2026-12-05T10:15:00.000Z",
  "closed_at": null
}
```

---

### 5.1 Health Check

#### `GET /api/health`
Public liveness probe.
- **Response `200`**:
```json
{
  "status": "ok",
  "service": "forexflow-backend",
  "timestamp": "2026-12-05T10:15:00.000Z"
}
```

---

### 5.2 Authentication (`/api/auth/*`)

Rate-limited to `60` requests/minute per IP (`429` with `Retry-After` header if exceeded).

#### `POST /api/auth/register` (alias: `POST /api/auth/signup`)
Create a new trading account seeded with `$100,000.00` balance and `500x` leverage.
- **Request Body**:
```json
{
  "username": "alice_fx",
  "password": "StrongPassword123"
}
```
- **Response `201`**:
```json
{
  "success": true,
  "token": "<jwt>",
  "user": { "...UserObject" },
  "trades": []
}
```
- **Errors**: `400` (username `< 3` chars or password `< 4` chars), `409` (username already exists).

#### `POST /api/auth/login`
Authenticate an existing account and retrieve JWT + full trade history.
- **Request Body**:
```json
{
  "username": "alice_fx",
  "password": "StrongPassword123"
}
```
- **Response `200`**:
```json
{
  "success": true,
  "token": "<jwt>",
  "user": { "...UserObject" },
  "trades": [ { "...TradeObject" } ]
}
```
- **Errors**: `400` (missing fields), `401` (invalid credentials).

#### `GET /api/auth/me`
- **Headers**: `Authorization: Bearer <jwt>`
- **Response `200`**:
```json
{
  "success": true,
  "user": { "...UserObject" },
  "trades": [ { "...TradeObject" } ]
}
```

---

### 5.3 Users & Portfolio (`/api/users/*`)

All endpoints require `Authorization: Bearer <jwt>`. Legacy `:username` routes enforce strict ownership and return `403` if `:username` does not match the JWT user.

#### `GET /api/users/me` (legacy: `GET /api/users/portfolio/:username`)
- **Response `200`**:
```json
{
  "success": true,
  "user": { "...UserObject" },
  "balance": 99981.0,
  "realized_pnl": 0.0,
  "activeSymbol": { "base": "EUR", "target": "USD" },
  "tradeHistory": [ { "...TradeObject" } ],
  "trades": [ { "...TradeObject" } ]
}
```

#### `PUT /api/users/me/symbol` (legacy: `PUT /api/users/portfolio/:username/symbol`)
Persist the user's active symbol pair.
- **Request Body**:
```json
{
  "base": "BTC",
  "target": "USD"
}
```
- **Response `200`**:
```json
{
  "success": true,
  "activeSymbol": { "base": "BTC", "target": "USD" }
}
```

#### `POST /api/users/reset` (legacy: `PUT /api/users/portfolio/:username/reset`)
Atomically resets `balance` to `100000.0`, `realized_pnl` to `0.0`, and closes all `OPEN` trades (`pnl = 0.0`).
- **Response `200`**:
```json
{
  "success": true,
  "balance": 100000.0,
  "newBalance": 100000.0,
  "realized_pnl": 0.0,
  "trades": [ { "...TradeObject" } ]
}
```

---

### 5.4 Market Data & Technical Analysis (`/api/market/*`)

#### `GET /api/market/instruments`
Returns all 6 supported trading instruments (`BTC/USD`, `ETH/USD`, `EUR/USD`, `GBP/USD`, `USD/JPY`, `XAU/USD`).
- **Response `200`**:
```json
{
  "instruments": [
    {
      "symbol": "BTC/USD",
      "twelveDataSymbol": "BTC/USD",
      "assetClass": "crypto",
      "decimals": 2,
      "pipSize": 1.0,
      "contractSize": 1,
      "defaultSpread": 15.0,
      "maxLeverage": 100
    }
  ]
}
```

#### `GET /api/market/quote` and `GET /api/market/quote/:pair`
- **Query Params**: `symbol` or `pair` (e.g. `?symbol=BTC/USD`, default `EUR/USD`). Path param `:pair` accepts URL-encoded or dash-delimited pairs (e.g. `BTC-USD`).
- **Response `200`**:
```json
{
  "symbol": "BTC/USD",
  "bid": 94992.5,
  "ask": 95007.5,
  "mid": 95000.0,
  "spread": 15.0,
  "decimals": 2,
  "contractSize": 1,
  "timestamp": 1733393700000,
  "source": "twelvedata"
}
```
*(Note: `source` is `"twelvedata"` or `"simulated"`.)*

#### `GET /api/market/candles` and `GET /api/market/candles/:pair`
- **Query Params**:
  - `symbol` / `pair` (default `EUR/USD`)
  - `interval` (`1min`/`1m`, `5min`/`5m`, `15min`/`15m`, `30min`/`30m`, `45min`/`45m`, `1h`, `2h`, `4h`, `8h`, `1day`/`1d`, `1week`/`1w`, `1month`/`1mo`; default `1h`)
  - `outputsize` (integer `1..5000`, default `200`)
- **Response `200`**:
```json
{
  "symbol": "BTC/USD",
  "interval": "1h",
  "source": "simulated",
  "candles": [
    {
      "time": 1733389200,
      "open": 94850.0,
      "high": 95120.5,
      "low": 94790.0,
      "close": 95000.0,
      "volume": 2140,
      "datetime": "2026-12-05 10:00:00"
    }
  ]
}
```
*(`time` is guaranteed to be a strictly increasing UNIX epoch integer in seconds.)*

#### `GET /api/market/analysis` and `GET /api/market/analysis/:pair`
- **Query Params**: `symbol` / `pair` (default `EUR/USD`), `interval` (default `1h`).
- **Response `200`**:
```json
{
  "symbol": "BTC/USD",
  "interval": "1h",
  "source": "simulated",
  "quote": { "...QuoteObject" },
  "ema20": 94920.15,
  "ema50": 94810.4,
  "ema200": 94550.0,
  "emaSeries": {
    "ema20": [ { "time": 1733389200, "value": 94920.15 } ],
    "ema50": [ { "time": 1733389200, "value": 94810.4 } ],
    "ema200": [ { "time": 1733389200, "value": 94550.0 } ]
  },
  "rsi14": 54.25,
  "atr14": 210.5,
  "trendBias": "BULLISH",
  "supports": [94600.0, 94150.0],
  "resistances": [95350.0, 95800.0],
  "candleCount": 250,
  "timestamp": 1733393700000
}
```

#### `GET /api/market/stream` (Server-Sent Events)
Real-time push stream for market ticks, trade closures, and automation triggers.
- **Auth**: `Authorization: Bearer <jwt>` header OR `?token=<jwt>` query parameter (for browser `EventSource` compatibility).
- **Query Params**: optional `symbols=BTC/USD,EUR/USD` or `symbol=BTC/USD` (omitting subscribes to all instruments for `PRICE_TICK`; user-scoped events are always delivered for the authenticated user).
- **Response**: `200 OK`, `Content-Type: text/event-stream`, heartbeat `: ping\n\n` every `20s`.
- **SSE Event Types**:
  - `event: connected`
    ```json
    {
      "userId": 1,
      "username": "alice_fx",
      "subscribedSymbols": ["BTC/USD"],
      "timestamp": 1733393700000
    }
    ```
  - `event: PRICE_TICK`
    ```json
    {
      "type": "PRICE_TICK",
      "symbol": "BTC/USD",
      "quote": { "...QuoteObject" },
      "timestamp": 1733393700000
    }
    ```
  - `event: TRADE_CLOSED` *(user-scoped)*
    ```json
    {
      "type": "TRADE_CLOSED",
      "userId": 1,
      "payload": {
        "trade": { "...TradeObject" },
        "newBalance": 100025.5,
        "realizedPnl": 25.5,
        "reason": "MANUAL"
      },
      "timestamp": 1733393700000
    }
    ```
  - `event: AUTOMATION_TRIGGERED` *(user-scoped)*
    ```json
    {
      "type": "AUTOMATION_TRIGGERED",
      "userId": 1,
      "payload": {
        "ruleId": "uuid-v4",
        "pair": "BTC/USD",
        "timeframe": "1h",
        "signal": "BUY",
        "candle": "1733389200",
        "trade": { "...TradeObject" },
        "newBalance": 99981.0,
        "reason": "EMA20/EMA50 BUY cross (...)"
      },
      "timestamp": 1733393700000
    }
    ```

---

### 5.5 Trades & Portfolio Analytics (`/api/trades/*`)

All endpoints require `Authorization: Bearer <jwt>`.

#### `GET /api/trades`
- **Query Params**: optional `status=OPEN|CLOSED`, `limit=<positive-int>`.
- **Response `200`**:
```json
{
  "success": true,
  "trades": [ { "...TradeObject" } ]
}
```

#### `POST /api/trades` (legacy: `POST /api/trades/portfolio/:username/trade`)
Opens a position using authoritative server-side live quotes and atomic SQLite balance/margin deduction.
- **Headers**: `Authorization: Bearer <jwt>`, optional `X-Idempotency-Key: <uuid>`
- **Request Body**:
```json
{
  "pair": "BTC/USD",
  "type": "BUY",
  "lots": 0.1,
  "stop_loss": 94500.0,
  "take_profit": 96500.0
}
```
*(Note: `stopLoss` / `takeProfit` camelCase aliases are also accepted; `0` or `null` disables SL/TP.)*
- **Response `201`**:
```json
{
  "success": true,
  "newBalance": 99981.0,
  "balance": 99981.0,
  "trade": { "...TradeObject" }
}
```
- **Errors**: `400` (invalid/unsupported pair, non-finite `NaN`/`Infinity` numbers, invalid SL/TP side, insufficient margin, or stop-out), `409` (`X-Idempotency-Key` reused for another endpoint/user).

#### `PUT /api/trades/:id/close` (legacy: `PUT /api/trades/portfolio/:username/trade/close`)
Atomically closes an `OPEN` position owned by the authenticated user at the authoritative live market price.
- **Headers**: `Authorization: Bearer <jwt>`, optional `X-Idempotency-Key: <uuid>`
- **Response `200`**:
```json
{
  "success": true,
  "newBalance": 100025.5,
  "balance": 100025.5,
  "realizedPnl": 25.5,
  "pnl": 25.5,
  "exitPrice": 95262.5,
  "reason": "MANUAL",
  "result": "WIN",
  "status": "CLOSED",
  "trade": { "...TradeObject" }
}
```
- **Errors**: `403` (legacy `:username` mismatch), `404` (trade missing or belongs to another user), `409` (trade already closed).

#### `GET /api/trades/stats` (legacy: `GET /api/trades/stats/:username`)
Returns realized performance metrics and equity curve.
- **Response `200`**:
```json
{
  "success": true,
  "netPnl": 25.5,
  "totalTrades": 1,
  "winRate": 100,
  "profitFactor": null,
  "maxDrawdownPercent": 0,
  "openTradesCount": 0,
  "closedTradesCount": 1,
  "balance": 100025.5,
  "accountHealth": 100025.5,
  "lockedMargin": 0,
  "winningTrades": 1,
  "losingTrades": 0,
  "grossProfit": 25.5,
  "grossLoss": 0,
  "equityCurve": [
    {
      "tradeId": null,
      "pair": null,
      "timestamp": "2026-12-05 10:00:00",
      "pnl": 0,
      "equity": 100000.0
    },
    {
      "tradeId": "uuid-v4",
      "pair": "BTC/USD",
      "timestamp": "2026-12-05T10:20:00.000Z",
      "pnl": 25.5,
      "equity": 100025.5
    }
  ],
  "stats": { "...same fields" }
}
```

---

### 5.6 Automation Rules & Audit Logs (`/api/automation/*`)

All endpoints require `Authorization: Bearer <jwt>`. The server-side `AutomationEngine` evaluates open trades (SL/TP & 50% margin stop-out) and enabled `EMA_CROSS_RSI` rules with a 3% daily drawdown circuit breaker.

#### `GET /api/automation/rules`
- **Response `200`**:
```json
{
  "success": true,
  "rules": [
    {
      "id": "uuid-v4",
      "user_id": 1,
      "pair": "BTC/USD",
      "timeframe": "1h",
      "strategy_type": "EMA_CROSS_RSI",
      "risk_percent": 1.0,
      "enabled": 1,
      "last_triggered_candle": null,
      "created_at": "2026-12-05 10:00:00"
    }
  ]
}
```

#### `POST /api/automation/rules`
- **Request Body**:
```json
{
  "pair": "BTC/USD",
  "timeframe": "1h",
  "strategy_type": "EMA_CROSS_RSI",
  "risk_percent": 1.0,
  "enabled": true
}
```
*(Note: `strategyType` and `riskPercent` camelCase aliases are accepted; `risk_percent` must be `> 0` and `<= 10`.)*
- **Response `201`**: `{ "success": true, "rule": { "...AutomationRuleObject" } }`

#### `PATCH /api/automation/rules/:id/toggle`
- **Request Body** (optional): `{ "enabled": false }` (omitting flips current `enabled` state).
- **Response `200`**: `{ "success": true, "rule": { "...AutomationRuleObject" } }`
- **Errors**: `404` if rule not found or owned by another user.

#### `DELETE /api/automation/rules/:id`
- **Response `200`**: `{ "success": true, "deletedId": "uuid-v4" }`
- **Errors**: `404` if rule not found or owned by another user.

#### `GET /api/automation/logs`
- **Query Params**: optional `limit` (integer `1..200`, default `50`).
- **Response `200`**:
```json
{
  "success": true,
  "logs": [
    {
      "id": "uuid-v4",
      "rule_id": null,
      "user_id": 1,
      "pair": "BTC/USD",
      "signal": "STOP_LOSS",
      "reason": "STOP_LOSS triggered at 94700",
      "trade_id": "uuid-v4",
      "created_at": "2026-12-05 10:25:00"
    }
  ]
}
```
