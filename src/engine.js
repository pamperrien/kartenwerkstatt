// Kartenwerkstatt – Layout-Kern. Rechnet in mm und liefert Zeichenbefehle,
// die Vorschau (SVG) und Druck-PDF identisch ausgeben.
export const PT = 0.352778;
export const DEFAULTS = {
  breite: 105, hoehe: 74, beschnitt: 3, sicherheit: 5,
  rueckseite: 'weiss', vorderseite: 'farbe', kartenliste: 'kurz', nummern: false, blanko: 0, titelkarte: true,
};
export const RUECKSEITEN = { weiss: 'Weiß mit Farbstreifen', kopf: 'Farbiger Kopf' };
export const VORDERSEITEN = { farbe: 'Vollfarbig', weiss: 'Weiß mit Farbstreifen' };

// Alte Icon-Namen aus V01 -> Tabler
export const ICON_ALT = { buch:'book-2', ebenen:'stack-2', zahnrad:'settings-automation', lupe:'zoom-check', warnung:'alert-triangle',
  balken:'chart-bar', dokument:'file-description', personen:'users-group', gluehbirne:'bulb', schild:'shield-check', schloss:'lock',
  ablauf:'route-2', checkliste:'list-check' };
// ---------- Farbe ----------
// Näherung der Druckwirkung auf gestrichenem Papier: Neugebauer-Grundfarben + Tonwertzuwachs
const P = { '':[255,255,255],C:[0,158,224],M:[230,0,126],Y:[255,237,0],CM:[49,39,131],CY:[0,150,64],MY:[227,6,19],CMY:[55,52,53],K:[29,29,27] };
const gain = v => { v = Math.max(0, Math.min(1, v/100)); return Math.min(1, v + 0.56*v*(1-v)*0.9); };
export function sim(cmyk) {
  const [c,m,y,k] = cmyk.map(gain); const o=[0,0,0];
  for (let i=0;i<16;i++) {
    const w=(i&1?c:1-c)*(i&2?m:1-m)*(i&4?y:1-y)*(i&8?k:1-k); if(!w) continue;
    const base=P[(i&1?'C':'')+(i&2?'M':'')+(i&4?'Y':'')];
    const q=(i&8)? base.map((v,j)=>v*P.K[j]/255) : base;
    for(let j=0;j<3;j++) o[j]+=w*q[j]*q[j];
  }
  return o.map(v=>Math.round(Math.sqrt(v)));
}
export const hex = rgb => '#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
export const unhex = h => { const m=/^#?([0-9a-f]{6})$/i.exec(h||''); if(!m) return null; const n=parseInt(m[1],16); return [n>>16,(n>>8)&255,n&255]; };
export function hexToCmyk(h){ const r=(unhex(h)||[90,90,90]).map(v=>v/255); const k=1-Math.max(...r); if(k>=.999) return [0,0,0,100];
  const a=r.map(v=>Math.round((1-v-k)/(1-k)*100)); return [...a,Math.round(k*100)]; }
const lum = rgb => { const f=rgb.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4}); return .2126*f[0]+.7152*f[1]+.0722*f[2]; };
export const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const C = (cmyk,rgb) => ({cmyk:cmyk.map(v=>Math.round(v*10)/10), rgb:rgb||sim(cmyk)});
export const WEISS=C([0,0,0,0],[255,255,255]), SCHWARZ=C([0,0,0,100],[25,25,25]), GRAU=C([0,0,0,60],[110,110,110]);
export function palette(kat){
  const cm=(Array.isArray(kat.cmyk)&&kat.cmyk.length===4)?kat.cmyk.map(Number):hexToCmyk(kat.farbe);
  const rgb=unhex(kat.farbe)||sim(cm); const base=C(cm,rgb);
  // dunklerer Ton durch mehr Schwarz; Buntfarben zurücknehmen, damit der Farbauftrag unter 250 % bleibt
  const dunkel=p=>{ const k=cm[3]+(100-cm[3])*p, bunt=cm[0]+cm[1]+cm[2], q=bunt+k>245?Math.max(0,245-k)/bunt:1; return C([cm[0]*q,cm[1]*q,cm[2]*q,k],rgb.map(v=>v*(1-p*.95))); };
  const hell=p=>C(cm.map(v=>v*p),rgb.map(v=>255-(255-v)*p));
  const auf=contrast(sim(cm),[255,255,255])>=3?WEISS:SCHWARZ;
  let tinte=base; const flaeche=hell(.12);
  for(let p=0;p<=.8&&contrast(sim(tinte.cmyk),sim(flaeche.cmyk))<4.6;p+=.05) tinte=dunkel(p);
  return {base,dunkel,hell,auf,tinte,flaeche};
}

