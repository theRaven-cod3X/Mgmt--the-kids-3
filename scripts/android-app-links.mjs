// Puts the app's App Links into the Android project that `tauri android init` generates: the intent filter that makes
// https://gameoflife.digital/app/return open the app (the way back from signing in in the browser, server/app-link.js).
// The deep-link plugin writes the same filter from its build script, between the same two markers, so whichever runs
// last leaves one copy. This script exists because on a fresh checkout the plugin's build script can run after Gradle
// has already read the manifest. It reads plugins.deep-link.mobile in src-tauri/tauri.conf.json: one place for the host.
//
//   node scripts/android-app-links.mjs [path/to/AndroidManifest.xml]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MARK = '<!-- DEEP LINK PLUGIN. AUTO-GENERATED. DO NOT REMOVE. -->';
/** @typedef {{ scheme?: string[], host?: string, pathPrefix?: string[], appLink?: boolean }} MobileLink */

/** The App Links named in tauri.conf.json. @param {unknown} conf @returns {MobileLink[]} */
export function linksOf(conf) {
  const plugins = /** @type {{ plugins?: Record<string, { mobile?: unknown }> }} */ (conf).plugins;
  const mobile = plugins && plugins['deep-link'] && plugins['deep-link'].mobile;
  return Array.isArray(mobile) ? /** @type {MobileLink[]} */ (mobile) : [];
}
/** @param {string} text */
const attr = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** One intent filter per link, as Android wants it. @param {MobileLink} link */
export function intentFilter(link) {
  const data = [...(link.scheme || ['https']).map((s) => `<data android:scheme="${attr(s)}" />`),
    ...(link.host ? [`<data android:host="${attr(link.host)}" />`] : []),
    ...(link.pathPrefix || []).map((p) => `<data android:pathPrefix="${attr(p)}" />`)];
  return [`<intent-filter${link.appLink === false ? '' : ' android:autoVerify="true"'}>`,
    '    <action android:name="android.intent.action.VIEW" />',
    '    <category android:name="android.intent.category.DEFAULT" />',
    '    <category android:name="android.intent.category.BROWSABLE" />',
    ...data.map((d) => '    ' + d), '</intent-filter>'].join('\n');
}
/**
 * The manifest with the filters inside the first activity (the game's), unless they are there already.
 * @param {string} xml @param {MobileLink[]} links @returns {string}
 */
export function withAppLinks(xml, links) {
  if (!links.length || xml.includes(MARK)) return xml;
  const at = xml.indexOf('</activity>');
  if (at < 0) throw new Error('The manifest has no activity.');
  const lineStart = xml.lastIndexOf('\n', at) + 1, indent = ' '.repeat(at - lineStart + 4);
  const block = [MARK, ...links.map(intentFilter).join('\n').split('\n'), MARK].map((l) => indent + l).join('\n');
  return xml.slice(0, lineStart) + block + '\n' + xml.slice(lineStart);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] || path.join(ROOT, 'src-tauri/gen/android/app/src/main/AndroidManifest.xml');
  const links = linksOf(JSON.parse(readFileSync(path.join(ROOT, 'src-tauri/tauri.conf.json'), 'utf8')));
  const xml = readFileSync(file, 'utf8'), next = withAppLinks(xml, links);
  if (next === xml) console.log('The App Links are already in', file);
  else { writeFileSync(file, next); console.log(`App Links added to ${file}: ${links.map((l) => `${l.host || '*'}${(l.pathPrefix || []).join(',')}`).join('; ')}`); }
}
