// --- Imports ---
const { Redis } = require("ioredis");
const { Pool } = require("pg");

// --- Initialization ---

// Connect to Redis (our queue)
const redisClient = new Redis();

// Connect to Postgres (our database)
const dbPool = new Pool({
  user: "admin",
  password: "password",
  host: "localhost",
  database: "analytics",
  port: 5432,
});

// --- The Worker Logic ---

// We create an 'async' function so we can use 'await' inside it
async function startWorker() {
  console.log("Worker started. Waiting for events...");

  // This loop runs forever
  while (true) {
    try {
      // 1. Pull one event from the queue
      // 'brpop' is a "blocking pop". It's the most efficient way to wait.
      // It 'blocks' the connection (pauses it) until an item is available.
      // The '0' means it will wait forever (no timeout).
      const result = await redisClient.brpop("event_queue", 0);

      // 'result' is an array: [queueName, eventString]
      // We only care about the event string, which is the second item (index 1)
      const eventString = result[1];
      const event = JSON.parse(eventString); // Turn the text back into an object

      // 2. Process and 3. Write the event into the database
      const query = `
        INSERT INTO events (site_id, event_type, path, user_id, timestamp)
        VALUES ($1, $2, $3, $4, $5)
      `;

      const values = [
        event.site_id,
        event.event_type,
        event.path,
        event.user_id,
        event.timestamp,
      ];

      // Run the query to insert the data
      await dbPool.query(query, values);

      console.log(`Processed event for site: ${event.site_id}`);
    } catch (error) {
      console.error("Error processing event:", error);
      // In a real production app, you would move this failed event
      // to a separate "dead-letter queue" for inspection.
    }
  }
}

// Start the worker function!
startWorker();
