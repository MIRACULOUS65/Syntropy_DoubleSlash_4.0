// ─── Node.js built-in polyfills for React Native ────────────────────────────
// MUST be imported before anything else (especially ethers.js and MetaMask SDK)
import 'react-native-get-random-values';
import 'react-native-url-polyfill/auto';
import { Buffer } from 'buffer';

global.Buffer = global.Buffer || Buffer;

const processPolyfill = require('process/browser.js');
global.process = global.process || processPolyfill;
global.process.env = global.process.env || {};
global.process.browser = true;
global.process.version = global.process.version || 'v18.0.0';
global.process.nextTick = global.process.nextTick || setImmediate;

const b64 = require('base-64');
global.btoa = global.btoa || b64.encode;
global.atob = global.atob || b64.decode;

if (typeof global.crypto !== 'object') {
  global.crypto = {};
}
if (typeof global.crypto.getRandomValues !== 'function') {
  global.crypto.getRandomValues = require('react-native-get-random-values').getRandomValues;
}
