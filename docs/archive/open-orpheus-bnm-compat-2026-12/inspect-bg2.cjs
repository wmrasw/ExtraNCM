const fs=require('fs'),{unzipSync}=require('fflate');
const z=unzipSync(new Uint8Array(fs.readFileSync('C:/Users/su/Documents/NextNCM/runtime/review/bnm-compat-poc/candidates/BGEnhanced-0.3.8.plugin')));
const s=Buffer.from(z['index.js']).toString();
for (const pat of [/React\s*=/g, /var React\b/g, /let React\b/g, /const React\b/g, /\bReact\.useState\b/g]) { let m, n=0; console.log('PAT', pat); while ((m=pat.exec(s)) && n<15) { console.log(m.index, JSON.stringify(s.slice(Math.max(0,m.index-80),m.index+150))); n++; } }
