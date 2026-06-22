const axios = require('axios');
const crypto = require('crypto');
const qs = require('querystring');
const config = require('../config/app');
const logger = require('../utils/logger');

class IndodaxService {
  constructor() {
    this.key = config.indodax.key ? config.indodax.key.trim() : '';
    this.secret = config.indodax.secret ? config.indodax.secret.trim() : '';
    this.publicUrl = 'https://indodax.com/api';
    this.privateUrl = 'https://indodax.com/tapi';
  }

  async getTicker(pair) {
    try {
      const publicPair = pair.replace('_', '');
      const response = await axios.get(`${this.publicUrl}/ticker/${publicPair}`);
      return response.data.ticker;
    } catch (error) {
      logger.error(`Indodax getTicker error for ${pair}`, { error: error.message });
      throw error;
    }
  }

  async getSummaries() {
    try {
      const response = await axios.get(`${this.publicUrl}/summaries`);
      return response.data;
    } catch (error) {
      logger.error('Indodax getSummaries error', { error: error.message });
      throw error;
    }
  }

  async getDepth(pair) {
    try {
      const publicPair = pair.replace('_', '');
      const response = await axios.get(`${this.publicUrl}/depth/${publicPair}`);
      return response.data;
    } catch (error) {
      logger.error(`Indodax getDepth error for ${pair}`, { error: error.message });
      throw error;
    }
  }

  async getTrades(pair) {
    try {
      const publicPair = pair.replace('_', '');
      const response = await axios.get(`${this.publicUrl}/trades/${publicPair}`);
      return response.data;
    } catch (error) {
      logger.error(`Indodax getTrades error for ${pair}`, { error: error.message });
      throw error;
    }
  }

  async syncTime() {
    if (!this.timeOffset || Date.now() - this.lastSyncTime > 300000) { // Sync every 5 mins
      try {
        const response = await axios.get(`${this.publicUrl}/server_time`);
        const serverTimeMs = response.data.server_time; // /api/server_time returns milliseconds
        this.timeOffset = serverTimeMs - Date.now();
        this.lastSyncTime = Date.now();
      } catch (e) {
        // Fallback if server_time endpoint fails, try to use ticker
        try {
          const response = await axios.get(`${this.publicUrl}/ticker/btc_idr`);
          const serverTimeMs = response.data.ticker.server_time * 1000; // Ticker is in seconds
          this.timeOffset = serverTimeMs - Date.now();
          this.lastSyncTime = Date.now();
        } catch (err) {
          this.timeOffset = 0; // If all fails, use 0
        }
      }
    }
  }

  async callPrivateApi(method, params = {}) {
    if (!this.key || !this.secret) {
      throw new Error('Indodax API key or secret is missing. "Heh, masukin dulu API Secret di .env! Modal nekat doang mau trading!"');
    }

    await this.syncTime();
    
    const data = {
      method,
      timestamp: Date.now() + (this.timeOffset || 0),
      ...params,
    };

    const postData = qs.stringify(data);
    const sign = crypto.createHmac('sha512', this.secret).update(postData).digest('hex');

    try {
      const response = await axios.post(this.privateUrl, postData, {
        headers: {
          'Key': this.key,
          'Sign': sign,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });

      if (response.data.success === 1) {
        return response.data.return;
      } else {
        const errMsg = response.data.error || 'Unknown error';
        // Error yang umum/wajar cukup WARN, bukan ERROR
        const knownErrors = ['order not found', 'insufficient'];
        const isKnown = knownErrors.some(e => errMsg.toLowerCase().includes(e));
        if (isKnown) {
          logger.warn(`Indodax API (${method}): ${errMsg}`);
        } else {
          logger.error(`Indodax Private API error (${method})`, { response: response.data });
        }
        throw new Error(`Indodax API Error: ${errMsg}`);
      }
    } catch (error) {
      // Jangan double-log jika sudah dilog di atas
      if (!error.message.startsWith('Indodax API Error:')) {
        logger.error(`Indodax Private API network error (${method})`, { error: error.message });
      }
      throw error;
    }
  }

  async getInfo() {
    return this.callPrivateApi('getInfo');
  }

  async trade(pair, type, price, amount, currency = 'idr', orderType = 'limit') {
    const params = {
      pair,
      type,
      price,
      order_type: orderType,
    };
    params[currency] = amount;
    return this.callPrivateApi('trade', params);
  }

  async getOrder(pair, order_id) {
    return this.callPrivateApi('getOrder', { pair, order_id });
  }

  async cancelOrder(pair, order_id, type) {
    return this.callPrivateApi('cancelOrder', { pair, order_id, type });
  }

  async getOpenOrders(pair) {
    return this.callPrivateApi('openOrders', { pair });
  }
}

module.exports = new IndodaxService();
