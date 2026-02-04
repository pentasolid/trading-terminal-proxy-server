/**
 * Proxy Server - Dumb Forwarder
 *
 * This server ONLY forwards pre-signed requests to exchanges.
 * It NEVER sees API secrets - only signatures.
 *
 * Security Model:
 * - Receives: { apiKey, params, signature }
 * - Does NOT have: secret
 * - Cannot: Generate signatures
 * - Cannot: Trade without valid signature from client
 * - Forwards: Signed request to exchange
 * - Returns: Exchange response
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fetch from 'node-fetch';

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:8080'],
  credentials: true
}));

// Body parsing
app.use(express.json());

// Request logging
app.use((req, res, next) => {
  console.log(`\n${req.method} ${req.path}`);
  console.log('Body:', JSON.stringify(req.body, null, 2));
  next();
});

// ============================================
// Health Check
// ============================================

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Proxy server is running',
    security: 'This server NEVER sees API secrets - only signatures',
    timestamp: Date.now()
  });
});

// ============================================
// Binance Proxy
// ============================================

app.post('/api/proxy/binance/balance', async (req, res) => {
  try {
    const { apiKey, params, signature, testnet, exchangeType } = req.body;

    console.log('📦 Forwarding Binance request...');
    console.log('   API Key:', apiKey?.substring(0, 10) + '...');
    console.log('   Signature:', signature?.substring(0, 20) + '...');
    console.log('   Params:', params);
    console.log('   Exchange Type:', exchangeType);
    console.log('   Testnet:', testnet);
    console.log('   ⚠️  NO SECRET RECEIVED (as expected)');

    // Determine API URL based on exchange type
    let baseUrl, endpoint;

    if (exchangeType === 'binance-futures' || exchangeType === 'futures') {
      // USDⓈ-M Futures
      baseUrl = testnet ? 'https://testnet.binancefuture.com' : 'https://fapi.binance.com';
      endpoint = '/fapi/v2/account';
    } else if (exchangeType === 'binance-coin-futures' || exchangeType === 'coin-futures') {
      // COIN-M Futures
      baseUrl = testnet ? 'https://testnet.binancefuture.com' : 'https://dapi.binance.com';
      endpoint = '/dapi/v1/account';
    } else {
      // Spot (default)
      baseUrl = testnet ? 'https://testnet.binance.vision' : 'https://api.binance.com';
      endpoint = '/api/v3/account';
    }

    // Build query string with signature
    // CRITICAL: Must use SAME ordering as client-side (alphabetical)
    // The signature is tied to the exact query string format
    const sortedKeys = Object.keys(params).sort();
    const queryPairs = sortedKeys.map(key => `${key}=${encodeURIComponent(params[key])}`);
    const queryString = queryPairs.join('&');
    const url = `${baseUrl}${endpoint}?${queryString}&signature=${signature}`;

    console.log('   Query string (sorted):', queryString);
    console.log('   Full URL:', url);

    // Forward request to Binance
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-MBX-APIKEY': apiKey,
        'Content-Type': 'application/json'
      }
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('❌ Binance error:', data);
      return res.status(response.status).json({
        error: data.msg || 'Binance API error',
        code: data.code
      });
    }

    console.log('✅ Balance retrieved successfully');

    res.json(data);

  } catch (error) {
    console.error('❌ Proxy error:', error);
    res.status(500).json({
      error: error.message
    });
  }
});

// ============================================
// Coinbase Proxy
// ============================================

app.post('/api/proxy/coinbase/balance', async (req, res) => {
  try {
    const { apiKey, signature, timestamp, passphrase } = req.body;

    console.log('📦 Forwarding Coinbase request...');
    console.log('   API Key:', apiKey?.substring(0, 10) + '...');
    console.log('   ⚠️  NO SECRET RECEIVED (as expected)');

    const url = 'https://api.pro.coinbase.com/accounts';

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'CB-ACCESS-KEY': apiKey,
        'CB-ACCESS-SIGN': signature,
        'CB-ACCESS-TIMESTAMP': timestamp,
        'CB-ACCESS-PASSPHRASE': passphrase,
        'Content-Type': 'application/json'
      }
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('❌ Coinbase error:', data);
      return res.status(response.status).json({
        error: data.message || 'Coinbase API error'
      });
    }

    console.log('✅ Balance retrieved successfully');

    res.json(data);

  } catch (error) {
    console.error('❌ Proxy error:', error);
    res.status(500).json({
      error: error.message
    });
  }
});

// ============================================
// Kraken Proxy
// ============================================

app.post('/api/proxy/kraken/balance', async (req, res) => {
  try {
    const { apiKey, params, signature } = req.body;

    console.log('📦 Forwarding Kraken request...');
    console.log('   API Key:', apiKey?.substring(0, 10) + '...');
    console.log('   ⚠️  NO SECRET RECEIVED (as expected)');

    const url = 'https://api.kraken.com/0/private/Balance';

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'API-Key': apiKey,
        'API-Sign': signature,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams(params).toString()
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('❌ Kraken error:', data);
      return res.status(response.status).json({
        error: data.error || 'Kraken API error'
      });
    }

    console.log('✅ Balance retrieved successfully');

    res.json(data);

  } catch (error) {
    console.error('❌ Proxy error:', error);
    res.status(500).json({
      error: error.message
    });
  }
});

// ============================================
// Error Handling
// ============================================

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    error: err.message || 'Internal server error'
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: 'Endpoint not found'
  });
});

// ============================================
// Start Server
// ============================================

app.listen(PORT, () => {
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║                                                        ║');
  console.log('║     Trading Terminal - Proxy Server                   ║');
  console.log('║     Client-Side Signing Architecture                  ║');
  console.log('║                                                        ║');
  console.log('╚════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(`🚀 Proxy server running on port ${PORT}`);
  console.log('');
  console.log('🔐 Security Model:');
  console.log('   • This server NEVER receives API secrets');
  console.log('   • Clients sign requests with secrets (in browser)');
  console.log('   • This server only forwards signed requests');
  console.log('   • Cannot generate signatures without client');
  console.log('');
  console.log('📡 Endpoints:');
  console.log('   POST /api/proxy/binance/balance');
  console.log('   POST /api/proxy/coinbase/balance');
  console.log('   POST /api/proxy/kraken/balance');
  console.log('');
  console.log('Press Ctrl+C to stop');
  console.log('');
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server...');
  process.exit(0);
});
