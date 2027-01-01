import json
from pathlib import Path
import unittest
from switchback import exact_p, compare, analyze, plan


class Switchback(unittest.TestCase):
    def test_permutations(self):
        self.assertEqual(exact_p([2]*10),2/1024)
        self.assertEqual(exact_p([1]*60),2/(1<<60))
        self.assertEqual(exact_p([1,1,-1,-1]),1)
        self.assertEqual(exact_p([4,4,0]),.5)
        self.assertEqual(exact_p([0]*10),1)
        self.assertEqual(exact_p([1,-3,7]),exact_p([-1,3,-7]))

    def test_burn_in_and_arm_order(self):
        a=dict(weighted=False,bins=[100,100,100,5,5,5])
        b=dict(weighted=True,bins=[0,0,0,10,10,10])
        r=compare([a,b,b,a],15)
        self.assertEqual((r['a'],r['b'],r['percent']),(1,2,100))
        self.assertEqual(r['differences'],[15,15])
        self.assertLess(compare([a,b],10)['percent'],0)

    def test_planning(self):
        self.assertEqual(plan(1,100),{'5':6,'10':6,'15':6})
        self.assertEqual(plan(10,50),{'5':126,'10':32,'15':14})

    def test_archive(self):
        p=Path(__file__).resolve().parents[1]/'public/data/runs.js'
        runs=json.loads(p.read_text().strip().removeprefix('const RUNS=').removesuffix(';'))
        selected=[r for r in runs if r.get('phase_tag')=='phase66hk']
        if not selected:
            checkpoint=json.loads((p.parent/'phase66-checkpoint.json').read_text())
            self.assertEqual(len(checkpoint['checks']),2)
            self.assertIsNone(checkpoint['primary']['completed'])
            for r in checkpoint['checks']:
                self.assertAlmostEqual(100*(r['b_per_s']/r['a_per_s']-1),r['difference_percent'])
            return
        self.assertEqual(sorted(r['run'] for r in selected),['120-r1','120-r2','660'])
        for r in selected:
            self.assertEqual(analyze(r),r['switchback_analysis'])
            a,b=r['family_switchback'][:2]
            b.update(a)
            with self.assertRaises(ValueError):
                analyze(r)
