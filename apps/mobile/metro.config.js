// @ts-check
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const ZOD_LOCALES = path.join(__dirname, 'metro', 'zodLocales.js');
const ZOD = /[\\/]zod[\\/]v4[\\/](classic|core)[\\/]/;

/** @type {NonNullable<typeof config.resolver.resolveRequest>} */
const resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '../locales/index.js' && ZOD.test(context.originModulePath)) {
    return { type: 'sourceFile', filePath: ZOD_LOCALES };
  }
  return context.resolveRequest(context, moduleName, platform);
};
config.resolver.resolveRequest = resolveRequest;

module.exports = config;
