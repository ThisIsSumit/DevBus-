const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// DevBus: CMake version';
const ANCHOR = 'apply plugin: "expo-root-project"';

/**
 * Builds all native C++ with one CMake version. The default, 3.22.1, ships a ninja that stops at
 * Windows' 260-character path limit, and Reanimated's files go past it.
 *
 * It must come before the root plugins: they configure `:app`, and after that the version is locked.
 */
module.exports = function withCmakeVersion(config, version) {
  return withProjectBuildGradle(config, ({ modResults, ...rest }) => {
    if (!modResults.contents.includes(MARKER)) {
      if (!modResults.contents.includes(ANCHOR)) {
        throw new Error(`withCmakeVersion: '${ANCHOR}' is missing from android/build.gradle`);
      }
      const block = `${MARKER}
subprojects {
  ['com.android.application', 'com.android.library'].each { id ->
    plugins.withId(id) { android.externalNativeBuild.cmake.version = '${version}' }
  }
}

`;
      modResults.contents = modResults.contents.replace(ANCHOR, () => block + ANCHOR);
    }
    return { modResults, ...rest };
  });
};
