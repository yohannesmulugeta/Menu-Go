import {mkdirSync,readFileSync,writeFileSync,existsSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

export function sqliteBinding(db){
 return {prepare(sql){let values=[];const statement={bind(...params){values=params;return statement;},async first(){return db.prepare(sql).get(...values)||null;},async all(){return {results:db.prepare(sql).all(...values)};},execute(){const result=db.prepare(sql).run(...values);return {success:true,meta:{changes:Number(result.changes)}};},async run(){return statement.execute();}};return statement;},async batch(statements){db.exec('BEGIN IMMEDIATE');try{const results=statements.map(statement=>statement.execute());db.exec('COMMIT');return results;}catch(error){db.exec('ROLLBACK');throw error;}}};
}
export function localBucket(directory){
 mkdirSync(directory,{recursive:true});const path=key=>join(directory,createHash('sha256').update(key).digest('hex')+'.png');
 return {async put(key,bytes){writeFileSync(path(key),Buffer.from(bytes));},async get(key){return existsSync(path(key))?{body:readFileSync(path(key))}:null;},async head(key){return existsSync(path(key))?{key}:null;},async delete(key){if(existsSync(path(key)))unlinkSync(path(key));}};
}
