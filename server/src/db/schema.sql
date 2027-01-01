-- Source of truth: emails.* and analyses.analysis_json.
-- entities / email_entities / relationships are an index built from the
-- analysis so the graph is one query. Types are plain TEXT on purpose: a new
-- entity or relationship type is added in shared/src/vocab.ts, no migration.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS emails (
  id               TEXT PRIMARY KEY,
  source           TEXT NOT NULL,
  from_addr        TEXT,
  to_json          TEXT NOT NULL DEFAULT '[]',
  date             TEXT,
  subject          TEXT,
  body             TEXT NOT NULL,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  received_at      TEXT NOT NULL,
  content_hash     TEXT NOT NULL UNIQUE,
  status           TEXT NOT NULL DEFAULT 'queued',
  error            TEXT
);
CREATE INDEX IF NOT EXISTS idx_emails_sort ON emails (COALESCE(date, received_at) DESC);
CREATE INDEX IF NOT EXISTS idx_emails_status ON emails (status);

CREATE TABLE IF NOT EXISTS analyses (
  email_id      TEXT PRIMARY KEY REFERENCES emails(id) ON DELETE CASCADE,
  level         TEXT NOT NULL,
  tags_json     TEXT NOT NULL,
  analysis_json TEXT NOT NULL,
  completed_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entities (
  key    TEXT PRIMARY KEY,
  type   TEXT NOT NULL,
  name   TEXT NOT NULL,
  detail TEXT
);

CREATE TABLE IF NOT EXISTS email_entities (
  email_id   TEXT NOT NULL REFERENCES emails(id) ON DELETE CASCADE,
  entity_key TEXT NOT NULL REFERENCES entities(key),
  PRIMARY KEY (email_id, entity_key)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_email_entities_key ON email_entities (entity_key);

CREATE TABLE IF NOT EXISTS relationships (
  email_id  TEXT NOT NULL REFERENCES emails(id) ON DELETE CASCADE,
  from_key  TEXT NOT NULL REFERENCES entities(key),
  type      TEXT NOT NULL,
  to_key    TEXT NOT NULL REFERENCES entities(key),
  assertion TEXT NOT NULL,
  label     TEXT,
  PRIMARY KEY (email_id, from_key, type, to_key)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_rel_from ON relationships (from_key);
CREATE INDEX IF NOT EXISTS idx_rel_to ON relationships (to_key);

-- The knowledge graph across all emails.
CREATE VIEW IF NOT EXISTS v_graph_edges AS
SELECT from_key, type, to_key,
       CASE MAX(CASE assertion WHEN 'alleged' THEN 2 WHEN 'inferred' THEN 1 ELSE 0 END)
         WHEN 2 THEN 'alleged' WHEN 1 THEN 'inferred' ELSE 'stated' END AS assertion,
       json_group_array(DISTINCT label) FILTER (WHERE label IS NOT NULL) AS labels_json,
       json_group_array(DISTINCT email_id)                               AS email_ids_json
FROM relationships
GROUP BY from_key, type, to_key;

CREATE VIEW IF NOT EXISTS v_graph_nodes AS
SELECT e.key, e.type, e.name, e.detail,
       json_group_array(DISTINCT m.email_id) AS email_ids_json,
       CASE MAX(CASE a.level WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END)
         WHEN 3 THEN 'high' WHEN 2 THEN 'medium' WHEN 1 THEN 'low' ELSE 'none' END AS max_level,
       (SELECT COUNT(*) FROM v_graph_edges g WHERE g.from_key = e.key OR g.to_key = e.key) AS degree
FROM entities e
JOIN email_entities m ON m.entity_key = e.key
JOIN analyses a       ON a.email_id = m.email_id
GROUP BY e.key;
