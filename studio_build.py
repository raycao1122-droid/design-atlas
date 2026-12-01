"""Create the supplemental, stable Studio element registry."""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parent
DATA = ROOT/'data'
DEL = ROOT/'deliverables'
core=json.loads((DEL/'DESIGN-ATLAS-Catalog-v2.json').read_text())
additional = {'schema':1}
font_ids=json.loads((DATA/'font-ids.json').read_text())
conversion = {'composition':('compositions','C','画面构图'),'space':('spaces','R','图文空间'),'texture':('textures','X','视觉质感')}
for group,(key,prefix,category) in conversion.items():
    items=[line.split('｜')[1:] for line in (DATA/'studio-elements.txt').read_text().splitlines() if line.startswith(group+'｜')]
    additional[key]=[dict(id=id,kind=key,title=title,category=category,method=method,previewKey=spec)
                      for id,title,method,spec in items]
additional['palettes']=[dict(id='P'+s['id'][1:],kind='palettes',title=s['title']+'配色',category=s['category'],
                     colors=s['colors'],method='以 '+s['colors'][0]+' 为基调，'+s['colors'][1]+' 用于明暗对照，'+s['colors'][2]+' 作为点色。保留原始照片的色彩。')
                         for s in core['styles']]
for key,prefix,label,name,weight,license in [('cnFonts','CN','中文字体','chinese','cnWeight','cnLicense'),('enFonts','EN','英文字体','latin','enWeight','enLicense')]:
    fonts_by_name={}
    for p in core['fonts']:
        family=p[name]
        if family not in fonts_by_name:
            fonts_by_name[family]=dict(id=font_ids[key][family],kind=key,title=family,category=label,
                                       weights=[],license=p[license],method=p['method'])
        fonts_by_name[family]['weights'].append(p[weight])
    additional[key]=list(fonts_by_name.values())
    for f in additional[key]:
        f['weights']=sorted(set(f['weights']))
(DEL/'DESIGN-ATLAS-Elements-v1.json').write_text(json.dumps(additional,ensure_ascii=False,indent=2)+'\n')
print({key:len(items) for key,items in additional.items() if key!='schema'})
