import { logger } from '../logger.js';

// message.react() → sendReaction(id._serialized) → Msg.get() crashes for @lid.
// Bypass: find message in WA in-memory store, call reaction API directly.
// Tries multiple module name candidates across WA Web versions.
export async function reactToMessage(message, emoji) {
  try {
    const bareId = message.id?.id || '';
    const serializedId = message.id?._serialized || '';
    if (!bareId && !serializedId) return;

    const result = await message.client.pupPage.evaluate(async (bareId, serializedId, reaction) => {
      // --- Find message in WA in-memory store ---
      let msg = null;

      const msgStoreCandidates = ['WAWebCollections', 'WAWebMessagesStore', 'WAWebMsgStore'];
      for (const name of msgStoreCandidates) {
        try {
          const mod = window.require(name);
          const MsgStore = mod?.Msg || mod?.MsgStore || mod;
          if (serializedId) {
            try { msg = MsgStore.get?.(serializedId) || null; } catch (_) {}
          }
          if (!msg && bareId) {
            const models = MsgStore.models || MsgStore.getModelsArray?.() || [];
            msg = [...models].find((m) => {
              const key = m.get?.('id') || m.id;
              return key?.id === bareId;
            }) || null;
          }
          if (msg) break;
        } catch (_) {}
      }

      if (!msg) return { ok: false, reason: 'msg_not_found' };

      const reactionCandidates = [
        ['WAWebSendReactionMsgAction', 'sendReactionToMsg'],
        ['WAWebReactionSendAction', 'sendReactionToMsg'],
        ['WAWebReactionSendAction', 'sendReaction'],
        ['WAWebSendReactionAction', 'sendReactionToMsg'],
      ];
      let lastFailure = null;
      for (const [modName, fnName] of reactionCandidates) {
        try {
          const mod = window.require(modName);
          const fn = mod?.[fnName];
          if (typeof fn === 'function') {
            await fn(msg, reaction);
            return { ok: true, modName, fnName };
          }
        } catch (err) {
          lastFailure = { modName, fnName, error: err?.message };
        }
      }

      return { ok: false, reason: lastFailure ? 'send_failed' : 'no_reaction_module', ...lastFailure };
    }, bareId, serializedId, emoji);

    if (result && !result.ok) {
      logger.warn('React gagal.', { reason: result.reason, modName: result.modName, fnName: result.fnName });
    }
  } catch (err) {
    logger.warn('reactToMessage pupPage error.', { name: err.name });
  }
}
