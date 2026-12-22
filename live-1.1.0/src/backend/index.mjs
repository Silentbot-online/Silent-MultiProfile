import {reportReadiness} from '../../scripts/public-smoke.mjs';
import http from 'node:http';
import {handleRequest} from './app.mjs';
const production=process.env.NODE_ENV==='production';
const server=http.createServer(handleRequest);
const port=Number(process.env.PORT||3000);
server.listen(port,production?'0.0.0.0':'127.0.0.1',()=>{console.log('Silent MultiProfile web portal started');void reportReadiness();});
