"""Build DESIGN ATLAS from the reviewed library inputs."""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'data'
WEB = ROOT / 'web'
DELIVERY = ROOT / 'deliverables'
DELIVERY.mkdir(exist_ok=True)

def rows(name, separator='｜'):
    return [line.split(separator) for line in (DATA / name).read_text().splitlines() if line.strip()]

def jdump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',',':')).replace('<','\\u003c')

def write_md(path, header, names, entries):
    def esc(value):
        return str(value).replace('|','\\|').replace('\n','<br>')
    body = ['| '+' | '.join(esc(v) for v in names)+' |', '| '+' | '.join('---' for _ in names)+' |']
    body += ['| '+' | '.join(esc(v) for v in line)+' |' for line in entries]
    (DELIVERY / path).write_text(header+'\n\n'+'\n'.join(body)+'\n')

style_rows = rows('styles.txt')
styles = [dict(id=f'S{i:02}', kind='styles',title=title,category=category,method=method,use=use,avoid=avoid,colors=colors.split())
          for i,(title,category,method,use,avoid,colors) in enumerate(style_rows,1)]
prior_layouts = json.loads((DATA / 'prior.json').read_text())
prior_previews = [
    'block;9;12;83;12;left;0;rule','block;5;24;90;21;center;0;none','screen;13;24;76;10;left;-9;none',
    'block;7;8;86;14;center;-4;contrast','vertical;10;17;19;12;center;0;none',
    'stair;9;15;80;10;left;0;rule','number;9;6;73;18;left;0;none','block;12;15;76;7;left;0;outline',
    'cinematic;11;75;78;7;center;0;band','block;57;25;35;8;right;0;half',
    'block;12;14;76;11;left;0;rule','mixed;10;17;80;9;left;0;none'
]
prior_types = ['网格','空间','空间','字形','纵向','网格','数据','标注','分区','留白','字形','纵向']
last = [(id,title,prior_types[i],method,use,prior_previews[i])
        for i,(id,title,method,use) in enumerate(prior_layouts)]
additional = [(f'T{i:02}', *entry) for i,entry in enumerate(rows('layouts-extra.txt'),13)]

def layout(row):
    id,title,category,method,use,spec = row
    mode,x,y,w,size,align,angle,decoration=spec.split(';')
    if id == 'T02': sample='设计'
    elif mode in ('number','index'): sample='01\n车身研究'
    elif mode == 'vertical': sample='细看车身'
    elif mode == 'columns': sample='细看宝马 X5\n车机和辅助驾驶'
    elif mode == 'opening': sample='设计\n车身细节'
    else: sample='从细节读懂\n车身设计'
    return dict(id=id, kind='layouts',title=title,category=category,method=method,use=use,preview=[mode,int(x),int(y),int(w),int(size),align,int(angle),decoration],sample=sample)
layouts = list(map(layout,last+additional))

def license_url(name):
    slug = re.sub('[^a-z0-9]','',name.lower())
    assert (DATA/'font-licenses'/f'{slug}.txt').exists(),name
    return f'https://github.com/google/fonts/blob/main/ofl/{slug}/OFL.txt'
fonts=[]
for i,(cn,en,cnWeight,enWeight,use,method) in enumerate(rows('pairings.txt','|'),1):
    category = {'Noto Sans SC':'黑体参照','Noto Serif SC':'宋体参照','ZCOOL XiaoWei':'宋体参照','LXGW WenKai TC':'楷体参照','Ma Shan Zheng':'手写参照'}[cn]
    fonts.append(dict(id=f'F{i:02}',kind='fonts',title=f'{cn} × {en}',category=category,chinese=cn,latin=en,cnWeight=int(cnWeight),enWeight=int(enWeight),use=use,method=method,cnLicense=license_url(cn),enLicense=license_url(en)))
assert (len(styles),len(layouts),len(fonts))==(30,50,30)
write_md('DESIGN-ATLAS-30-Styles.md','# DESIGN ATLAS · 30 种视觉风格档案\n\n色值为新排版的参考样色。', ('号','风格','领域','版面语法','汽车转用','使用边界','配色'),
    ([x['id'],x['title'],x['category'],x['method'],x['use'],x['avoid'],' / '.join(x['colors'])] for x in styles))
write_md('DESIGN-ATLAS-38-Layouts-Extension.md','# DESIGN ATLAS · 标题版式增补 T13–T50\n\n原 V1 的 T01–T12 继续有效。网页版汇编完整 50 项及预览。',
    ('号','版式','类别','执行方法','适用画面'),([x['id'],x['title'],x['category'],x['method'],x['use']] for x in layouts[12:]))
write_md('DESIGN-ATLAS-30-Font-Pairings.md','# DESIGN ATLAS · 30 组中英文字体搭配\n\n每种字体的发行仓库均检查到 SIL OFL 1.1。网页使用 Google Fonts 加载，断网时可能显示系统替代字体。字重是起始设置。',
    ('号','中文 × 拉丁','中文字重','拉丁字重','用途','方法','中文许可','拉丁许可'),
    ([f['id'],f['title'],f['cnWeight'],f['enWeight'],f['use'],f['method'],f'[OFL]({f["cnLicense"]})',f'[OFL]({f["enLicense"]})'] for f in fonts))

cases_file = DATA / 'cases.json'
cases = json.loads(cases_file.read_text()) if cases_file.exists() else []
hero = next((x["id"] for x in cases if x["id"]=="AIC-111986"), "")
catalog = dict(schema=2,hero=hero,cases=cases,styles=styles,layouts=layouts,fonts=fonts)
(DELIVERY/'DESIGN-ATLAS-Catalog-v2.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
if cases:
    columns=['id','title','artist','year','category','source','url','record','rights','rightsSource','image','imageSource','observation','typography','analysis','review']
    with (DELIVERY/'DESIGN-ATLAS-Case-Index.csv').open('w',encoding='utf-8-sig',newline='') as fp:
        w=csv.DictWriter(fp,fieldnames=columns,extrasaction='ignore')
        w.writeheader()
        for row in cases:
            w.writerow({k:"'"+v if isinstance(v,str) and v.startswith(('=','+','-','@')) else v for k,v in row.items()})
for name in ['app.js','style.css','rules.js','studio.js']:
    text=(WEB / name).read_text()
    if (name.endswith('.js') and '</script' in text.lower()) or (name=='style.css' and '</style' in text.lower()):
        raise ValueError('Unsafe HTML terminator.')
extras_path=DELIVERY/'DESIGN-ATLAS-Elements-v1.json'
metadata_path=DATA/'drive-metadata.json'
extras=json.loads(extras_path.read_text()) if extras_path.exists() else {}
metadata=json.loads(metadata_path.read_text()) if metadata_path.exists() else {}
html=(WEB/'shell.html').read_text().replace('/* ATLAS ELEMENTS */',jdump(extras)).replace('/* ATLAS META */',jdump(metadata)).replace('/* ATLAS RULES */',(WEB/'rules.js').read_text()).replace('/* ATLAS STUDIO */',(WEB/'studio.js').read_text()).replace('/* ATLAS DATA */',jdump(catalog)).replace('/* ATLAS JS */',(WEB/'app.js').read_text()).replace('/* ATLAS CSS */',(WEB/'style.css').read_text())
(ROOT / 'index.html').write_text(html)
(ROOT / 'gas' / 'Index.html').write_text(html)

(ROOT/'gas'/'Rules.gs').write_text((WEB/'rules.js').read_text())
(ROOT/'gas'/'Config.gs').write_text('var ATLAS_CONFIG = '+jdump(metadata)+';\n')
