const { chromium } = require('playwright');
const axios = require('axios');
const cheerio = require('cheerio');
const path = require('path');
const fs = require('fs');
const logger = require('../../utils/logger');

/**
 * Search the web using a lightweight Axios+Cheerio approach (Primary)
 * Fallback to Playwright if needed.
 */
const { runCommand } = require('./terminal');

const braveService = require('../brave.service');

/**
 * Search the web using Brave Search API (Primary)
 * Fallback to PowerShell/Bing and Playwright.
 */
async function browserSearch(query) {
  try {
    // 1. Try Brave Search API (Clean & Fast)
    const results = await braveService.search(query);
    if (results && results.length > 0) {
      return { 
        message: `Hasil pencarian (Brave API) untuk "${query}":`, 
        results 
      };
    }
  } catch (err) {
    logger.warn(`Brave Search failed: ${err.message}. Falling back to Windows Native.`);
  }

  // 2. Fallback to PowerShell/Bing (Legacy)
  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  
  try {
    logger.info(`Searching via PowerShell for: ${query}`);
    
    // Gunakan Bing via PowerShell (Gunakan single quote untuk string di PS)
    const psCommand = `
      $url = 'https://www.bing.com/search?q=${encodeURIComponent(query)}';
      $res = Invoke-WebRequest -Uri $url -UserAgent '${userAgent}' -UseBasicParsing;
      $res.Content
    `.replace(/\n/g, ' ');

    const output = await runCommand(`powershell -c "${psCommand}"`);
    const $ = cheerio.load(output.stdout || output);
    let results = extractBingResults($);

    if (results.length > 0) {
      return { message: `Hasil pencarian (Windows Native) untuk "${query}":`, results };
    }

    throw new Error('Tidak ada hasil dari PowerShell');

  } catch (err) {
    logger.warn(`PowerShell search failed: ${err.message}. Trying Playwright as last resort.`);
    return await browserSearchPlaywright(query);
  }
}

function extractGoogleResults($) {
  const results = [];
  $('div.g, div.tF2Cxc').each((i, el) => {
    if (results.length >= 5) return;
    const title = $(el).find('h3').text();
    const link = $(el).find('a').attr('href');
    const snippet = $(el).find('.VwiC3b').text();
    if (title && link) results.push({ title, link, snippet });
  });
  return results;
}

function extractBingResults($) {
  const results = [];
  $('li.b_algo').each((i, el) => {
    if (results.length >= 5) return;
    const title = $(el).find('h2').text();
    const link = $(el).find('a').attr('href');
    const snippet = $(el).find('.b_caption p, .b_snippet').text();
    if (title && link) results.push({ title, link, snippet });
  });
  return results;
}

/**
 * Fallback Playwright search
 */
async function browserSearchPlaywright(query) {
  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ userAgent });
  
  try {
    await page.goto(`https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`, { 
      waitUntil: 'domcontentloaded', 
      timeout: 20000 
    });
    
    const results = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('.result')).slice(0, 5);
      return items.map(el => ({
        title: el.querySelector('.result__title')?.innerText.trim(),
        link: el.querySelector('.result__a')?.href,
        snippet: el.querySelector('.result__snippet')?.innerText.trim()
      })).filter(i => i.title && i.link);
    });

    await browser.close();
    return {
      message: `Hasil pencarian (Fallback) untuk "${query}":`,
      results: results.length > 0 ? results : [{ title: 'Tidak ditemukan hasil', link: '', snippet: 'Coba query lain.' }]
    };
  } catch (err) {
    await browser.close();
    throw new Error(`Semua jalur pencarian gagal: ${err.message}`);
  }
}

/**
 * Extract text content from a URL.
 */
async function browserExtract(url) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const data = await page.evaluate(() => {
      const scripts = document.querySelectorAll('script, style, nav, footer');
      scripts.forEach(s => s.remove());
      return {
        title: document.title,
        content: document.body.innerText.substring(0, 2000)
      };
    });
    await browser.close();
    return {
      message: `Berhasil membaca halaman: ${data.title}`,
      content: data.content
    };
  } catch (err) {
    await browser.close();
    throw new Error(`Gagal membaca halaman: ${err.message}`);
  }
}

/**
 * Take a screenshot of a specific website.
 */
async function browserWebScreenshot(url) {
  const screenshotDir = path.resolve(__dirname, '../../../logs/screenshots');
  if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });
  const filename = `web_${Date.now()}.png`;
  const filePath = path.join(screenshotDir, filename);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.screenshot({ path: filePath });
    await browser.close();
    return { message: `Screenshot website ${url} berhasil diambil ✅`, path: filePath };
  } catch (err) {
    await browser.close();
    throw new Error(`Gagal ambil screenshot web: ${err.message}`);
  }
}

module.exports = { browserSearch, browserExtract, browserWebScreenshot };
