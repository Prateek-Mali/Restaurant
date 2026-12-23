/* Backup of the whole database, in one encrypted file.
 *   npm run backup                          asks for a password, saves ../backups/restaurant-<date>-<time>.backup
 *   npm run restore -- ../backups/x.backup  puts it in a NEW test database on this computer and compares it
 * - Without the password the file can't be opened, by anyone. Keep it somewhere safe, not in this folder.
 * - Restore only works with a MongoDB on this computer (RESTORE_URI, or port 27017), so never the live one.
 * - Needs MongoDB Database Tools (mongodump, mongorestore).
 * ponytail: the whole backup is held in memory; stream it when the database is bigger than about 1 GB. */
require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');
const mongoose = require('mongoose');

const MAGIC = Buffer.from('TMCBACKUP1');
const FOLDER = path.join(__dirname, '../../backups');
const LOCAL = /^mongodb:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\/?(\?[^/@]*)?$/;
const stamp = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(/:/g, '').replace(' ', '-'); // 2026-12-24-001530
const round = (n) => Math.round(n * 100) / 100;
const stop = (message) => { throw new Error(message); };

// Typed without showing it. BACKUP_PASSWORD is for running it without a person.
async function ask(question) {
  if (process.env.BACKUP_PASSWORD) return process.env.BACKUP_PASSWORD;
  if (!process.stdin.isTTY) stop('Run this in a terminal, it asks for a password');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  process.stdout.write(question);
  rl._writeToOutput = () => {};
  const answer = await new Promise((done) => { rl.question('', done); rl.on('close', () => done('')); });
  rl.close();
  process.stdout.write('\n');
  return answer;
}

const keyOf = (password, salt) => crypto.scryptSync(password, salt, 32, { N: 2 ** 16, r: 8, p: 1, maxmem: 2 ** 27 });

function encrypt(data, password) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', keyOf(password, salt), iv);
  const body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}

function decrypt(file, password) {
  if (!file.subarray(0, 10).equals(MAGIC)) stop('This is not a backup file');
  const d = crypto.createDecipheriv('aes-256-gcm', keyOf(password, file.subarray(10, 26)), file.subarray(26, 38), { authTagLength: 16 });
  d.setAuthTag(file.subarray(38, 54));
  try {
    return Buffer.concat([d.update(file.subarray(54)), d.final()]);
  } catch {
    return stop('Wrong password, or the file is damaged');
  }
}

// The database address goes in through stdin or is on this computer, so it never shows in the list of running programs.
function tool(name, args, input) {
  const r = spawnSync(name, args, { input, maxBuffer: 2 ** 31 - 1 });
  if (r.error) stop(r.error.code === 'ENOENT' ? `${name} is missing. Install MongoDB Database Tools.` : `${name}: ${r.error.message}`);
  if (r.status !== 0) stop(`${name} failed: ${r.stderr.toString().replace(/\/\/[^\s@]*@/g, '//').trim().split('\n').slice(-3).join('\n')}`);
  return r.stdout;
}

// How many of everything, and the money: compared after a restore.
async function countAll(db) {
  const names = (await db.listCollections({ type: 'collection' }).toArray()).map((c) => c.name).filter((n) => !n.startsWith('system.')).sort();
  const counts = {};
  for (const n of names) counts[n] = await db.collection(n).countDocuments({});
  const total = async (name, match, value) => round((await db.collection(name).aggregate([{ $match: match }, { $group: { _id: null, t: { $sum: value } } }]).toArray())[0]?.t || 0);
  return {
    ...counts,
    'Bills total ₹': await total('bills', { cancelled: null }, '$payable'),
    'Paid orders total ₹': await total('orders', { status: 'paid' }, { $subtract: ['$totalAmount', { $ifNull: ['$discount', 0] }] }),
  };
}

async function backup() {
  const uri = process.env.MONGO_URI || stop('MONGO_URI is not set');
  const password = await ask('Password for this backup (10 letters or more): ');
  if (password.length < 10) stop('Use a password of 10 letters or more');
  if ((await ask('Same password again: ')) !== password) stop('The two passwords are different');

  const { connection } = await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  const before = await countAll(connection.db);
  console.log('Reading the database…');
  const archive = tool('mongodump', ['--config', '/dev/stdin', `--db=${connection.name}`, '--archive', '--gzip', '--quiet'], `uri: ${JSON.stringify(uri)}\n`);
  const after = await countAll(connection.db);

  const head = Buffer.from(JSON.stringify({ db: connection.name, counts: before }));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(head.length);
  fs.mkdirSync(FOLDER, { recursive: true });
  const file = path.join(FOLDER, `restaurant-${stamp()}.backup`);
  fs.writeFileSync(file, encrypt(Buffer.concat([size, head, archive]), password), { mode: 0o600, flag: 'wx' });
  console.table(before);
  if (JSON.stringify(before) !== JSON.stringify(after)) console.log('Someone used the app during the backup, so the newest order may be half in it. Better run it again at a quiet time.');
  console.log(`Saved: ${file}\nKeep a copy outside this computer, and the password in another place.`);
}

async function restore(from) {
  if (!from) stop('Which file? npm run restore -- ../backups/<name>.backup');
  const uri = process.env.RESTORE_URI || 'mongodb://127.0.0.1:27017';
  if (!LOCAL.test(uri)) stop('Refused: restore works only on a MongoDB on this computer, never on the live database');
  const data = decrypt(fs.readFileSync(from), await ask('Password of this backup: '));
  const end = 4 + data.readUInt32BE(0);
  const { db: name, counts } = JSON.parse(data.subarray(4, end));

  const to = `restore_test_${stamp().replace(/-/g, '')}`;
  const { connection } = await mongoose.connect(uri, { dbName: to, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5000 });
  if ((await connection.db.listCollections().toArray()).length) stop(`Refused: the database ${to} is not empty`);
  tool('mongorestore', [`--uri=${uri}`, '--archive', '--gzip', '--quiet', '--stopOnError', `--nsFrom=${name}.*`, `--nsTo=${to}.*`, `--nsInclude=${name}.*`], data.subarray(end));

  const got = await countAll(connection.db);
  const all = [...new Set([...Object.keys(counts), ...Object.keys(got)])];
  console.table(Object.fromEntries(all.map((k) => [k, { backup: counts[k], restored: got[k], same: counts[k] === got[k] ? 'yes' : 'NO' }])));
  const bad = all.filter((k) => counts[k] !== got[k]);
  if (bad.length) stop(`Not the same: ${bad.join(', ')}`);
  console.log(`Everything is the same. It is in the test database "${to}" on this computer.`);
}

const [what, file] = process.argv.slice(2);
(what === 'restore' ? restore(file) : what ? Promise.reject(new Error(`Unknown: ${what}`)) : backup())
  .catch((err) => { console.error(`Stopped: ${err.message.replace(/\/\/[^\s@]*@/g, '//')}`); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
