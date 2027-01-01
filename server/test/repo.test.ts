import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/db/open.ts';
import { createRepo } from '../src/db/repo.ts';
import { analyzeEmail } from '../src/pipeline/analyze.ts';
import { deps, email, seed } from './helpers.ts';
import type { Analysis } from '@mri/shared';

const hash = (n:string) => `hash-${n}`;
const modelAnalysis = (e: ReturnType<typeof email>): Analysis => ({ emailId:e.id, extraction:{ sender:null,recipients:[],date:null,subject:null,summary:'ok',asks:[],facts:[],people:[],organizations:[],locations:[],notablePassages:[],attachmentSummaries:[],emailId:e.id,signals:[] }, assessment:{level:'none',rationale:'ok',tags:[],evidence:[],raisedFrom:null,entities:[],relationships:[]}, stages:[{stage:'extraction',engine:'llm',model:'fake',attempts:1,durationMs:0,fallbackReason:null,warnings:[]},{stage:'risk',engine:'llm',model:'fake',attempts:1,durationMs:0,fallbackReason:null,warnings:[]}],completedAt:e.receivedAt });

describe('SQLite repository', () => {
  it('opens an in-memory DB, inserts and reads email, and detects duplicates', () => {
    const db = openDb(':memory:'); const repo=createRepo(db); const e=email();
    expect(repo.insertEmail(e,hash('a'))).toEqual({inserted:true,id:e.id});
    expect(repo.getEmail(e.id)?.email).toEqual(e);
    expect(repo.insertEmail({...e,id:'another'},hash('a'))).toEqual({inserted:false,id:e.id});
    expect(repo.listEmails()).toHaveLength(1); db.close();
  });
  it('prioritizes user-added mail and requeues interrupted work', () => {
    const db=new Database(':memory:'); db.exec("PRAGMA foreign_keys=ON");
    db.exec(readFileSync(new URL('../src/db/schema.sql',import.meta.url),'utf8'));
    const repo=createRepo(db); const old={...email({id:'seed',source:'seed'}),receivedAt:'2026-01-01T00:00:00.000Z'}; const user={...email({id:'user'}),receivedAt:'2025-01-01T00:00:00.000Z'};
    repo.insertEmail(old,hash('seed')); repo.insertEmail(user,hash('user'));
    expect(repo.nextQueued()?.id).toBe('user'); repo.setStatus('seed','processing'); expect(repo.requeueInterrupted()).toBe(1); expect(repo.getEmail('seed')?.status).toBe('queued'); db.close();
  });
  it('replaces analysis rows transactionally and graph spans seed emails', async () => {
    const db=openDb(':memory:'); const repo=createRepo(db);
    const e=email({id:'T2'}); repo.insertEmail(e,hash('T2'));
    const a=modelAnalysis(e); repo.saveAnalysis(a); repo.saveAnalysis(a);
    expect(repo.getEmail('T2')?.status).toBe('done');
    const seeded=seed();
    for(const item of seeded){repo.insertEmail(item,hash(item.id));repo.saveAnalysis(await analyzeEmail(item,deps));}
    expect(repo.graph().edges.filter(x=>x.type==='held_at'&&x.toKey==='account:routing:044000037').map(x=>x.fromKey).sort()).toEqual(['account:6621','account:9902']);
    db.close();
  });
});
