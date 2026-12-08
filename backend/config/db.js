const { Sequelize } = require('sequelize');
const pg = require('pg');
require('pg-hstore');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables before reading DATABASE_URL (for local dev)
dotenv.config({ path: path.join(__dirname, '../.env') });

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  const message =
    'DATABASE_URL is not defined. Please set your Neon PostgreSQL connection string in backend/.env or environment variables.';
  console.error(message);
  if (!process.env.VERCEL) {
    process.exit(1);
  }
  throw new Error(message);
}

let parsedUrl;
try {
  parsedUrl = new URL(databaseUrl);
} catch (error) {
  const message = `Invalid DATABASE_URL format: ${error.message}`;
  console.error(message);
  if (!process.env.VERCEL) {
    process.exit(1);
  }
  throw new Error(message);
}

const sslMode = parsedUrl.searchParams.get('sslmode');
const useSSL =
  process.env.DB_SSL !== 'false' &&
  sslMode !== 'disable' &&
  (parsedUrl.hostname.includes('neon.tech') ||
    Boolean(sslMode) ||
    process.env.NODE_ENV === 'production');

const rejectUnauthorized =
  process.env.DB_SSL_REJECT_UNAUTHORIZED !== undefined
    ? process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true'
    : sslMode === 'verify-full';

// Initialize Sequelize with PostgreSQL dialect (configured for Neon + Vercel serverless)
const sequelize = new Sequelize(
  decodeURIComponent(parsedUrl.pathname.replace(/^\//, '')),
  decodeURIComponent(parsedUrl.username),
  decodeURIComponent(parsedUrl.password),
  {
    host: parsedUrl.hostname,
    port: Number(parsedUrl.port) || 5432,
    dialect: 'postgres',
    dialectModule: pg,
    logging: false, // Turn off console logs of SQL statements for cleaner startup
    pool: {
      max: process.env.VERCEL ? 3 : 10,
      min: 0,
      acquire: 30000,
      idle: process.env.VERCEL ? 5000 : 10000
    },
    dialectOptions: useSSL
      ? {
          ssl: {
            require: true,
            rejectUnauthorized
          }
        }
      : {}
  }
);

const connectDB = async () => {
  try {
    await sequelize.authenticate();
    console.log('Neon PostgreSQL Database Connected successfully.');
  } catch (error) {
    console.error('Unable to connect to the Neon PostgreSQL database:', error.message);
    if (!process.env.VERCEL) {
      process.exit(1);
    }
    throw error;
  }
};

module.exports = { sequelize, connectDB };
