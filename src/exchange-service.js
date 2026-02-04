/**
 * Exchange Service - CCXT Integration
 *
 * Provides unified interface for interacting with exchanges via CCXT.
 * Handles exchange initialization, connection, and error handling.
 */

// Get CCXT from global scope (loaded from CDN in browser)
// or import it (in Node.js)
const ccxt = typeof window !== 'undefined' ? window.ccxt : await import('ccxt').then(m => m.default);

export class ExchangeService {
  constructor() {
    this.exchanges = new Map(); // Cache of initialized exchange instances
  }

  /**
   * Get list of all supported exchanges
   */
  getSupportedExchanges() {
    // In browser, ccxt.exchanges is an object, not array
    if (Array.isArray(ccxt.exchanges)) {
      return ccxt.exchanges;
    }
    // Browser version - get exchange names from ccxt object
    return Object.keys(ccxt).filter(key => {
      return typeof ccxt[key] === 'function' &&
             key !== 'Exchange' &&
             key.charAt(0) === key.charAt(0).toLowerCase();
    });
  }

  /**
   * Check if exchange is supported
   */
  isExchangeSupported(exchangeName) {
    const exchangeId = exchangeName.toLowerCase();
    // Check if exchange class exists in ccxt
    return typeof ccxt[exchangeId] === 'function';
  }

  /**
   * Initialize exchange instance with API keys
   */
  initializeExchange(exchangeName, apiKeys, options = {}) {
    const exchangeId = exchangeName.toLowerCase();

    if (!this.isExchangeSupported(exchangeId)) {
      throw new Error(`Exchange ${exchangeName} is not supported by CCXT`);
    }

    const exchangeClass = ccxt[exchangeId];

    const config = {
      apiKey: apiKeys.apiKey,
      secret: apiKeys.secret,
      enableRateLimit: true,
      ...options
    };

    // Add passphrase if provided (some exchanges like Coinbase Pro require it)
    if (apiKeys.passphrase) {
      config.password = apiKeys.passphrase;
    }

    // Configure testnet if specified
    if (apiKeys.testnet && exchangeId === 'binance') {
      config.urls = {
        api: {
          public: 'https://testnet.binance.vision/api',
          private: 'https://testnet.binance.vision/api'
        }
      };
      config.hostname = 'testnet.binance.vision';
    }

    const exchange = new exchangeClass(config);

    // Cache the instance (include testnet in cache key)
    const testnetSuffix = apiKeys.testnet ? '-testnet' : '';
    const cacheKey = `${exchangeId}-${apiKeys.apiKey.substring(0, 8)}${testnetSuffix}`;
    this.exchanges.set(cacheKey, exchange);

    return exchange;
  }

  /**
   * Get cached exchange instance or create new one
   */
  getExchange(exchangeName, apiKeys, options = {}) {
    const testnetSuffix = apiKeys.testnet ? '-testnet' : '';
    const cacheKey = `${exchangeName.toLowerCase()}-${apiKeys.apiKey.substring(0, 8)}${testnetSuffix}`;

    if (this.exchanges.has(cacheKey)) {
      return this.exchanges.get(cacheKey);
    }

    return this.initializeExchange(exchangeName, apiKeys, options);
  }

  /**
   * Fetch balance from exchange
   */
  async fetchBalance(exchangeName, apiKeys, options = {}) {
    try {
      const exchange = this.getExchange(exchangeName, apiKeys, options);
      const balance = await exchange.fetchBalance();

      return {
        success: true,
        exchange: exchangeName,
        balance: balance,
        timestamp: Date.now()
      };

    } catch (error) {
      return {
        success: false,
        exchange: exchangeName,
        error: error.message,
        errorType: error.constructor.name,
        timestamp: Date.now()
      };
    }
  }

  /**
   * Fetch ticker (current price) for a symbol
   */
  async fetchTicker(exchangeName, apiKeys, symbol, options = {}) {
    try {
      const exchange = this.getExchange(exchangeName, apiKeys, options);
      const ticker = await exchange.fetchTicker(symbol);

      return {
        success: true,
        exchange: exchangeName,
        symbol: symbol,
        ticker: ticker,
        timestamp: Date.now()
      };

    } catch (error) {
      return {
        success: false,
        exchange: exchangeName,
        symbol: symbol,
        error: error.message,
        errorType: error.constructor.name,
        timestamp: Date.now()
      };
    }
  }

  /**
   * Fetch open orders
   */
  async fetchOpenOrders(exchangeName, apiKeys, symbol = undefined, options = {}) {
    try {
      const exchange = this.getExchange(exchangeName, apiKeys, options);
      const orders = await exchange.fetchOpenOrders(symbol);

      return {
        success: true,
        exchange: exchangeName,
        symbol: symbol,
        orders: orders,
        timestamp: Date.now()
      };

    } catch (error) {
      return {
        success: false,
        exchange: exchangeName,
        symbol: symbol,
        error: error.message,
        errorType: error.constructor.name,
        timestamp: Date.now()
      };
    }
  }

  /**
   * Fetch trading fees
   */
  async fetchTradingFees(exchangeName, apiKeys, options = {}) {
    try {
      const exchange = this.getExchange(exchangeName, apiKeys, options);

      if (!exchange.has['fetchTradingFees']) {
        throw new Error('Exchange does not support fetchTradingFees');
      }

      const fees = await exchange.fetchTradingFees();

      return {
        success: true,
        exchange: exchangeName,
        fees: fees,
        timestamp: Date.now()
      };

    } catch (error) {
      return {
        success: false,
        exchange: exchangeName,
        error: error.message,
        errorType: error.constructor.name,
        timestamp: Date.now()
      };
    }
  }

  /**
   * Test API keys (check if they're valid)
   */
  async testConnection(exchangeName, apiKeys, options = {}) {
    try {
      const exchange = this.getExchange(exchangeName, apiKeys, options);

      // Try to fetch balance as a connection test
      await exchange.fetchBalance();

      return {
        success: true,
        exchange: exchangeName,
        message: 'API keys are valid',
        timestamp: Date.now()
      };

    } catch (error) {
      return {
        success: false,
        exchange: exchangeName,
        error: error.message,
        errorType: error.constructor.name,
        timestamp: Date.now()
      };
    }
  }

  /**
   * Get exchange capabilities
   */
  getExchangeCapabilities(exchangeName) {
    const exchangeId = exchangeName.toLowerCase();

    if (!this.isExchangeSupported(exchangeId)) {
      throw new Error(`Exchange ${exchangeName} is not supported`);
    }

    try {
      const exchangeClass = ccxt[exchangeId];
      const tempExchange = new exchangeClass();

      return {
        exchange: exchangeName,
        has: tempExchange.has || {},
        timeframes: tempExchange.timeframes || {},
        urls: tempExchange.urls || {},
        requiredCredentials: tempExchange.requiredCredentials || {}
      };
    } catch (error) {
      console.error(`Error getting capabilities for ${exchangeName}:`, error);
      return {
        exchange: exchangeName,
        has: {},
        timeframes: {},
        urls: {},
        requiredCredentials: {},
        error: error.message
      };
    }
  }

  /**
   * Clear cached exchange instances
   */
  clearCache() {
    this.exchanges.clear();
  }

  /**
   * Remove specific exchange from cache
   */
  removeFromCache(exchangeName, apiKeyPrefix) {
    const cacheKey = `${exchangeName.toLowerCase()}-${apiKeyPrefix}`;
    this.exchanges.delete(cacheKey);
  }
}

// Singleton instance
let instance = null;

export function getExchangeService() {
  if (!instance) {
    instance = new ExchangeService();
  }
  return instance;
}
