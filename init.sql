CREATE TABLE events (
    id SERIAL PRIMARY KEY,
    site_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    path VARCHAR(255) NOT NULL,
    user_id VARCHAR(255),
    timestamp TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_events_site_id_timestamp ON events (site_id, timestamp);