export function connectionOptions(env=process.env){
  let host=env.DB_HOST, port=env.DB_PORT||3306, user=env.DB_USER, password=env.DB_PASSWORD, database=env.DB_NAME;
  if(env.DATABASE_URL){
    let u;
    try{
      u=new URL(env.DATABASE_URL);
      if(u.protocol!=='mysql:'||!u.hostname||u.hash)throw Error('invalid');
      host=u.hostname.replace(/^\[|\]$/g,'');port=u.port||3306;
      user=decodeURIComponent(u.username);password=decodeURIComponent(u.password);
      database=decodeURIComponent(u.pathname.slice(1));
    }catch{throw Error('Invalid database connection settings');}
  }
  port=Number(port);
  if(!host||!user||!password||!database||database.includes('/')||!Number.isInteger(port)||port<1||port>65535)
    throw Error('Missing or invalid database connection settings');
  const local=['localhost','127.0.0.1','::1'].includes(host.toLowerCase());
  return {host,port,user,password,database,...(local?{}:{ssl:{rejectUnauthorized:true}})};
}

let cached;
export async function getPool(){
  if (cached) return cached;
  const mysql=(await import('mysql2/promise')).default;
  const pool=mysql.createPool({
    ...connectionOptions(),charset:'utf8mb4',
    multipleStatements:false,waitForConnections:true,connectionLimit:5,queueLimit:100,connectTimeout:10000
  });
  try {await pool.execute('SELECT 1');cached=pool;return cached;}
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
