const fs = require('fs');
const path = require('path');
const whitelist = require('../../config/whitelist');

/**
 * Read file contents.
 */
async function readFile(filePath) {
  const resolved = path.resolve(filePath);
  if (!whitelist.isPathAllowed(resolved)) {
    throw new Error(`Akses ditolak: path "${resolved}" tidak diizinkan.`);
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`File tidak ditemukan: "${resolved}"`);
  }
  const content = fs.readFileSync(resolved, 'utf-8');
  const stats = fs.statSync(resolved);
  return { path: resolved, size: formatBytes(stats.size), content };
}

/**
 * Write to file.
 */
async function writeFile(filePath, content) {
  const resolved = path.resolve(filePath);
  if (!whitelist.isPathAllowed(resolved)) {
    throw new Error(`Akses ditolak: path "${resolved}" tidak diizinkan.`);
  }
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(resolved, content, 'utf-8');
  return { message: `File berhasil ditulis ke "${resolved}" ✅` };
}

/**
 * List directory contents.
 */
async function listDirectory(dirPath) {
  const resolved = path.resolve(dirPath);
  if (!whitelist.isPathAllowed(resolved)) {
    throw new Error(`Akses ditolak: path "${resolved}" tidak diizinkan.`);
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`Folder tidak ditemukan: "${resolved}"`);
  }
  const entries = fs.readdirSync(resolved, { withFileTypes: true });
  const items = entries.map((entry) => ({
    name: entry.name,
    type: entry.isDirectory() ? 'folder' : 'file',
    size: entry.isFile() ? formatBytes(fs.statSync(path.join(resolved, entry.name)).size) : null,
  }));
  return { path: resolved, totalItems: items.length, items };
}

function formatBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0, v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(1)} ${units[i]}`;
}

module.exports = { readFile, writeFile, listDirectory };
