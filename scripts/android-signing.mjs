// Adds release signing to the Android project that `tauri android init` generates, as the Tauri guide describes
// (https://v2.tauri.app/distribute/sign/android/). The key itself never enters the repository: keystore.properties
// is written next to it by CI from secrets, or by you on your own machine.
//
//   node scripts/android-signing.mjs [build.gradle.kts]               the upload key, from keystore.properties
//   node scripts/android-signing.mjs --throwaway [build.gradle.kts]   the build machine's own debug key: an optimised APK
//                                                                     that installs on a phone, which Google Play refuses
import { readFileSync, writeFileSync } from 'node:fs';

const throwaway = process.argv.includes('--throwaway');
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'src-tauri/gen/android/app/build.gradle.kts';
let gradle = readFileSync(file, 'utf8');
if (gradle.includes('signingConfigs.getByName("release")') || gradle.includes('signingConfig = signingConfigs.getByName("debug")')) { console.log('Signing is already set up.'); process.exit(0); }
/** @type {(text: string, what: string) => void} */
const need = (text, what) => { if (!gradle.includes(text)) { console.error(`Cannot find ${what} in ${file}.`); process.exit(1); } };
need('buildTypes {', 'buildTypes');
need('getByName("release") {', 'the release build type');

if (throwaway) {
  gradle = gradle.replace('getByName("release") {', 'getByName("release") {\n            signingConfig = signingConfigs.getByName("debug")');
  writeFileSync(file, gradle);
  console.log('Release builds of', file, 'are signed with the throwaway debug key: for trying on a phone, not for Google Play.');
  process.exit(0);
}
if (!gradle.includes('import java.io.FileInputStream')) gradle = 'import java.io.FileInputStream\n' + gradle;
if (!gradle.includes('import java.util.Properties')) gradle = 'import java.util.Properties\n' + gradle;
gradle = gradle.replace('buildTypes {', `signingConfigs {
        create("release") {
            val keystorePropertiesFile = rootProject.file("keystore.properties")
            val keystoreProperties = Properties()
            if (keystorePropertiesFile.exists()) {
                keystoreProperties.load(FileInputStream(keystorePropertiesFile))
            }
            keyAlias = keystoreProperties["keyAlias"] as String
            keyPassword = keystoreProperties["password"] as String
            storeFile = file(keystoreProperties["storeFile"] as String)
            storePassword = keystoreProperties["password"] as String
        }
    }
    buildTypes {`);
gradle = gradle.replace('getByName("release") {', 'getByName("release") {\n            signingConfig = signingConfigs.getByName("release")');
writeFileSync(file, gradle);
console.log('Release signing added to', file);