// ---------- Text ----------
// fonts: {r,s,b} -> fontkit-Schriften
export class Engine {
  constructor(fonts, icons){ this.fonts=fonts; this.icons=icons; this.cache=new Map(); }
  run(str,f){ const key=f+str; let r=this.cache.get(key); if(r) return r;
    const font=this.fonts[f]; const g=font.layout(str,{liga:false,clig:false,dlig:false,calt:false}); const u=font.unitsPerEm; let w=0; const adj=[];
    const ok=g.glyphs.length===[...str].length;
    g.positions.forEach((p,i)=>{w+=p.xAdvance; adj.push((g.glyphs[i].advanceWidth-p.xAdvance)/u*1000);});
    r={w:w/u,adj:ok?adj:null}; if(this.cache.size>40000) this.cache.clear(); this.cache.set(key,r); return r; }
  width(str,size,f){ return this.run(str,f).w*size*PT; }
  wrap(text,size,f,w){ const out=[]; let ueber=false;
    for(const para of String(text||'').split('\n')){ let line='';
      for(const word of para.split(/ +/).filter(Boolean)){ const t=line?line+' '+word:word;
        if(this.width(t,size,f)<=w){line=t;continue;}
        if(line) out.push(line); line=word;
        // überlange Wörter an vorhandenem Bindestrich/weichem Trennzeichen teilen
        while(this.width(line.replace(/\u00ad/g,''),size,f)>w){ let cut=-1; for(let i=1;i<line.length;i++) if((line[i-1]==='-'||line[i-1]==='/'||line[i-1]==='\u00ad')&&this.width(line.slice(0,i).replace(/\u00ad/g,'')+(line[i-1]==='\u00ad'?'-':''),size,f)<=w) cut=i;
          if(cut<0){ueber=true;break;} out.push(line.slice(0,cut).replace(/\u00ad$/,'-').replace(/\u00ad/g,'')); line=line.slice(cut); } }
      out.push(line.replace(/\u00ad/g,'')); }
    out.ueber=ueber; return out; }
  // Titel ausgewogen umbrechen, damit kein einzelnes kurzes Wort in der letzten Zeile steht
  titel(text,size,f,w){ let b=this.wrap(text,size,f,w); if(b.length<2||b.ueber) return b; for(let q=w*.97;q>w*.5;q-=w*.03){ const n=this.wrap(text,size,f,q); if(n.length>b.length||n.ueber) break; b=n; } return b; }
  // größte Schrift suchen, bei der fn(size) in h passt
  fit(max,min,h,fn){ let r; for(let s=max;s>=min-1e-6;s-=.25){ r=fn(s); if(r.h<=h&&!r.ueber) return {...r,size:s,passt:true}; } return {...r,size:min,passt:false}; }
  // Text als Umrisspfad (Einheiten der Schrift); so zeigt die Vorschau exakt den Satz des PDF
  umriss(str,f){ const key='u'+f+str; let r=this.cache.get(key); if(r) return r; const font=this.fonts[f],g=font.layout(str,{liga:false,clig:false,dlig:false,calt:false}); this.gp=this.gp||{}; let x=0,o='';
    g.glyphs.forEach((gl,i)=>{ const k=f+gl.id; const cs=this.gp[k]||(this.gp[k]=gl.path.commands.map(c=>[({moveTo:'M',lineTo:'L',quadraticCurveTo:'Q',bezierCurveTo:'C',closePath:'Z'})[c.command],c.args])); for(const [b,a] of cs) o+=b+a.map((v,j)=>Math.round(j%2?-v:v+x)).join(' '); x+=g.positions[i].xAdvance; });
    r={d:o,u:font.unitsPerEm}; this.cache.set(key,r); return r; }
  hasIcon(n){ n=ICON_ALT[n]||n; return !!this.icons[n]; }

