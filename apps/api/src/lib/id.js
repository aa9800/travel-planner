let lastId = 0;

// Row ids: the time in ms followed by three random digits. An id is never repeated or lower than the
// previous one, because a loop of inserts makes many ids in the same millisecond.
export function createId() {
  const candidate = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  lastId = Math.max(candidate, lastId + 1);
  return lastId;
}
