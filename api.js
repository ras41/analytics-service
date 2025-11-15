// --- Imports ---
const express = require("express");
const { Redis } = require("ioredis");
const { Pool } = require("pg");

// --- Initialization ---
const app = express();
app.use(express.json()); // Middleware to parse JSON bodies

// Connect to Redis (our queue)
const redisClient = new Redis(); // Connects to localhost:6379 by default

// Connect to Postgres (our database)
const dbPool = new Pool({
  user: "admin",
  password: "password",
  host: "localhost",
  database: "analytics",
  port: 5432,
});

// --- SERVICE 1: The "Ingestion" API ---
// This is the core of our first service.
app.post("/event", async (req, res) => {
  const event = req.body;

  // 1. Validate the JSON body
  if (!event.site_id || !event.event_type) {
    return res
      .status(400)
      .send({ error: "site_id and event_type are required" });
  }

  try {
    // 2. Place the event into an asynchronous processing queue
    // We 'stringify' the event object into a text string to store it in Redis
    await redisClient.lpush("event_queue", JSON.stringify(event));

    // 3. Immediately return Success
    return res.status(202).send({ message: "Event accepted" });
  } catch (error) {
    console.error("Error queueing event:", error);
    return res.status(500).send({ error: "Internal server error" });
  }
});

// --- SERVICE 3: The "Reporting" API ---
//
app.get("/stats", async (req, res) => {
  // 1. Get query parameters from the URL
  // (e.g., /stats?site_id=abc&date=2025-11-12)
  const { site_id, date } = req.query;

  // 2. Validate the input
  if (!site_id || !date) {
    return res.status(400).send({ error: "site_id and date are required" });
  }

  try {
    // 3. Run our SQL queries
    // We use Promise.all to run both queries at the same time (in parallel)
    // for better performance.
    const [summaryResult, topPathsResult] = await Promise.all([
      // Query 1: Get total views and unique users
      dbPool.query(
        `
        SELECT
            COUNT(*) AS total_views,
            COUNT(DISTINCT user_id) AS unique_users
        FROM events
        WHERE site_id = $1 AND DATE(timestamp) = $2
        `,
        [site_id, date]
      ),

      // Query 2: Get top 3 paths
      dbPool.query(
        `
        SELECT path, COUNT(*) AS views
        FROM events
        WHERE site_id = $1 AND DATE(timestamp) = $2
        GROUP BY path
        ORDER BY views DESC
        LIMIT 3
        `,
        [site_id, date]
      ),
    ]);

    // 4. Format the final JSON response
    // The query result is in 'rows[0]' for the first query
    const summary = summaryResult.rows[0];

    // The query result is in 'rows' for the second query (it's a list)
    const topPaths = topPathsResult.rows;

    const response = {
      site_id: site_id,
      date: date,
      total_views: parseInt(summary.total_views, 10),
      unique_users: parseInt(summary.unique_users, 10),
      top_paths: topPaths.map((row) => ({
        path: row.path,
        views: parseInt(row.views, 10),
      })),
    };

    return res.status(200).send(response);
  } catch (error) {
    console.error("Error querying stats:", error);
    return res.status(500).send({ error: "Internal server error" });
  }
});

// --- Start the server ---
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`);
});