  card(deck,kat,karte,seite){ // karte===null: Kategoriekarte, karte.blanko: Blankokarte
    const g={...DEFAULTS,...(deck.gestaltung||{})}, W=+g.breite,H=+g.hoehe,B=+g.beschnitt,S=+g.sicherheit;
    if(!RUECKSEITEN[g.rueckseite]) g.rueckseite=DEFAULTS.rueckseite; if(!VORDERSEITEN[g.vorderseite]) g.vorderseite=DEFAULTS.vorderseite;
    const o=[], warn=[], p=palette(kat), skal=Math.min(1.35,Math.max(.7,Math.sqrt(W*H/(105*74))));
    const d={W,H,B,S,g,p,o,warn,k:skal,M:Math.max(S,Math.min(S+2*skal,7*skal+1)),
      t:x=>g.nummern?String(x||''):ohneNummern(deck,String(x||'')),
      rect:(x,y,w,h,fill,r=0)=>o.push({t:'rect',x,y,w,h,r,fill}),
      text:(str,x,y,size,f,fill,anchor)=>{ if(!str) return; if(anchor==='r') x-=this.width(str,size,f); o.push({t:'text',str,x,y,size,f,fill}); },
      lines:(ls,x,y,size,f,fill,lh)=>{ ls.forEach((l,i)=>d.text(l,x,y+size*PT*(.98+i*lh),size,f,fill)); return ls.length*size*PT*lh; },
      icon:(n,x,y,s,col,sw=1.6)=>{ n=ICON_ALT[n]||n||'cards'; const ps=this.icons[n]; if(!ps){ warn.push('Icon „'+n+'“ gibt es nicht'); return; } o.push({t:'icon',ps,x,y,s,col,sw}); },
      full:fill=>o.push({t:'rect',x:-B,y:-B,w:W+2*B,h:H+2*B,r:0,fill}),
      streifen:()=>o.push({t:'rect',x:-B,y:-B,w:W+2*B,h:B+STREIFEN*skal,r:0,fill:p.base}) };
    if(karte&&karte.blanko) this.blank(d,seite);
    else if(!karte) seite==='vorn'?this.katVorn(d,kat):this.katHinten(d,kat);
    else seite==='vorn'?this.vorn(d,kat,karte):this.hinten(d,kat,karte);
    return {W,H,B,S,ops:o,warn,eng:this};
  }

  // Vorderseite: Titel und Kernsatz oben, Kategorie unten
  vorn(d,kat,k){ const {W,H,M,p,g}=d,z=d.k,w=W-2*M; const voll=g.vorderseite==='farbe';
    if(voll) d.full(p.base); else { d.full(WEISS); d.streifen(); }
    const c1=voll?p.auf:SCHWARZ, c2=voll?p.auf:p.tinte, oben=voll?M:M+STREIFEN*z;
    const is=7.5*z, fs=8.5*z, fl=this.wrap(kat.frage,fs,'r',w-is-2.6*z), fy=H-M-is; d.icon(kat.icon,M-.6*z,fy,is,c2,1.7);
    const fh=fl.length*fs*PT*1.2; d.lines(fl,M+is+1.8*z,fy+is/2-fh/2,fs,'r',c2,1.2);
    let y=oben; if(g.nummern||k.gruppe){ const t=[g.nummern?k.nr:'',k.gruppe].filter(Boolean).join('   '); d.lines([t],M,y,9*z,'s',c2,1.2); y+=9*z*PT*1.2+1.6*z; }
    const platz=fy-4*z-y; const r=this.fit(24*z,13*z,platz,s=>{ const bs=Math.max(10*z,Math.min(16*z,s*.67)), t=this.titel(k.titel,s,'b',w), v=this.titel(d.t(k.vorn),bs,'r',w), h1=t.length*s*PT*1.12, h2=v.length*bs*PT*1.35; return {t,v,bs,h1,h:h1+3.4*z+h2,ueber:t.ueber||v.ueber||t.length>3}; });
    if(!r.passt) d.warn.push('Text auf der Vorderseite passt nicht'); d.lines(r.t,M,y-.12*r.size*PT,r.size,'b',c1,1.12); d.lines(r.v,M,y+r.h1+3.4*z,r.bs,'r',c1,1.35); }

