import { createHash } from 'node:crypto';

// Development-only synthetic data; do not register in production resolvers.
export const PROBE_DDL = `CREATE TABLE IF NOT EXISTS dd_runtime_probe_v1 (
  actor_key CHAR(64) PRIMARY KEY,
  observed_date CHAR(10) NOT NULL,
  launch_status VARCHAR(16) NOT NULL,
  launch_health INT NOT NULL,
  marketing_status VARCHAR(16) NOT NULL
)`;
const READ = 'SELECT observed_date, launch_status, launch_health, marketing_status FROM dd_runtime_probe_v1 WHERE actor_key = ?';
const WRITE = `INSERT INTO dd_runtime_probe_v1 (actor_key, observed_date, launch_status, launch_health, marketing_status)
VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE observed_date = VALUES(observed_date), launch_status = VALUES(launch_status), launch_health = VALUES(launch_health), marketing_status = VALUES(marketing_status)`;

function matches(row, values) {
  return row && row.observed_date === values[0] && row.launch_status === values[1] && Number(row.launch_health) === values[2] && row.marketing_status === values[3];
}

/** Caller must authorize the fixed Jira demo issue using asUser before invoking. */
export async function runPersistenceProbe({ sql, migrate, accountId, measurement, results }) {
  if (typeof accountId !== 'string' || !accountId || measurement?.reason !== 'OBSERVED' || measurement.issueKey !== 'KAN-1') throw new Error('Probe authorization or fixture missing');
  const launch = results.find(d => d.id === 'launch');
  const marketing = results.find(d => d.id === 'marketing');
  if (!launch || !marketing || !/^\d{4}-\d{2}-\d{2}$/.test(measurement.observedValue) || !['VALID','DRIFTED'].includes(launch.status) || !Number.isInteger(launch.healthScore) || launch.healthScore < 0 || launch.healthScore > 100 || !['VALID','DRIFTED','AT_RISK'].includes(marketing.status)) throw new Error('Invalid synthetic evaluation');
  const key = createHash('sha256').update('dd-probe-v1:').update(accountId).digest('hex');
  const values = [measurement.observedValue, launch.status, launch.healthScore, marketing.status];
  await migrate();
  const before = await sql.prepare(READ).bindParams(key).execute();
  if (!Array.isArray(before.rows) || before.rows.length > 1) throw new Error('Invalid read response');
  if (!matches(before.rows[0], values)) await sql.prepare(WRITE).bindParams(key, ...values).execute();
  const after = await sql.prepare(READ).bindParams(key).execute();
  if (!Array.isArray(after.rows) || after.rows.length !== 1 || !matches(after.rows[0], values)) throw new Error('Persistence verification failed');
  return { previous: before.rows.length ? 'EXISTS' : 'NONE', health: values[2] };
}
