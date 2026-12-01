import mongoose from "mongoose";

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

export const dbConnection = async () => {
  const maxRetries = parseInt(process.env.DB_RETRY_ATTEMPTS) || 3;
  const retryDelay = parseInt(process.env.DB_RETRY_DELAY) || 5000;
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    console.error("MongoDB connection failed: MONGO_URI is missing.");
    process.exit(1);
  }

  const commonOptions = {
    serverSelectionTimeoutMS: 20000,
    socketTimeoutMS: 45000,
    family: 4,
    bufferCommands: true,
    maxPoolSize: 10,
    retryWrites: true,
    w: "majority",
  };

  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const connection = await mongoose.connect(mongoUri, commonOptions);
      return onConnected(connection);
    } catch (error) {
      lastError = error;
      console.error(
        `MongoDB connection attempt ${attempt}/${maxRetries} failed:`,
        error.message
      );

      if (attempt < maxRetries) {
        await sleep(retryDelay);
      }
    }
  }

  console.error(
    "All MongoDB connection attempts failed. Check Atlas network access and credentials.",
    lastError?.message
  );
  process.exit(1);
};

function onConnected(connection) {
  const db = connection.connection.db.databaseName;
  const host = connection.connection.host;
  console.log(`MongoDB connected — ${db} @ ${host}`);

  mongoose.connection.on("error", (err) =>
    console.error("DB error:", err.message)
  );
  mongoose.connection.on("disconnected", () =>
    console.warn("DB disconnected")
  );
  mongoose.connection.on("reconnected", () =>
    console.log("DB reconnected")
  );

  import("../models/eventSchema.js").then(({ Event }) => {
    Event.updateMany(
      {
        $or: [
          { rating: { $type: "number" } },
          { rating: null },
          { rating: { $exists: false } }
        ]
      },
      {
        $set: {
          rating: { average: 0, totalRatings: 0 }
        }
      }
    ).then(result => {
      if (result.modifiedCount > 0) {
        console.log(
          `Migrated ${result.modifiedCount} event(s): rating field fixed`
        );
      }
    }).catch(err =>
      console.error("Rating migration error:", err.message)
    );
  });

  return connection;
}