  // Kopf der Rückseite; liefert y, ab dem Text folgt
  kopf(d,nr,titel,icon){ const {W,M,B,p,g}=d,z=d.k; const farbig=g.rueckseite==='kopf'; const is=7.5*z, w=W-2*M-is-4*z; titel=(g.nummern&&nr?nr+'  ':'')+titel;
    const r=this.fit(15*z,11*z,15*z*PT*2.4,s=>{ const t=this.titel(titel,s,'b',w); return {t,h:t.length*s*PT*1.15,ueber:t.ueber||t.length>2}; });
    d.full(WEISS); const y=farbig?M-1*z:M+(STREIFEN-1.5)*z, h=Math.max(is,r.h); if(farbig) d.rect(-B,-B,W+2*B,y+h+3*z+B,p.base); else d.streifen();
    const c=farbig?p.auf:SCHWARZ; d.lines(r.t,M,y+h/2-r.h/2,r.size,'b',c,1.15); d.icon(icon,W-M-is+.6*z,y+(farbig?h/2-is/2:0),is,farbig?p.auf:p.tinte,1.7);
    return y+h+(farbig?6*z:3*z); }

  // Rückseite: Abschnitte aus farbiger Überschrift und Text, ohne Kästen
  hinten(d,kat,k){ const {W,H,M,p}=d,z=d.k,w=W-2*M; const y=this.kopf(d,k.nr,k.titel,kat.icon); const bl=(k.hinten||[]).filter(b=>b&&(b[0]||b[1])); if(!bl.length) return;
    const h=H-d.S-y+.6*z; const r=this.fit(13.5*z,8,h,s=>{ const ls=Math.max(7.5,s*.76); let sum=0,ueber=false; const bs=bl.map(([l,t])=>{ const tl=this.wrap(d.t(t),s,'r',w),ll=this.wrap(l,ls,'s',w); ueber=ueber||tl.ueber||ll.ueber; const bh=(l?ll.length*ls*PT*1.3+.3*z:0)+tl.length*s*PT*1.3; sum+=bh; return {tl,ll:l?ll:[],bh}; }); const luft=s*PT*.75; return {bs,ls,luft,h:sum+luft*(bl.length-1),ueber}; });
    if(!r.passt) d.warn.push('Text auf der Rückseite passt nicht'); else if(r.size<9*z) d.warn.push('Schrift auf der Rückseite nur '+r.size+' pt');
    const luft=bl.length>1?Math.min(r.luft*1.7,r.luft+(h-r.h)/(bl.length-1)):0; let yy=y;
    for(const b of r.bs){ const lh=b.ll.length?d.lines(b.ll,M,yy,r.ls,'s',p.tinte,1.3)+.3*z:0; d.lines(b.tl,M,yy+lh,r.size,'r',SCHWARZ,1.3); yy+=b.bh+luft; } }

