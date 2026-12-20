const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Add txt to asset extensions
config.resolver.assetExts.push('txt');

// Route @expo/vector-icons on native (Android/iOS) to our OTA-safe SVG + fresh-TTF hybrid module
// so vector icons never disappear after OTA updates or reloads due to stale embedded android_res/raw hashes.
const vectorIconsShimPath = path.resolve(__dirname, 'src/components/icons/VectorIcons');
const upstreamResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const delegate = upstreamResolveRequest || context.resolveRequest;
  if (
    moduleName === '@expo/vector-icons' &&
    platform &&
    platform !== 'web' &&
    !context.originModulePath.startsWith(vectorIconsShimPath)
  ) {
    return delegate(context, vectorIconsShimPath, platform);
  }
  return delegate(context, moduleName, platform);
};

module.exports = config;
