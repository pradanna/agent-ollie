const braveService = require('../src/services/brave.service');
const logger = require('../src/utils/logger');

async function test() {
  try {
    console.log('Testing Brave Search API...');
    const results = await braveService.search('kabar terbaru dari indonesia');
    console.log('Results:');
    console.table(results);
  } catch (err) {
    console.error('Test Failed:', err.message);
  }
}

test();
