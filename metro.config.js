const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('sql');

// expo-sqlite on web loads a wasm SQLite build.
if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');

// The wasm SQLite needs SharedArrayBuffer, which browsers only allow when the page is
// cross-origin isolated. Production hosting must send the same two headers (see Web version plan).
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, metroServer) => {
  const enhanced = enhanceMiddleware ? enhanceMiddleware(middleware, metroServer) : middleware;
  return (req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    return enhanced(req, res, next);
  };
};

module.exports = config;
