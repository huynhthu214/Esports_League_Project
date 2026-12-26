const sql = require("mssql");
const { MongoClient } = require("mongodb");

// ── MS SQL ────────────────────────────────────────────────────
const sqlConfig = {
  user: process.env.SQL_USER || "sa",
  password: process.env.SQL_PASSWORD,
  database: process.env.SQL_DATABASE || "EsportsLeagueDB",
  server: process.env.SQL_SERVER || "localhost",
  port: parseInt(process.env.SQL_PORT) || 1433,
  options: { encrypt: false, trustServerCertificate: true },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};

let sqlPool = null;

const connectSQL = async () => {
  if(!/^EsportsV2(_[A-Za-z0-9]+)?$/.test(sqlConfig.database)) throw Error("Expected dedicated V2 SQL database");
  sqlPool = await sql.connect(sqlConfig);
  console.log("✅ MS SQL Server connected");
  return sqlPool;
};

const getPool = () => {
  if (!sqlPool) throw new Error("SQL pool chưa khởi tạo");
  return sqlPool;
};

// ── MongoDB Native Driver ─────────────────────────────────────
let mongoClient = null;
let mongoDb = null;

const connectMongo = async () => {
  try {
    mongoClient ??= new MongoClient(process.env.MONGODB_URI, {serverSelectionTimeoutMS:3000});
    if(mongoClient.db().databaseName!==sqlConfig.database)return false;
    mongoDb = mongoClient.db();
    await mongoDb.command({ping:1});
    return true;
  } catch { return false; }
};
const getMongoDb = () => {
  if (!mongoDb) throw Error("Analytics unavailable");
  return mongoDb;
};
const close = async () => Promise.all([sqlPool?.close(),mongoClient?.close()]);
module.exports = { connectSQL, connectMongo, getPool, getMongoDb, sql, sqlConfig, close };
