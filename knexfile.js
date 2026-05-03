require('dotenv').config();

const connection = process.env.DATABASE_URL || 'sqlite://./database.sqlite';
const isSqlite = connection.startsWith('sqlite:');

module.exports = {
  client: isSqlite ? 'sqlite3' : 'pg',
  connection: isSqlite
    ? {
        filename: './database.sqlite'
      }
    : connection,
  useNullAsDefault: true,
  pool: {
    min: 0,
    max: 7
  }
};
