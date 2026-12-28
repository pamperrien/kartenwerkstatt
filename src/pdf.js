import { PDFDocument, PDFName, PDFString, PDFHexString, PDFOperator, PDFNumber, PDFOperatorNames as Op, cmyk, rgb, pushGraphicsState, popGraphicsState, setLineJoin, LineJoinStyle, LineCapStyle, setFillingColor, beginText, endText, setFontAndSize, setTextMatrix } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { PT, folge, DEFAULTS } from './engine.js';
const mm=v=>v/PT; // mm -> pt
async function neu(deck,bytes){ const doc=await PDFDocument.create(); doc.registerFontkit(fontkit); const F={}; for(const k of ['r','s','b']) F[k]=await doc.embedFont(bytes[k],{subset:false,features:{liga:false,clig:false,dlig:false,calt:false}});
  doc.setTitle(deck.titel||'Kartenset'); doc.setCreator('Kartenwerkstatt'); doc.setProducer('Kartenwerkstatt (pdf-lib)'); return {doc,F}; }
const farbe=modus=>c=>modus==='rgb'?rgb(...c.rgb.map(v=>v/255)):cmyk(...c.cmyk.map(v=>v/100));
// c auf Seite zeichnen; Ursprung (ox,oy) = linke obere Ecke des Endformats in mm, Seitenhöhe ph in mm
function male(eng,page,F,c,ox,oy,ph,f,clip){ const X=x=>mm(ox+x),Y=y=>mm(ph-oy-y); const keys=male.keys.get(page)||{}; male.keys.set(page,keys);
  page.pushOperators(pushGraphicsState()); if(clip!=null) page.pushOperators(PDFOperator.of(Op.AppendRectangle,[X(-clip),Y(c.H+clip),mm(c.W+2*clip),mm(c.H+2*clip)].map(n=>PDFNumber.of(n))),PDFOperator.of(Op.ClipNonZero),PDFOperator.of(Op.EndPath));
  for(const o of c.ops){
    if(o.t==='rect'){ if(o.r){ const r=Math.min(o.r,o.h/2,o.w/2),w=o.w,h=o.h; page.drawSvgPath(`M${r} 0H${w-r}A${r} ${r} 0 0 1 ${w} ${r}V${h-r}A${r} ${r} 0 0 1 ${w-r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h-r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`,{x:X(o.x),y:Y(o.y),scale:1/PT,color:f(o.fill)}); }
      else page.drawRectangle({x:X(o.x),y:Y(o.y+o.h),width:mm(o.w),height:mm(o.h),color:f(o.fill)}); }
    else if(o.t==='icon'){ page.pushOperators(pushGraphicsState(),setLineJoin(LineJoinStyle.Round)); for(const d of o.ps) page.drawSvgPath(d,{x:X(o.x),y:Y(o.y),scale:o.s/24/PT,borderColor:f(o.col),borderWidth:o.sw,borderLineCap:LineCapStyle.Round}); page.pushOperators(popGraphicsState()); }
    else if(o.t==='text'){ const font=F[o.f]; const key=keys[o.f]||(keys[o.f]=page.node.newFontDictionary(font.name,font.ref)); const adj=eng.run(o.str,o.f).adj; const arr=page.doc.context.obj([]);
      if(adj) [...o.str].forEach((ch,i)=>{ arr.push(font.encodeText(ch)); if(Math.abs(adj[i])>.01) arr.push(PDFNumber.of(Math.round(adj[i]*100)/100)); }); else arr.push(font.encodeText(o.str));
      page.pushOperators(beginText(),setFillingColor(f(o.fill)),setFontAndSize(key,o.size),setTextMatrix(1,0,0,1,X(o.x),Y(o.y)),PDFOperator.of(Op.ShowTextAdjusted,[arr]),endText()); } }
  page.pushOperators(popGraphicsState()); }
