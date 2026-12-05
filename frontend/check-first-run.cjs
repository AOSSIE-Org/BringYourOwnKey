const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test' });
for (const key of ['window', 'document', 'HTMLElement', 'customElements', 'localStorage']) global[key] = dom.window[key];
require('tsx/cjs');
const { createBYOK, PROVIDERS } = require('./src/index.ts');

async function settles(promise) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('promise did not settle')), 2000); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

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
  assert.deepEqual(await settles(Promise.all([first, second])), [false, false]);
  assert.equal(await byok.guardFirstRun(), true);
  const other = createBYOK({ projectId: 'configured-during-cancel', providers: [PROVIDERS.groq] });
  const pending = other.guardFirstRun();
  document.querySelector('byok-settings').shadowRoot.getElementById('btn-cancel').click();
  other.keyManager.setKey('groq', 'gsk_123456789012345678901');
  other.keyManager.setActiveProvider('groq');
  assert.equal(await settles(pending), true);
  assert.equal(document.querySelector('byok-settings'), null);

  const replacement = createBYOK({ projectId: 'replacement', providers: [PROVIDERS.groq] });
  const waiting = replacement.guardFirstRun();
  let saved = false;
  const newModal = replacement.openSettings({ onSave: () => { saved = true; } });
  newModal.shadowRoot.getElementById('key-input').value = 'gsk_123456789012345678901';
  newModal.shadowRoot.getElementById('btn-save').click();
  assert.equal(await settles(waiting), false);
  assert.equal(saved, true);

  const retry = createBYOK({ projectId: 'retry', providers: [PROVIDERS.groq] });
  const body = document.body;
  body.remove();
  await assert.rejects(settles(retry.guardFirstRun()));
  document.documentElement.appendChild(body);
  const retried = retry.guardFirstRun();
  const retryModal = document.querySelector('byok-settings');
  assert.ok(retryModal);
  retryModal.shadowRoot.getElementById('key-input').value = 'gsk_123456789012345678901';
  retryModal.shadowRoot.getElementById('btn-save').click();
  assert.equal(await settles(retried), false);
  console.log('first-run setup tests passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
