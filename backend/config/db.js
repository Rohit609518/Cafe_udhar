const dns = require("dns");
const mongoose = require("mongoose");

const CONNECT_OPTIONS = {
  maxPoolSize: 10,
  minPoolSize: 1,
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  autoIndex: process.env.NODE_ENV !== "test",
};

const connectDB = async (uri = process.env.MONGO_URI) => {
  if (!uri) {
    throw new Error(
      "MONGO_URI environment variable is missing. Configure it in backend/.env"
    );
  }

  mongoose.set("strictQuery", true);

  let conn;
  try {
    conn = await mongoose.connect(uri, CONNECT_OPTIONS);
  } catch (err) {
    // Fallback to public DNS if the local ISP/router refuses MongoDB Atlas SRV lookups
    if (
      uri.startsWith("mongodb+srv://") &&
      /querySrv\s+(ECONNREFUSED|ETIMEOUT|ENOTFOUND)/i.test(err.message || "")
    ) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      conn = await mongoose.connect(uri, CONNECT_OPTIONS);
    } else {
      throw err;
    }
  }

  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
};

module.exports = { connectDB, disconnectDB };
