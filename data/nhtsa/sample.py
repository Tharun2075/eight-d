# Fixed-seed random sample of 50 NHTSA complaints received in 2026 (no hand-picking).
# Usage: python3 -I sample.py raw/COMPLAINTS_RECEIVED_2025-2026.zip
import csv, io, json, random, sys, zipfile
SEED = 20261218
N = 50
zpath = sys.argv[1]
by_odino = {}
with zipfile.ZipFile(zpath) as z:
    name = z.namelist()[0]
    with z.open(name) as fh:
        for raw in io.TextIOWrapper(fh, encoding='utf-8', errors='replace', newline=''):
            c = raw.rstrip('\r\n').split('\t')
            if len(c) < 21 or not c[16].startswith('2026'):
                continue
            odino = c[1]
            rec = by_odino.get(odino)
            if rec is None:
                by_odino[odino] = {
                    'odino': odino, 'cmplid': c[0], 'mfr': c[2], 'make': c[3], 'model': c[4], 'year': c[5],
                    'crash': c[6], 'faildate': c[7], 'fire': c[8], 'injured': c[9], 'deaths': c[10],
                    'components': [c[11]], 'state': c[13], 'ldate': c[16], 'miles': c[17],
                    'cmpl_type': c[20], 'cdescr': c[19],
                }
            elif c[11] not in rec['components']:
                rec['components'].append(c[11])
pool = sorted(by_odino)                       # deterministic order before sampling
picked = random.Random(SEED).sample(pool, N)
with open('sample50.jsonl', 'w') as out:
    for o in picked:
        out.write(json.dumps(by_odino[o], ensure_ascii=False) + '\n')
with open('SAMPLE-META.txt', 'w') as m:
    m.write(f'seed={SEED}\nn={N}\nfilter=LDATE (date received by NHTSA) in 2026; one row per ODINO (complaint id), components merged\n')
    m.write(f'pool_size={len(pool)}\npython={sys.version.split()[0]}\nmethod=random.Random(seed).sample(sorted(odino_list), n)\n')
print(len(pool), 'unique 2026 complaints; sampled', N)
