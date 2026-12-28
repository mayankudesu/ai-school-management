// Entry point of the backend: connects to MongoDB, then starts the HTTP server.

import mongoose from "mongoose";
import { createApp } from "./app.js";
import { config } from "./config.js";

// Step 1: Connect to MongoDB using the URL in Backend/.env
await mongoose.connect(config.mongoUri);
console.log("Connected to MongoDB");

// Step 2: Start the Express server
const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`Fernhill API listening on http://localhost:${config.port}`);
});

// Step 3: Close server and database cleanly when you press Ctrl+C
async function shutdown() {
  server.close();
  await mongoose.disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