  katVorn(d,kat){ const {W,H,M,p,g}=d,z=d.k,w=W-2*M; d.full(p.base); const s=21*z; d.icon(kat.icon,M-1.8*z,M-1.8*z,s,p.auf,1.3);
    const art=[kat.erweiterung?'Erweiterung':'',g.nummern?kat.kuerzel:''].filter(Boolean).join(' '); if(art) d.text(art,W-M,M+9*z*PT*.8,9*z,'s',p.auf,'r');
    const r=this.fit(24*z,14*z,H-2*M-s-2*z,q=>{ const t=this.titel(kat.frage,q,'b',w), us=13*z, u=this.wrap(d.t(kat.untertitel),us,'r',w), h1=t.length*q*PT*1.12; return {t,u,us,h1,h:h1+3*z+u.length*us*PT*1.35,ueber:t.ueber||u.ueber}; });
    if(!r.passt) d.warn.push('Text auf der Kategoriekarte passt nicht'); const y=H-M-r.h+1*z; d.lines(r.t,M,y,r.size,'b',p.auf,1.12); d.lines(r.u,M,y+r.h1+3*z,r.us,'r',p.auf,1.35); }

  katHinten(d,kat){ const {W,H,M,p,g}=d,z=d.k,w=W-2*M; const y=this.kopf(d,kat.kuerzel,kat.frage,kat.icon), unten=H-M+1*z, ls=9.5*z; let yy=y;
    const ks=kat.karten||[]; const liste=(s0,yl)=>{ let best=null; for(const sp of [1,2,3]){ const gap=4*z,cw=(w-gap*(sp-1))/sp; if(cw<26*z) break; const n=Math.ceil(ks.length/sp); const r=this.fit(11*z,8.5*z,unten-yl,s=>{ let ueber=false,mx=0; const cols=[]; for(let c=0;c<sp;c++){ const a=ks.slice(c*n,c*n+n).map(k=>{ const t=this.wrap((g.nummern?k.nr+'  ':'')+k.titel,s,'r',cw); ueber=ueber||t.ueber||t.length>1; return t; }); mx=Math.max(mx,a.reduce((q,t)=>q+t.length*s*PT*1.32,0)); cols.push(a); } return {cols,h:mx,ueber,cw,gap}; }); if(r.passt&&(!best||r.size>best.size+.2)) best=r; } return best; };
    const nutz=max=>this.fit(max,9*z,unten-y,s=>{ const l=this.wrap(d.t(kat.nutzung),s,'r',w); return {l,h:ls*PT*1.3+.3*z+l.length*s*PT*1.32,ueber:l.ueber}; });
    let r=kat.nutzung?nutz(12*z):null, yl=y+(r?r.h+4*z:0), lh=ls*PT*1.3+.6*z; const best=g.kartenliste!=='kurz'&&ks.length?liste(0,yl+lh):null; if(!best&&r) r=nutz(16*z);
    if(r){ if(!r.passt) d.warn.push('Anleitung auf der Kategoriekarte passt nicht'); yy+=d.lines(['So nutzt ihr diese Kategorie'],M,yy,ls,'s',p.tinte,1.3)+.3*z; d.lines(r.l,M,yy,r.size,'r',SCHWARZ,1.32); }
    if(best){ d.lines(['Karten in dieser Kategorie'],M,yl,ls,'s',p.tinte,1.3); best.cols.forEach((a,c)=>{ let q=yl+lh; for(const t of a) q+=d.lines(t,M+c*(best.cw+best.gap),q,best.size,'r',SCHWARZ,1.32); }); } }

  blank(d,seite){ const {W,H,M,p}=d,z=d.k; d.full(WEISS); d.streifen(); d.lines([seite==='vorn'?'Eigene Karte':'Notizen'],M,M+STREIFEN*z,12*z,'b',SCHWARZ,1.2); for(let y=M+22*z;y<H-M+.1;y+=9.5*z) d.rect(M,y,W-2*M,.2,p.hell(.5)); }
}
const STREIFEN=4; // mm

