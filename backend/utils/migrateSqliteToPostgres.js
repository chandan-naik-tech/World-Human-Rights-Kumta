const path = require('path');
const fs = require('fs');
const { sequelize } = require('../config/db');
const {
  Admin,
  Leader,
  Member,
  Gallery,
  Video,
  Activity,
  News,
  Contact,
  Settings
} = require('../models');

let sqlite3;
try {
  sqlite3 = require('sqlite3');
} catch (err) {
  console.error('sqlite3 package is required to run this migration script. Run `npm install sqlite3 --no-save` in backend/ first.');
  process.exit(1);
}

const sqlitePath = path.join(__dirname, '../database/whr_database.sqlite');
const forceOverwrite = process.argv.includes('--force');

const readSqliteTable = (db, tableName) =>
  new Promise((resolve, reject) => {
    db.all(`SELECT * FROM "${tableName}"`, (err, rows) => {
      if (err) {
        if (err.message.includes('no such table')) {
          return resolve([]);
        }
        return reject(err);
      }
      resolve(rows || []);
    });
  });

const normalizeRowDates = (row) => {
  const normalized = { ...row };
  for (const key of ['createdAt', 'updatedAt', 'date']) {
    if (normalized[key] !== undefined && normalized[key] !== null && normalized[key] !== '') {
      const parsed = new Date(normalized[key]);
      if (!Number.isNaN(parsed.getTime())) {
        normalized[key] = parsed;
      }
    }
  }
  return normalized;
};

const migrate = async () => {
  if (!fs.existsSync(sqlitePath)) {
    console.error(`SQLite database file not found at: ${sqlitePath}`);
    process.exit(1);
  }

  const sqliteDb = new sqlite3.Database(sqlitePath, sqlite3.OPEN_READONLY);

  try {
    await sequelize.authenticate();
    console.log('Connected to Neon PostgreSQL database.');

    if (forceOverwrite) {
      console.log('--force enabled: dropping and recreating PostgreSQL tables...');
      await sequelize.sync({ force: true });
    } else {
      await sequelize.sync();
    }

    const models = [Admin, Leader, Member, Gallery, Video, Activity, News, Contact, Settings];
    const queryInterface = sequelize.getQueryInterface();

    if (!forceOverwrite) {
      for (const Model of models) {
        const existingCount = await Model.count();
        if (existingCount > 0) {
          console.error(
            `Target PostgreSQL table "${Model.getTableName()}" already contains ${existingCount} row(s). ` +
            'Re-run with `npm run migrate:sqlite -- --force` to overwrite existing PostgreSQL tables.'
          );
          process.exit(1);
        }
      }
    }

    const transaction = await sequelize.transaction();
    try {
      for (const Model of models) {
        const tableName = Model.getTableName();
        const rows = (await readSqliteTable(sqliteDb, tableName)).map(normalizeRowDates);

        if (rows.length > 0) {
          await queryInterface.bulkInsert(tableName, rows, { transaction });
          console.log(`Migrated ${rows.length} row(s) into "${tableName}".`);
        } else {
          console.log(`Skipped "${tableName}" (0 rows in SQLite).`);
        }

        // Sync PostgreSQL auto-increment sequence after inserting explicit IDs
        await sequelize.query(
          `SELECT setval(pg_get_serial_sequence('"${tableName}"', 'id'), COALESCE((SELECT MAX(id) FROM "${tableName}"), 1), (SELECT COUNT(*) > 0 FROM "${tableName}"));`,
          { transaction }
        );
      }

      await transaction.commit();
      console.log('SQLite to Neon PostgreSQL migration completed successfully!');
      process.exit(0);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  } finally {
    sqliteDb.close();
  }
};

migrate();
