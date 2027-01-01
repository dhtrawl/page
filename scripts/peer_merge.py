"""Reproduce the Phase 6.4 same-host comparison from sanitized numeric counters."""
from fractions import Fraction
import json
from pathlib import Path


def exact_p(b, c):
    """Two-sided paired sign test, under exchangeability within each pair."""
    n = b + c
    if not n:
        return None
    term = tail = 1
    for i in range(1, min(b, c) + 1):
        term = term * (n - i + 1) // i
        tail += term
    return min(1.0, float(Fraction(2 * tail, 1 << n)))


def summary(group):
    duration = sum(r['actual_duration_secs'] for r in group)
    unique = sum(r['unique_torrents'] for r in group)
    cpu = sum(r['cpu_percent_approx'] * r['actual_duration_secs'] for r in group) / 100
    return dict(unique=unique, seconds=duration, rate=unique/duration, cpu=cpu*100/duration,
                per_cpu_second=unique/cpu, peak_rss=max(r['peak_rss_mib'] for r in group),
                udp_errors=sum(r['udp_rcvbuf_errors_delta'] for r in group),
                drops=sum(r['crawl_stats']['hash_queue_dropped'] for r in group))


def check(run):
    s = run['crawl_stats']
    if not run['peer_merge_trial']:
        if any(k.startswith('merge_') for k in s):
            raise ValueError('Baseline includes merge activity')
        return
    def v(key):
        n = s['merge_' + key]
        if type(n) is not int or n < 0:
            raise ValueError(key)
        return n
    if (v('overflow') or v('pending_peak') > 4096
            or v('fresh') != v('treatment') + v('control') + v('capped')
            or abs(v('treatment') - v('control')) > 1
            or not v('verified') <= v('tcp') <= v('treatment')
            or v('tcp') + v('denied') > v('treatment')):
        raise ValueError('Invalid eligibility or dispatch counters')
    for arm in ('control', 'treatment'):
        if not v(arm + '_only') <= v(arm + '_success') <= v(arm + '_followed') <= v(arm):
            raise ValueError('Invalid follow-up counts')
    n = v('treatment_followed') + v('control_followed')
    if (v('pairs') != n // 2 or v('treatment_only') + v('control_only') > v('pairs')
            or abs(v('treatment_success') - v('control_success')
                   - v('treatment_only') + v('control_only')) > n % 2):
        raise ValueError('Invalid pair counts')


def analyze(rows):
    by_name = {r['run']: r for r in rows if r.get('phase_tag') == 'phase64hk'}
    runs = [by_name['120-r' + str(i)] for i in range(1, 5)]
    if [r['peer_merge_trial'] for r in runs] != [False, True, True, False]:
        raise ValueError('Expected A B B A')
    for r in runs:
        if (r['duration_secs'] != 120 or r['actual_duration_secs'] < 120
                or r['scaling_factor'] != 10 or r['frontier_queue_cap'] != 4096
                or r['duplicate_torrents']):
            raise ValueError('Run settings changed')
        check(r)

    baseline, test = summary(runs[::3]), summary(runs[1:3])
    counts = {k[6:]: sum(r['crawl_stats'][k] for r in runs[1:3])
              for k in runs[1]['crawl_stats'] if k.startswith('merge_') and k != 'merge_pending_peak'}
    b, c, n = (counts[k] for k in ('treatment_only', 'control_only', 'pairs'))
    rates = [r['unique_torrents_per_sec'] for r in runs]
    return dict(baseline=baseline, test=test, counts=counts,
                relative_percent=100*(test['rate']/baseline['rate']-1),
                abba_delta=((rates[1]-rates[0])+(rates[2]-rates[3]))/2,
                paired_pp=100*(b-c)/n if n else None, exact_p=exact_p(b, c))


if __name__ == '__main__':
    source = Path(__file__).resolve().parents[1] / 'public/data/runs.js'
    rows = json.loads(source.read_text().strip().removeprefix('const RUNS=').removesuffix(';'))
    print(json.dumps(analyze(rows), indent=2, allow_nan=False))
