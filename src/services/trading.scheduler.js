const schedule = require('node-schedule');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');
const indodaxService = require('./indodax.service');
const lmstudioService = require('./lmstudio.service');
const config = require('../config/app');

const STATE_FILE = path.join(__dirname, '..', '..', 'trade_state.json');
const STATE_BACKUP = path.join(__dirname, '..', '..', 'trade_state.backup.json');
const STATE_TEMP = path.join(__dirname, '..', '..', 'trade_state.tmp');

// Default state structure
let state = {
  activeTrades: [], // Array of { pair, buyPrice, maxPriceSeen, amountIdr, amountCoin, timestamp }
  priceHistory: {}, // Map of pair -> array of prices
  volumeHistory: {}, // Map of pair -> array of volumes
};

function loadState() {
  // 1. Coba load dari file utama
  if (fs.existsSync(STATE_FILE)) {
    try {
      const data = fs.readFileSync(STATE_FILE, 'utf8');
      const loaded = JSON.parse(data);
      state = { 
        ...state, 
        ...loaded,
        priceHistory: loaded.priceHistory || {},
        volumeHistory: loaded.volumeHistory || {},
      };
      return; // Sukses
    } catch (err) {
      logger.error('⚠️ trade_state.json CORRUPT, mencoba backup...', { error: err.message });
    }
  }

  // 2. Fallback: Load dari backup
  if (fs.existsSync(STATE_BACKUP)) {
    try {
      const backupData = fs.readFileSync(STATE_BACKUP, 'utf8');
      const loaded = JSON.parse(backupData);
      state = { 
        ...state, 
        ...loaded,
        priceHistory: loaded.priceHistory || {},
        volumeHistory: loaded.volumeHistory || {},
      };
      logger.info('✅ State berhasil di-recover dari backup!');
      // Tulis ulang file utama dari backup
      saveState();
      return;
    } catch (err) {
      logger.error('❌ Backup juga corrupt!', { error: err.message });
    }
  }

  // 3. Jika semua gagal, JANGAN reset state — biarkan state default (kosong)
  // tapi JANGAN panggil saveState() agar tidak menimpa file yang mungkin masih bisa di-recover manual
  logger.warn('⚠️ Tidak ada state yang bisa di-load. Menggunakan state kosong.');
}

function saveState() {
  try {
    const content = JSON.stringify(state, null, 2);
    
    // 1. Backup file lama yang masih valid
    if (fs.existsSync(STATE_FILE)) {
      try {
        const oldData = fs.readFileSync(STATE_FILE, 'utf8');
        JSON.parse(oldData);
        fs.copyFileSync(STATE_FILE, STATE_BACKUP);
      } catch (e) { /* File lama corrupt, skip backup */ }
    }
    
    // 2. Coba atomic rename (Linux/Mac), fallback ke direct write (Windows)
    try {
      fs.writeFileSync(STATE_TEMP, content, 'utf8');
      fs.renameSync(STATE_TEMP, STATE_FILE);
    } catch (renameErr) {
      // Windows: rename gagal jika file dibuka di editor → tulis langsung
      fs.writeFileSync(STATE_FILE, content, 'utf8');
      // Bersihkan temp file
      try { fs.unlinkSync(STATE_TEMP); } catch(e) {}
    }
  } catch (err) {
    logger.error('❌ GAGAL menyimpan trade state!', { error: err.message });
  }
}

// ─── ANALYTICS & UTILS ───────────────────────────────────────────────

