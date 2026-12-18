// The VPS reads the existing file at service startup. Neither test reads the host's own settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const deploy = (name) => readFileSync(new URL('../deploy/' + name, import.meta.url), 'utf8');

test('Pip stays opt-in on a fresh VPS, with the same settings as a manual install', () => {
  assert.match(deploy('game.service'), /^EnvironmentFile=-\/etc\/game\/game\.env$/m);
  const optional = ['OPENAI_API_KEY', 'OPENAI_MODEL', 'OPENAI_PRICES', 'PIP_REVIEW_MODEL', 'PIP_MEMORY_MODEL',
    'PIP_MEMORY_PROJECT_ID', 'PIP_MEMORY_DATABASE', 'PIP_MEMORY_CREDENTIALS', 'PIP_VOICE_MONTHLY_USD',
    'PIP_DAILY_CAP', 'PIP_CHAT_DAILY_CAP', 'PIP_CHAT_VISITOR_CAP'];
  for (const name of ['game.env.example', 'vps-setup.sh']) {
    const text = deploy(name);
    for (const key of optional) {
      assert.match(text, new RegExp('^# ' + key + '=', 'm'), name + ' includes ' + key);
      assert.doesNotMatch(text, new RegExp('^\\s*' + key + '=', 'm'), name + ' leaves ' + key + ' off');
    }
    assert.match(text, /^# PIP_MEMORY_DATABASE=pip-memory$/m);
    assert.match(text, /^# OPENAI_API_KEY=$/m);
  }
});

const python = spawnSync('python3', ['--version']).status === 0;
test('VPS setup keeps Pip settings private through successful and interrupted rewrites', {
  skip: (!python || process.platform !== 'linux') && 'needs Python on Linux',
}, () => {
  const update = spawnSync('python3', ['-I', '-B', '-c', String.raw`
import os, runpy, stat, tempfile
from pathlib import Path
from unittest.mock import patch
settings = runpy.run_path('deploy/setup.py')['set_setting']
with tempfile.TemporaryDirectory() as folder:
    file = Path(folder) / 'game.env'
    original = "PIP_MEMORY_DATABASE=pip-memory\nOPENAI_MODEL=example-model\n"
    file.write_text(original)
    file.chmod(0o600)
    os.umask(0)
    def before_chmod(fd, mode):
        assert stat.S_IMODE(os.fstat(fd).st_mode) == 0o600
        chmod(fd, mode)
    chmod = os.fchmod
    with patch('os.fchmod', before_chmod):
        settings(file, 'OFFICE_DOMAIN', 'example.org', False)
    assert file.read_text() == original + 'OFFICE_DOMAIN=example.org\n'
    assert stat.S_IMODE(file.stat().st_mode) == 0o600
    with patch('os.replace', side_effect=OSError('interrupted')):
        try:
            settings(file, 'OFFICE_DOMAIN', 'example.com', False)
            raise AssertionError('failed replace was ignored')
        except OSError:
            pass
    assert file.read_text() == original + 'OFFICE_DOMAIN=example.org\n'
    assert list(file.parent.iterdir()) == [file]
`], { encoding: 'utf8' });
  assert.equal(update.status, 0, update.stderr);
  assert.doesNotMatch(update.stdout, /example-model|pip-memory|example\.(com|org)/);
});
