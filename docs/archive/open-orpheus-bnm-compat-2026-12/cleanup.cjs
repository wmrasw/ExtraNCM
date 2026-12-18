const fs=require('fs');
const path=require('path');
const {DatabaseSync}=require('node:sqlite');
const userData=path.join(process.env.APPDATA,'open-orpheus');
const db=new DatabaseSync(path.join(userData,'openorpheus.db'));
const get=db.prepare('SELECT value FROM keyv WHERE key=? AND namespace=?').get('plugins.enabled','settings');
console.log('before row', get && String(get.value).slice(0,500));
let state={}; if(get){try{state=JSON.parse(get.value).value||{}}catch(e){console.log('bad',e.message)}}
delete state['com.wmrasw.bnm-compat-poc'];
if(Object.keys(state).length===0) db.prepare('DELETE FROM keyv WHERE key=? AND namespace=?').run('plugins.enabled','settings');
else db.prepare('UPDATE keyv SET value=? WHERE key=? AND namespace=?').run(JSON.stringify({value:state}),'plugins.enabled','settings');
console.log('after row', db.prepare('SELECT value FROM keyv WHERE key=? AND namespace=?').get('plugins.enabled','settings')||null);
db.close();
fs.rmSync(path.join(userData,'plugins','bnm-compat-poc'),{recursive:true,force:true});
console.log('plugin dirs',fs.readdirSync(path.join(userData,'plugins')));
