#!/usr/bin/env python3
"""첫 화면 전설 글꼴: data/legend.json에 쓰인 글자만 나눔손글씨 붓에서 뽑아 assets/fonts/legend_brush.woff2로.
글을 바꾼 뒤 저장소 폴더에서: python3 tools/data/legend_font.py"""
import json, re, urllib.parse, urllib.request

d = json.load(open('data/legend.json', encoding='utf-8'))
text = d['title'] + d['hint'] + d['skip'] + '불러오는 중…' + ''.join(l for p in d['pages'] for l in p['lines'])
for e in json.load(open('data/story.json', encoding='utf-8'))['endings'].values():  # 장 마무리도 같은 글꼴
    text += e['title'] + e['sub'] + ''.join(l for p in e['pages'] for l in p['lines'])
for n in range(2, 8):  # 2~7장 마무리
    e = json.load(open(f'data/story/ch{n}.json', encoding='utf-8'))['ending']
    text += e['title'] + e['sub'] + ''.join(l for p in e['pages'] for l in p['lines'])
chars = ''.join(sorted(set(text) - {'[', ']'}))
url = 'https://fonts.googleapis.com/css2?family=Nanum+Brush+Script&text=' + urllib.parse.quote(chars)
ua = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'}
css = urllib.request.urlopen(urllib.request.Request(url, headers=ua)).read().decode()
src = re.search(r'url\((https://[^)]+)\)', css).group(1)
data = urllib.request.urlopen(urllib.request.Request(src, headers=ua)).read()
assert data[:4] == b'wOF2', '글꼴이 아님'
open('assets/fonts/legend_brush.woff2', 'wb').write(data)
print(len(chars), '글자', len(data), 'bytes')
