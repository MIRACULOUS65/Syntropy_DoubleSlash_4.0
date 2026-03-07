// ─── Metro Config — polyfill Node.js built-ins for MetaMask SDK ──────────────
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Redirect Node built-in modules to browser polyfills
config.resolver.extraNodeModules = {
  crypto: require.resolve('crypto-browserify'),
  stream: require.resolve('stream-browserify'),
  buffer: require.resolve('buffer/'),
  process: require.resolve('process/browser'),
  events: require.resolve('events/events.js'),
  vm: require.resolve('empty-module'),
  http: require.resolve('empty-module'),
  https: require.resolve('empty-module'),
  os: require.resolve('empty-module'),
  net: require.resolve('empty-module'),
  tls: require.resolve('empty-module'),
  fs: require.resolve('empty-module'),
  path: require.resolve('empty-module'),
  zlib: require.resolve('empty-module'),
};

// Handle 'node:crypto' → 'crypto-browserify' redirect
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('node:')) {
    const stripped = moduleName.replace('node:', '');
    const mapping = config.resolver.extraNodeModules[stripped];
    if (mapping) {
      return { type: 'sourceFile', filePath: mapping };
    }
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
