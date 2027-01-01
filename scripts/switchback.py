"""Reproduce Phase 6.6 from five-second output bins and scheduler dispatch counts."""
import json
from collections import defaultdict
from math import ceil
from pathlib import Path
from statistics import mean, stdev, NormalDist


def exact_p(d):
    # Randomization inference under the sharp null, reversing each pair independently.
    observed = abs(sum(d))
    counts = {0: 1}
    for diff in d:
        # Retain multiplicities (including ties) without enumerating 2**n signs.
        next_counts = defaultdict(int)
        for total, n in counts.items():
            next_counts[total + diff] += n
            next_counts[total - diff] += n
        counts = next_counts
    return sum(n for total, n in counts.items() if abs(total) >= observed) / (1 << len(d))


def compare(blocks, skip):
    a, b = [], []
    for i in range(0, len(blocks), 2):
        for block in blocks[i:i+2]:
            (b if block['weighted'] else a).append(sum(block['bins'][skip//5:]))
    d = [y-x for x,y in zip(a,b)]
    seconds = 30-skip
    if not sum(a):
        raise ValueError('No control output')
    return dict(seconds=seconds, a=mean(a)/seconds, b=mean(b)/seconds,
                percent=100*sum(d)/sum(a), differences=d,
                exact_p=exact_p(d) if len(d)>1 else None)


def plan(sd, baseline):
    # Planning only, assuming independent, stationary minute pairs. No forecast of output.
    z = NormalDist().inv_cdf(.975) + NormalDist().inv_cdf(.8)
    return {str(p): max(6, ceil((z*sd/(baseline*p/100))**2)) for p in (5, 10, 15)}


def analyze(r):
    blocks = r['family_switchback']
    if (r['run'] not in ('120-r1', '120-r2', '660', '1800')
            or r['duration_secs'] != int(r['run'].split('-')[0])
            or r['actual_duration_secs'] < r['duration_secs']
            or r['frontier_queue_cap'] != 4096 or r['scaling_factor'] != 10
            or r['adaptive_peer_trial'] or r['peer_merge_trial'] or r['recovery_trial']
            or r['duplicate_torrents'] or len(blocks)*30+60 != r['duration_secs']):
        raise ValueError('Invalid profile')
    for i, b in enumerate(blocks):
        if (type(b['weighted']) is not bool or len(b['bins']) != 6
                or any(type(x) is not int or x<0 for x in b['bins']+[b['changed'],b['samples'],b['ipv6']])
                or not b['samples'] or b['samples']<b['ipv6'] or bool(b['changed']) != b['weighted']
                or (i%2 and b['weighted'] == blocks[i-1]['weighted'])):
            raise ValueError('Unbalanced pair or invalid counter')
    if (sum(sum(x['bins']) for x in blocks)>r['unique_torrents']
            or sum(x['samples'] for x in blocks)>r['crawl_stats']['sample_dispatched_total']):
        raise ValueError('Totals exceed run counters')
    result = compare(blocks, 15)
    result['sensitivity'] = [compare(blocks, t)['percent'] for t in (10, 20)]
    for label, weighted in [('a', False), ('b', True)]:
        rows = [x for x in blocks if x['weighted']==weighted]
        result[label+'_v6'] = 100*sum(x['ipv6'] for x in rows)/sum(x['samples'] for x in rows)
    if len(blocks)>2:
        sd = stdev(result['differences'])/15
        result.update(sd=sd, planned_pairs=plan(sd, result['a']))
    return result


if __name__=='__main__':
    path = Path(__file__).resolve().parents[1] / 'public/data/runs.js'
    runs = json.loads(path.read_text().strip().removeprefix('const RUNS=').removesuffix(';'))
    for r in runs:
        if r.get('phase_tag')=='phase66hk':
            print(r['run'],json.dumps(analyze(r),allow_nan=False))
