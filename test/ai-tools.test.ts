import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { canWriteSqlite as hasSqlite, canWriteZstd, dsh, geminiReply, pb, workbuddyRequest, writeAntigravityDb, writeDshLog, writeGeminiChat, writeWorkbuddyLog } from '../scripts/ai-fixtures.ts';
import { readAiUsage } from '../src/ai.ts';
import { bytes, fields, string, varint } from '../src/ai/proto.ts';
import { zstdFrames } from '../src/ai/zstd.ts';

let dir: string;
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'commitale-ai-tools-'));
});
after(() => rmSync(dir, { recursive: true, force: true }));

const at = (iso: string): number => Date.parse(iso);
/** 100 in, 50 out, 1,000 read from cache, 10 written: 1,160 tokens. */
const call = { input: 100, output: 50, cacheRead: 1000, cacheWrite: 10 };

test('DeepSeek Harness: replies, failed attempts and compaction count, a copied history does not', { skip: !canWriteZstd }, async () => {
  const sessions = join(dir, 'dsh', 'sessions');
  writeDshLog(sessions, 'app', 'session-a', [
    [dsh.header('session-a'), dsh.request(1, 'deepseek-v4-pro'), dsh.message(2, at('2026-03-04T10:00:00Z'), 'm1', call)],
    // A second frame, as a later write appends one: Node's decoder alone would stop before it.
    [dsh.attempt(3, at('2026-03-04T10:01:00Z'), { input: 40, output: 0 }), dsh.compaction(4, at('2026-03-05T10:00:00Z'), 'c1', { input: 500, output: 20 }, 'deepseek-v4-pro')],
  ]);
  // A fork: it opens with a copy of the parent's log, which must not count twice.
  writeDshLog(sessions, 'app', 'session-b', [
    [dsh.header('session-b', { isSeeded: true }), dsh.message(2, at('2026-03-04T10:00:00Z'), 'copied', call), { type: 'session/end-seed', seq: 3, time: 0 }],
    [dsh.message(4, at('2026-03-06T10:00:00Z'), 'm2', call, 'deepseek-flash')],
  ]);
  // An older generation left beside the newer one, uncompressed, with the same call in it.
  writeDshLog(sessions, 'app', 'session-a', [[dsh.header('session-a'), dsh.message(2, at('2026-03-04T10:00:00Z'), 'm1', call)]], { compress: false, version: 3 });

  const ai = (await readAiUsage({ year: 2026, sources: { dsh: [sessions] } }))!;
  assert.deepEqual(ai.tools, [{ name: 'DeepSeek Harness', tokens: 1160 + 40 + 520 + 1160 }]);
  assert.equal(ai.sessions, 2);
  assert.equal(ai.activeDays, 3);
  assert.deepEqual(ai.models.map((m) => m.name), ['deepseek-v4-pro', 'deepseek-flash']);
  // The failed attempt has no model of its own: it takes the session's.
  assert.equal(ai.models[0].tokens, 1160 + 40 + 520);
});

test('DeepSeek Harness: a log caught mid-write keeps its whole frames', { skip: !canWriteZstd }, async () => {
  const sessions = join(dir, 'dsh-cut', 'sessions');
  writeDshLog(sessions, 'app', 'session-c', [[dsh.header('session-c'), dsh.message(1, at('2026-04-01T10:00:00Z'), 'm1', call)], [dsh.message(2, at('2026-04-02T10:00:00Z'), 'm2', call)]], { cut: 5 });
  assert.equal((await readAiUsage({ year: 2026, sources: { dsh: [sessions] } }))!.tokens, 1160);
  // An uncompressed log is read too.
  const plain = join(dir, 'dsh-plain', 'sessions');
  writeDshLog(plain, 'app', 'session-d', [[dsh.header('session-d'), dsh.message(1, at('2026-04-01T10:00:00Z'), 'm1', call)]], { compress: false });
  assert.equal((await readAiUsage({ year: 2026, sources: { dsh: [plain] } }))!.tokens, 1160);
});

