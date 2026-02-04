# Trading Terminal Proxy Server

**Proxy server for cryptocurrency exchange API connections using CCXT**

This package provides a proxy server that forwards pre-signed API requests to cryptocurrency exchanges. It supports both direct CCXT integration and client-side signed requests.

## 🏗️ Architecture

```
┌─────────────┐
│   Client    │
│  (Browser)  │
│             │
│ Signs req   │──┐
│ with secret │  │
└─────────────┘  │
                 │ Pre-signed request
                 │ (no secret)
                 ↓
         ┌──────────────┐
         │ Proxy Server │  ← This Package
         │ (this pkg)   │
         └──────────────┘
                 │
                 │ Forwards signed request
                 ↓
         ┌──────────────┐
         │  Exchange    │
         │  (Binance,   │
         │  Coinbase,   │
         │  etc.)       │
         └──────────────┘
```

## 🔐 Security Model

**Client-Side Signing Pattern:**
- API secrets stay in browser (never sent to proxy)
- Requests are signed client-side using HMAC-SHA256
- Proxy only forwards pre-signed requests
- Proxy cannot generate signatures independently

**CCXT Direct Pattern:**
- Server-side signing using CCXT library
- Used when keys are managed server-side
- Full CCXT functionality available

## 📦 Installation

```bash
cd trading-terminal-proxy-server
npm install
```

## 🚀 Usage

### Start the Server

```bash
npm start
```

Server runs on `http://localhost:3001` by default.

### Development Mode

```bash
npm run dev
```

Uses nodemon for auto-restart on file changes.

## 📚 API Reference

### Proxy Endpoints (Client-Side Signing)

#### Binance Balance

```
POST /api/proxy/binance/balance
```

**Request Body:**
```json
{
  "apiKey": "your-api-key",
  "params": {
    "timestamp": 1234567890,
    "recvWindow": 5000
  },
  "signature": "abc123...",
  "testnet": false,
  "exchangeType": "binance-spot"
}
```

**Exchange Types:**
- `binance-spot` - Binance Spot
- `binance-usdm` - Binance Futures USDⓈ-M
- `binance-coinm` - Binance Futures Coin-M

#### Coinbase Balance

```
POST /api/proxy/coinbase/balance
```

**Request Body:**
```json
{
  "apiKey": "your-api-key",
  "signature": "base64-signature",
  "timestamp": 1234567890.123,
  "passphrase": "your-passphrase"
}
```

#### Kraken Balance

```
POST /api/proxy/kraken/balance
```

**Request Body:**
```json
{
  "apiKey": "your-api-key",
  "params": {
    "nonce": 1234567890
  },
  "signature": "base64-signature"
}
```

## 🛠️ Services

### ExchangeService

Direct CCXT wrapper for server-side operations.

```javascript
import { getExchangeService } from './src/exchange-service.js';

const service = getExchangeService();
const balance = await service.fetchBalance('binance', {
  apiKey: 'key',
  secret: 'secret'
});
```

**Methods:**
- `fetchBalance(exchangeName, apiKeys, testnet)`
- `fetchTicker(exchangeName, symbol, apiKeys)`
- `fetchOpenOrders(exchangeName, symbol, apiKeys)`
- `testConnection(exchangeName, apiKeys)`
- `getExchangeCapabilities(exchangeName)`

### BalanceService

Portfolio aggregation across multiple exchanges.

```javascript
import { getBalanceService } from './src/balance-service.js';

const service = getBalanceService();
const portfolio = await service.getAggregatedPortfolio(userId);
```

**Methods:**
- `fetchExchangeBalance(exchangeName, apiKeys, testnet)`
- `fetchAllBalances(userId)`
- `getAggregatedPortfolio(userId)`
- `getAssetBalance(userId, asset)`

### ExchangeProxyService

Client-side signing + proxy forwarding.

```javascript
import { getExchangeProxyService } from './src/exchange-proxy-service.js';

const service = getExchangeProxyService('http://localhost:3001');
const balance = await service.fetchBalance('binance', {
  apiKey: 'key',
  secret: 'secret' // Used to sign, NOT sent to proxy
});
```

**Methods:**
- `fetchBalance(exchangeName, apiKeys, testnet)`
- `testConnection(exchangeName, apiKeys, testnet)`

### BalanceServiceProxy

Portfolio aggregation using client-side signing.

```javascript
import { getBalanceServiceProxy } from './src/balance-service-proxy.js';

const service = getBalanceServiceProxy('http://localhost:3001');
const portfolio = await service.getAggregatedPortfolio(userId);
```

## 🔌 Supported Exchanges

### Via CCXT (700+ exchanges)

All CCXT-supported exchanges work with `ExchangeService` and `BalanceService`.

Popular exchanges:
- Binance (Spot, Futures USDⓈ-M, Coin-M)
- Coinbase / Coinbase Pro
- Kraken
- Bybit
- OKX
- KuCoin
- And 690+ more...

### Via Client-Side Signing

Currently implemented:
- ✅ Binance (Spot, Futures)
- ✅ Coinbase Pro
- ✅ Kraken
- 🚧 Bybit (coming soon)

## 📁 Project Structure

```
trading-terminal-proxy-server/
├── src/
│   ├── exchange-service.js          # CCXT wrapper
│   ├── balance-service.js            # Portfolio aggregation
│   ├── exchange-proxy-service.js     # Client-side signing
│   └── balance-service-proxy.js      # Portfolio (signed)
├── server/
│   └── proxy-server.js               # Express proxy server
├── public/                           # Static files (if needed)
├── package.json
└── README.md
```

## 🔗 Dependencies

- **ccxt** (^4.2.25) - Unified API for 700+ exchanges
- **express** (^4.22.1) - HTTP server framework
- **cors** (^2.8.6) - Cross-origin request handling
- **helmet** (^7.2.0) - Security headers
- **node-fetch** (^3.3.2) - HTTP client
- **@trading-terminal/request-signer** - HMAC signing utilities

## 🧪 Testing

### Test Exchange Connection

```javascript
import { getExchangeService } from './src/exchange-service.js';

const service = getExchangeService();
const result = await service.testConnection('binance', {
  apiKey: 'your-api-key',
  secret: 'your-secret'
});

console.log(result.success ? '✅ Connected' : '❌ Failed');
```

### Test Proxy Forwarding

```javascript
import { getExchangeProxyService } from './src/exchange-proxy-service.js';

const service = getExchangeProxyService();
const result = await service.testConnection('binance', {
  apiKey: 'your-api-key',
  secret: 'your-secret'
});

console.log(result.success ? '✅ Proxy working' : '❌ Proxy failed');
```

## 🔒 Security Considerations

1. **Rate Limiting**: Configure rate limits in production
2. **CORS**: Restrict origins in production
3. **API Keys**: Never log or expose API keys/secrets
4. **HTTPS**: Always use HTTPS in production
5. **Validation**: Validate all incoming requests
6. **Monitoring**: Monitor for suspicious activity

## 📄 License

MIT

## 🔗 Related Packages

- `@trading-terminal/request-signer` - Cryptographic signing utilities
- `@trading-terminal/vault` - Encrypted API key storage
