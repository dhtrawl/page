"""Merge sanitized JSONL inputs, keeping each trial separate."""
import sys,json,re,pathlib
labels={'long24h':'v0.2.9','phase2':'Phase 2','phase25':'Phase 2.5','step1':'Phase 3 · IPv6','phase4':'Phase 4','phase1':'Phase 1','p41':'Phase 4.1','p42':'Phase 4.2','p42b':'Phase 4.2b','p43':'Phase 4.3','p5':'Phase 5','p5b':'Phase 5b','p5c':'Phase 5c','p5d':'Phase 5d','latest':'6f7c0cd','window':'Window','math':'Math'}
commits={'phase2':'78309ad','step1':'dfa6745','phase4':'2c69130','p41':'ff64fe2','p42':'e5774a1','p42b':'5af6fa3','p43':'c00cfff','p5c':'0d55629','p5d':'1acd379','latest':'6f7c0cd'}
labels.update(phase69="Phase 6.9",phase68='Phase 6.8',phase67='Phase 6.7',phase6='Phase 6.0', phase6detail='Phase 6 Detail', phase61='Phase 6.1', phase62='Phase 6.2', phase63hk='Phase 6.3 · HK', phase63='Phase 6.3', phase64hk='Phase 6.4 · HK', phase65hk='Phase 6.5 · HK', phase66hk='Phase 6.6 · HK', pr2hk='PR #2 · HK', pr2main='PR #2 · Bench', pr2diag='HK · main · CPU 40%')
commits.update(phase69='cfa3e58',phase68='a943223',pr2diag='16ec5ef',phase6='e57edb3',phase6detail='0835ea9',phase61='7baf567',phase62='755de67',phase63hk='3350bc9',phase63='3350bc9',phase64hk='fcc598e',phase65hk='60ac516',phase66hk='2960ae9')
runs=[]
archive=pathlib.Path('public/data/runs.js')
if '--merge' in sys.argv:
    sys.argv.remove('--merge')
    runs=json.loads(archive.read_text().strip().removeprefix('const RUNS=').removesuffix(';'))
    assert len(sys.argv)>1
for path in sys.argv[1:]:
 for line in open(path):
    d=json.loads(line)
    name=d['file'].removesuffix('.json').removesuffix('_summary')
    key=re.sub('^(bench_rm[0-9]+_|dhtrawl-)','',name)
    tag=re.split('[-_]',key)[0]
    if 'phase_tag' in d:
        tag=d['phase_tag']
        name=tag+'-'+d['run']
        key=name
        if not d['file'].startswith(('phase6-detail-' if tag=='phase6detail' else tag+'-') +
                ({'phase69':'256d83a','phase68':'488189e','phase67':'c0b7e19','phase62':'8e86460','phase63':'f7fe0d2','phase63hk':'f7fe0d2','phase64hk':'23b2548','phase65hk':'6a8ebbb','phase66hk':'5e27caf','pr2hk':'fa9e286','pr2main':'fa9e286'}.get(tag) or commits[tag])+'-'):
            raise ValueError("Register the commit before publishing this series")
    label=labels[tag]
    trial=re.search(r'_(8b|16b)_',key)
    if trial: label+=' · '+trial[1]
    trial=re.search(r'(_r|120-)([12])$',key)
    if trial: label+=' · R'+trial[2]
    if 'phase_tag' in d and d['run'].startswith('120-r'): label+=' · R'+d['run'][-1]
    if tag in ('pr2hk','pr2main'):
        if d['duration_secs']==660 or tag=='pr2main': label+=' · R'+d['run'][-1]
        label+=' · '+('B' if d['candidate'] else 'A')
    if tag=='phase67':
        if d['duration_secs']!=120: label+=' · R'+d['run'][-1]
        label+=' · '+('B' if d['candidate'] else 'A')
    if tag=='phase66hk':
        label+=' · '+str(d['duration_secs'])+'s'
    if tag=='phase65hk':
        label+=' · '+('B' if d['adaptive_peer_trial'] else 'A')
    if tag=='phase64hk':
        label+=' · '+('B' if d['peer_merge_trial'] else 'A')
    if tag=='phase63hk' and d['frontier_queue_cap']==2:
        label+=' · Q2'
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
    if tag=='phase67':
        d['commit']='f591750' if d['candidate'] else '11050be'
    if tag in ('pr2hk','pr2main'):
        d['commit']='f9812e5' if d['candidate'] else '16ec5ef'
    if 'phase_tag' in d:
        previous=next((a for a in runs if a['id']==name),None)
        if previous and previous['file']!=d['file']:
            raise ValueError('Cannot overwrite a different run')
        runs=[a for a in runs if a['id']!=name]
    runs.append(d)
assert len({r['id'] for r in runs})==len(runs)>0
if any(r.get('phase_tag')=='phase64hk' for r in runs):
    from peer_merge import analyze
    result=analyze(runs)
    for r in runs:
        if r.get('phase_tag')=='phase64hk':
            r['pair_analysis']={k:result[k] for k in ('paired_pp','exact_p','relative_percent')}
            r['pair_analysis'].update(baseline=result['baseline']['rate'],test=result['test']['rate'])
            r['pair_analysis'].update({k:result['counts'][k] for k in ('pairs','treatment_only','control_only','verified','tcp')})
if any(r.get('phase_tag')=='phase65hk' for r in runs):
    from adaptive_peers import analyze
    result=analyze(runs)
    for r in runs:
        if r.get('phase_tag')=='phase65hk':
            r['adaptive_analysis']={k:result[k] for k in ('margin_pp','paired_pp','exact_p','relative_percent')}
            r['adaptive_analysis'].update(baseline=result['baseline']['rate'],test=result['test']['rate'])
            r['adaptive_analysis'].update(result['counts'])
if any(r.get('phase_tag')=='phase66hk' for r in runs):
    from switchback import analyze
    for r in runs:
        if r.get('phase_tag')=='phase66hk':
            r['switchback_analysis']=analyze(r)
runs.sort(key=lambda d:(-d['duration_secs'],-d['unique_torrents_per_sec']))
pathlib.Path('public/data/runs.js').write_text('const RUNS='+json.dumps(runs,ensure_ascii=False,separators=(',',':'),allow_nan=False)+';\n')
print(len(runs),sum(len(r['points']) for r in runs))

# Keep the offline README in step with the published numeric dataset.
readme=pathlib.Path('README.md')
windows=sum(len(r['points']) for r in runs)
text=readme.read_text()
text=re.sub(r'归档收录 [0-9,]+ 次公网 DHT 实测和 [0-9,]+ 个窗口',
            f'归档收录 {len(runs):,} 次公网 DHT 实测和 {windows:,} 个窗口',text)
text=re.sub(r'The archive holds [0-9,]+ real DHT runs and [0-9,]+ windows',
            f'The archive holds {len(runs):,} real DHT runs and {windows:,} windows',text)
readme.write_text(text)
