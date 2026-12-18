import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const android = read('.github/workflows/android.yml');
const [build, sign] = android.split('\n  sign:\n');

test('Android and contract actions use immutable commits and leave no checkout credentials', () => {
  for (const workflow of [android, read('.github/workflows/contracts.yml')]) {
    const actions = [...workflow.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)];
    assert.ok(actions.length >= 2);
    for (const [, ref] of actions) assert.match(ref, /^[\w.-]+\/[\w.-]+@[a-f0-9]{40}$/);
    assert.match(workflow, /uses: actions\/checkout@[^\n]+\n\s+with:\n\s+persist-credentials: false/);
    assert.doesNotMatch(workflow, /:\s*write\b/);
  }
});

test('phone builds default to a disposable key and never enter the release environment', () => {
  assert.match(build, /workflow_dispatch:[\s\S]*release:[\s\S]*type: boolean\s+default: false/);
  assert.doesNotMatch(build, /^  (push|pull_request|workflow_call):|secrets\.|ANDROID_KEY_|environment:/m);
  assert.match(build, /if: '!inputs.release'\s+run: \|\s+node scripts\/android-signing\.mjs --throwaway/);
  assert.match(build, /CN=Android Debug/);
  assert.match(build, /lib\/arm64-v8a\/libviolent_night_lib\.so/);
  assert.match(build, /digital\.gameoflife\.violentnight/);
  assert.match(build, /application-label:'Silent Night X'/);
});

test('only protected main can request isolated signing with an independent reviewer', () => {
  assert.match(sign, /needs: build\s+if: github.event_name == 'workflow_dispatch' && inputs.release && github.ref == 'refs\/heads\/main' && github.ref_protected\s+environment: android-release/);
  assert.match(sign, /permissions:\s+actions: read\s+timeout-minutes:/);
  assert.match(sign, /required_reviewers[\s\S]*\.prevent_self_review == true/);
  assert.match(sign, /\.total_count == 1[\s\S]*\.branch_policies\[0\]\.name == "main"/);
  assert.deepEqual([...sign.matchAll(/uses: (\S+)@/g)].map(m => m[1]), ['actions/download-artifact', 'actions/upload-artifact']);
  const steps = sign.split('\n      - ');
  const secretSteps = steps.filter(s => s.includes('secrets.'));
  assert.equal(secretSteps.length, 1);
  const [step] = secretSteps;
  const beforeSecrets = sign.slice(0, sign.indexOf(step));
  assert.match(beforeSecrets, /required_reviewers/);
  assert.match(beforeSecrets, /test "\$\(sha256sum candidate\/app\.aab .* = "\$AAB_DIGEST"/);
  assert.match(beforeSecrets, /test "\$\(sha256sum candidate\/app\.apk .* = "\$APK_DIGEST"/);
  assert.deepEqual([...step.matchAll(/secrets\.(\w+)/g)].map(m => m[1]),
    ['ANDROID_KEY_BASE64', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD']);
  assert.doesNotMatch(sign, /keystore\.properties|GITHUB_ENV|npm |npx |gradlew|--ks-pass pass:/);
  assert.match(step, /umask 077/);
  assert.match(step, /trap .* EXIT/);
  assert.match(step, /subject=CN=RTPP[\s\S]*issuer=CN=RTPP[\s\S]*apksigner" sign/);
  assert.match(step, /--v1-signer-name RTPP/);
  assert.match(step, /-sigfile RTPP/);
  assert.match(step, /jarsigner -verify -strict/);
  assert.match(step, /certificate SHA-256 digest: \$digest/);
  assert.match(read('docs/MANUAL.md'), /keytool -genkeypair [^\n]*-dname "CN=RTPP"/);
});

test('the test APK uses the Gradle debug key and reads no upload keystore', t => {
  const dir = mkdtempSync(join(tmpdir(), 'android-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const gradle = join(dir, 'build.gradle.kts');
  writeFileSync(gradle, 'android { buildTypes { getByName("release") { } } }');
  const script = fileURLToPath(new URL('../scripts/android-signing.mjs', import.meta.url));
  execFileSync(process.execPath, [script, '--throwaway', gradle], { env: {} });
  const result = readFileSync(gradle, 'utf8');
  assert.match(result, /signingConfig = signingConfigs\.getByName\("debug"\)/);
  assert.doesNotMatch(result, /keystore|password|keyAlias/i);
});
