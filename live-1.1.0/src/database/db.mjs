let pending;
export function getPool({socketPath}={}){
  return pending??=connect(socketPath).catch(err=>{pending=undefined;throw err;});
}
async function connect(socketPath){
  for(const key of ['DB_HOST','DB_USER','DB_PASSWORD','DB_NAME']){
    if (!process.env[key]) throw Error(`Missing ${key}: use Hostinger server environment settings`);
  }
  const mysql=(await import('mysql2/promise')).default;
  const pool=mysql.createPool({
    ...(socketPath ? {socketPath} : {}),
    host:process.env.DB_HOST==='localhost'?'127.0.0.1':process.env.DB_HOST,timezone:'Z',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,
    password:process.env.DB_PASSWORD,database:process.env.DB_NAME,charset:'utf8mb4',
    multipleStatements:false,waitForConnections:true,connectionLimit:5,queueLimit:100,connectTimeout:10000
  });
  try {await pool.execute('SELECT 1');return pool;}
  catch(err){await pool.end().catch(()=>{});throw err;}
}
export async function sql(statement,values=[]){const [rows]=await(await getPool()).execute(statement,values);return rows;}

/** Run a set of prepared statements atomically on one real MySQL connection. */
export async function transaction(callback){
  const conn=await(await getPool()).getConnection();
  try {
    await conn.beginTransaction();
    const tx={sql:async(statement,values=[])=>{const [rows]=await conn.execute(statement,values);return rows;}};
    const result=await callback(tx);
    await conn.commit();
    return result;
  } catch(err){await conn.rollback().catch(()=>{});throw err;}
  finally{conn.release();}
}
