const NodeWebcam = require('node-webcam');
const path = require('path');
const fs = require('fs');
const logger = require('../../utils/logger');

// Konfigurasi standar untuk Windows
const opts = {
  width: 1280,
  height: 720,
  quality: 100,
  saveShots: true,
  output: "jpeg",
  device: false,
  callbackReturn: "location",
  verbose: false
};

/**
 * Take a photo using the webcam.
 */
async function takePhoto() {
  const cameraDir = path.resolve(__dirname, '../../../logs/camera');
  if (!fs.existsSync(cameraDir)) {
    fs.mkdirSync(cameraDir, { recursive: true });
  }

  const filename = `photo_${Date.now()}`;
  const filePath = path.join(cameraDir, filename);

  const Webcam = NodeWebcam.create(opts);

  return new Promise((resolve, reject) => {
    Webcam.capture(filePath, (err, data) => {
      if (err) {
        logger.error('Gagal mengambil foto dari kamera', { message: err });
        reject(new Error(`Gagal akses kamera: ${err}`));
      } else {
        logger.info(`Foto kamera disimpan: ${data}`);
        resolve({
          message: 'Foto berhasil diambil 📸',
          path: data
        });
      }
    });
  });
}

module.exports = { takePhoto };
