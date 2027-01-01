"""Synthetic arithmetic tests for public aggregate counters."""
import json
import unittest
from pathlib import Path
from adaptive_peers import exact_p, check, analyze


class TestComparison(unittest.TestCase):
    def test_signs(self):
        self.assertIsNone(exact_p(0, 0))
        self.assertEqual(exact_p(6, 0), 1/32)
        self.assertEqual(exact_p(5, 1), 14/64)
        self.assertEqual(exact_p(1, 5), exact_p(5, 1))
        self.assertEqual(exact_p(20, 20), 1.0)

    def test_missing_data_does_not_become_zero(self):
        with self.assertRaises(KeyError):
            analyze([])

    def test_archive(self):
        src = Path(__file__).resolve().parents[1] / 'public/data/runs.js'
        runs = json.loads(src.read_text().strip().removeprefix('const RUNS=').removesuffix(';'))
        result = analyze(runs)
        series = [r for r in runs if r.get('phase_tag') == 'phase65hk']
        self.assertEqual(len(series), 4)
        for r in series:
            check(r)
            a = r['adaptive_analysis']
            for k in ('margin_pp','exact_p', 'paired_pp', 'relative_percent'):
                self.assertEqual(result[k], a[k])
            for k in ('treatment_tcp','control_tcp','pairs','treatment_only','control_only'):
                self.assertEqual(result['counts'][k], a[k])
        trial = next(r for r in series if r['adaptive_peer_trial'])
        trial['crawl_stats']['adaptive_control_tcp'] = trial['crawl_stats']['adaptive_control_budget'] + 1
        with self.assertRaises(ValueError):
            check(trial)
