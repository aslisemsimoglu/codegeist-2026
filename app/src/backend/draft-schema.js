// Candidate schema only. Do not enqueue/apply until the shared contract is approved.
// Forge SQL does not support foreign keys or multi-statement transactions.
export const draftMigrations = Object.freeze([
  ['v001_create_decisions', `CREATE TABLE IF NOT EXISTS decisions (
    id CHAR(36) PRIMARY KEY, title VARCHAR(200) NOT NULL, description TEXT,
    owner_account_id VARCHAR(128) NOT NULL, status VARCHAR(16) NOT NULL,
    health_score DECIMAL(6,3), confluence_page_id VARCHAR(64), context_snapshot TEXT,
    review_issue_key VARCHAR(128), created_at VARCHAR(32) NOT NULL, updated_at VARCHAR(32) NOT NULL,
    revision INT NOT NULL DEFAULT 0, INDEX ix_decision_owner (owner_account_id)
  )`],
  ['v002_create_assumptions', `CREATE TABLE IF NOT EXISTS assumptions (
    id CHAR(36) PRIMARY KEY, decision_id CHAR(36) NOT NULL, description VARCHAR(500) NOT NULL,
    source_type VARCHAR(32) NOT NULL, source_ref VARCHAR(128) NOT NULL,
    source_field VARCHAR(64), operator VARCHAR(4) NOT NULL, expected_value VARCHAR(255) NOT NULL,
    baseline_value VARCHAR(255), baseline_at VARCHAR(32), tolerance DECIMAL(16,4) NOT NULL,
    weight DECIMAL(16,4) NOT NULL, last_observed_value VARCHAR(255), last_checked_at VARCHAR(32),
    status VARCHAR(16) NOT NULL, INDEX ix_assumption_decision (decision_id)
  )`],
  ['v003_create_measurements', `CREATE TABLE IF NOT EXISTS measurements (
    id CHAR(36) PRIMARY KEY, assumption_id CHAR(36) NOT NULL, observed_value VARCHAR(255),
    reason VARCHAR(32) NOT NULL, state VARCHAR(16) NOT NULL, drift_score DECIMAL(8,6),
    measured_at VARCHAR(32) NOT NULL, INDEX ix_measurement_history (assumption_id, measured_at)
  )`],
  ['v004_create_decision_links', `CREATE TABLE IF NOT EXISTS decision_links (
    from_decision_id CHAR(36) NOT NULL, to_decision_id CHAR(36) NOT NULL, link_type VARCHAR(16) NOT NULL,
    PRIMARY KEY (from_decision_id, to_decision_id, link_type), INDEX ix_reverse_link (to_decision_id, link_type)
  )`],
  ['v005_create_issue_index', `CREATE TABLE IF NOT EXISTS issue_index (
    issue_id VARCHAR(32) NOT NULL, assumption_id CHAR(36) NOT NULL, issue_key VARCHAR(128) NOT NULL,
    PRIMARY KEY (issue_id, assumption_id), INDEX ix_issue_assumption (assumption_id)
  )`],
  ['v006_create_drift_events', `CREATE TABLE IF NOT EXISTS drift_events (
    id CHAR(36) PRIMARY KEY, decision_id CHAR(36) NOT NULL, cause_assumption_id CHAR(36),
    propagated_from_decision_id CHAR(36), event_type VARCHAR(24) NOT NULL, expected_value VARCHAR(255),
    observed_value VARCHAR(255), drift_score DECIMAL(8,6), trigger_type VARCHAR(24) NOT NULL,
    review_issue_key VARCHAR(128), created_at VARCHAR(32) NOT NULL, resolved_at VARCHAR(32),
    INDEX ix_drift_history (decision_id, created_at)
  )`]
].map(Object.freeze));
