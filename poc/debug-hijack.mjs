import { satisfiesRange, applyHijackRules } from '../src/loader/hijack.mjs';
const url = 'orpheus://orpheus/pub/hybrid/app.chunk.83304b1.js';
const rule = { slug:'p', id:'r1', range:'>= 3.1.0', url:'orpheus://orpheus/pub/hybrid/app.chunk', type:'prepend', code:'window.A=1;' };
console.log('range:', satisfiesRange('3.1.41.205564', '>= 3.1.0'));
console.log('match:', url.indexOf(rule.url));
console.log(JSON.stringify(applyHijackRules('FOO', url, '3.1.41.205564', [rule])));
