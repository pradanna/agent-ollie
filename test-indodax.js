require('dotenv').config();
const indodaxService = require('./src/services/indodax.service');

async function test() {
  console.log('Testing Indodax API getInfo()...');
  try {
    const info = await indodaxService.getInfo();
    console.log('getInfo OK:', info);
  } catch (e) {
    console.error('getInfo Error:', e.message);
  }
}

test();