// Verweise auf Kartennummern durch Titel ersetzen, wenn keine Nummern gedruckt werden
export function ohneNummern(deck,t){ if(!/[A-Z]\d|Kategorie |set X/i.test(t)) return t; const nr=new Map(), kat=new Map(); for(const k of deck.kategorien||[]){ kat.set(k.kuerzel,k.frage); for(const c of k.karten||[]) nr.set(c.nr,c.titel); }
  const doppelt=x=>[...nr.values()].filter(v=>v===x).length>1, wo=n=>(deck.kategorien.find(k=>(k.karten||[]).some(c=>c.nr===n))||{}).frage;
  const N='(?:X\\d\\.\\d{1,2}|[A-Z]\\d{1,2})';
  t=t.replace(new RegExp(`\\s*\\b(${N}) bis (${N})\\b`,'g'),(m,a,b)=>nr.has(a)&&nr.has(b)?'':m);
  t=t.replace(new RegExp(`\\b(${N})\\b( ?)`,'g'),(m,a,sp,i)=>{ const ti=nr.get(a); if(!ti) return m; return t.slice(i+m.length).startsWith(ti)?'':'„'+ti+'“'+(doppelt(ti)?' ('+wo(a)+')':'')+sp; });
  return t.replace(/\b(Kategorie|\w*[Ss]et) ([A-Z]\d?)(?![\w.])/g,(m,a,b)=>kat.has(b)?a+' „'+kat.get(b)+'“':m); }

// Buchstaben (nur wenn verlangt) und Kartennummern nach der Reihenfolge vergeben und Verweise in den Texten mitziehen.
// Grunddeck A, B, C … (ohne X), Erweiterungen X1, X2 … Liefert Verweise auf Karten, die es schon vorher nicht gab.
export function ordne(deck,{buchstaben=true,nur=null}={}){ const nr=new Map(), kz=new Map(), frei=[...'ABCDEFGHIJKLMNOPQRSTUVWYZ']; let g=0,x=0;
  for(const k of deck.kategorien){ const alt=k.kuerzel; if(buchstaben) k.kuerzel=k.erweiterung?'X'+(++x):frei[g++]||alt; if(!kz.has(alt)) kz.set(alt,k.kuerzel); }
  for(const k of deck.kategorien) if(!nur||nur===k) k.karten.forEach((c,i)=>{ const alt=c.nr; c.nr=k.kuerzel+(/\d$/.test(k.kuerzel)?'.':'')+(i+1); if(alt&&!nr.has(alt)) nr.set(alt,c.nr); }); else for(const c of k.karten) if(c.nr&&!nr.has(c.nr)) nr.set(c.nr,c.nr);
  const tot=new Set(), neu=t=>typeof t!=='string'?t:t.replace(/\b(Kategorien?|\w*[Ss]ets?) ((?:X\d{1,2}|[A-Z])(?:(?:, | und | oder | bis )(?:X\d{1,2}|[A-Z]))*)(?![\w.]*\w)|(?<!DIN )\b(X\d{1,2}\.\d{1,2}|[A-WYZ]\d{1,2})\b/g,(m,wort,liste,n)=>{ if(wort) return wort+' '+liste.replace(/X\d{1,2}|\b[A-Z]\b/g,b=>kz.get(b)??b); if(nr.has(n)) return nr.get(n); if(kz.has(n.includes('.')?n.split('.')[0]:n[0])) tot.add(n); return m; });
  for(const k of deck.kategorien){ for(const f of ['frage','untertitel','nutzung']) if(f in k) k[f]=neu(k[f]); for(const c of k.karten){ for(const f of ['titel','vorn','technik']) if(f in c) c[f]=neu(c[f]); c.hinten=c.hinten.map(b=>b.map(neu)); } }
  return [...tot]; }

export const BLANKO_KAT={kuerzel:'',frage:'Eigene Karte',farbe:'#5B5759',cmyk:[0,0,0,75],icon:'pencil'};
// Alle Karten in Druckreihenfolge
export function folge(deck,nur){ const out=[]; const g={...DEFAULTS,...(deck.gestaltung||{})};
  for(const kat of deck.kategorien||[]){ if(nur&&!nur.includes(kat.kuerzel)) continue; if(g.titelkarte) out.push([kat,null]); for(const k of kat.karten||[]) out.push([kat,k]); }
  for(let i=0;i<(+g.blanko||0);i++) out.push([BLANKO_KAT,{blanko:true}]); return out; }

