"""Compare non-overlapping early and later unique rates in the long-run archive."""
import json
from itertools import combinations
from pathlib import Path


def read_curves():
    text = (Path(__file__).resolve().parents[1] / 'public/data/runs.js').read_text()
    data = json.loads(text.strip().removeprefix('const RUNS=').removesuffix(';'))
    for run in data:
        if run['duration_secs'] < 14400 or 'unique_torrents' not in run['fields']:
            continue
        t = run['fields'].index('elapsed_s')
        u = run['fields'].index('unique_torrents')
        if any(p[u] is None for p in run['points']):
            continue
        points = [(0, 0)] + [(p[t], p[u]) for p in run['points']]
        assert all(b[0] > a[0] and b[1] >= a[1] for a, b in zip(points, points[1:]))
        yield run['id'], points


def split(points, cut, horizon):
    def nearest(minute):
        t, n = min(points, key=lambda p: abs(p[0] - minute * 60))
        if abs(t - minute * 60) > 45:
            raise ValueError('Missing boundary window')
        return t, n
    t, n = nearest(cut)
    end, total = nearest(horizon)
    return n/t, (total-n)/(end-t)


def agreement(pairs):
    # Ties receive half a point. Comparisons share runs and are dependent.
    differences = [(x-y)*(u-v) for (x, u), (y, v) in combinations(pairs, 2)]
    return sum(1 if d > 0 else .5 if d == 0 else 0 for d in differences), len(differences)


if __name__ == '__main__':
    curves = list(read_curves())
    for horizon, cuts in [(240, [10, 30, 60, 120]), (1440, [10, 30, 60, 240, 720, 1200])]:
        cohort = [(name, pts) for name, pts in curves if pts[-1][0] >= horizon*60-1]
        for cut in cuts:
            rates = [split(pts, cut, horizon) for _, pts in cohort]
            count, total = agreement(rates)
            print(f'{horizon} min, first {cut} min vs remainder, {len(cohort)} runs, '
                  f'{count}/{total} pairs agree ({100*count/total:.1f}%)')
            if cut == 720:
                for (name, _), (early, late) in zip(cohort, rates):
                    print(f'  {name}   {early:.2f}/s   {late:.2f}/s')
