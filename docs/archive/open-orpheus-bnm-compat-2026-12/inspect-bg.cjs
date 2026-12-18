const fs=require('fs'),{unzipSync}=require('fflate');
const z=unzipSync(new Uint8Array(fs.readFileSync('C:/Users/su/Documents/NextNCM/runtime/review/bnm-compat-poc/candidates/BGEnhanced-0.3.8.plugin')));
const s=Buffer.from(z['index.js']).toString();
for (const p of ['import_react3.','import_react2.','import_react.']) {
  const m=[...new Set(s.split(p).slice(1).map(x=>x.slice(0,30)))];
  console.log(p, m.slice(0,30));
}
console.log('ReactDOM calls', [...new Set(s.match(/ReactDOM\.[A-Za-z]+/g)||[])]);
console.log('import_react3 around', s.indexOf('import_react3.')>=0?s.slice(s.indexOf('import_react3.')-100,s.indexOf('import_react3.')+300):'none');
