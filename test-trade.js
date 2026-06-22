require('dotenv').config();
const { runTradingCycle } = require('./src/services/trading.scheduler');
const { initWhatsApp } = require('./src/services/whatsapp.service');

async function test() {
  console.log('🚀 Menjalankan simulasi Trading Cycle Ollie secara manual...');
  
  try {
    // Inisialisasi WhatsApp agar Ollie bisa kirim pesan
    await initWhatsApp();
    console.log('✅ WhatsApp service initialized.');

    // Jalankan siklus trading tanpa menunggu cron 15 menit
    await runTradingCycle();
    console.log('✅ Trading cycle selesai dieksekusi. Cek terminal & WhatsApp kamu!');
    
    // Beri waktu 5 detik agar pesan WA terkirim sebelum exit
    setTimeout(() => {
      process.exit(0);
    }, 5000);

  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

test();
