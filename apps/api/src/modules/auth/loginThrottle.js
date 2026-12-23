const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_KEYS = 10_000;

// Password guessing guard: ten attempts per address and email in 15 minutes; a success clears them.
// Counted in this process only, so a restart clears it.
export function createLoginThrottle({ now = Date.now } = {}) {
  const attempts = new Map();

  function prune(time) {
    for (const [key, entry] of attempts) {
      if (entry.resetAt <= time) attempts.delete(key);
    }
    // Still full of live entries: drop the oldest so the map stays bounded.
    while (attempts.size >= MAX_KEYS) attempts.delete(attempts.keys().next().value);
  }

  return {
    // Counts before the password check, so parallel requests cannot slip past the limit.
    consume(key) {
      const time = now();
      const current = attempts.get(key);
      if (!current || current.resetAt <= time) {
        if (attempts.size >= MAX_KEYS) prune(time);
        attempts.set(key, { count: 1, resetAt: time + WINDOW_MS });
        return true;
      }
      current.count += 1;
      return current.count <= MAX_ATTEMPTS;
    },
    clear(key) {
      attempts.delete(key);
    },
  };
}

export const loginThrottle = createLoginThrottle();
