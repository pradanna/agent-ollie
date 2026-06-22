/**
 * PC Executor Service
 * High-level service that provides PC control capabilities.
 * Functions are modularized in the ./executor directory.
 */

const executor = require('./executor');

module.exports = {
  runCommand:          executor.runCommand,
  openApp:             executor.openApp,
  getSystemInfo:       executor.getSystemInfo,
  readFile:            executor.readFile,
  writeFile:           executor.writeFile,
  listDirectory:       executor.listDirectory,
  openUrl:             executor.openUrl,
  setVolume:           executor.setVolume,
  mediaControl:        executor.mediaControl,
  killProcess:         executor.killProcess,
  takeScreenshot:      executor.takeScreenshot,
  takeAllScreenshots:  executor.takeAllScreenshots,
  moveMouse:           executor.moveMouse,
  clickMouse:          executor.clickMouse,
  typeText:            executor.typeText,
  pressKey:            executor.pressKey,
  browserSearch:       executor.browserSearch,
  browserExtract:      executor.browserExtract,
  browserWebScreenshot: executor.browserWebScreenshot,
  takePhoto:           executor.takePhoto,
  playMusic:           executor.playMusic,
  initScheduler:       executor.initScheduler,
  scheduleTask:        executor.scheduleTask,
  listTasks:           executor.listTasks,
  cancelTask:          executor.cancelTask,
};
