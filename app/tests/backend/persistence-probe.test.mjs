import test from 'node:test';
import assert from 'node:assert/strict';
import { runPersistenceProbe } from '../../src/backend/persistence-probe.js';
import { draftMigrations } from '../../src/backend/draft-schema.js';
function fixture() {
  const rows = new Map(); let writes = 0; let migrations = 0;
  const sql = { prepare(query) { return { bindParams(...params) { return { async execute() {
    if (query.startsWith('SELECT')) return {rows: rows.has(params[0]) ? [rows.get(params[0])] : []};
    assert.match(query, /VALUES \(\?, \?, \?, \?, \?\)/); writes++;
    const [key, observed_date, launch_status, launch_health, marketing_status] = params;
    rows.set(key, {observed_date, launch_status, launch_health, marketing_status}); return {rows: {affectedRows: 1}};
  }}; }}; }};
  const args = {sql, migrate: async () => { migrations++; }, accountId:'test-user', measurement:{reason:'OBSERVED', issueKey:'KAN-1', observedValue:'2027-01-05'}, results:[{id:'launch',status:'VALID',healthScore:100},{id:'marketing',status:'VALID'}]};
  return {args, rows, writes:()=>writes, migrations:()=>migrations};
}
test('first write is verified, second unchanged evaluation is read only', async()=>{const f=fixture(); assert.deepEqual(await runPersistenceProbe(f.args),{previous:'NONE',health:100}); assert.deepEqual(await runPersistenceProbe(f.args),{previous:'EXISTS',health:100}); assert.equal(f.writes(),1); assert.equal(f.rows.size,1);});
test('changed evaluation updates existing actor row',async()=>{const f=fixture(); await runPersistenceProbe(f.args); f.args.measurement.observedValue='2027-01-12'; f.args.results[0].status='DRIFTED'; f.args.results[0].healthScore=50; f.args.results[1].status='AT_RISK'; assert.deepEqual(await runPersistenceProbe(f.args),{previous:'EXISTS',health:50}); assert.equal(f.rows.size,1); assert.equal(f.writes(),2);});
test('actor isolation', async()=>{const f=fixture(); await runPersistenceProbe(f.args); assert.equal((await runPersistenceProbe({...f.args,accountId:'other-user'})).previous,'NONE'); assert.equal(f.rows.size,2);});
test('unobserved issue refuses before database access',async()=>{const f=fixture(); f.args.measurement.reason='UNAUTHORIZED'; await assert.rejects(runPersistenceProbe(f.args)); assert.equal(f.migrations(),0); assert.equal(f.writes(),0);});
test('wrong issue or absent actor refuses before database access',async()=>{const f=fixture(); await assert.rejects(runPersistenceProbe({...f.args,accountId:''})); await assert.rejects(runPersistenceProbe({...f.args,measurement:{...f.args.measurement,issueKey:'OTHER-1'}})); assert.equal(f.migrations(),0);});
test('failed migration stops all writes',async()=>{const f=fixture(); await assert.rejects(runPersistenceProbe({...f.args,migrate:async()=>{throw Error('migration failure');}})); assert.equal(f.writes(),0);});
test('readback failure does not report success',async()=>{const f=fixture(); f.args.sql={prepare:()=>({bindParams:()=>({execute:async()=>({rows:[]})})})}; await assert.rejects(runPersistenceProbe(f.args),/verification failed/);});
test('draft has six unique idempotent single-table migrations without foreign keys',()=>{assert.equal(draftMigrations.length,6); assert.equal(new Set(draftMigrations.map(x=>x[0])).size,6); for(const [,ddl] of draftMigrations){assert.match(ddl,/^CREATE TABLE IF NOT EXISTS /); assert.doesNotMatch(ddl,/FOREIGN KEY|;/i);}});
