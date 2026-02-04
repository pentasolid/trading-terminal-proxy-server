/**
 * Exchange Proxy Service - Client-Side Signing + Proxy
 *
 * This service signs requests CLIENT-SIDE and sends them through a proxy.
 * The API secret NEVER leaves the browser.
 *
 * Architecture:
 * 1. Browser: Get secret from vault
 * 2. Browser: Sign request with secret
 * 3. Browser: Send { apiKey, params, signature } to proxy (NO SECRET!)
 * 4. Proxy: Forward signed request to exchange
 * 5. Exchange: Verify signature and return data
 */

import { ExchangeSigner } from '@trading-terminal/request-signer';

export class ExchangeProxyService {
  constructor(proxyUrl = 'http://localhost:3001') {
    this.proxyUrl = proxyUrl;
  }

  /**
   * Fetch balance from exchange using client-side signing
   */
  async fetchBalance(exchangeName, apiKeys, testnet = false) {
    try {
      const exchangeId = exchangeName.toLowerCase();

      // Check if it's a Binance variant
      if (exchangeId.startsWith('binance') || exchangeId === 'binance') {
        return await this.fetchBinanceBalance(apiKeys, testnet, exchangeId);
      } else if (exchangeId === 'coinbase') {
        return await this.fetchCoinbaseBalance(apiKeys);
      } else if (exchangeId === 'kraken') {
        return await this.fetchKrakenBalance(apiKeys);
      } else if (exchangeId.startsWith('bybit')) {
        return await this.fetchBybitBalance(apiKeys, testnet, exchangeId);
      } else {
        throw new Error(`Exchange ${exchangeName} not yet supported for proxy`);
      }

    } catch (error) {
      console.error(`Proxy fetch error for ${exchangeName}:`, error);
      return {
        success: false,
        exchange: exchangeName,
        error: error.message,
        timestamp: Date.now()
      };
    }
  }

  /**
   * Fetch Binance balance with client-side signing
   */
  async fetchBinanceBalance(apiKeys, testnet = false, exchangeType = 'binance-spot') {
    console.log('🔐 Signing Binance request client-side...');
    console.log('   Exchange Type:', exchangeType);

    // 1. Prepare signed request (SECRET USED HERE, IN BROWSER)
    const signedRequest = await ExchangeSigner.prepareBinanceRequest(
      '/api/v3/account',
      {},
      apiKeys.apiKey,
      apiKeys.secret // ← Secret used to sign, but NOT sent to server!
    );

    console.log('✅ Request signed. Sending to proxy...');
    console.log('   API Key:', apiKeys.apiKey.substring(0, 10) + '...');
    console.log('   Params:', signedRequest.params);
    console.log('   Signature:', signedRequest.signature.substring(0, 20) + '...');
    console.log('   ⚠️  Secret NOT included in request');

    // 2. Send to proxy (NO SECRET!)
    const response = await fetch(`${this.proxyUrl}/api/proxy/binance/balance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        apiKey: signedRequest.apiKey,
        params: signedRequest.params,
        signature: signedRequest.signature,
        testnet: testnet,
        exchangeType: exchangeType // Pass exchange type to proxy
        // Notice: NO SECRET HERE!
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Proxy error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();

    console.log('✅ Received balance from proxy');

    return {
      success: true,
      exchange: 'binance',
      balance: data,
      timestamp: Date.now()
    };
  }

  /**
   * Fetch Coinbase balance with client-side signing
   */
  async fetchCoinbaseBalance(apiKeys) {
    console.log('🔐 Signing Coinbase request client-side...');

    const signedRequest = await ExchangeSigner.prepareCoinbaseRequest(
      '/accounts',
      'GET',
      '',
      apiKeys.apiKey,
      apiKeys.secret,
      apiKeys.passphrase
    );

    console.log('✅ Request signed. Sending to proxy...');

    const response = await fetch(`${this.proxyUrl}/api/proxy/coinbase/balance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        apiKey: signedRequest.apiKey,
        signature: signedRequest.signature,
        timestamp: signedRequest.timestamp,
        passphrase: apiKeys.passphrase
        // Notice: NO SECRET HERE!
      })
    });

    if (!response.ok) {
      throw new Error(`Proxy error: ${response.status}`);
    }

    const data = await response.json();

    return {
      success: true,
      exchange: 'coinbase',
      balance: data,
      timestamp: Date.now()
    };
  }

  /**
   * Fetch Kraken balance with client-side signing
   */
  async fetchKrakenBalance(apiKeys) {
    console.log('🔐 Signing Kraken request client-side...');

    const signedRequest = await ExchangeSigner.prepareKrakenRequest(
      '/0/private/Balance',
      {},
      apiKeys.apiKey,
      apiKeys.secret
    );

    console.log('✅ Request signed. Sending to proxy...');

    const response = await fetch(`${this.proxyUrl}/api/proxy/kraken/balance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        apiKey: signedRequest.apiKey,
        params: signedRequest.params,
        signature: signedRequest.signature
        // Notice: NO SECRET HERE!
      })
    });

    if (!response.ok) {
      throw new Error(`Proxy error: ${response.status}`);
    }

    const data = await response.json();

    return {
      success: true,
      exchange: 'kraken',
      balance: data,
      timestamp: Date.now()
    };
  }

  /**
   * Fetch Bybit balance (placeholder for future implementation)
   */
  async fetchBybitBalance(apiKeys, testnet = false, exchangeType = 'bybit-spot') {
    throw new Error('Bybit integration coming soon! Currently only Binance is supported.');
  }

  /**
   * Test connection with client-side signing
   */
  async testConnection(exchangeName, apiKeys, testnet = false) {
    try {
      const result = await this.fetchBalance(exchangeName, apiKeys, testnet);
      return {
        success: result.success,
        exchange: exchangeName,
        message: result.success ? 'Connection successful' : result.error,
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        success: false,
        exchange: exchangeName,
        error: error.message,
        timestamp: Date.now()
      };
    }
  }
}

// Singleton
let instance = null;

export function getExchangeProxyService() {
  if (!instance) {
    instance = new ExchangeProxyService();
  }
  return instance;
}
