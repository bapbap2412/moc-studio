
import mysql from "mysql2/promise";

const ca = process.env.DB_SSL_CA?.replace(/\\n/g, "\n").trim();
const host = process.env.DB_HOST || "127.0.0.1";
const isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(host.toLowerCase());

const pool = mysql.createPool({
  // Keep local development on the usual WAMP/MySQL endpoint unless explicitly
  // configured for TiDB Cloud (which supplies DB_HOST and DB_PORT=4000).
  host,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "moc_studio",

  ssl: isLocalDatabase
    ? undefined
    : {
        ca: ca || undefined,
        minVersion: "TLSv1.2",
        rejectUnauthorized: true,
      },

  charset: "utf8mb4",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

export default pool;



