const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const cloudDir = path.resolve(__dirname, '../cloud');
config.watchFolders = Array.from(new Set([...(config.watchFolders || []), cloudDir]));

module.exports = config;
