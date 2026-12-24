#!/usr/bin/env python3
# 걷는 길 그림 맞춤 확인용: 맵 그림 위에 갈 수 있는 곳을 겹쳐 그림.
# 초록 선 = 주인공 발 상자(footBox)로 시작점에서 실제로 닿는 경계, 빨강 = 막힌 칸, 자주 = 열려 있지만 닿지 못하는 칸, 파랑 네모 = 이동 지점, 노랑 점 = 마을 사람
# 쓰는 법: python3 tools/test/walkview.py 저장할폴더 [맵 이름 ...] [--crop x0,y0,x1,y1] [--plain: 붉은 칠 없이]
import json, sys, glob, os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

def reach(d, foot):
    """발 상자가 들어가는 자리(1px)와 시작점에서 이어진 자리"""
    s = d['cellSize']; W, H = d['width'], d['height']
    b = np.array([[c == '#' for c in r] for r in d['blocked']])
    px = np.kron(b, np.ones((s, s), bool))[:H, :W]
    I = np.pad(px.astype(np.int32).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    w, h = foot
    ok = np.zeros((H, W), bool)
    ys = np.arange(h, H); xs = np.arange(w // 2, W - w // 2)
    y0, y1 = ys - h, ys; x0, x1 = xs - w // 2, xs + w // 2
    cnt = I[np.ix_(y1, x1)] - I[np.ix_(y0, x1)] - I[np.ix_(y1, x0)] + I[np.ix_(y0, x0)]
    ok[np.ix_(ys, xs)] = cnt == 0
    sx, sy = d['spawn']['x'], d['spawn']['y']
    seen = np.zeros_like(ok)
    if ok[sy, sx]:
        q = deque([(sy, sx)]); seen[sy, sx] = True
        while q:
            y, x = q.popleft()
            for ny, nx in ((y+1, x), (y-1, x), (y, x+1), (y, x-1)):
                if 0 <= ny < H and 0 <= nx < W and ok[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True; q.append((ny, nx))
    return px, ok, seen

def draw(name, out, foot, npcs, crop=None, plain=False):
    d = json.load(open(f'data/maps/{name}.json'))
    im = np.array(Image.open(d['image']).convert('RGB').resize((d['width'], d['height']), Image.LANCZOS)).astype(float)
    px, ok, seen = reach(d, foot)
    # 발 상자가 닿는 땅(상자로 덮이는 넓이)
    cover = np.zeros_like(seen)
    ys, xs = np.nonzero(seen)
    D = np.zeros((d['height'] + 1, d['width'] + 1), np.int32)
    w, h = foot
    np.add.at(D, (ys - h, xs - w // 2), 1); np.add.at(D, (ys, xs + w // 2), 1)
    np.add.at(D, (ys - h, xs + w // 2), -1); np.add.at(D, (ys, xs - w // 2), -1)
    cover = D.cumsum(0).cumsum(1)[:-1, :-1] > 0
    lost = ~px & ~cover
    if not plain: im[px] = im[px] * 0.72 + np.array([255, 0, 0]) * 0.28
    im[lost] = im[lost] * 0.4 + np.array([255, 0, 255]) * 0.6
    e = cover ^ (np.roll(cover, 1, 0) & np.roll(cover, -1, 0) & np.roll(cover, 1, 1) & np.roll(cover, -1, 1) & cover)
    im[e & cover] = [0, 255, 60]
    img = Image.fromarray(im.clip(0, 255).astype('uint8')); g = ImageDraw.Draw(img)
    for p in d['portals']: g.rectangle([p['x'], p['y'], p['x'] + p['w'], p['y'] + p['h']], outline=(0, 120, 255), width=2)
    for n in npcs:
        if n.get('map') == name: g.ellipse([n['x'] - 4, n['y'] - 4, n['x'] + 4, n['y'] + 4], fill=(255, 230, 0))
    x0, y0, x1, y1 = crop or (0, 0, d['width'], d['height'])
    k = 2 if crop else 1
    img = img.crop((x0, y0, x1, y1)).resize(((x1 - x0) * k, (y1 - y0) * k), Image.LANCZOS)
    g = ImageDraw.Draw(img); step = 50 if crop else 100
    for v in range(-(-x0 // step) * step, x1, step):
        for u in range(-(-y0 // step) * step, y1, step):  # 눈금: step마다 작은 십자
            a, b = (v - x0) * k, (u - y0) * k
            g.line([a - 4, b, a + 4, b], fill=(0, 255, 255)); g.line([a, b - 4, a, b + 4], fill=(0, 255, 255))
        g.text(((v - x0) * k + 2, 0), str(v), fill=(255, 255, 255))
    for u in range(-(-y0 // step) * step, y1, step): g.text((0, (u - y0) * k), str(u), fill=(255, 255, 255))
    img.save(f'{out}/{name}{f"_{x0}_{y0}" if crop else ""}.png')
    print(name, '닿는 넓이', int(cover.sum()), '닿지 못하는 열린 넓이', int(lost.sum()))

if __name__ == '__main__':
    a = sys.argv[1:]; plain = '--plain' in a; a = [v for v in a if v != '--plain']; out = a.pop(0); crop = None
    if '--crop' in a:
        i = a.index('--crop'); crop = tuple(int(v) for v in a[i + 1].split(',')); del a[i:i + 2]
    f = json.load(open('data/game.json'))['player']['footBox']
    npcs = json.load(open('data/npcs.json'))['npcs']
    for n in a or [os.path.basename(p)[:-5] for p in sorted(glob.glob('data/maps/*.json'))]:
        draw(n, out, (f['w'], f['h']), npcs, crop, plain)
