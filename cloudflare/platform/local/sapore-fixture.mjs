import {readFileSync} from 'node:fs';
import {DEFAULT_FEATURES,DEFAULT_CONTENT,FEATURE_KEYS} from '../config/registry.mjs';
import {validateConfig} from '../config/validation.mjs';
import {hashPassword} from '../auth/passwords.mjs';
import {resolveFeatures,capabilityManifest} from '../config/resolution.mjs';

export const source=JSON.parse(readFileSync(new URL('../../../data/sapore-menu.json',import.meta.url),'utf8'));
export const localCanonical='https://admaki-menu-platform-staging.yohannesmulugeta084.workers.dev';
export const itemId=name=>'sapore-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
export const fixtureConfig=()=>validateConfig({schema_version:2,template_id:'italian-editorial',template_version:1,
 features:{...DEFAULT_FEATURES,'menu.popular':false,'menu.variants':false,'menu.dietary_labels':false,'brand.cover':false,'guest.hours':false,'guest.language':false,'guest.wifi':false,'menu.story':false,'analytics.collection':true},
 theme:{background:'#FAF7EF',surface:'#FFFFFF',text:'#262622',accent:'#967333',font:'serif',radius:'square'},
 content_settings:{...structuredClone(DEFAULT_CONTENT),logo_url:localCanonical+'/local-assets/sapore-logo.svg',pricing:{mode:'custom',vat_rate:15,service_rate:5,text:source.disclosure,placement:'bottom'}}});

// Only a caller-owned local SQLite DatabaseSync may be passed here. No remote client is accepted.
export function seedSapore(db,accounts){
 if(db.constructor.name!=='DatabaseSync')throw Error('Local SQLite is required.');
 db.prepare('INSERT OR IGNORE INTO template_releases(template_id,version,name,supported_features_json) VALUES(?,?,?,?)').run('italian-editorial',1,'Italian editorial',JSON.stringify(FEATURE_KEYS));
 if(db.prepare('SELECT 1 FROM restaurants WHERE id=?').get(source.restaurant.id))return {seeded:false};
 const config=fixtureConfig(),r=source.restaurant;
 db.exec('BEGIN IMMEDIATE');
 try{
  db.prepare('INSERT INTO restaurants(id,name,slug,currency,timezone,status) VALUES(?,?,?,?,?,?)').run(r.id,r.name,r.slug,r.currency,r.timezone,'draft');
  db.prepare('INSERT INTO restaurant_configs(restaurant_id,schema_version,template_id,template_version,features_json,theme_json,content_settings_json) VALUES(?,?,?,?,?,?,?)').run(r.id,2,config.template_id,1,JSON.stringify(config.features),JSON.stringify(config.theme),JSON.stringify(config.content_settings));
  let order=0;
  for(const [index,category] of source.categories.entries()){
   db.prepare('INSERT INTO categories(id,restaurant_id,name,sort_order) VALUES(?,?,?,?)').run('sapore-'+category.id,r.id,category.name,index);
   for(const item of category.items)db.prepare('INSERT INTO menu_items(id,restaurant_id,category_id,name,description,price,sort_order) VALUES(?,?,?,?,?,?,?)').run(itemId(item.name),r.id,'sapore-'+category.id,item.name,item.description+(item.seasonal?' '+item.seasonal+'.':''),item.price,order++);
  }
  for(const [role,account]of Object.entries(accounts)){
   const id='local-sapore-'+role,h=hashPassword(account.password);
   db.prepare('INSERT INTO users(id,email) VALUES(?,?)').run(id,id+'@example.invalid');
   db.prepare('INSERT INTO login_credentials(user_id,username,hash_format,password_hash,parameters_json,must_change_password) VALUES(?,?,?,?,?,0)').run(id,account.username,h.hash_format,h.password_hash,h.parameters_json);
   if(role==='owner')db.prepare('INSERT INTO platform_admins(user_id) VALUES(?)').run(id);
   else db.prepare("INSERT INTO restaurant_members(id,restaurant_id,user_id,role) VALUES(?,?,?,'manager')").run(id,r.id,id);
  }
  // Synthetic foreign tenant is never published; used for authorization verification.
  db.prepare("INSERT INTO restaurants(id,name,slug,status) VALUES('local-foreign','Synthetic isolation check','local-foreign','draft')").run();
  db.exec('COMMIT');return {seeded:true,categories:7,items:order};
 }catch(error){db.exec('ROLLBACK');throw error;}
}

// Initial local publication uses the same snapshot DTO and feature catalogue as the shared publisher.
// Subsequent dashboard publications go through the unchanged shared publication handler.
export function publishInitialLocal(db){
 const id=source.restaurant.id;
 if(db.prepare('SELECT 1 FROM restaurant_publication_heads WHERE restaurant_id=?').get(id))return false;
 const row=db.prepare('SELECT * FROM restaurant_configs WHERE restaurant_id=?').get(id);
 const config={schema_version:row.schema_version,template_id:row.template_id,template_version:row.template_version,features:JSON.parse(row.features_json),theme:JSON.parse(row.theme_json),content_settings:JSON.parse(row.content_settings_json)};
 const restaurant=db.prepare('SELECT id,name,slug,currency,timezone,status FROM restaurants WHERE id=?').get(id);
 const data={categories:db.prepare('SELECT id,name,sort_order FROM categories WHERE restaurant_id=? ORDER BY sort_order,id').all(id),items:db.prepare('SELECT id,name,description,price,category_id,image_url,is_popular FROM menu_items WHERE restaurant_id=? ORDER BY sort_order,id').all(id),variants:[],translations:[],hours:[],timezone:restaurant.timezone};
 const policies=Object.fromEntries(db.prepare('SELECT * FROM feature_policies').all().map(p=>[p.feature_key,p]));
 const states=resolveFeatures(config,policies,FEATURE_KEYS,data);
 const snapshot={version:1,restaurant,config,data,capabilities:capabilityManifest(config,states)};
 db.exec('BEGIN IMMEDIATE');try{
  db.prepare('INSERT INTO restaurant_publications(restaurant_id,revision,config_revision,snapshot_json,created_by) VALUES(?,1,?,?,?)').run(id,row.revision,JSON.stringify(snapshot),'local-sapore-owner');
  db.prepare('INSERT INTO restaurant_publication_heads(restaurant_id,revision) VALUES(?,1)').run(id);
  db.prepare("UPDATE restaurants SET status='active' WHERE id=?").run(id);
  db.exec('COMMIT');return true;
 }catch(error){db.exec('ROLLBACK');throw error;}
}
