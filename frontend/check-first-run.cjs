const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test' });
for (const key of ['window', 'document', 'HTMLElement', 'customElements', 'localStorage']) global[key] = dom.window[key];
require('tsx/cjs');
const { createBYOK, PROVIDERS } = require('./src/index.ts');

async function run() {
  const byok = createBYOK({ projectId: 'test', providers: [PROVIDERS.groq] });
  const first = byok.guardFirstRun();
  const second = byok.guardFirstRun();
  assert.equal(first, second);
  assert.equal(document.querySelectorAll('byok-settings').length, 1);
  document.querySelector('byok-settings').shadowRoot.getElementById('btn-cancel').click();
  await new Promise(resolve => setTimeout(resolve, 130));
  const modal = document.querySelector('byok-settings');
  assert.ok(modal);
  assert.equal(byok.guardFirstRun(), first);
  modal.shadowRoot.getElementById('key-input').value = 'gsk_123456789012345678901';
  modal.shadowRoot.getElementById('btn-save').click();
  assert.deepEqual(await Promise.race([
    Promise.all([first, second]),
    new Promise((_, reject) => setTimeout(() => reject(new Error('first-run promises did not settle: ' + modal.shadowRoot.getElementById('error').textContent)), 2000)),
  ]), [false, false]);
  assert.equal(await byok.guardFirstRun(), true);
  const other = createBYOK({ projectId: 'configured-during-cancel', providers: [PROVIDERS.groq] });
  const pending = other.guardFirstRun();
  document.querySelector('byok-settings').shadowRoot.getElementById('btn-cancel').click();
  other.keyManager.setKey('groq', 'gsk_123456789012345678901');
  other.keyManager.setActiveProvider('groq');
  assert.equal(await pending, true);
  assert.equal(document.querySelector('byok-settings'), null);
  console.log('first-run concurrency, cancel, save, and configured state passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
