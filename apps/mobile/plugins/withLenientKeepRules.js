const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'android.r8.strictFullModeForKeepRules';

/**
 * Lets "keep this class" also keep its empty constructor when release builds are shrunk. Android
 * Gradle plugin 9 stopped doing that, and older libraries still count on it: without it WorkManager
 * crashes the app as it opens.
 */
module.exports = function withLenientKeepRules(config) {
  return withGradleProperties(config, ({ modResults, ...rest }) => ({
    ...rest,
    modResults: [
      ...modResults.filter((item) => item.type !== 'property' || item.key !== KEY),
      { type: 'property', key: KEY, value: 'false' },
    ],
  }));
};
