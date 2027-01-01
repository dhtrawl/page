"""Verify the Phase 6.5 archive and reproduce pooled endpoint and host comparisons."""
import json
from pathlib import Path
from peer_merge import exact_p, summary


def check(run):
    s = run['crawl_stats']
    if not run['adaptive_peer_trial']:
        if any(k.startswith('adaptive_') for k in s):
            raise ValueError('Baseline has adaptive activity')
        return

    def v(key):
        n = s['adaptive_' + key]
        if type(n) is not int or n < 0:
            raise ValueError(key)
        return n

    n = v('pairs')
    if (v('overflow') or v('pending_peak') > 4096 or v('history_peak') > 32768
            or abs(v('control') - v('treatment')) > 2
            or n != v('v4_pairs') + v('v6_pairs')
            or v('prefer_v4') + v('prefer_v6') > v('frontier_updates')):
        raise ValueError('Invalid capacity, family or allocation counters')
    for arm in ('control', 'treatment'):
        if (not v(arm + '_only') <= v(arm + '_paired_success') <= n <= v(arm)
                or v(arm + '_tcp') > v(arm + '_budget')):
            raise ValueError('Invalid follow-up or TCP budget')
    both = v('treatment_paired_success') - v('treatment_only')
    if (both != v('control_paired_success') - v('control_only')
            or both + v('control_only') + v('treatment_only') > n):
        raise ValueError('Impossible pair outcomes')
    for key in ('tail', 'reply'):
        if v(key + '_won') > v(key + '_promoted'):
            raise ValueError('Impossible wins')
    for f in ('v4', 'v6'):
        if v(f + '_wins') > v(f + '_labels'):
            raise ValueError('Impossible labels')


def analyze(rows):
    by_name = {r['run']: r for r in rows if r.get('phase_tag') == 'phase65hk'}
    runs = [by_name['120-r' + str(i)] for i in range(1, 5)]
    if [r['adaptive_peer_trial'] for r in runs] != [False, True, True, False]:
        raise ValueError('Expected A B B A')
    for r in runs:
        if (r['duration_secs'] != 120 or r['actual_duration_secs'] < 120
                or r['scaling_factor'] != 10 or r['frontier_queue_cap'] != 4096
                or r['duplicate_torrents'] or r['peer_merge_trial'] or r['recovery_trial']):
            raise ValueError('Run settings changed')
        check(r)

    baseline, test = summary(runs[::3]), summary(runs[1:3])
    counts = {k[9:]: sum(r['crawl_stats'][k] for r in runs[1:3])
              for k in runs[1]['crawl_stats'] if k.startswith('adaptive_') and not k.endswith('_peak')}
    b, c, n = (counts[k] for k in ('treatment_only', 'control_only', 'pairs'))
    rates = [r['unique_torrents_per_sec'] for r in runs]
    # D in {-1, 0, 1}. Sum of squared differences equals the discordant count.
    margin = None
    if n > 1:
        sample_var = ((b+c) - (b-c)**2/n)/(n-1)
        margin = 196*(sample_var/n)**0.5
    return dict(margin_pp=margin, baseline=baseline, test=test, counts=counts,
                relative_percent=100*(test['rate']/baseline['rate']-1),
                abba_delta=((rates[1]-rates[0])+(rates[2]-rates[3]))/2,
                paired_pp=100*(b-c)/n if n else None, exact_p=exact_p(b, c))


if __name__ == '__main__':
    source = Path(__file__).resolve().parents[1] / 'public/data/runs.js'
    rows = json.loads(source.read_text().strip().removeprefix('const RUNS=').removesuffix(';'))
    print(json.dumps(analyze(rows), indent=2, allow_nan=False))
