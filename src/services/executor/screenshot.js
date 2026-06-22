const fs = require('fs');
const path = require('path');
const screenshot = require('screenshot-desktop');
const logger = require('../../utils/logger');

/**
 * Take a screenshot of the primary desktop.
 */
async function takeScreenshot() {
  const screenshotDir = path.resolve(__dirname, '../../../logs/screenshots');
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  const filename = `screenshot_${Date.now()}.png`;
  const filePath = path.join(screenshotDir, filename);

  const imgBuffer = await screenshot({ format: 'png' });
  fs.writeFileSync(filePath, imgBuffer);
  
  return {
    message: `Screenshot berhasil diambil ✅`,
    path: filePath
  };
}

/**
 * Take a screenshot of all connected displays.
 */
async function takeAllScreenshots() {
  const screenshotDir = path.resolve(__dirname, '../../../logs/screenshots');
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  const displays = await screenshot.listDisplays();
  const results = [];

  for (let i = 0; i < displays.length; i++) {
    const filename = `screenshot_display_${i}_${Date.now()}.png`;
    const filePath = path.join(screenshotDir, filename);
    
    // Capture specific display
    const imgBuffer = await screenshot({ screen: displays[i].id, format: 'png' });
    fs.writeFileSync(filePath, imgBuffer);
    
    results.push({
      id: displays[i].id,
      name: displays[i].name || `Monitor ${i + 1}`,
      path: filePath
    });
  }

  return results;
}

module.exports = { takeScreenshot, takeAllScreenshots };
