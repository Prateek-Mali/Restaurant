// Runs jobs with the same key one after another, so two people sending at the same moment can't both pass a check.
// ponytail: kept in memory; with several servers this needs a lock in the database.
const lines = new Map();
function oneByOne(key, job) {
  const mine = (lines.get(key) || Promise.resolve()).then(job);
  const done = mine.catch(() => {}).then(() => lines.get(key) === done && lines.delete(key));
  lines.set(key, done);
  return mine;
}

module.exports = { oneByOne };
