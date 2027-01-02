import type Database from 'better-sqlite3';
import type { Analysis, Email } from '@mri/shared';
import type { EmailDetail, EmailListItem, GraphNode, GraphResponse, ProcessingStatus } from '@mri/shared';

type StoredEmail = { id:string; source:Email['source']; from_addr:string|null; to_json:string; date:string|null; subject:string|null; body:string; attachments_json:string; received_at:string; status:ProcessingStatus; error:string|null; level?:EmailListItem['level']; tags_json?:string };
type GraphNodeRow = { key:string; type:GraphNode['type']; name:string; detail:string|null; email_ids_json:string; max_level:GraphNode['maxLevel']; degree:number };
type GraphEdgeRow = { from_key:string; type:GraphResponse['edges'][number]['type']; to_key:string; assertion:GraphResponse['edges'][number]['assertion']; labels_json:string; email_ids_json:string };
const parse = <T>(s:string):T => JSON.parse(s) as T;

export const createRepo = (db: Database.Database) => {
  const insert = db.prepare(`INSERT OR IGNORE INTO emails(id,source,from_addr,to_json,date,subject,body,attachments_json,received_at,content_hash) VALUES(@id,@source,@from,@to,@date,@subject,@body,@attachments,@receivedAt,@hash)`);
  const findHash = db.prepare('SELECT id FROM emails WHERE content_hash=?');
  const emailOf = (r: StoredEmail): Email => ({ id:r.id, source:r.source, from:r.from_addr, to:parse(r.to_json), date:r.date, subject:r.subject, body:r.body, attachments:parse(r.attachments_json), receivedAt:r.received_at });
  const insertEmail = (email:Email, hash:string) => {
    const existing = findHash.get(hash) as {id:string}|undefined;
    if (existing) return { inserted:false, id:existing.id };
    const result = insert.run({ id:email.id, source:email.source, from:email.from, to:JSON.stringify(email.to), date:email.date, subject:email.subject, body:email.body, attachments:JSON.stringify(email.attachments), receivedAt:email.receivedAt, hash });
    if (!result.changes) return { inserted:false, id:(findHash.get(hash) as {id:string}).id };
    return { inserted:true, id:email.id };
  };
  const listEmails = ():EmailListItem[] => (db.prepare(`SELECT e.*, a.level, a.tags_json FROM emails e LEFT JOIN analyses a ON a.email_id=e.id ORDER BY COALESCE(e.date,e.received_at) DESC`).all() as StoredEmail[]).map(r=>({id:r.id,from:r.from_addr,subject:r.subject,date:r.date,receivedAt:r.received_at,source:r.source,hasAttachments:parse<Email['attachments']>(r.attachments_json).length>0,status:r.status,level:r.level??null,tags:r.tags_json?parse(r.tags_json):[]}));
  const getEmail = (id:string):EmailDetail|null => { const r=db.prepare('SELECT * FROM emails WHERE id=?').get(id) as StoredEmail|undefined; if(!r)return null; const a=db.prepare('SELECT analysis_json FROM analyses WHERE email_id=?').get(id) as {analysis_json:string}|undefined; return {email:emailOf(r),status:r.status,error:r.error,analysis:a?parse<Analysis>(a.analysis_json):null}; };
  const progress = () => { const row=db.prepare("SELECT COUNT(*) total, SUM(CASE WHEN status IN ('queued','processing') THEN 1 ELSE 0 END) pending FROM emails").get() as {total:number;pending:number|null}; return {total:row.total,pending:row.pending??0}; };
  const nextQueued = ():Email|null => { const r=db.prepare("SELECT * FROM emails WHERE status='queued' ORDER BY CASE source WHEN 'seed' THEN 1 ELSE 0 END, COALESCE(date,received_at) DESC LIMIT 1").get() as StoredEmail|undefined; return r?emailOf(r):null; };
  const setStatus=(id:string,status:ProcessingStatus,error:string|null=null)=>{db.prepare('UPDATE emails SET status=?,error=? WHERE id=?').run(status,error,id);};
  const requeueInterrupted=()=>Number(db.prepare("UPDATE emails SET status='queued',error=NULL WHERE status='processing'").run().changes);
  const saveAnalysis=(analysis:Analysis)=>db.transaction(()=>{const id=analysis.emailId; db.prepare('DELETE FROM relationships WHERE email_id=?').run(id); db.prepare('DELETE FROM email_entities WHERE email_id=?').run(id); const entity=db.prepare('INSERT INTO entities VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET type=excluded.type,name=excluded.name,detail=COALESCE(excluded.detail,entities.detail)'); const link=db.prepare('INSERT INTO email_entities VALUES (?,?)'); for(const e of analysis.assessment.entities){entity.run(e.key,e.type,e.name,e.detail);link.run(id,e.key);} const rel=db.prepare('INSERT INTO relationships VALUES (?,?,?,?,?,?)'); for(const r of analysis.assessment.relationships)rel.run(id,r.fromKey,r.type,r.toKey,r.assertion,r.label); db.prepare('INSERT INTO analyses VALUES (?,?,?,?,?) ON CONFLICT(email_id) DO UPDATE SET level=excluded.level,tags_json=excluded.tags_json,analysis_json=excluded.analysis_json,completed_at=excluded.completed_at').run(id,analysis.assessment.level,JSON.stringify(analysis.assessment.tags),JSON.stringify(analysis),analysis.completedAt); setStatus(id,analysis.stages.every(s=>s.engine==='llm')?'done':'degraded'); })();
  const graph = (): Pick<GraphResponse, 'nodes' | 'edges'> => {
    const nodes = db.prepare('SELECT * FROM v_graph_nodes ORDER BY key').all() as GraphNodeRow[];
    const edges = db.prepare('SELECT * FROM v_graph_edges ORDER BY from_key,type,to_key').all() as GraphEdgeRow[];
    return {
      nodes: nodes.map((n) => ({
        key: n.key,
        type: n.type,
        name: n.name,
        detail: n.detail,
        emailIds: parse(n.email_ids_json),
        maxLevel: n.max_level,
        degree: n.degree,
      })),
      edges: edges.map((e) => ({
        id: `${e.from_key}|${e.type}|${e.to_key}`,
        fromKey: e.from_key,
        type: e.type,
        toKey: e.to_key,
        assertion: e.assertion,
        labels: parse(e.labels_json),
        emailIds: parse(e.email_ids_json),
      })),
    };
  };
  return {insertEmail,listEmails,getEmail,progress,nextQueued,setStatus,requeueInterrupted,saveAnalysis,graph};
};
