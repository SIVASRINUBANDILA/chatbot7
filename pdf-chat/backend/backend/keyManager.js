/**
 * keyManager.js — Shared API key pool factory for Gemini & Groq.
 *
 * Usage:
 *   const km = require('./keyManager').forProvider('gemini');
 *   const km = require('./keyManager').forProvider('groq');
 *
 * .env keys:
 *   GEMINI_API_KEYS=k1,k2   (or GEMINI_API_KEY for single)
 *   GROQ_API_KEYS=k1,k2     (or GROQ_API_KEY   for single)
 *   GEMINI_KEY_COOLDOWN_MINUTES=30
 *   GROQ_KEY_COOLDOWN_MINUTES=30
 */

const pools = {};   // { provider: { keys, cooldowns, currentIndex } }

function _getPool(provider) {
  if (pools[provider]) return pools[provider];

  const envMulti  = process.env[`${provider.toUpperCase()}_API_KEYS`] || '';
  const envSingle = process.env[`${provider.toUpperCase()}_API_KEY`]  || '';
  const rawKeys = envMulti
    ? envMulti.split(',').map(k => k.trim()).filter(Boolean)
    : envSingle ? [envSingle] : [];

  const keys = rawKeys.map(k => {
    let clean = k.trim();
    if (clean.startsWith('"') && clean.endsWith('"')) {
      clean = clean.slice(1, -1).trim();
    }
    if (clean.startsWith("'") && clean.endsWith("'")) {
      clean = clean.slice(1, -1).trim();
    }
    return clean;
  }).filter(Boolean);

  console.log(`[KeyManager:${provider}] Loaded ${keys.length} key(s)`);
  pools[provider] = { keys, cooldowns: new Map(), currentIndex: 0 };
  return pools[provider];
}

function _isOnCooldown(pool, idx) {
  if (!pool.cooldowns.has(idx)) return false;
  if (Date.now() > pool.cooldowns.get(idx)) { pool.cooldowns.delete(idx); return false; }
  return true;
}

function _healthy(pool) {
  return pool.keys.filter((_, i) => !_isOnCooldown(pool, i)).length;
}

function forProvider(provider) {
  return {
    getCurrentKey() {
      const p = _getPool(provider);
      return p.keys[p.currentIndex] || null;
    },

    isRotatableError(err) {
      const msg = String(err?.message || err || '').toLowerCase();
      return (
        msg.includes('429')  || msg.includes('quota')       || msg.includes('resource_exhausted') ||
        msg.includes('rate') || msg.includes('too many')    || msg.includes('invalid')             ||
        msg.includes('key not valid') || msg.includes('expired') || msg.includes('401')            ||
        msg.includes('403')  || msg.includes('fetch failed')|| msg.includes('timeout')             ||
        msg.includes('aborted') || msg.includes('abort')    ||
        (msg.includes('blocked') && !msg.includes('safety'))
      );
    },

    markKeyFailed(failedKey, reason, requestId = '-') {
      const p = _getPool(provider);
      const mins = parseFloat(process.env[`${provider.toUpperCase()}_KEY_COOLDOWN_MINUTES`]) || 30;
      const idx = p.keys.indexOf(failedKey);
      if (idx !== -1) p.cooldowns.set(idx, Date.now() + mins * 60 * 1000);

      console.warn(`[KeyManager:${provider}][${requestId}] key[${idx}] cooldown (${reason}) — ${_healthy(p)}/${p.keys.length} healthy`);

      for (let i = 1; i <= p.keys.length; i++) {
        const c = (p.currentIndex + i) % p.keys.length;
        if (!_isOnCooldown(p, c)) {
          p.currentIndex = c;
          return { rotated: true, newKey: p.keys[c], allExhausted: false };
        }
      }
      console.error(`[KeyManager:${provider}][${requestId}] ALL keys exhausted`);
      return { rotated: false, newKey: null, allExhausted: true };
    },

    getMaxRetries() { const p = _getPool(provider); return p.keys.length || 1; },

    getStatus() {
      const p = _getPool(provider);
      return { total: p.keys.length, healthy: _healthy(p), currentIndex: p.currentIndex };
    },

    reset() {
      delete pools[provider];
      console.log(`[KeyManager:${provider}] Reset — pool cleared`);
    },
  };
}

module.exports = { forProvider };
