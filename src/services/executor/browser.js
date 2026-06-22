const { exec } = require('child_process');

/**
 * Open a URL in the default browser.
 */
async function openUrl(url) {
  if (!url) throw new Error('URL tidak boleh kosong');
  
  const hasProtocol = url.includes(':');
  let targetUrl = hasProtocol ? url : 'https://' + url;

  return new Promise((resolve, reject) => {
    exec(`start "" "${targetUrl}"`, { timeout: 10_000 }, (error) => {
      if (error) {
        reject(new Error(`Gagal membuka URL: ${error.message}`));
        return;
      }
      resolve({ message: `URL "${targetUrl}" berhasil dibuka ✅` });
    });
  });
}

module.exports = { openUrl };
