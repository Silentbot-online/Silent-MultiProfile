import {getPool} from '../src/database/db.mjs';
import {checkTables} from '../src/database/schema.mjs';
let pool;
try {
  pool=await getPool();
  await checkTables(pool);
  console.log('Verified the existing portal schema and standard role without writing data.');
} catch(e){ console.error('Schema check failed',e.code||'SCHEMA');process.exitCode=1; }
finally{await pool?.end();}
