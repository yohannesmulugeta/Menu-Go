import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {applyLocalMigrations} from '../cloudflare/platform/migrations.mjs';
import {DEFAULT_FEATURES,DEFAULT_CONTENT,FEATURE_KEYS} from '../cloudflare/platform/config/registry.mjs';
import {validateConfig} from '../cloudflare/platform/config/validation.mjs';
import {resolveFeatures,capabilityManifest} from '../cloudflare/platform/config/resolution.mjs';
import {sqliteBinding} from '../cloudflare/platform/local/bindings.mjs';
import {publishedMenu} from '../cloudflare/platform/publications/service.mjs';
import {renderMenu} from '../cloudflare/platform/templates/render.mjs';
import {saporeBrand} from '../cloudflare/platform/sapore-brand.mjs';

// Offline, additive release preparation. This script never connects to a hosted database.
const source=JSON.parse(readFileSync(new URL('../data/sapore-menu.json',import.meta.url),'utf8'));
const restaurant={id:'sapore-2026-11-30',name:'SAPORE',slug:'sapore',currency:'ETB',timezone:'Africa/Addis_Ababa',status:'draft'};
const config=validateConfig({schema_version:2,template_id:'italian-editorial',template_version:1,
 features:{...DEFAULT_FEATURES,'menu.popular':false,'menu.item_images':false,'menu.variants':false,'menu.dietary_labels':false,'brand.cover':false,'guest.hours':false,'guest.language':false,'guest.wifi':false,'menu.story':false,'analytics.collection':true},
 theme:{background:'#FAF7EF',surface:'#FFFFFF',text:'#262622',accent:'#967333',font:'serif',radius:'square'},
 content_settings:{...structuredClone(DEFAULT_CONTENT),logo_url:'https://menu.admakidigital.com/r/sapore/logo.svg',pricing:{mode:'custom',vat_rate:15,service_rate:5,text:source.disclosure,placement:'bottom'}}});
