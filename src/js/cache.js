const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
const FLUSH_DEBOUNCE_MS = 180;

/**
 * Cache em memória (Map) com persistência automática em localStorage,
 * expiração por TTL, limite LRU de entradas e proteção contra QuotaExceededError.
 */
export class PersistentCache {
  constructor(storageKey, { maxEntries = 200, ttlMs = DEFAULT_TTL_MS } = {}) {
    this.storageKey = storageKey;
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
    this.map = new Map();
    this.flushTimer = null;

    this.#hydrate();

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => {
        if (this.flushTimer !== null) {
          this.flushNow();
        }
      });
    }
  }

  #hydrate() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;

      const now = Date.now();
      let pruned = false;

      for (const entry of parsed) {
        if (!Array.isArray(entry) || entry.length < 2) continue;
        const [key, value, savedAt] = entry;
        if (typeof savedAt === 'number' && now - savedAt > this.ttlMs) {
          pruned = true;
          continue;
        }
        this.map.set(String(key), { value, savedAt: typeof savedAt === 'number' ? savedAt : now });
      }

      if (pruned) {
        this.#scheduleFlush();
      }
    } catch {
      // Storage indisponível ou JSON corrompido: segue apenas em memória.
    }
  }

  #scheduleFlush() {
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushNow();
    }, FLUSH_DEBOUNCE_MS);
  }

  flushNow() {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    const serialize = () =>
      JSON.stringify([...this.map.entries()].map(([k, item]) => [k, item.value, item.savedAt]));

    try {
      localStorage.setItem(this.storageKey, serialize());
    } catch {
      // Se atingir limite de espaço (QuotaExceededError), remove 30% das entradas mais antigas e tenta novamente.
      const dropCount = Math.max(1, Math.ceil(this.map.size * 0.3));
      const keys = [...this.map.keys()].slice(0, dropCount);
      for (const k of keys) {
        this.map.delete(k);
      }

      try {
        localStorage.setItem(this.storageKey, serialize());
      } catch {
        // Continua operando em memória sem falhar a aplicação.
      }
    }
  }

  has(key) {
    return this.get(key) !== undefined;
  }

  get(key) {
    const normalizedKey = String(key);
    const record = this.map.get(normalizedKey);
    if (!record) return undefined;

    if (Date.now() - record.savedAt > this.ttlMs) {
      this.map.delete(normalizedKey);
      this.#scheduleFlush();
      return undefined;
    }

    // Atualiza ordem LRU (move para o final)
    this.map.delete(normalizedKey);
    this.map.set(normalizedKey, record);
    return record.value;
  }

  set(key, value) {
    const normalizedKey = String(key);
    if (this.map.has(normalizedKey)) {
      this.map.delete(normalizedKey);
    }

    this.map.set(normalizedKey, { value, savedAt: Date.now() });

    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      this.map.delete(oldestKey);
    }

    this.#scheduleFlush();
    return this;
  }

  values() {
    const now = Date.now();
    const list = [];
    for (const [key, record] of this.map.entries()) {
      if (now - record.savedAt > this.ttlMs) {
        this.map.delete(key);
      } else {
        list.push(record.value);
      }
    }
    return list;
  }
}
