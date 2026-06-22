/**
 * Brave Search Service
 * Provides web search capabilities using the Brave Search API.
 */

const axios = require('axios');
const config = require('../config/app');
const logger = require('../utils/logger');

const BRAVE_API_URL = 'https://api.search.brave.com/res/v1/web/search';

/**
 * Search the web using Brave Search API.
 * 
 * @param {string} query - The search query
 * @param {number} count - Number of results to return (default: 5)
 * @returns {Promise<Array>} - Array of search results
 */
async function search(query, count = 5) {
  if (!config.brave.apiKey) {
    throw new Error('BRAVE_API_KEY is not configured in .env');
  }

  try {
    logger.info(`Brave Search: ${query}`);
    
    const response = await axios.get(BRAVE_API_URL, {
      params: {
        q: query,
        count: count,
      },
      headers: {
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip',
        'X-Subscription-Token': config.brave.apiKey,
      },
    });

    const results = response.data.web?.results || [];
    
    return results.map(item => ({
      title: item.title,
      link: item.url,
      snippet: item.description,
      source: 'Brave Search'
    }));
  } catch (err) {
    logger.error('Brave Search API error', { 
      message: err.message, 
      status: err.response?.status,
      data: err.response?.data 
    });
    throw new Error(`Brave Search failed: ${err.message}`);
  }
}

module.exports = {
  search,
};
