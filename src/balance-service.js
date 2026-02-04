/**
 * Balance Service - Portfolio Management
 *
 * Integrates vault with exchange service to fetch and aggregate balances
 * across multiple exchanges securely.
 */

import { getExchangeService } from './exchange-service.js';

export class BalanceService {
  constructor(vaultManager) {
    this.vaultManager = vaultManager;
    this.exchangeService = getExchangeService();
  }

  /**
   * Fetch balances from a single exchange
   */
  async fetchExchangeBalance(userId, exchangeName) {
    // Get API keys from vault
    const apiKeys = await this.vaultManager.getExchangeKeys(userId, exchangeName);

    // Fetch balance using exchange service
    const result = await this.exchangeService.fetchBalance(exchangeName, apiKeys);

    if (result.success) {
      // Process and clean up balance data
      return {
        exchange: exchangeName,
        success: true,
        balances: this.processBalance(result.balance),
        raw: result.balance,
        timestamp: result.timestamp
      };
    } else {
      return {
        exchange: exchangeName,
        success: false,
        error: result.error,
        errorType: result.errorType,
        timestamp: result.timestamp
      };
    }
  }

  /**
   * Fetch balances from all configured exchanges
   */
  async fetchAllBalances(userId) {
    // Get list of configured exchanges from vault
    const exchanges = await this.vaultManager.getConfiguredExchanges(userId);

    // Fetch balances from all exchanges in parallel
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
   * Process raw balance data from CCXT
   */
  processBalance(rawBalance) {
    const processed = {
      total: {},
      free: {},
      used: {}
    };

    // Extract non-zero balances
    for (const [currency, amount] of Object.entries(rawBalance.total || {})) {
      if (amount > 0) {
        processed.total[currency] = amount;
        processed.free[currency] = rawBalance.free[currency] || 0;
        processed.used[currency] = rawBalance.used[currency] || 0;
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
   * Get aggregated portfolio (sum across all exchanges)
   */
  async getAggregatedPortfolio(userId) {
    const allBalances = await this.fetchAllBalances(userId);
    const aggregated = {};

    for (const exchangeResult of allBalances.exchanges) {
      if (!exchangeResult.success) continue;

      for (const [currency, amount] of Object.entries(exchangeResult.balances.total)) {
        if (!aggregated[currency]) {
          aggregated[currency] = {
            total: 0,
            exchanges: []
          };
        }

        aggregated[currency].total += amount;
        aggregated[currency].exchanges.push({
          exchange: exchangeResult.exchange,
          amount: amount,
          free: exchangeResult.balances.free[currency],
          used: exchangeResult.balances.used[currency]
        });
      }
    }

    return {
      userId: userId,
      aggregated: aggregated,
      exchangeResults: allBalances.exchanges,
      summary: allBalances.summary,
      timestamp: Date.now()
    };
  }

  /**
   * Get balance for specific asset across all exchanges
   */
  async getAssetBalance(userId, asset) {
    const allBalances = await this.fetchAllBalances(userId);
    const assetBalance = {
      asset: asset.toUpperCase(),
      total: 0,
      byExchange: []
    };

    for (const exchangeResult of allBalances.exchanges) {
      if (!exchangeResult.success) continue;

      const amount = exchangeResult.balances.total[asset.toUpperCase()];
      if (amount && amount > 0) {
        assetBalance.total += amount;
        assetBalance.byExchange.push({
          exchange: exchangeResult.exchange,
          amount: amount,
          free: exchangeResult.balances.free[asset.toUpperCase()],
          used: exchangeResult.balances.used[asset.toUpperCase()]
        });
      }
    }

    return assetBalance;
  }

  /**
   * Test connection to an exchange
   */
  async testExchangeConnection(userId, exchangeName) {
    try {
      const apiKeys = await this.vaultManager.getExchangeKeys(userId, exchangeName);
      const result = await this.exchangeService.testConnection(exchangeName, apiKeys);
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

  /**
   * Format balances for display
   */
  formatBalances(balances, options = {}) {
    const {
      minAmount = 0,
      sortBy = 'total', // 'total', 'free', 'used', 'currency'
      order = 'desc'
    } = options;

    const formatted = [];

    for (const [currency, data] of Object.entries(balances.total)) {
      if (data >= minAmount) {
        formatted.push({
          currency: currency,
          total: data,
          free: balances.free[currency] || 0,
          used: balances.used[currency] || 0
        });
      }
    }

    // Sort
    formatted.sort((a, b) => {
      if (sortBy === 'currency') {
        return order === 'asc'
          ? a.currency.localeCompare(b.currency)
          : b.currency.localeCompare(a.currency);
      }

      return order === 'asc'
        ? a[sortBy] - b[sortBy]
        : b[sortBy] - a[sortBy];
    });

    return formatted;
  }
}

export function getBalanceService(vaultManager) {
  return new BalanceService(vaultManager);
}
