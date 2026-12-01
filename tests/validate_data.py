"""Validate case identity, archived files and catalog totals without network access."""
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from PIL import Image

root = Path(__file__).resolve().parents[1]
catalog = json.loads((root/'deliverables/DESIGN-ATLAS-Catalog-v2.json').read_text())
expected = dict(cases=200,styles=30,layouts=50,fonts=30)
for key,count in expected.items():
    assert len(catalog[key]) == count, (key, len(catalog[key]))
    assert len({x['id'] for x in catalog[key]}) == count
cases = catalog['cases']
assert len({c['url'] for c in cases}) == len(cases)
assert len({c['category'] for c in cases}) == 7
all_images = [c for c in cases if c['image']]
assert len(all_images) == 178
assert len({x['sha256'] for x in all_images}) == 178
assert len({item['title'] for item in catalog['layouts']}) == 50
assert len({tuple(item['preview']) for item in catalog['layouts']}) == 50
for c in cases:
    assert urlsplit(c['url']).scheme == 'https'
    assert c['record'] and c['analysis'] and c['review']
    if c['image']:
        assert c['rights'] in ('CC0','馆方未发现已知限制') and c['rightsSource']
        file=root/c['image']
        assert hashlib.sha256(file.read_bytes()).hexdigest()==c['sha256']
        with Image.open(file) as im:
            assert im.size == (c['width'],c['height'])
            im.verify()
    else:
        assert '图像授权未确认' in c['rights'] and not c['imageSource']
for f in catalog['fonts']:
    for family in (f['chinese'],f['latin']):
        local=re.sub('[^a-z0-9]','',family.lower())+'.txt'
        assert 'SIL OPEN FONT LICENSE' in (root/'data/font-licenses'/local).read_text()
with (root/'deliverables/DESIGN-ATLAS-Case-Index.csv').open(encoding='utf-8-sig') as fp:
    assert len(list(csv.DictReader(fp))) == 200
print('PASS: validated 200 source records, 178 unique decoded archive images, 22 valid link-only records, 30 styles, 50 distinct preview settings, 30 font pairs and local OFL proofs.')
print('Case breakdown:',dict(Counter(x['category'] for x in cases)))
print('Analysis breakdown:',dict(Counter(x['review'] for x in cases)))
