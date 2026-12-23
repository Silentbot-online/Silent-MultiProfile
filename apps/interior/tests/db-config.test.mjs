import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connectionOptions} from '../server/db.mjs';
test('managed mysql URI is parsed without dropping certificate verification',()=>{
 const a=connectionOptions({DATABASE_URL:'mysql://test:fixture%40word@db.example.invalid:3307/fixture'});
 assert.deepEqual(a,{host:'db.example.invalid',port:3307,user:'test',password:'fixture@word',database:'fixture',ssl:{rejectUnauthorized:true}});
});
test('explicit loopback fixtures do not require remote TLS',()=>{
 const a=connectionOptions({DB_HOST:'127.0.0.1',DB_USER:'test',DB_PASSWORD:'fixture',DB_NAME:'local'});
 assert.equal(a.ssl,undefined);assert.equal(a.port,3306);
});
test('invalid settings are rejected without echoing credentials',()=>{
 assert.throws(()=>connectionOptions({DATABASE_URL:'https://test:fixture@db.example.invalid/a'}),/^Error: Invalid database connection settings$/);
 assert.throws(()=>connectionOptions({DB_HOST:'127.0.0.1',DB_PORT:'0',DB_USER:'test',DB_PASSWORD:'fixture',DB_NAME:'local'}),/invalid database connection settings/);
});
