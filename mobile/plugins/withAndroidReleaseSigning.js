/**
 * Signs Android release builds with a private keystore.
 *
 * `expo prebuild` writes a template in which the `release` build type still
 * uses the shared debug key (`android/app/build.gradle`). That is fine for a
 * throwaway build and wrong for a build that people install on their phones:
 * every device would reject an update signed with a different key.
 *
 * This plugin adds a proper `release` signing config and points the release
 * build type at it. The credentials are read from the environment so that
 * nothing secret ends up in the repository:
 *
 *   TUTORTRACK_UPLOAD_STORE_FILE    absolute path to the .keystore file
 *   TUTORTRACK_UPLOAD_STORE_PASSWORD
 *   TUTORTRACK_UPLOAD_KEY_ALIAS
 *   TUTORTRACK_UPLOAD_KEY_PASSWORD
 *
 * When none of the variables are set the plugin leaves the template untouched, so
 * a plain `expo prebuild` still works for development builds. When only some of
 * them are set the plugin fails: that combination always means a broken release
 * build, and continuing would sign the release with the shared debug key.
 */

const { withAppBuildGradle } = require('expo/config-plugins');

/** Escapes a value for a Groovy single-quoted string literal. */
function groovyString(value) {
  return value.replace(/\\/g, '/').replace(/'/g, "\\'");
}

function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    // An iOS-only prebuild (`expo prebuild --platform ios`) has no
    // android/app/build.gradle to touch, so there is nothing to do.
    if (!modConfig.modResults) return modConfig;

    if (modConfig.modResults.language !== 'groovy') {
      throw new Error('withAndroidReleaseSigning: expected a Groovy build.gradle');
    }

    const contents = modConfig.modResults.contents;

    // Already applied (prebuild ran twice) - do not duplicate the block.
    if (contents.includes('TUTORTRACK_RELEASE_SIGNING')) return modConfig;

    const storeFile = process.env.TUTORTRACK_UPLOAD_STORE_FILE;
    const storePassword = process.env.TUTORTRACK_UPLOAD_STORE_PASSWORD;
    const keyAlias = process.env.TUTORTRACK_UPLOAD_KEY_ALIAS;
    const keyPassword = process.env.TUTORTRACK_UPLOAD_KEY_PASSWORD;

    const provided = [storeFile, storePassword, keyAlias, keyPassword].filter(Boolean);
    if (provided.length === 0) {
      // No credentials at all - a development prebuild. Leave the template
      // untouched so `expo prebuild` still works for local development.
      return modConfig;
    }
    if (provided.length < 4) {
      // Some but not all: always a mistake, and a dangerous one. Continuing
      // would sign the release with the debug key, which verifies but that
      // Android refuses to update later.
      throw new Error(
        'withAndroidReleaseSigning: only ' +
          provided.length +
          ' of the 4 TUTORTRACK_UPLOAD_* variables are set. All four are required ' +
          '(TUTORTRACK_UPLOAD_STORE_FILE, TUTORTRACK_UPLOAD_STORE_PASSWORD, ' +
          'TUTORTRACK_UPLOAD_KEY_ALIAS, TUTORTRACK_UPLOAD_KEY_PASSWORD), otherwise the ' +
          'release build would be signed with the debug key.',
      );
    }

    const releaseSigning = [
      '        // TUTORTRACK_RELEASE_SIGNING - injected by plugins/withAndroidReleaseSigning.js',
      '        release {',
      `            storeFile file('${groovyString(storeFile)}')`,
      `            storePassword '${groovyString(storePassword)}'`,
      `            keyAlias '${groovyString(keyAlias)}'`,
      `            keyPassword '${groovyString(keyPassword)}'`,
      '        }',
    ].join('\n');

    const signingAnchor = 'signingConfigs {';
    const signingIndex = contents.indexOf(signingAnchor);
    if (signingIndex === -1) {
      throw new Error('withAndroidReleaseSigning: no signingConfigs block found');
    }

    // Insert the release signing config right after the opening brace.
    const insertAt = signingIndex + signingAnchor.length;
    let next = contents.slice(0, insertAt) + '\n' + releaseSigning + contents.slice(insertAt);

    // Point the release build type at it. Find `buildTypes`, then the `release`
    // block inside it, then the first debug signingConfig after that.
    const buildTypesIndex = next.indexOf('buildTypes {');
    if (buildTypesIndex === -1) {
      throw new Error('withAndroidReleaseSigning: no buildTypes block found');
    }
    const releaseIndex = next.indexOf('release {', buildTypesIndex);
    if (releaseIndex === -1) {
      throw new Error('withAndroidReleaseSigning: no release build type found');
    }
    const debugConfig = 'signingConfig signingConfigs.debug';
    const debugIndex = next.indexOf(debugConfig, releaseIndex);
    if (debugIndex === -1) {
      throw new Error('withAndroidReleaseSigning: release build type has no signing config');
    }
    next =
      next.slice(0, debugIndex) +
      'signingConfig signingConfigs.release' +
      next.slice(debugIndex + debugConfig.length);

    modConfig.modResults.contents = next;
    return modConfig;
  });
}

module.exports = withAndroidReleaseSigning;
