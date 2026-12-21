import mysql from 'mysql2/promise';
let pool: ReturnType<typeof mysql.createPool>;
function conn() {
 if(pool) return pool;
 const {DATABASE_URL,DB_HOST,DB_DATABASE,DB_USERNAME,DB_PASSWORD,DB_PORT,DB_TLS}=process.env;
 let host=DB_HOST, database=DB_DATABASE, user=DB_USERNAME, password=DB_PASSWORD, port=Number(DB_PORT||3306);
 if(DATABASE_URL){
  const url=new URL(DATABASE_URL);
  if(url.protocol!=='mysql:' || url.search || url.hash || url.pathname.slice(1).includes('/')) throw new Error('Database environment is invalid');
  host=url.hostname;database=decodeURIComponent(url.pathname.slice(1));user=decodeURIComponent(url.username);password=decodeURIComponent(url.password);port=Number(url.port||3306);
 }
 if(!host||!database||!user||!password||!Number.isInteger(port)||port<1||port>65535) throw new Error('Database environment is incomplete');
 const loopback=host==='localhost'||host==='127.0.0.1'||host==='::1'||host==='[::1]';
 const enforceTLS=!loopback || DB_TLS==='true';
 return pool=mysql.createPool({host,database,user,password,port,ssl:enforceTLS?{rejectUnauthorized:true,verifyIdentity:true}:undefined,connectTimeout:4000,waitForConnections:true,connectionLimit:5,queueLimit:25,charset:'utf8mb4'});
}
function queries(p:mysql.Pool|mysql.PoolConnection){
 return {
  engine:'mysql' as const,
  get:async <T>(sql:string, params:unknown[]=[])=>{const [rows]=await p.execute(sql,params as any);return (rows as T[])[0]},
  all:async <T>(sql:string, params:unknown[]=[])=>{const [rows]=await p.execute(sql,params as any);return rows as T[]},
  run:async (sql:string, params:unknown[]=[])=>{const [r]=await p.execute(sql,params as any);const f=r as mysql.ResultSetHeader;return {lastID:f.insertId,changes:f.affectedRows}}
 };
}


export async function getDb(){
 const pool=conn();
 return {...queries(pool),transaction:async <T>(work:(db:ReturnType<typeof queries>)=>Promise<T>):Promise<T>=>{
  const c=await pool.getConnection();
  try { await c.beginTransaction();const v=await work(queries(c));await c.commit();return v; }
  catch(e){try { await c.rollback(); }catch{} throw e;}
  finally{c.release()}
 }};
}
