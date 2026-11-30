import {fixtureConfig,localCanonical,itemId} from './sapore-fixture.mjs';
import {FEATURE_KEYS} from '../config/registry.mjs';
import {validateConfig} from '../config/validation.mjs';
import {resolveFeatures,publicProjection} from '../config/resolution.mjs';

// Ephemeral presentation data only: never seeded, saved, published or used by the normal menu.
export function designDemoDTO(base,locale='en'){
 const config=fixtureConfig(),c=config.content_settings;
 for(const key of ['menu.popular','menu.variants','guest.hours','guest.wifi'])config.features[key]=true;
 config.features['analytics.collection']=false;
 Object.assign(c,{phone:'+12025550123',google_maps_url:'https://www.google.com/maps',google_review_url:'https://www.google.com/',instagram_url:'https://www.instagram.com/',facebook_url:'https://www.facebook.com/',tiktok_url:'https://www.tiktok.com/',languages:['en','am'],wifi:{network_name:'SAPORE-DEMO (sample)',password:'DEMO-ONLY',public_name:true,public_password:true}});
 validateConfig(config);
 const demoPhotos={[itemId('Al Pomodoro')]:'pasta',[itemId('Margherita')]:'pizza',[itemId('Classic Lasagna')]:'lasagna'};
 const data={categories:base.categories||[],items:base.items.map(item=>({...item,is_popular:demoPhotos[item.id]?1:0,...(demoPhotos[item.id]?{image_url:localCanonical+'/local-assets/demo/'+demoPhotos[item.id]+'.webp'}:{})})),variants:[{id:'demo-regular',menu_item_id:itemId('Al Pomodoro'),label:'Regular (sample variant)',price_minor:80000,is_active:1}],translations:[{menu_item_id:itemId('Al Pomodoro'),locale:'am',name:'ፓስታ ከቲማቲም ሶስ ጋር',description:'Demo translation preview. '+base.items.find(i=>i.id===itemId('Al Pomodoro'))?.description}],hours:Array.from({length:7},(_,weekday)=>({weekday,opens_at:'12:00',closes_at:'22:00',is_closed:0})),timezone:'Africa/Addis_Ababa'};
 const policies=Object.fromEntries(FEATURE_KEYS.map(key=>[key,{allowed:1,manager_editable:1,forced_value:null}]));
 return publicProjection(config,resolveFeatures(config,policies,FEATURE_KEYS,data),base.restaurant,data,locale);
}
