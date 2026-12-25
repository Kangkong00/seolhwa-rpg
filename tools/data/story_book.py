# 이야기 읽는 책(docs/story_book.md)을 자료에서 만듦. 글을 고치면 다시: python3 tools/data/story_book.py
import json
L = lambda f: json.load(open(f, encoding='utf-8'))
names = {n['id']: n['name'] for n in L('data/npcs.json')['npcs']}
books = [dict(title='1장 산골 고을', question='', npcs=names, quests=L('data/quests.json')['quests'], ending=L('data/story.json')['endings']['chapter1'], npcTalk={})]
books += [L(f'data/story/ch{n}.json') for n in range(2, 8)]
o = ['# 서낭길의 전설 — 이야기 전체 (결말 포함)', '', '> 자료(`data/quests.json`, `data/story/`)에서 저절로 만든 글. 여기를 고치지 말고 자료를 고친 뒤 `python3 tools/data/story_book.py`', '', '## 첫 화면 전설', '']
clean = lambda s: s.replace('[', '').replace(']', '')
o += [clean(' '.join(p['lines'])) + '\n' for p in L('data/legend.json')['pages']]
para = lambda s: s.replace('\n', '  \n')
for b in books:
    o += [f"## {b['title']}", '']
    if b['question']: o += [f"**{b['question']}?**", '']
    for i, q in enumerate(b['quests'], 1):
        who = b['npcs'].get(q['giver'], q['giver'])
        o += [f"### {i}. {q['name']}", '', f"**{who}** — {para(q['offer'])}", '', f"나 — {q['accept']}", '']
        if q.get('clue'): o += ['> ' + '  \n> '.join(q['clue']), '']
        o += [f"**{who}** — {para(q['done'])}", '']
    o += ['### 장 마무리', ''] + [clean(' '.join(p['lines'])) + '\n' for p in b['ending']['pages']] + [f"*{b['ending']['title']} — {b['ending']['sub']}*", '']
    if b['npcTalk']:
        o += ['돌아온 산골 고을에서는', '']
        for k, l in b['npcTalk'].items():
            for e in l: o += [f"- **{names[k]}**: " + ' / '.join(([e['greeting']] if 'greeting' in e else []) + e['lines']).replace('\n', ' ')]
        o += ['']
open('docs/story_book.md', 'w', encoding='utf-8').write('\n'.join(o))