function calculateRSI(prices, period = 14) {
  if (!prices || prices.length <= period) return 'Data Tidak Cukup';
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = prices[i] - prices[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < prices.length; i++) {
    const diff = prices[i] - prices[i - 1];
    const gain = diff >= 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return (100 - (100 / (1 + rs))).toFixed(2);
}

function calculateBollingerBands(prices, period = 20, multiplier = 2) {
  if (!prices || prices.length < period) return 'Data Tidak Cukup';
  const slice = prices.slice(-period);
  const sma = slice.reduce((a, b) => a + b, 0) / period;
  const variance = slice.reduce((a, b) => a + Math.pow(b - sma, 2), 0) / period;
  const stdDev = Math.sqrt(variance);
  return {
    upper: (sma + (stdDev * multiplier)).toFixed(2),
    middle: sma.toFixed(2),
    lower: (sma - (stdDev * multiplier)).toFixed(2),
  };
}


async function runTradingCycle() {
  try {
    logger.info('═══ Ollie Trading Cycle Start ═══');
    loadState();
    
    const accountInfo = await indodaxService.getInfo();
    const idrBalance = parseInt(accountInfo.balance.idr, 10);
    const allCoinsBalance = accountInfo.balance;
    
    logger.info(`💰 Saldo IDR: Rp${idrBalance.toLocaleString('id-ID')}`);

    // ═══════════════════════════════════════════════════════════════
    // FASE 0: SINKRONISASI SALDO INDODAX ↔ STATE (self-healing)
    // ═══════════════════════════════════════════════════════════════
    await syncBalanceWithExchange(allCoinsBalance);

    // ═══════════════════════════════════════════════════════════════
    // FASE 1: KELOLA KOIN YANG DIMILIKI (selalu jalan, hemat resource)
    // ═══════════════════════════════════════════════════════════════
    await manageOwnedCoins(allCoinsBalance);

    // ═══════════════════════════════════════════════════════════════
    // FASE 2: CARI PELUANG BELI (hanya jika saldo cukup)
    // ═══════════════════════════════════════════════════════════════
    if (idrBalance >= config.trading.txSize) {
      logger.info(`🔍 Saldo cukup, scanning ${config.trading.pairs.length} pairs...`);
      for (const pair of config.trading.pairs) {
        try {
          await scanPairForBuy(pair, idrBalance, allCoinsBalance);
          // Refresh balance setelah beli
          const refreshed = await indodaxService.getInfo();
          const newBalance = parseInt(refreshed.balance.idr, 10);
          if (newBalance < config.trading.txSize) {
            logger.info('💸 Saldo habis, stop scanning.');
            break;
          }
        } catch (err) {
          logger.error(`Error scanning ${pair}`, { error: err.message });
        }
      }
    } else {
      logger.info('⏳ Saldo < Rp30.000, skip scanning. Hanya kelola koin yang dimiliki.');
    }

    logger.info('═══ Ollie Trading Cycle End ═══');
  } catch (error) {
    logger.error('Error in trading cycle', { error: error.message });
  }
}

// ─── FASE 0: Sinkronisasi saldo Indodax ↔ State ─────────────────────

async function syncBalanceWithExchange(allCoinsBalance) {
  let changed = false;
  
  // Hanya cek koin yang ada di trading pairs
  for (const pair of config.trading.pairs) {
    const coinName = pair.split('_')[0];
    const actualBalance = parseFloat(allCoinsBalance[coinName] || 0);
    const activeTrade = state.activeTrades.find(t => t.pair === pair && t.status === 'active');
    const pendingTrade = state.activeTrades.find(t => t.pair === pair && t.status === 'pending');
    
    // A. Ada koin di Indodax tapi TIDAK ada di state → tambahkan
    if (actualBalance > 0 && !activeTrade && !pendingTrade) {
      try {
        const ticker = await indodaxService.getTicker(pair);
        const currentPrice = parseFloat(ticker.last);
        
        state.activeTrades.push({
          pair,
          buyPrice: currentPrice, // Estimasi harga beli = harga saat ini
          maxPriceSeen: currentPrice,
          amountIdr: Math.floor(actualBalance * currentPrice),
          amountCoin: actualBalance,
          timestamp: Date.now(),
          sellOrderId: null,
          targetSellPrice: null,
          status: 'active',
        });
        changed = true;
        logger.info(`🔄 Sync: ${coinName.toUpperCase()} ditemukan di Indodax (${actualBalance}), ditambahkan ke catatan.`);
      } catch (err) {
        logger.warn(`Sync error for ${pair}`, { error: err.message });
      }
    }
    
    // B. Ada di state tapi TIDAK ada koinnya di Indodax → hapus
    if (actualBalance <= 0 && activeTrade && !activeTrade.sellOrderId) {
      state.activeTrades = state.activeTrades.filter(t => t.timestamp !== activeTrade.timestamp);
      changed = true;
      logger.info(`🧹 Sync: ${coinName.toUpperCase()} saldo 0 di Indodax, dihapus dari catatan.`);
    }
  }
  
  if (changed) {
    saveState();
    logger.info('✅ State berhasil disinkronkan dengan Indodax.');
  }
}

// ─── FASE 1: Kelola koin yang sudah dimiliki ─────────────────────────

async function manageOwnedCoins(allCoinsBalance) {
  // 1A. Cek PENDING buy orders
  const pendingTrades = state.activeTrades.filter(t => t.status === 'pending');
  for (const pending of pendingTrades) {
    await checkPendingOrder(pending);
  }

  // 1B. Kelola koin ACTIVE (yang sudah terisi)
  const activeTrades = state.activeTrades.filter(t => t.status === 'active');
  for (const trade of activeTrades) {
    await manageTrade(trade);
  }
}

async function checkPendingOrder(pending) {
  const pair = pending.pair;
  const coinName = pair.split('_')[0];
  
  try {
    const orderStatus = await indodaxService.getOrder(pair, pending.buyOrderId);
    const filledCoin = parseFloat(orderStatus[`receive_${coinName}`] || orderStatus.filled_amount || 0);
    const filledIdr = parseFloat(orderStatus.filled_idr || 0);
    
    if (filledCoin > 0) {
      // ✅ Order terisi!
      pending.amountCoin = filledCoin;
      pending.amountIdr = filledIdr;
      pending.status = 'active';
      delete pending.buyOrderId;
      saveState();
      
      const tpResult = await placeTakeProfitOrder(pair, pending);
      let tpInfo = tpResult ? `\n🎯 Take-Profit: Rp${tpResult.targetPrice} (+${tpResult.profitPct}%)` : '';
      await notifyWA('BUY FILLED', pair, `💰 Harga: Rp${pending.buyPrice}\n📦 Dapat: ${filledCoin} ${coinName.toUpperCase()}\n💵 Total: Rp${filledIdr}${tpInfo}`);
      logger.info(`✅ Pending BUY ${pair} filled! ${filledCoin} ${coinName}`);
    } else {
      // ⏳ Belum terisi → cek expired (> 10 menit)
      const elapsed = Date.now() - pending.timestamp;
      if (elapsed > 10 * 60 * 1000) {
        try {
          await indodaxService.cancelOrder(pair, pending.buyOrderId, 'buy');
          logger.info(`⏰ Pending BUY ${pair} expired, cancelled.`);
        } catch (cancelErr) {
          if (cancelErr.message.includes('Order not found')) {
            // Cek lagi, mungkin baru terisi
            const recheck = await indodaxService.getOrder(pair, pending.buyOrderId);
            const recheckCoin = parseFloat(recheck[`receive_${coinName}`] || recheck.filled_amount || 0);
            if (recheckCoin > 0) {
              pending.amountCoin = recheckCoin;
              pending.amountIdr = parseFloat(recheck.filled_idr || 0);
              pending.status = 'active';
              delete pending.buyOrderId;
              saveState();
              await placeTakeProfitOrder(pair, pending);
              return;
            }
          }
        }
        state.activeTrades = state.activeTrades.filter(t => t.timestamp !== pending.timestamp);
        saveState();
      }
    }
  } catch (err) {
    logger.warn(`Error checking pending ${pending.buyOrderId}`, { error: err.message });
  }
}

async function manageTrade(trade) {
  const pair = trade.pair;
  const coinName = pair.split('_')[0];
  
  try {
    const ticker = await indodaxService.getTicker(pair);
    const currentPrice = parseFloat(ticker.last);

    // Update price history
    if (!state.priceHistory[pair]) state.priceHistory[pair] = [];
    state.priceHistory[pair].push(currentPrice);
    if (state.priceHistory[pair].length > 50) state.priceHistory[pair].shift();
    saveState();

    // A. SUDAH ADA LIMIT SELL (TP order) → cek status saja
    if (trade.sellOrderId) {
      try {
        const tpStatus = await indodaxService.getOrder(pair, trade.sellOrderId);
        if (tpStatus.status === 'filled') {
          const profit = ((trade.targetSellPrice / trade.buyPrice - 1) * 100).toFixed(2);
          state.activeTrades = state.activeTrades.filter(t => t.timestamp !== trade.timestamp);
          saveState();
          await notifyWA('SELL', pair, `🎯 TAKE-PROFIT TERCAPAI! +${profit}%\n💰 Jual: Rp${trade.targetSellPrice}\n📥 Beli: Rp${trade.buyPrice}\n📝 Sebab: Order Limit Otomatis`);
          logger.info(`🎯 TP filled for ${pair}! +${profit}%`);
          return;
        }
      } catch (tpErr) {
        logger.warn(`Error cek TP ${trade.sellOrderId}`, { error: tpErr.message });
      }

      // Cek STOP LOSS (-5%) — cancel TP lalu jual darurat
      if (currentPrice <= trade.buyPrice * config.trading.stopLoss) {
        logger.warn(`🛑 STOP LOSS for ${pair}: Rp${currentPrice} <= Rp${Math.floor(trade.buyPrice * config.trading.stopLoss)}`);
        try { await indodaxService.cancelOrder(pair, trade.sellOrderId, 'sell'); } catch(e) { /* ignore */ }
        await executeSell(pair, trade, currentPrice, 'STOP LOSS -5%');
      }
      return; // Sudah ada TP, tidak perlu proses lagi
    }

    // B. BELUM ADA LIMIT SELL → pasang TP sekarang!
    logger.info(`📌 ${pair}: belum ada limit sell, memasang TP...`);
    const tpResult = await placeTakeProfitOrder(pair, trade);
    if (tpResult) {
      await notifyWA('TP SET', pair, `🎯 Limit sell dipasang!\n💰 Beli: Rp${trade.buyPrice}\n📈 Target: Rp${tpResult.targetPrice} (+${tpResult.profitPct}%)`);
    }

    // Tetap cek stop loss meskipun belum ada TP
    if (currentPrice <= trade.buyPrice * config.trading.stopLoss) {
      logger.warn(`🛑 STOP LOSS for ${pair}: cut loss!`);
      await executeSell(pair, trade, currentPrice, 'STOP LOSS -5%');
    }
  } catch (err) {
    logger.error(`Error managing ${pair}`, { error: err.message });
  }
}

// ─── FASE 2: Scan pair untuk peluang beli ────────────────────────────

async function scanPairForBuy(pair, currentIdrBalance, allCoinsBalance) {
  const ticker = await indodaxService.getTicker(pair);
  const trades = await indodaxService.getTrades(pair);
  const currentPrice = parseFloat(ticker.last);
  const coinName = pair.split('_')[0];
  const coinBalance = parseFloat(allCoinsBalance[coinName] || 0);

  // Update history
  if (!state.priceHistory[pair]) state.priceHistory[pair] = [];
  state.priceHistory[pair].push(currentPrice);
  if (state.priceHistory[pair].length > 50) state.priceHistory[pair].shift();

  if (!state.volumeHistory[pair]) state.volumeHistory[pair] = [];
  const recentVolume = Array.isArray(trades) ? trades.reduce((sum, t) => sum + parseFloat(t.amount || 0), 0) : 0;
  state.volumeHistory[pair].push(recentVolume);
  if (state.volumeHistory[pair].length > 50) state.volumeHistory[pair].shift();
  saveState();

  // Technical Analysis
  const rsi = calculateRSI(state.priceHistory[pair], 14);
  const bb = calculateBollingerBands(state.priceHistory[pair], 20);

  let bbPos = 'N/A';
  if (typeof bb === 'object') {
    const lower = parseFloat(bb.lower);
    const upper = parseFloat(bb.upper);
    const discountZone = lower * 1.015; // Toleransi 1.5% di atas Lower Band = "masih murah"
    
    if (currentPrice <= discountZone) {
      bbPos = 'DEKAT/DI BAWAH LOWER BAND (ZONA DISCOUNT)';
    } else if (currentPrice >= upper) {
      bbPos = 'DI ATAS UPPER BAND (MAHAL)';
    } else {
      bbPos = 'DI AREA NORMAL';
    }
  }

  const prompt = `
Ollie, Analis Trading Pro. Analisa koin ${pair.toUpperCase()}:
- Harga: Rp${currentPrice}
- Posisi BB: ${bbPos} (Lower: ${bb.lower}, Middle: ${bb.middle}, Upper: ${bb.upper})
- RSI: ${rsi}
- Volume Terakhir: ${recentVolume}
- Saldo: Rp${currentIdrBalance}

ATURAN KETAT:
1. BUY hanya jika RSI < 40 DAN harga dekat/di bawah Lower Band. JANGAN BELI DI PUCUK!
2. Abaikan volume tinggi jika harga sudah terlanjur naik tinggi (FOMO).
3. Jawab JSON murni: {"action": "BUY"|"HOLD", "reason": "alasan teknikal singkat"}
  `;

  try {
    const llmResponse = await lmstudioService.chat([{ role: 'user', content: prompt }], { temperature: 0.1 });
    const decision = JSON.parse(llmResponse.choices[0].message.content.trim().replace(/```json/g, '').replace(/```/g, ''));

    if (decision.action === 'BUY') {
      logger.info(`🟢 AI BUY signal for ${pair}: ${decision.reason}`);
      await executeBuy(pair, currentPrice, decision.reason);
    } else {
      logger.info(`⏸️ ${pair}: ${decision.reason}`);
    }
  } catch (err) {
    logger.error(`AI Decision failed for ${pair}`, { error: err.message });
  }
}


async function executeBuy(pair, price, reason) {
  try {
    const coinName = pair.split('_')[0];
    // Indodax limit order membutuhkan jumlah koin, bukan IDR
    let coinAmount = config.trading.txSize / price;
    // Koin murah (harga < 1 IDR, misal PEPE) harus integer, sisanya 8 desimal
    coinAmount = price < 1 ? Math.floor(coinAmount) : parseFloat(coinAmount.toFixed(8));
    const tradeRes = await indodaxService.trade(pair, 'buy', price, coinAmount, coinName);
    const orderId = tradeRes.order_id;
    
    // NON-BLOCKING: Simpan sebagai pending, jangan tunggu
    // Order akan dicek di siklus berikutnya
    state.activeTrades.push({
      pair,
      buyPrice: price,
      maxPriceSeen: price,
      amountIdr: 0, // Belum tahu, akan diupdate saat filled
      amountCoin: 0, // Belum tahu, akan diupdate saat filled
      timestamp: Date.now(),
      sellOrderId: null,
      targetSellPrice: null,
      buyOrderId: orderId, // PENDING — belum terisi
      status: 'pending',
    });
    saveState();
    
    await notifyWA('BUY ORDER', pair, `📝 Order beli dipasang!\n💰 Harga: Rp${price}\n📦 Target: ${coinAmount} ${coinName.toUpperCase()}\n💵 Budget: Rp${config.trading.txSize}\n📝 Sebab: ${reason}\n⏳ Menunggu terisi...`);
    
    logger.info(`BUY order placed for ${pair}: #${orderId} @ Rp${price}, ${coinAmount} ${coinName}`);
  } catch (err) {
    logger.error(`Execute BUY failed for ${pair}`, { error: err.message });
  }
}
/**
 * Hitung target take-profit berdasarkan analisis AI
 * Minimum profit: 1.5% | Maximum profit: 10% (untuk mencegah target gila)
 */
async function calculateTakeProfit(buyPrice, pair) {
  const bb = calculateBollingerBands(state.priceHistory[pair], 20);
  const rsi = calculateRSI(state.priceHistory[pair], 14);
  const MIN_PCT = 1.5;
  const MAX_PCT = 10;
  
  function priceFromPct(pct) {
    const raw = buyPrice * (1 + pct / 100);
    // Koin sub-rupiah (PEPE): max 6 desimal | Koin normal: bulatkan ke atas
    return buyPrice < 1 ? parseFloat(raw.toFixed(6)) : Math.ceil(raw);
  }
  
  try {
    const bbInfo = typeof bb === 'object' 
      ? `Lower: ${bb.lower}, Middle: ${bb.middle}, Upper: ${bb.upper}` 
      : 'Data belum cukup';
    
    const prompt = `
Ollie, tentukan target take-profit untuk ${pair.toUpperCase()}:
- Harga Beli: Rp${buyPrice}
- RSI: ${rsi}
- Bollinger Bands: ${bbInfo}

Analisa dan tentukan target profit yang REALISTIS (antara 1.5% - 10%):
- Jika momentum kuat (RSI rendah, harga di lower band) → target 5-10%
- Jika kondisi normal → target 2-4%  
- Jika kondisi kurang bagus → target minimum 1.5%

Jawab JSON murni: {"target_percent": angka, "reason": "alasan singkat"}
Contoh: {"target_percent": 3.5, "reason": "RSI rendah, momentum bullish kuat"}
    `;
    
    const llmResponse = await lmstudioService.chat([{ role: 'user', content: prompt }], { temperature: 0.1 });
    const result = JSON.parse(llmResponse.choices[0].message.content.trim().replace(/```json/g, '').replace(/```/g, ''));
    
    // Clamp antara MIN_PCT dan MAX_PCT
    const rawPct = parseFloat(result.target_percent) || MIN_PCT;
    const targetPct = Math.min(Math.max(rawPct, MIN_PCT), MAX_PCT);
    const aiTarget = priceFromPct(targetPct);
    
    logger.info(`🧠 AI TP ${pair}: +${targetPct}% → Rp${aiTarget} (${result.reason})`);
    return aiTarget;
  } catch (err) {
    // Fallback ke kalkulasi teknikal jika AI gagal
    logger.warn(`AI TP failed for ${pair}, using technical fallback`, { error: err.message });
    
    if (typeof bb === 'object') {
      const upperBand = parseFloat(bb.upper);
      const distancePct = ((upperBand - buyPrice) / buyPrice) * 100 * 0.7;
      const smartPct = Math.min(Math.max(distancePct, MIN_PCT), MAX_PCT);
      return priceFromPct(smartPct);
    }
    
    return priceFromPct(MIN_PCT);
  }
}

/**
 * Pasang limit sell order (take-profit) langsung setelah beli
 */
async function placeTakeProfitOrder(pair, trade) {
  try {
    const targetPrice = await calculateTakeProfit(trade.buyPrice, pair);
    const coinName = pair.split('_')[0];
    const profitPct = ((targetPrice / trade.buyPrice - 1) * 100).toFixed(2);
    
    // Cek saldo aktual
    const info = await indodaxService.getInfo();
    const actualBalance = parseFloat(info.balance[coinName] || 0);
    
    if (actualBalance <= 0) {
      logger.warn(`🎯 TP ${pair}: saldo ${coinName} = 0, skip TP.`);
      return null;
    }
    
    let sellAmount = Math.min(trade.amountCoin, actualBalance);
    // Koin murah harus integer
    if (targetPrice < 1) sellAmount = Math.floor(sellAmount);
    
    logger.info(`🎯 Placing Take-Profit for ${pair}: sell ${sellAmount} ${coinName} @ Rp${targetPrice} (+${profitPct}%)`);
    
    const sellRes = await indodaxService.trade(pair, 'sell', targetPrice, sellAmount, coinName);
    const sellOrderId = sellRes.order_id;
    
    // Update trade state with sell order info
    trade.sellOrderId = sellOrderId;
    trade.targetSellPrice = targetPrice;
    saveState();
    
    logger.info(`✅ Take-Profit order placed: ${pair} #${sellOrderId} @ Rp${targetPrice}`);
    return { targetPrice, profitPct, orderId: sellOrderId };
  } catch (err) {
    logger.error(`Failed to place Take-Profit for ${pair}`, { error: err.message });
    return null;
  }
}

async function executeSell(pair, trade, price, reason) {
  try {
    const coinName = pair.split('_')[0];
    const ticker = await indodaxService.getTicker(pair);
    const sellPrice = parseFloat(ticker.last);
    
    // Cek saldo aktual sebelum jual
    const info = await indodaxService.getInfo();
    const actualBalance = parseFloat(info.balance[coinName] || 0);
    
    if (actualBalance <= 0) {
      // Koin sudah tidak ada → bersihkan dari state
      logger.warn(`🧹 ${pair}: saldo ${coinName} = 0, hapus dari catatan.`);
      state.activeTrades = state.activeTrades.filter(t => t.timestamp !== trade.timestamp);
      saveState();
      return;
    }
    
    // Gunakan saldo aktual (lebih aman dari catatan yang mungkin basi)
    let sellAmount = Math.min(trade.amountCoin, actualBalance);
    // Koin murah harus integer
    if (sellPrice < 1) sellAmount = Math.floor(sellAmount);

    await indodaxService.trade(pair, 'sell', sellPrice, sellAmount, coinName);
    
    const profit = ((sellPrice / trade.buyPrice - 1) * 100).toFixed(2);
    state.activeTrades = state.activeTrades.filter(t => t.timestamp !== trade.timestamp);
    saveState();
    
    await notifyWA('SELL', pair, `🚀 PROFIT ${profit}%\n💰 Jual: Rp${sellPrice}\n📦 Jumlah: ${sellAmount} ${coinName.toUpperCase()}\n📥 Beli: Rp${trade.buyPrice}\n📝 Sebab: ${reason}`);
  } catch (err) {
    logger.error(`Execute SELL failed for ${pair}`, { error: err.message });
  }
}

async function notifyWA(action, pair, details) {
  try {
    const waService = require('./whatsapp.service');
    const target = config.whatsapp.ownerPhone || config.whatsapp.ownerId;
    if (waService.client && target) {
      const jid = target.includes('@') ? target : `${target.replace(/[^0-9]/g, '')}@s.whatsapp.net`;
      await waService.sendMessage(jid, `*[TRADING OLLIE 2.0]*\n✅ ${action} ${pair.toUpperCase()}\n\n${details}`);
    }
  } catch (err) {
    logger.error('WA Notification failed', { error: err.message });
  }
}

async function manualSell(pair) {
  loadState();
  const pairLower = pair.toLowerCase();
  const coinName = pairLower.split('_')[0];
  const pairTrades = state.activeTrades.filter(t => t.pair.toLowerCase() === pairLower);
  
  if (pairTrades.length > 0) {
    // Jual dari catatan Ollie (ada history beli)
    for (const trade of pairTrades) {
      if (trade.sellOrderId) {
        try { await indodaxService.cancelOrder(pairLower, trade.sellOrderId, 'sell'); } catch(e) { /* ignore */ }
      }
      const ticker = await indodaxService.getTicker(pairLower);
      const currentPrice = parseFloat(ticker.last);
      await executeSell(pairLower, trade, currentPrice, 'INSTRUKSI MANUAL KAPTEN');
    }
    return { message: `Berhasil menjual semua aset ${pair.toUpperCase()} Kapten.` };
  }
  
  // Fallback: Cek saldo langsung di Indodax (koin dibeli manual / tidak tercatat)
  const info = await indodaxService.getInfo();
  const coinBalance = parseFloat(info.balance[coinName] || 0);
  
  if (coinBalance <= 0) {
    throw new Error(`Kapten tidak memiliki aset ${coinName.toUpperCase()} di Indodax.`);
  }
  
  const ticker = await indodaxService.getTicker(pairLower);
  const sellPrice = parseFloat(ticker.last);
  
  await indodaxService.trade(pairLower, 'sell', sellPrice, coinBalance, coinName);
  
  await notifyWA('SELL', pairLower, `💰 Jual: Rp${sellPrice}\n📦 Jumlah: ${coinBalance} ${coinName.toUpperCase()}\n💵 Est: Rp${Math.floor(sellPrice * coinBalance).toLocaleString('id-ID')}\n📝 Sebab: INSTRUKSI MANUAL KAPTEN`);
  
  return { message: `Berhasil menjual ${coinBalance} ${coinName.toUpperCase()} di harga Rp${sellPrice}.` };
}

function startScheduler() {
  runTradingCycle();
  schedule.scheduleJob('*/15 * * * *', runTradingCycle);
  logger.info('Ollie 2.0 Scheduler Online.');
}

module.exports = { startScheduler, runTradingCycle, manualSell };