test('zstd frames are found one by one, and a cut-off one ends the walk', { skip: !canWriteZstd }, async () => {
  const { zstdCompressSync } = await import('node:zlib');
  const a = zstdCompressSync(Buffer.from('a'.repeat(5000)));
  const b = zstdCompressSync(Buffer.from('second frame'));
  assert.deepEqual([...zstdFrames(Buffer.concat([a, b]))].map((f) => f.length), [a.length, b.length]);
  assert.equal([...zstdFrames(Buffer.concat([a, b.subarray(0, b.length - 2)]))].length, 1);
  assert.equal([...zstdFrames(Buffer.from('not zstd at all'))].length, 0);
});

test('Antigravity: usage, model and time come out of the conversation database', { skip: !hasSqlite }, async () => {
  const conversations = join(dir, 'agy', 'antigravity', 'conversations');
  const file = writeAntigravityDb(
    join(conversations, 'conv-1.db'),
    [
      // Dated on the row itself, as older builds did.
      { ...call, thinking: 20, id: 'r1', at: at('2026-05-01T12:00:00Z'), model: 'Gemini 4 Neon (High)' },
      // Dated only by its step, matched on the response id.
      { ...call, id: 'r2', stepAt: at('2026-05-02T12:00:00Z'), model: 'Gemini 4 Neon (Low)' },
      // No time anywhere: the conversation's start stands in.
      { input: 7, output: 3, id: 'r3' },
    ],
    { started: at('2026-05-03T12:00:00Z') },
  );
  // The same conversation again in another app's folder: each call still counts once.
  const cli = join(dir, 'agy', 'antigravity-cli', 'conversations');
  writeAntigravityDb(join(cli, 'conv-1.db'), [{ ...call, id: 'r1', at: at('2026-05-01T12:00:00Z') }]);
  // An empty file is a conversation not written yet; a .pb holds nothing readable.
  writeFileSync(join(conversations, 'empty.db'), '');
  writeFileSync(join(conversations, 'old.pb'), 'x');
  writeFileSync(join(conversations, 'broken.db'), 'this is not a database');

  const before = readdirSync(conversations).sort();
  const ai = (await readAiUsage({ year: 2026, sources: { antigravity: [conversations, cli] } }))!;
  assert.deepEqual(ai.tools, [{ name: 'Antigravity', tokens: 1160 + 1160 + 10 }]);
  assert.equal(ai.activeDays, 3);
  assert.equal(ai.sessions, 1);
  // The effort level is dropped; a row with no display name goes by its model id.
  assert.deepEqual(ai.models, [{ name: 'Gemini 4 Neon', tokens: 2320 }, { name: 'gemini-pro-default', tokens: 10 }]);
  assert.equal(ai.cacheWrite, 20);
  // Nothing is written beside the user's databases: they are read from a copy.
  assert.deepEqual(readdirSync(conversations).sort(), before);
  assert.ok(existsSync(file));
});

test('the protobuf reader picks fields by number and rejects torn messages', () => {
  const message = pb.join(pb.varint(2, 300), pb.bytes(4, pb.join(pb.varint(1, 5_000_000_000), pb.bytes(11, 'id-1'))), pb.varint(2, 301));
  const top = fields(message)!;
  assert.equal(varint(top, 2), 301, 'the last value of a repeated number wins');
  const inner = fields(bytes(top, 4));
  assert.equal(varint(inner, 1), 5_000_000_000, 'numbers past 32 bits survive');
  assert.equal(string(inner, 11), 'id-1');
  assert.equal(varint(top, 9), 0);
  assert.equal(fields(message.subarray(0, message.length - 1)), undefined);
  assert.equal(fields(undefined), undefined);
});

