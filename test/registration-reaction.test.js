import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pii-gate-test-'));
process.env.DB_PATH = path.join(dir, 'research.db');

try {
  const db = await import('../src/db.js');
  const { handleRegistrationGate, handleRegistrationPollVote, completeRegistrationConsent } = await import('../src/handlers/registration.js');
  const { handlePollVoteByVoter } = await import('../src/handlers/poll.js');
  const { ctx } = await import('../src/context.js');
  ctx.client = { sendMessage: async () => {} };
  const { reactToMessage } = await import('../src/whatsapp/reactions.js');
  const replies = [];
  const message = (from) => ({
    from, fromMe: false, type: 'chat', body: 'buat tugas besok',
    reply: async (text) => replies.push(text),
  });

  db.setAppSetting('registration_enabled', 'false');
  assert.equal(await handleRegistrationGate(message('new@c.us')), true);
  assert.equal(db.getRespondent('new@c.us'), undefined);
  assert.equal(replies.length, 1);

  db.startRespondentRegistration('incomplete@c.us');
  db.updateRespondent('incomplete@c.us', { registrationStep: 'age' });
  assert.equal(await handleRegistrationGate(message('incomplete@c.us')), true);
  assert.equal(db.getRespondent('incomplete@c.us').registration_step, 'age');

  db.startRespondentRegistration('declined@c.us');
  db.updateRespondent('declined@c.us', { consentStatus: 'declined', registrationStep: 'declined' });
  assert.equal(await handleRegistrationGate(message('declined@c.us')), true);

  db.startRespondentRegistration('completed@c.us');
  db.updateRespondent('completed@c.us', { consentStatus: 'consented', registrationStep: 'completed' });
  assert.equal(await handleRegistrationGate(message('completed@c.us')), false);

  db.setAppSetting('registration_enabled', 'true');
  assert.equal(await handleRegistrationGate(message('completed@c.us')), false);

  db.startRespondentRegistration('poll@c.us');
  db.updateRespondent('poll@c.us', { registrationStep: 'consent', consentPollMessageId: 'poll-id' });
  db.startRespondentRegistration('fallback@c.us');
  db.updateRespondent('fallback@c.us', { registrationStep: 'consent' });
  db.setAppSetting('registration_enabled', 'false');
  assert.equal(await handleRegistrationPollVote('poll-id', 'ya, saya setuju', 'poll@c.us'), true);
  assert.equal(db.getRespondent('poll@c.us').consent_status, 'unconfirmed');
  await handlePollVoteByVoter('fallback@c.us', [{ localId: 0 }]);
  assert.equal(db.getRespondent('fallback@c.us').consent_status, 'unconfirmed');
  await completeRegistrationConsent('fallback@c.us', 'consented', async () => {});
  assert.equal(db.getRespondent('fallback@c.us').consent_status, 'unconfirmed');

  let fallbackCalls = 0;
  const fakeMessage = {
    id: { id: 'bare', _serialized: 'serialized' },
    client: { pupPage: { evaluate: async (fn, ...args) => {
      const previous = globalThis.window;
      globalThis.window = { require: (name) => {
        if (name === 'WAWebCollections') return { Msg: { get: () => ({ id: { id: 'bare' } }) } };
        if (name === 'WAWebSendReactionMsgAction') return { sendReactionToMsg: async () => { throw Error('incompatible'); } };
        if (name === 'WAWebReactionSendAction') return { sendReactionToMsg: async (_msg, emoji) => {
          assert.equal(emoji, '👍');
          fallbackCalls++;
        } };
        throw Error('unavailable');
      } };
      try { return await fn(...args); } finally { globalThis.window = previous; }
    } } },
  };
  await reactToMessage(fakeMessage, '👍');
  assert.equal(fallbackCalls, 1);

  const logged = [];
  const originalLog = console.log;
  console.log = (...args) => logged.push(args.join(' '));
  try {
    await reactToMessage({
      id: { id: 'secret-bare', _serialized: 'secret-628123456789@c.us' },
      client: { pupPage: { evaluate: async () => ({
        ok: false, reason: 'msg_not_found', bareId: 'secret-bare', serializedId: 'secret-628123456789@c.us',
      }) } },
    }, '👍');
  } finally {
    console.log = originalLog;
  }
  assert.equal(logged.some((line) => line.includes('secret-')), false);
  assert.equal(logged.some((line) => line.includes('msg_not_found')), true);
  console.log('registration and reaction checks passed');
} finally {
  try { (await import('../src/db.js')).default.close(); } catch {}
  fs.rmSync(dir, { recursive: true, force: true });
}
