/**
 * Balance Service - With Client-Side Signing
 *
 * Integrates vault with proxy service for secure balance retrieval.
 * API secrets NEVER leave the browser.
 */

import { getExchangeProxyService } from './exchange-proxy-service.js';

export class BalanceServiceProxy {
  constructor(vaultManager) {
    this.vaultManager = vaultManager;
    this.proxyService = getExchangeProxyService();
  }

  /**
   * Fetch balances from a single exchange using client-side signing
   * @param {string} userId - User ID
   * @param {string} keyId - Key ID (e.g., "binance.main-account" or just "binance")
   */
  async fetchExchangeBalance(userId, keyId) {
    // Get API keys from vault (includes secret for signing)
    const apiKeys = await this.vaultManager.getExchangeKeys(userId, keyId);

    // Extract exchange name from keyId or use the exchange field
    const exchangeName = apiKeys.exchange || keyId.split('.')[0];

    console.log(`🔐 Fetching ${keyId} balance with client-side signing...`);

    // Use proxy service (signs client-side, secret stays in browser)
    const result = await this.proxyService.fetchBalance(
      exchangeName,
      apiKeys,
      apiKeys.testnet || false
    );

    if (result.success) {
      return {
        exchange: keyId,
        success: true,
        balances: this.processBalance(result.balance),
        raw: result.balance,
        timestamp: result.timestamp
      };
    } else {
      return {
        exchange: keyId,
        success: false,
        error: result.error,
        timestamp: result.timestamp
      };
    }
  }

  /**
   * Fetch balances from all configured exchanges
   */
  async fetchAllBalances(userId) {
    const exchanges = await this.vaultManager.getConfiguredExchanges(userId);

    const promises = exchanges.map(exchange =>
      this.fetchExchangeBalance(userId, exchange)
    );

    const results = await Promise.all(promises);

    return {
      userId: userId,
      exchanges: results,
      summary: this.generateSummary(results),
      timestamp: Date.now()
    };
  }

  /**
   * Process raw balance data
   */
  processBalance(rawBalance) {
    const processed = {
      total: {},
      free: {},
      used: {}
    };

    // Handle Binance Spot format
    if (rawBalance.balances && Array.isArray(rawBalance.balances)) {
      for (const balance of rawBalance.balances) {
        const amount = parseFloat(balance.free) + parseFloat(balance.locked);
        if (amount > 0) {
          processed.total[balance.asset] = amount;
          processed.free[balance.asset] = parseFloat(balance.free);
          processed.used[balance.asset] = parseFloat(balance.locked);
        }
      }
    }
    // Handle Binance Futures format (USDⓈ-M & COIN-M)
    else if (rawBalance.assets && Array.isArray(rawBalance.assets)) {
      for (const asset of rawBalance.assets) {
        const walletBalance = parseFloat(asset.walletBalance || asset.marginBalance || 0);
        const availableBalance = parseFloat(asset.availableBalance || 0);
        const crossUnPnl = parseFloat(asset.crossUnPnl || 0);

        if (walletBalance > 0) {
          processed.total[asset.asset] = walletBalance;
          processed.free[asset.asset] = availableBalance;
          processed.used[asset.asset] = walletBalance - availableBalance;
        }
      }
    }
    // Handle standard CCXT format
    else if (rawBalance.total) {
      for (const [currency, amount] of Object.entries(rawBalance.total)) {
        if (amount > 0) {
          processed.total[currency] = amount;
          processed.free[currency] = rawBalance.free[currency] || 0;
          processed.used[currency] = rawBalance.used[currency] || 0;
        }
      }
    }

    return processed;
  }

  /**
   * Generate portfolio summary
   */
  generateSummary(results) {
    let totalExchanges = 0;
    let successfulExchanges = 0;
    let failedExchanges = 0;
    const allAssets = new Set();
    const assetsByExchange = {};

    for (const result of results) {
      totalExchanges++;

      if (result.success) {
        successfulExchanges++;
        const assets = Object.keys(result.balances.total);
        assetsByExchange[result.exchange] = assets;
        assets.forEach(asset => allAssets.add(asset));
      } else {
        failedExchanges++;
      }
    }

    return {
      totalExchanges,
      successfulExchanges,
      failedExchanges,
      totalUniqueAssets: allAssets.size,
      assetsByExchange
    };
  }

  /**
   * Test connection to an exchange
   */
  async testExchangeConnection(userId, exchangeName) {
    try {
      const apiKeys = await this.vaultManager.getExchangeKeys(userId, exchangeName);
      const result = await this.proxyService.testConnection(
        exchangeName,
        apiKeys,
        apiKeys.testnet || false
      );
      return result;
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

export function getBalanceServiceProxy(vaultManager) {
  return new BalanceServiceProxy(vaultManager);
}