test('Gemini CLI: both chat formats, cached input counted once', async () => {
  const tmp = join(dir, 'gemini', 'tmp');
  writeGeminiChat(tmp, 'proj-a', 's1', '2026-06-01T08:00:00Z', [
    { id: 'u1', timestamp: '2026-06-01T08:00:00Z', type: 'user', content: 'secret prompt text' },
    geminiReply('g1', '2026-06-01T08:00:05Z', { input: 100, output: 50, cacheRead: 1000, thoughts: 10 }),
    // The same reply written again as it grew: the last copy is the whole one.
    geminiReply('g1', '2026-06-01T08:00:06Z', { input: 100, output: 60, cacheRead: 1000, thoughts: 10 }),
  ]);
  writeGeminiChat(tmp, 'proj-b', 's2', '2026-06-02T08:00:00Z', [geminiReply('g2', '2026-06-02T08:00:05Z', { input: 200, output: 20, tool: 5 }, 'gemini-3-flash')], 'json');
  const ai = (await readAiUsage({ year: 2026, sources: { gemini: [tmp] } }))!;
  assert.deepEqual(ai.tools, [{ name: 'Gemini CLI', tokens: 100 + 60 + 1000 + 10 + 200 + 20 + 5 }]);
  assert.equal(ai.cacheRead, 1000);
  assert.equal(ai.input, 100 + 205);
  assert.equal(ai.sessions, 2);
  assert.deepEqual(ai.models.map((m) => m.name), ['gemini-3-pro', 'gemini-3-flash']);
});

test('WorkBuddy: one count per request, cached prompt tokens split out', async () => {
  const projects = join(dir, 'workbuddy', 'projects');
  writeWorkbuddyLog(projects, 'c-code-app', 'sess-1', [
    { type: 'message', role: 'user', timestamp: at('2026-07-01T09:00:00Z'), content: 'secret prompt text' },
    workbuddyRequest('req-1', at('2026-07-01T09:00:10Z'), call, 'deepseek-v4.1-flash', 'function_call'),
    // A parallel tool call of the same response carries no usage of its own.
    { type: 'function_call', name: 'read_file', timestamp: at('2026-07-01T09:00:10Z'), providerData: { messageId: 'req-1' } },
    workbuddyRequest('req-1', at('2026-07-01T09:00:10Z'), call),
    workbuddyRequest('req-2', at('2026-07-02T09:00:00Z'), { input: 30, output: 5 }, 'kimi-k3-1'),
  ]);
  const ai = (await readAiUsage({ year: 2026, sources: { workbuddy: [projects] } }))!;
  // WorkBuddy reports no cache writes, so the first request is 1,150.
  assert.deepEqual(ai.tools, [{ name: 'WorkBuddy', tokens: 1150 + 35 }]);
  assert.equal(ai.input, 130);
  assert.equal(ai.cacheRead, 1000);
  assert.equal(ai.sessions, 1);
  assert.deepEqual(ai.models.map((m) => m.name), ['deepseek-v4.1-flash', 'kimi-k3-1']);
});

test('every tool adds into one total, largest first', { skip: !canWriteZstd || !hasSqlite }, async () => {
  const all = join(dir, 'all');
  writeDshLog(join(all, 'dsh'), 'app', 's', [[dsh.header('s'), dsh.message(1, at('2026-08-01T10:00:00Z'), 'm', { input: 400, output: 0 })]]);
  writeAntigravityDb(join(all, 'agy', 'c.db'), [{ input: 300, output: 0, at: at('2026-08-01T10:00:00Z') }]);
  writeGeminiChat(join(all, 'gemini'), 'p', 's', '2026-08-01T10:00:00Z', [geminiReply('g', '2026-08-01T10:00:00Z', { input: 200, output: 0 })]);
  writeWorkbuddyLog(join(all, 'wb'), 'p', 's', [workbuddyRequest('r', at('2026-08-01T10:00:00Z'), { input: 100, output: 0 })]);
  const skipped: string[] = [];
  const ai = (await readAiUsage({
    year: 2026,
    sources: { dsh: [join(all, 'dsh')], antigravity: [join(all, 'agy')], gemini: [join(all, 'gemini')], workbuddy: [join(all, 'wb')] },
    skipped: (why) => skipped.push(why),
  }))!;
  assert.deepEqual(ai.tools.map((t) => [t.name, t.tokens]), [['DeepSeek Harness', 400], ['Antigravity', 300], ['Gemini CLI', 200], ['WorkBuddy', 100]]);
  assert.equal(ai.tokens, 1000);
  assert.equal(ai.sessions, 4);
  assert.equal(ai.activeDays, 1);
  assert.deepEqual(skipped, []);
});
