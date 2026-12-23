// Fails if a script in build/assets can't be parsed by a modern JavaScript engine.
const fs=require('fs'),vm=require('vm'),path=require('path');
let bad=0;
(function w(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory())w(p);else if(p.endsWith('.js'))try{new vm.Script(fs.readFileSync(p,'utf8'))}catch(e){if(!/import|export/.test(e.message))bad=1,console.log(p.replace(/.*web\//,''),e.message,(e.stack.split('\n')[1]||'').trim().slice(0,100))}}})(path.join(__dirname,'../build/assets/web'));
process.exit(bad);