male.keys=new WeakMap();
// Druckerei: eine Seite je Kartenseite, vorn/hinten im Wechsel, mit Beschnitt, CMYK
// PDF/X-1a:2001: Druckbedingung FOGRA39 (registriert, daher ohne eingebettetes Profil), Pflichtangaben, PDF 1.3 ohne Objektströme
async function alsX1a(doc){ const c=doc.context, S=t=>PDFString.of(t); doc.setCreationDate(new Date()); doc.setModificationDate(new Date());
  const info=c.lookup(c.trailerInfo.Info); info.set(PDFName.of('GTS_PDFXVersion'),S('PDF/X-1:2001')); info.set(PDFName.of('GTS_PDFXConformance'),S('PDF/X-1a:2001')); info.set(PDFName.of('Trapped'),PDFName.of('False'));
  const oi=c.obj({Type:'OutputIntent',S:'GTS_PDFX'}); oi.set(PDFName.of('OutputConditionIdentifier'),S('FOGRA39')); oi.set(PDFName.of('OutputCondition'),S('Offset, coated paper, ISO 12647-2')); oi.set(PDFName.of('RegistryName'),S('http://www.color.org')); oi.set(PDFName.of('Info'),S('Coated FOGRA39 (ISO 12647-2:2004)'));
  doc.catalog.set(PDFName.of('OutputIntents'),c.obj([oi])); const id=PDFHexString.of([...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('')); c.trailerInfo.ID=c.obj([id,id]);
  const u=await doc.save({useObjectStreams:false}); u.set([0x31,0x2e,0x33],5); return u; } // %PDF-1.3
export async function druckerei(eng,deck,bytes,{nur,fortschritt}={}){ const {doc,F}=await neu(deck,bytes); const f=farbe('cmyk'); const ks=folge(deck,nur); let i=0;
  for(const [kat,k] of ks){ for(const s of ['vorn','hinten']){ const c=eng.card(deck,kat,k,s),B=c.B; const p=doc.addPage([mm(c.W+2*B),mm(c.H+2*B)]); p.setTrimBox(mm(B),mm(B),mm(c.W),mm(c.H)); p.setBleedBox(0,0,mm(c.W+2*B),mm(c.H+2*B)); male(eng,p,F,c,B,B,c.H+2*B,f,B); }
    if(++i%10===0&&fortschritt) await fortschritt(i/ks.length); }
  return alsX1a(doc); }
// Eigener Drucker: A4-Bögen, Rückseiten gespiegelt, Schnittmarken.
// kompakt: Karten Kante an Kante und leicht verkleinert, damit mehr auf ein Blatt passen (Probedruck)
export function raster(g,kompakt){ g={...DEFAULTS,...g}; const W=+g.breite,H=+g.hoehe; let best={n:0};
  for(const [w,h] of [[210,297],[297,210]]){ if(kompakt){ for(let s=1;s<=6;s++) for(let z=1;z<=6;z++){ const k=Math.min(1,(w-10)/(s*W),(h-10)/(z*H)); if(k>=.9&&s*z>best.n) best={s,z,n:s*z,w,h,steg:0,k}; } }
    else { const steg=2*Math.min(2,g.beschnitt),s=Math.floor((w-16+steg)/(W+steg)),z=Math.floor((h-16+steg)/(H+steg)); if(s*z>best.n) best={s,z,n:s*z,w,h,steg,k:1}; } } return best; }
export async function bogen(eng,deck,bytes,{nur,farbraum='rgb',wenden='lang',kompakt=false,fortschritt}={}){ const {doc,F}=await neu(deck,bytes); const f=farbe(farbraum); const ks=folge(deck,nur); const g={...DEFAULTS,...(deck.gestaltung||{})}; const r=raster(g,kompakt);
  if(!r.n) throw new Error('Das Kartenformat ist zu groß für A4.'); const {s,z,n,w,h,steg,k}=r; const W=g.breite*k,H=g.hoehe*k,bw=s*W+(s-1)*steg,bh=z*H+(z-1)*steg,x0=(w-bw)/2,y0=(h-bh)/2;
  const schwarz=farbraum==='rgb'?rgb(0,0,0):cmyk(0,0,0,1);
  const senkrecht=(h>=w)===(wenden==='lang'); // Spiegelachse beim Wenden
  for(let a=0;a<ks.length;a+=n){ for(const seite of ['vorn','hinten']){ const p=doc.addPage([mm(w),mm(h)]);
      for(let i=0;i<n&&a+i<ks.length;i++){ let sp=i%s,ze=Math.floor(i/s); if(seite==='hinten'){ if(senkrecht) sp=s-1-sp; else ze=z-1-ze; } const c=eng.card(deck,...ks[a+i],seite);
        p.pushOperators(pushGraphicsState(),PDFOperator.of(Op.ConcatTransformationMatrix,[k,0,0,k,mm(x0+sp*(W+steg)),mm(h-y0-ze*(H+steg))].map(v=>PDFNumber.of(v)))); male(eng,p,F,c,0,0,0,f,steg/2); p.pushOperators(popGraphicsState()); }
      const L=(x1,y1,x2,y2)=>p.drawLine({start:{x:mm(x1),y:mm(h-y1)},end:{x:mm(x2),y:mm(h-y2)},thickness:.3,color:schwarz});
      const b=steg/2+.8,l=Math.min(4,x0-b-1),m=Math.min(4,y0-b-1); const xs=new Set(),ys=new Set(); for(let i=0;i<s;i++){ xs.add(x0+i*(W+steg)); xs.add(x0+i*(W+steg)+W); } for(let i=0;i<z;i++){ ys.add(y0+i*(H+steg)); ys.add(y0+i*(H+steg)+H); }
      for(const x of xs){ L(x,y0-b-m,x,y0-b); L(x,y0+bh+b,x,y0+bh+b+m); } for(const y of ys){ L(x0-b-l,y,x0-b,y); L(x0+bw+b,y,x0+bw+b+l,y); } }
    if(fortschritt) await fortschritt(Math.min(1,(a+n)/ks.length)); }
  return doc.save(); }
export { fontkit };
