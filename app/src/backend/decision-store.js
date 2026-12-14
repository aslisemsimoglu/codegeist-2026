import { createHash } from 'node:crypto';
// Provisional DEV-only aggregate, not the approved six-table schema.
export const DEV_DDL = `CREATE TABLE IF NOT EXISTS dd_decision_workspace_dev_v1 (
  actor_key CHAR(64) PRIMARY KEY, revision INT NOT NULL, document_json MEDIUMTEXT NOT NULL
)`;
export class ServiceError extends Error { constructor(code, message) { super(message); this.code = code; } }
export function createDecisionStore(sql, migrate) {
  const query = (text, ...params) => sql.prepare(text).bindParams(...params).execute();
  const actorKey = actor => {
    if (typeof actor !== 'string' || !actor || actor.length > 256) throw new ServiceError('UNAUTHORIZED', 'Sign in required.');
    return createHash('sha256').update('dd-workspace-dev-v1:').update(actor).digest('hex');
  };
  async function load(actor) {
    const key = actorKey(actor);
    await migrate();
    const r = await query('SELECT revision, document_json FROM dd_decision_workspace_dev_v1 WHERE actor_key = ?', key);
    if (!Array.isArray(r.rows) || r.rows.length > 1) throw new Error('Invalid workspace read');
    if (!r.rows.length) return {revision: 0, decisions: [], events: []};
    const {revision, document_json} = r.rows[0];
    const doc = JSON.parse(document_json);
    if (!Number.isSafeInteger(Number(revision)) || Number(revision) < 1 || !Array.isArray(doc.decisions) || !Array.isArray(doc.events)) throw new Error('Invalid workspace document');
    return {revision: Number(revision), decisions: doc.decisions, events: doc.events};
  }
  async function save(actor, previous, next) {
    const key = actorKey(actor);
    const json = JSON.stringify({decisions: next.decisions, events: next.events});
    if (Buffer.byteLength(json, 'utf8') > 300000) throw new ServiceError('LIMIT', 'Development workspace size limit reached.');
    const revision = previous.revision + 1;
    let r;
    // Insert-once, then revision-checked single statement updates. Never blindly retry a write.
    if (previous.revision === 0) {
      r = await query('INSERT INTO dd_decision_workspace_dev_v1 (actor_key, revision, document_json) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE revision = revision', key, revision, json);
    } else {
      r = await query('UPDATE dd_decision_workspace_dev_v1 SET revision = ?, document_json = ? WHERE actor_key = ? AND revision = ?', revision, json, key, previous.revision);
    }
    if (Number(r.rows?.affectedRows) !== 1) throw new ServiceError('CONFLICT', 'Workspace changed. Reload and try again.');
    // Verify actual stored value; if another write won after ours, do not claim success.
    const actual = await load(actor);
    if (actual.revision !== revision || JSON.stringify({decisions:actual.decisions, events:actual.events}) !== json) throw new ServiceError('WRITE_UNCERTAIN', 'Write outcome uncertain. Reload before retrying.');
    return actual;
  }
  return {load, save};
}
