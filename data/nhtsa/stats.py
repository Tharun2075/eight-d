# Stats only from results.csv. Usage: python3 -I stats.py
import csv, statistics as st
R = list(csv.DictReader(open('results.csv')))
K = ['what','where','when','who','why','how','howMany']
for mode in ('text','jira'):
    c = [int(r[f'{mode}_filled']) for r in R]
    print(f'{mode}: n={len(R)} mean={st.mean(c):.2f}/7 median={st.median(c)} min={min(c)} max={max(c)} dist=' + str({k: c.count(k) for k in sorted(set(c))}))
    print('  per field: ' + ', '.join(f'{k}={sum(int(r[f"{mode}_{k}"]) for r in R)}/{len(R)}' for k in K))

# Proxy for wrong-field "why" fills (mechanical, re-runnable): which trigger word picked the sentence.
import json, re
V = {json.loads(l)['odino']: json.loads(l) for l in open('results-values.jsonl')}
risk = re.compile(r'\b(safety|impact|risk|line stop|stopped|cannot be used|carries a load|downtime)\b', re.I)
wonly = [o for o, v in V.items() if not v['text']['why'].startswith('unknown') and not risk.search(v['text']['why'])]
print(f'why fills triggered only by recall/warranty/held/scrap words: {len(wonly)} of {sum(int(r["text_why"]) for r in R)}')

# Pick for the live capture: text_filled == median; tie-break = word count closest to the sample median; then lowest odino.
med = st.median(int(r['text_filled']) for r in R)
wmed = st.median(int(r['words']) for r in R)
cand = [r for r in R if int(r['text_filled']) == med]
pick = sorted(cand, key=lambda r: (abs(int(r['words']) - wmed), r['odino']))[0]
print(f'median text_filled={med}; median words={wmed}; candidates={len(cand)}; PICK odino={pick["odino"]} words={pick["words"]} text_filled={pick["text_filled"]} jira_filled={pick["jira_filled"]}')
