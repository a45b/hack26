import duckdb from 'duckdb';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

BigInt.prototype.toJSON = function() { return this.toString(); };

const db = new duckdb.Database(':memory:');
let globalCon = null;

function getConnection() {
  if (!globalCon) {
    globalCon = db.connect();
  }
  return globalCon;
}

/**
 * Loads a JSON array into an in-memory DuckDB table and returns its schema.
 * @param {Array} dataArray The data to load.
 * @param {string} tableName The name of the table to create.
 * @returns {Promise<string>} The schema of the created table as a string.
 */
export async function loadDataAndGetSchema(dataArray, tableName = 'api_data') {
  const tempFilePath = path.join(os.tmpdir(), `duckdb_temp_${Date.now()}.json`);
  await fs.writeFile(tempFilePath, JSON.stringify(dataArray));

  const con = getConnection();

  return new Promise((resolve, reject) => {
    // Drop table if it exists
    con.run(`DROP TABLE IF EXISTS ${tableName}`, (err) => {
      if (err) return reject(err);

      // Create table from JSON
      con.run(`CREATE TABLE ${tableName} AS SELECT * FROM read_json_auto('${tempFilePath}')`, async (err) => {
        // Clean up temp file
        await fs.unlink(tempFilePath).catch(() => {});
        
        if (err) {
          return reject(err);
        }

        // Get schema
        con.all(`DESCRIBE ${tableName}`, (err, res) => {
          if (err) {
            return reject(err);
          }
          
          const schema = res.map(row => `${row.column_name}: ${row.column_type}`).join('\\n');
          resolve(schema);
        });
      });
    });
  });
}

/**
 * Executes a SQL query against the in-memory DuckDB.
 * @param {string} sqlQuery The SQL query to run.
 * @returns {Promise<Array>} The query results.
 */
export function executeSql(sqlQuery) {
  const con = getConnection();
  return new Promise((resolve, reject) => {
    con.all(sqlQuery, (err, res) => {
      if (err) {
        return reject(err);
      }
      resolve(res);
    });
  });
}
