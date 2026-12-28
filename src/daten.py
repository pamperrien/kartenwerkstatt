import json,base64,sys
ic=json.load(open('node_modules/@tabler/icons/tabler-nodes-outline.json')); meta=json.load(open('node_modules/@tabler/icons/icons.json'))
m=dict(l.rstrip('\n').split('=') for l in open('ui/iconmap.txt'))
d=json.load(open('src/startset.json'))
for k in d['kategorien']:
    for c in k['karten']:
        c.pop('icon',None)
d['gestaltung']={'breite':105,'hoehe':74,'beschnitt':3,'sicherheit':5,'rueckseite':'weiss','vorderseite':'farbe','kartenliste':'kurz','nummern':False,'blanko':0}
json.dump(d,open('dist/kartenset.json','w'),ensure_ascii=False,indent=1)
f=lambda n:base64.b64encode(open('ui/Plex-%s.ttf'%n,'rb').read()).decode()
o=dict(fonts=dict(r=f('Regular'),s=f('SemiBold'),b=f('Bold')),icons={k:[n[1]['d'] for n in v] for k,v in ic.items()},tags={k:' '.join(map(str,meta[k].get('tags',[]))) for k in ic if k in meta},iconmap=m,start=d)
open('ui/daten.js','w').write('window.KW_DATEN='+json.dumps(o,ensure_ascii=False,separators=(',',':'))+';')
