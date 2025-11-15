# Website Analytics Service

This project is a high-performance analytics ingestion and reporting service, built to handle a high volume of events by decoupling the ingestion (writing) from the processing.

## 🏛️ Architecture Decision

The system is built as three distinct services, as required by the problem statement, to ensure the ingestion endpoint (`POST /event`) is extremely fast.

1.  **Ingestion API (Service 1):** A **Node.js/Express** server that handles the `POST /event` endpoint.
2.  **Queue:** **Redis** is used as an in-memory, high-speed message queue.
3.  **Processor (Service 2):** A separate **Node.js** background script that acts as a worker.
4.  **Database:** **PostgreSQL** is used as the relational database for data storage and aggregation.

**Why this architecture?**

The primary challenge is speed. The ingestion API cannot make the client wait for a slow database write.

- Using **Redis as a queue** is the solution. When an event arrives, the API only performs two fast operations:
  1.  Validates the JSON.
  2.  Pushes the event string into a Redis list (`LPUSH`).
- This in-memory operation is nearly instantaneous. The API can then immediately return `202 Accepted` to the client.
- The **Worker** runs as a separate process. It efficiently waits for new items in the queue using a blocking pop (`BRPOP`) and handles the slower task of writing each event to the PostgreSQL database.
- This "decoupled" design means that even if the database is slow or temporarily down, the Ingestion API continues to run at full speed, and events are safely queued in Redis.

## 🗄️ Database Schema

We use a single table named `events` to store all incoming analytics data.

An index (`idx_events_site_id_timestamp`) is created on the `site_id` and `timestamp` columns to make the `GET /stats` queries fast and efficient.

```sql
CREATE TABLE events (
    id SERIAL PRIMARY KEY,
    site_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    path VARCHAR(255) NOT NULL,
    user_id VARCHAR(255),
    timestamp TIMESTAMPTZ NOT NULL
);

-- Index for fast reporting queries
CREATE INDEX idx_events_site_id_timestamp ON events (site_id, timestamp);
```

## 🚀 Setup Instructions

**Prerequisites:**

- Node.js
- Docker & Docker Compose

---

1.  **Clone & Install Dependencies:**

    ```bash
    git clone https://github.com/ras41/analytics-service.git
    cd analytics-service
    npm install
    ```

2.  **Start Database & Queue:**
    Run the following command to start the PostgreSQL and Redis services in the background.

    ```bash
    docker-compose up -d
    ```

3.  **Run the Application:**
    You must run two processes in two separate terminals:

    - **Terminal 1 (API Server):**

      ```bash
      node api.js
      ```

      _(You should see: API server listening on http://localhost:3000)_

    - **Terminal 2 (Worker):**
      ```bash
      node worker.js
      ```
      _(You should see: Worker started. Waiting for events...)_

The system is now fully operational.

## 📋 API Usage

### 1. POST /event

Sends an analytics event to be processed. The server will immediately respond with `202 Accepted`.

```bash
curl -X POST 'http://localhost:3000/event' \
-H 'Content-Type: application/json' \
-d '{
    "site_id": "site-abc-123",
    "event_type": "page_view",
    "path": "/pricing",
    "user_id": "user-xyz-789",
    "timestamp": "2025-11-12T19:30:01Z"
}'
```

### 2. GET /stats

Retrieves aggregated stats for a given `site_id` and `date`.

```bash
curl -X GET 'http://localhost:3000/stats?site_id=site-abc-123&date=2025-11-12'
```

**Example Response:**

```json
{
  "site_id": "site-abc-123",
  "date": "2025-11-12",
  "total_views": 9,
  "unique_users": 3,
  "top_paths": [
    { "path": "/pricing", "views": 5 },
    { "path": "/", "views": 3 },
    { "path": "/blog", "views": 1 }
  ]
}
```
