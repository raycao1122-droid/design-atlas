"""Build the public, reference-only DESIGN ATLAS page."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXAMPLES = """
AIC-82287 LOC-98516613 AIC-111986 LOC-98517388 LOC-98518952
AIC-111986 CMA-111690 AIC-104408 AIC-144340 LOC-98518717
LOC-98507251 AIC-63620 LOC-98508363 CMA-617620 AIC-60649
CMA-111655 AIC-149634 AIC-110647 CMA-118676 LOC-98518717
AIC-196336 AIC-12181 LOC-98518952 AIC-77145 AIC-63620
CMA-143846 AIC-67166 AIC-196352 AIC-45949 CMA-118677
""".split()

def render():
    case_index = {item['id']: item for item in json.loads((ROOT/'data/cases.json').read_text())}
    styles = [line.split('｜') for line in (ROOT/'data/styles.txt').read_text().splitlines() if line]
    if len(EXAMPLES) != len(styles):
        raise ValueError('Every public style needs a curated visual reference.')
    cards = []
    for i, ((title, category, method, use, avoid, colors), example) in enumerate(zip(styles, EXAMPLES), 1):
        case = case_index[example]
        if not re.fullmatch(r'images/[A-Z]+-\d+\.jpg', case['image']) or not case['url'].startswith('https://'):
            raise ValueError(example)
        cards.append(dict(id=f'S{i:02}', title=title, category=category, method=method,
            use=use, avoid=avoid, colors=colors.split(), example={k: case[k] for k in ('title','image','url','source','observation')}))
    payload = json.dumps(cards, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    template = (ROOT/'web/reference-picker.html').read_text()
    if template.count('/* ATLAS PUBLIC STYLES */') != 1:
        raise ValueError('Missing or repeated data slot.')
    cases = json.loads((ROOT/'data/phase2-cases.json').read_text())
    from urllib.parse import urlsplit, parse_qsl
    def key(raw):
        parts = urlsplit(raw)
        query = tuple(sorted((k, v) for k, v in parse_qsl(parts.query) if not k.lower().startswith('utm_')))
        return parts.hostname.removeprefix('www.'), parts.path.rstrip('/'), query
    urls = {key(item['url']) for item in case_index.values()}
    ids = set(case_index)
    for case in cases:
        if case['id'] in ids or key(case['url']) in urls or not case['url'].startswith('https://'):
            raise ValueError('Invalid or duplicate case: ' + case['id'])
        if not case['elements'] or not case['rights']:
            raise ValueError('Case is missing elements or rights: ' + case['id'])
        ids.add(case['id'])
        urls.add(key(case['url']))
    case_payload = json.dumps(cases, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    return template.replace('/* ATLAS PUBLIC STYLES */', payload).replace('/* ATLAS PUBLIC CASES */', case_payload)

if __name__ == '__main__':
    Path(sys.argv[1]).write_text(render())
