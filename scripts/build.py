"""Merge sanitized JSONL inputs, keeping each trial separate."""
import sys,json,re,pathlib
labels={'long24h':'v0.2.9','phase2':'Phase 2','phase25':'Phase 2.5','step1':'Phase 3 · IPv6','phase4':'Phase 4','phase1':'Phase 1','p41':'Phase 4.1','p42':'Phase 4.2','p42b':'Phase 4.2b','p43':'Phase 4.3','p5':'Phase 5','p5b':'Phase 5b','p5c':'Phase 5c','p5d':'Phase 5d','latest':'6f7c0cd','window':'Window','math':'Math'}
commits={'phase2':'78309ad','step1':'dfa6745','phase4':'2c69130','p41':'ff64fe2','p42':'e5774a1','p42b':'5af6fa3','p43':'c00cfff','p5c':'0d55629','p5d':'1acd379','latest':'6f7c0cd'}
runs=[]
for path in sys.argv[1:]:
 for line in open(path):
    d=json.loads(line)
    name=d['file'].removesuffix('.json').removesuffix('_summary')
    key=re.sub('^(bench_rm[0-9]+_|dhtrawl-)','',name)
    tag=re.split('[-_]',key)[0]
    label=labels[tag]
    trial=re.search(r'_(8b|16b)_',key)
    if trial: label+=' · '+trial[1]
    trial=re.search(r'(_r|120-)([12])$',key)
    if trial: label+=' · R'+trial[2]
    if tag=='window': label+=' · '+key.split('-')[1]
    if tag in ('long24h','phase2','phase25','step1'): d.pop('modified_utc',None)
    # Compact Phase 4 series lacks run totals. Source: dhtrawl-core e0ed94a docs/benchmark.md
    if tag=='phase4' and d['unique_torrents']==959927:
        d.update(cpu_percent_approx=35.24,peak_rss_mib=312.3,rss_mib=291.4,duplicate_torrents=0,
                 ktable_nodes_end=2048,ktable_hashes_end=1228,udp_rcvbuf_errors_delta=99129)
        d['crawl_stats'].update(sample_ok=997318,sample_fail=2626932-997318,
            sample_hashes_new=7700113,sample_hashes_ignored=5541618,get_peers_ok=14485113,
            metadata_success=959927,metadata_processed=6733338)
    rows=d.pop('samples')
    assert rows and all(b['elapsed_s']>a['elapsed_s'] for a,b in zip(rows,rows[1:]))
    assert d['unique_torrents']<=d.get('torrents',d['unique_torrents'])
    assert abs(d['unique_torrents_per_sec']*d.get('actual_duration_secs',d['duration_secs'])-d['unique_torrents'])<100
    fields=sorted(set().union(*rows))
    d.update(id=name,label=label,commit=commits.get(tag),fields=fields,points=[[r.get(k) for k in fields] for r in rows])
    runs.append(d)
assert len({r['id'] for r in runs})==len(runs)>0
runs.sort(key=lambda d:(-d['duration_secs'],-d['unique_torrents_per_sec']))
pathlib.Path('public/data/runs.js').write_text('const RUNS='+json.dumps(runs,ensure_ascii=False,separators=(',',':'),allow_nan=False)+';\n')
print(len(runs),sum(len(r['points']) for r in runs))
