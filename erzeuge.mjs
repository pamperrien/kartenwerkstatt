// node erzeuge.mjs <kartenset.json> <zielpräfix>
import {eng,bytes,pruefe,druckerei,bogen,fs} from './src/node.mjs'; const [,,q,z]=process.argv; const d=JSON.parse(fs.readFileSync(q)); console.log(pruefe(eng,d));
fs.writeFileSync(z+'_Druckerei.pdf',await druckerei(eng,d,bytes)); fs.writeFileSync(z+'_A4.pdf',await bogen(eng,d,bytes,{kompakt:true}));