export function svg(c,opt={}){ const b=opt.beschnitt?c.B:0; const f=col=>col?hex(sim(col.cmyk)):'none'; let s='';
  for(const o of c.ops){ if(o.t==='rect') s+=`<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.r||0}" fill="${f(o.fill)}"/>`;
    else if(o.t==='text'){ const u=c.eng.umriss(o.str,o.f); s+=`<path transform="translate(${o.x} ${o.y}) scale(${o.size*PT/u.u})" d="${u.d}" fill="${f(o.fill)}"/>`; }
    else if(o.t==='icon') s+=`<g transform="translate(${o.x} ${o.y}) scale(${o.s/24})" fill="none" stroke="${f(o.col)}" stroke-width="${o.sw}" stroke-linecap="round" stroke-linejoin="round">${o.ps.map(d=>`<path d="${d}"/>`).join('')}</g>`; }
  if(opt.hilfen){ if(b) s+=`<rect x="0" y="0" width="${c.W}" height="${c.H}" class="schnitt"/>`; s+=`<rect x="${c.S}" y="${c.S}" width="${c.W-2*c.S}" height="${c.H-2*c.S}" class="sicher"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-b} ${-b} ${c.W+2*b} ${c.H+2*b}">${s}</svg>`; }

// Prüfung vor dem Druck, Grenzwerte nach den PeterPrint-Vorgaben für Kartensets
export const FARBAUFTRAG=250, KARTEN_MIN=4, KARTEN_MAX=350;
export function pruefe(eng,deck){ const out=[]; const add=(art,ort,text)=>out.push({art,ort,text}); const g={...DEFAULTS,...(deck.gestaltung||{})};
  if(g.beschnitt<3) add('fehler','Format','Beschnitt ist kleiner als 3 mm.'); if(g.sicherheit<3) add('fehler','Format','Sicherheitsabstand ist kleiner als 3 mm.'); else if(g.sicherheit<5) add('hinweis','Format','5 mm Sicherheitsabstand sind empfohlen.');
  const anz=folge(deck).length; if(anz<KARTEN_MIN||anz>KARTEN_MAX) add('hinweis','Set',`${anz} Karten. PeterPrint druckt Sets mit ${KARTEN_MIN} bis ${KARTEN_MAX} Karten.`);
  const nrs=new Map(), kuerzel=new Set((deck.kategorien||[]).map(k=>k.kuerzel));
  for(const kat of deck.kategorien) for(const k of kat.karten||[]){ if(nrs.has(k.nr)) add('fehler',k.nr,'Nummer ist doppelt vergeben.'); nrs.set(k.nr,k); }
  for(const kat of deck.kategorien){ const cm=palette(kat).base.cmyk; const fa=cm.reduce((a,b)=>a+b,0); if(fa>FARBAUFTRAG) add('fehler',kat.kuerzel,`Farbauftrag ${Math.round(fa)} %, erlaubt sind höchstens ${FARBAUFTRAG} %.`);
    for(const k of [null,...(kat.karten||[])]){ const ort=k?k.nr:kat.kuerzel; for(const s of ['vorn','hinten']){ const c=eng.card(deck,kat,k,s); for(const w of new Set(c.warn)) add(/passt nicht|gibt es nicht/.test(w)?'fehler':'hinweis',ort,w+'.');
        for(const o of c.ops) if(o.t==='text') for(const ch of o.str) if(!eng.fonts.r.hasGlyphForCodePoint(ch.codePointAt(0))) add('fehler',ort,`Zeichen „${ch}“ fehlt in der Schrift.`); }
      if(k&&!(k.hinten||[]).length) add('hinweis',ort,'Rückseite ist leer.');
      const txt=k?[k.vorn,...(k.hinten||[]).flat()].join(' '):[kat.untertitel,kat.nutzung].join(' ');
      for(const m of txt.matchAll(/\b(?:(X\d)\.(\d{1,2})|([A-Z])(\d{1,2}))\b/g)) if(kuerzel.has(m[1]||m[3])&&!nrs.has(m[0])) add('hinweis',ort,`Verweis auf ${m[0]}, diese Karte gibt es nicht.`); } }
  return out; }