const categories=source.categories.map((c,index)=>({id:'sapore-live-'+c.id,name:c.name,sort_order:index}));
let sort=0;
const items=source.categories.flatMap(c=>c.items.map(i=>({id:'sapore-live-'+i.name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),name:i.name,description:i.description+(i.seasonal?' '+i.seasonal+'.':''),price:i.price,category_id:'sapore-live-'+c.id,image_url:null,is_popular:0,sort_order:sort++})));
const quote=v=>v===null?'NULL':typeof v==='number'?String(v):"'"+String(v).replaceAll("'","''")+"'";
const values=xs=>xs.map(quote).join(',');
const bootstrap=[readFileSync(new URL('../cloudflare/platform/migrations/0007_italian_editorial.sql',import.meta.url),'utf8'),
 `INSERT INTO restaurants(id,name,slug,currency,timezone,status) VALUES(${values(Object.values(restaurant))});`,
 `INSERT INTO restaurant_configs(restaurant_id,schema_version,template_id,template_version,features_json,theme_json,content_settings_json) VALUES(${values([restaurant.id,2,config.template_id,1,JSON.stringify(config.features),JSON.stringify(config.theme),JSON.stringify(config.content_settings)])});`,
 `INSERT INTO categories(id,restaurant_id,name,sort_order) VALUES ${categories.map(c=>'('+values([c.id,restaurant.id,c.name,c.sort_order])+')').join(',')};`,
 `INSERT INTO menu_items(id,restaurant_id,category_id,name,description,price,sort_order) VALUES ${items.map(i=>'('+values([i.id,restaurant.id,i.category_id,i.name,i.description,i.price,i.sort_order])+')').join(',')};`
].join('\n');
// Bootstrap deliberately uses strict INSERTs: an existing Sapore slug is a stop condition, never an overwrite.
const snapshot={version:1,restaurant,config,data:{categories,items:items.map(({sort_order,...i})=>i),variants:[],translations:[],hours:[],timezone:restaurant.timezone},capabilities:{template_id:'italian-editorial',template_version:1}};
snapshot.capabilities=capabilityManifest(config,resolveFeatures(config,{},FEATURE_KEYS,snapshot.data));
const snapshotJSON=JSON.stringify(snapshot);
const publish=`INSERT INTO restaurant_publications(restaurant_id,revision,config_revision,snapshot_json,created_by)
 SELECT id,1,1,${quote(snapshotJSON)},NULL FROM restaurants WHERE id=${quote(restaurant.id)} AND slug='sapore' AND status='draft'
 AND NOT EXISTS(SELECT 1 FROM restaurant_publication_heads WHERE restaurant_id=${quote(restaurant.id)})
 AND (SELECT count(*) FROM categories WHERE restaurant_id=${quote(restaurant.id)})=7
 AND (SELECT count(*) FROM menu_items WHERE restaurant_id=${quote(restaurant.id)})=46
 AND NOT EXISTS(SELECT 1 FROM json_each(${quote(snapshotJSON)},'$.data.items') e LEFT JOIN menu_items i ON i.id=json_extract(e.value,'$.id') AND i.restaurant_id=${quote(restaurant.id)} WHERE i.id IS NULL OR i.name!=json_extract(e.value,'$.name') OR i.description!=json_extract(e.value,'$.description') OR i.price!=json_extract(e.value,'$.price') OR i.category_id!=json_extract(e.value,'$.category_id') OR i.is_available!=1 OR i.deleted_at IS NOT NULL OR i.image_url IS NOT NULL)
 AND EXISTS(SELECT 1 FROM restaurant_configs WHERE restaurant_id=${quote(restaurant.id)} AND revision=1 AND features_json=${quote(JSON.stringify(config.features))} AND content_settings_json=${quote(JSON.stringify(config.content_settings))});
 INSERT INTO restaurant_publication_heads(restaurant_id,revision) SELECT restaurant_id,revision FROM restaurant_publications WHERE restaurant_id=${quote(restaurant.id)} AND revision=1 AND snapshot_json=${quote(snapshotJSON)} AND NOT EXISTS(SELECT 1 FROM restaurant_publication_heads WHERE restaurant_id=${quote(restaurant.id)});
 UPDATE restaurants SET status='active',updated_at=CURRENT_TIMESTAMP WHERE id=${quote(restaurant.id)} AND status='draft' AND EXISTS(SELECT 1 FROM restaurant_publication_heads WHERE restaurant_id=${quote(restaurant.id)} AND revision=1);
 INSERT INTO platform_audit_logs(action,target_type,target_id,request_id,after_json) VALUES('sapore.initial_release','restaurant',${quote(restaurant.id)},'sapore-release-2026-11-30','{"items":46,"categories":7,"source":"owner-approved menu photos"}');`;
const db=new DatabaseSync(':memory:');applyLocalMigrations(db);
db.exec("INSERT INTO restaurants(id,name,slug,status) VALUES('protected','Existing restaurant','protected','active')");
db.exec(bootstrap);db.exec(publish);
const dto=(await publishedMenu(sqliteBinding(db),'sapore','en',{ENVIRONMENT:'admaki-menu-platform-production'})).dto;
const html=renderMenu(dto,{nonce:'release-check',preview:false});
assert.equal(dto.items.length,46);assert.equal(dto.categories.length,7);assert.equal(new Set(dto.items.map(i=>i.name)).size,46);
assert.equal(dto.features['guest.language'],false);assert.ok(!html.includes('id="language"'));assert.ok(!html.includes('class="hero-photo-wrap"'));assert.match(html,/r\/sapore\/logo.svg/);
assert.equal(dto.items.filter(i=>i.description.includes('Available only during fasting season')).length,5);
assert.equal(db.prepare("SELECT status FROM restaurants WHERE id='protected'").get().status,'active');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
assert.throws(()=>db.exec(bootstrap));assert.equal(db.prepare("SELECT count(*) n FROM menu_items WHERE restaurant_id=?").get(restaurant.id).n,46);
assert.equal(saporeBrand(new Request('https://menu.admakidigital.com/r/sapore/logo.svg')).status,200);
assert.equal(saporeBrand(new Request('https://menu.admakidigital.com/r/abol')),null);
mkdirSync('output/sapore/release',{recursive:true});
writeFileSync('output/sapore/release/01-sapore-draft.sql',bootstrap);
writeFileSync('output/sapore/release/02-sapore-publish.sql',publish);
writeFileSync('output/sapore/release/sapore-release.html',html);
console.log('Production release prepared and verified offline: 46 items, 7 categories, logo, English only, no sample details, no existing-tenant mutations, collision fails safely.');
db.close();
