const fs=require("fs"),{zipSync}=require("fflate");
const b="C:/Users/su/Documents/NextNCM/runtime/review/bnm-compat-poc/";
const z=zipSync({"manifest.json":fs.readFileSync(b+"cleanup-probe-src/manifest.json"),"main.js":fs.readFileSync(b+"cleanup-probe-src/main.js")});
fs.writeFileSync(b+"cleanup-probe.plugin",Buffer.from(z));
fs.copyFileSync(b+"cleanup-probe.plugin",b+"oo-plugin/fixture/plugins/05-bnm-cleanup-probe-1.0.0.plugin");
console.log("packed",z.length);