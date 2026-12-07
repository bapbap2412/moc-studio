
import mysql from "mysql2/promise";

const ca = process.env.DB_SSL_CA?.replace(/\\n/g, "\n").trim();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 4000),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "moc_studio",

  ssl: {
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



