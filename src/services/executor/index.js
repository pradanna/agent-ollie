/**
 * Executor Orchestrator
 * Combines all modular executors into a single service interface.
 */

const terminal = require('./terminal');
const browser = require('./browser');
const system = require('./system');
const processControl = require('./process');
const file = require('./file');
const screenshot = require('./screenshot');
const robot = require('./robot');
const browserAuto = require('./browser_auto');
const camera = require('./camera');
const scheduler = require('./scheduler');

module.exports = {
  ...terminal,
  ...browser,
  ...system,
  ...processControl,
  ...file,
  ...screenshot,
  ...robot,
  ...browserAuto,
  ...camera,
  ...scheduler,
};
