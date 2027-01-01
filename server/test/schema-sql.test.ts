import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { analyzeEmail } from '../src/pipeline/analyze.ts';
import { deps, seed } from './helpers.ts';

/** Checks the schema and the two graph views, and shows a safe insert order. */
it('the graph views link the same entities across emails', async () => {
  const db = new Database(':memory:');
  const sql = readFileSync(new URL('../src/db/schema.sql', import.meta.url), 'utf8');
  db.exec(sql);
  db.exec(sql); // safe to run at every start

  for (const e of seed()) {
    const a = await analyzeEmail(e, deps);
    db.prepare(`INSERT INTO emails (id, source, from_addr, to_json, date, subject, body, attachments_json, received_at, content_hash, status)
      VALUES (?,?,?,?,?,?,?,?,?,?, 'degraded')`).run(e.id, e.source, e.from, JSON.stringify(e.to), e.date, e.subject, e.body, JSON.stringify(e.attachments), e.receivedAt, e.id);
    db.prepare('INSERT INTO analyses VALUES (?,?,?,?,?)').run(e.id, a.assessment.level, JSON.stringify(a.assessment.tags), JSON.stringify(a), a.completedAt);
    for (const n of a.assessment.entities) {
      db.prepare('INSERT INTO entities VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET name = excluded.name, detail = COALESCE(excluded.detail, detail)').run(n.key, n.type, n.name, n.detail);
      db.prepare('INSERT INTO email_entities VALUES (?,?)').run(e.id, n.key);
    }
    for (const r of a.assessment.relationships) {
      db.prepare('INSERT INTO relationships VALUES (?,?,?,?,?,?)').run(e.id, r.fromKey, r.type, r.toKey, r.assertion, r.label);
    }
  }

  const node = (key: string) => db.prepare('SELECT * FROM v_graph_nodes WHERE key = ?').get(key) as any;
  expect(JSON.parse(node('person:s.pillai@arcline.com').email_ids_json).sort()).toEqual(['E006', 'E008']);
  expect(node('organization:northgate suppliers').max_level).toBe('high');

  // The finding no single email shows: "new bank", same routing number.
  const held = db.prepare("SELECT from_key FROM v_graph_edges WHERE type = 'held_at' AND to_key = 'account:routing:044000037' ORDER BY 1").all();
  expect(held).toEqual([{ from_key: 'account:6621' }, { from_key: 'account:9902' }]);

  db.prepare("DELETE FROM emails WHERE id = 'E006'").run();
  expect(JSON.parse(node('person:s.pillai@arcline.com').email_ids_json)).toEqual(['E008']);
});
