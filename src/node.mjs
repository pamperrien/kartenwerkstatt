import fs from 'fs'; import path from 'path'; import {fileURLToPath} from 'url'; import {Engine,pruefe,folge} from './engine.js'; import {druckerei,bogen,fontkit} from './pdf.js';
const ui=path.join(path.dirname(fileURLToPath(import.meta.url)),'../ui/'); const bytes={r:fs.readFileSync(ui+'Plex-Regular.ttf'),s:fs.readFileSync(ui+'Plex-SemiBold.ttf'),b:fs.readFileSync(ui+'Plex-Bold.ttf')};
const fonts=Object.fromEntries(Object.entries(bytes).map(([k,b])=>[k,fontkit.create(b)])); const nodes=JSON.parse(fs.readFileSync(ui+'../node_modules/@tabler/icons/tabler-nodes-outline.json')); const icons=Object.fromEntries(Object.entries(nodes).map(([k,v])=>[k,v.map(n=>n[1].d)]));
export const eng=new Engine(fonts,icons); export {bytes,pruefe,folge,druckerei,bogen,fs};
