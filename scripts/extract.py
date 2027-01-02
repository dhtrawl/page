"""Read-only export of numerical crawl diagnostics. Run on archive host with Python 3."""
import glob, json, os, datetime, sys, re

def numeric(data):
    return {k:v for k,v in data.items() if type(v) in (float,int,bool)}

def rounds(stats):
    result = {}
    for name, counts in stats.get('recovery_trial_schedule', {}).items():
        if name not in ('control','reactive','after_10m','after_20m','after_20s','after_40s'):
            raise ValueError('Unexpected schedule')
        for key in ('lookups','tcp_starts','verified','lookups_without_signal','verified_without_signal'):
            n = counts[key]
            if type(n) != int or n < 0:
                raise ValueError('Invalid round counter')
            result['schedule_'+name+'_'+key] = n
    return result

def sample(d):
    keys='elapsed_s interval_torrents_per_sec total_torrents unique_torrents cpu_percent_approx rss_mib ktable_nodes ktable_hashes interval_torrents cpu'.split()
    fields='sample_ok sample_fail sample_hashes_new sample_hashes_ignored get_peers_ok get_peers_fail metadata_success metadata_processed metadata_failed metadata_retries_sent metadata_retry_success metadata_duplicate_skipped inbound_get_peers_enqueued inbound_direct_peer_success peer_timeout ignore_hashes_rotations metadata_seen_rotations nodes_evicted hash_queue_dropped'.split()
    return numeric({**{k:d.get(k) for k in keys}, **{k:d.get('crawl_stats',{}).get(k) for k in fields}, 'udp_rcvbuf_errors':d.get('socket_stats',{}).get('udp_rcvbuf_errors')})

def export(path):
    with open(path) as f:
        d=json.load(f)
    if d.get('mode')!='crawl' and 'unique_torrents' not in d:
        return
    r=numeric(d)
    r.update(file=os.path.basename(path),version=d.get('version'),modified_utc=datetime.datetime.fromtimestamp(os.stat(path).st_mtime,datetime.timezone.utc).isoformat(timespec='seconds'))
    for k in ['crawl_stats','udp_server_stats','responder_stats','ktable_diag_end']:
        r[k]=numeric(d.get(k) or {})
    if path.endswith('.summary.json'):
        if d.get('stop_reason') != 'duration_elapsed' or d['actual_duration_secs'] < d['duration_secs']:
            return
        folder = os.path.basename(os.path.dirname(path))
        match = re.fullmatch(r'(phase6|phase6-detail|phase61|phase62|phase63|phase63hk|phase64hk|phase65hk|phase66hk|phase67|phase68|phase69|pr2hk|pr2main|pr2diag)-[a-f0-9]{7,40}-[0-9]{8}',folder)
        if not match:
            raise ValueError('Unrecognized trial folder')
        tag = match[1].replace('-','')
        run = os.path.basename(path).removesuffix('.summary.json')
        if tag=='phase67':
            pattern = r'(?:120-r[1-4]|660-r[12]|1800-r[12])'
        elif tag=='pr2diag':
            pattern = r'1800'
        elif tag=='pr2main':
            pattern = r'1800-r[12]'
        elif tag=='pr2hk':
            pattern = r'(?:120-r[1-4]|660-r[12]|1800(?:-r2)?)'
        elif tag in ('phase63hk','phase64hk','phase65hk'):
            pattern = r'120-r[1-4]'
        else:
            pattern = r'[0-9]+h?(?:-r[12])?'
        if not re.fullmatch(pattern,run):
            raise ValueError('Unrecognized run')
        r['file'] = folder + '_' + run + '.summary.json'
        r['phase_tag'] = tag
        r['run'] = run
        if tag in ('pr2hk','pr2main','pr2diag'):
            if (d['duration_secs']!=int(run.split('-')[0]) or d['scaling_factor']!=10 or d['duplicate_torrents']
                    or any(d.get(k) for k in ('observe_recovery','recovery_trial','family_switchback',
                                              'peer_merge_trial','adaptive_peer_trial'))):
                raise ValueError('Unexpected PR 2 run')
            r['candidate'] = (tag=='pr2main' and run=='1800-r2') or (
                tag=='pr2hk' and run in ('120-r2','120-r3','660-r1','1800'))
        if tag=='phase67':
            r['candidate']=run in ('120-r2','120-r3','660-r1','1800-r2')
            if (d['duration_secs']!=int(run.split('-')[0]) or d['scaling_factor']!=10
                    or not d['allow_ipv6'] or d['get_peers_timeout_ms']!=2000 or d['duplicate_torrents']
                    or any(bool(d.get(k))!=r['candidate'] for k in ('adaptive_yield','observe_recovery','recovery_trial'))):
                raise ValueError('Unexpected Phase 6.7 variant')
        if tag in ('phase68','phase69'):
            blocks=d['novelty_blocks']
            if sum(b['unique_at_delivery'] for b in blocks)!=d['unique_torrents']:
                raise ValueError('Invalid novelty block totals')
            if any(a['candidate']==b['candidate'] for a,b in zip(blocks[::2],blocks[1::2])):
                raise ValueError('Expected paired randomized assignments')
            r['novelty_blocks']=[dict(candidate=b['candidate'],unique_at_delivery=b['unique_at_delivery'],
                fresh=numeric(b['fresh']),revisit=numeric(b['revisit'])) for b in blocks]
        if tag=='phase69':
            if not d.get('revisit_budget_trial') or d['scaling_factor'] != 10 or not d['allow_ipv6']:
                raise ValueError('Unexpected revisit budget configuration')
            fields = ('marginal_dispatched','marginal_new','marginal_rpc_micros','marginal_verified','marginal_tracking_evictions')
            for index,(block,source) in enumerate(zip(r['novelty_blocks'],blocks)):
                for key in fields:
                    value=source[key]
                    if type(value)!=int or value<0 or (index<60 and value):
                        raise ValueError('Invalid marginal-slot observation')
                    block[key]=value
        if tag=='phase66hk':
            if (run not in ('120-r1','120-r2','660','1800') or int(run.split('-')[0])!=d['duration_secs']
                    or d['scaling_factor'] != 10 or d['duplicate_torrents'] or d['recovery_trial']
                    or d['adaptive_peer_trial'] or d['peer_merge_trial']):
                raise ValueError('Invalid switchback run')
            r['family_switchback'] = []
            for b in d['family_switchback']:
                bins = b['bins']
                if (type(b['weighted']) != bool or len(bins)!=6 or
                        any(type(n)!=int or n<0 for n in bins)):
                    raise ValueError('Invalid time bin')
                numeric_fields = numeric({k:b[k] for k in ('weighted','ipv6','samples','changed')})
                if len(numeric_fields)!=4:
                    raise ValueError('Invalid switchback counters')
                r['family_switchback'].append(dict(numeric_fields,bins=bins))
        if tag=='phase65hk':
            if (d.get('adaptive_peer_trial') != (run in ('120-r2','120-r3'))
                    or d['scaling_factor'] != 10 or d['duration_secs'] != 120
                    or d['recovery_trial'] or d['peer_merge_trial'] or d['duplicate_torrents']):
                raise ValueError('Unexpected adaptive trial variant')
        if tag=='phase64hk':
            if (d.get('peer_merge_trial') != (run in ('120-r2','120-r3'))
                    or d['scaling_factor'] != 10 or d['duration_secs'] != 120
                    or d['recovery_trial'] or d['duplicate_torrents']):
                raise ValueError('Unexpected ABBA variant')
        if tag.startswith('phase63'):
            if not d.get('scheduled_recovery_trial') or (tag == 'phase63hk') != ('smoke_timing_secs' in d):
                raise ValueError('Incorrect test profile')
            if tag == 'phase63hk':
                if d['smoke_timing_secs'] != [10,20,40,60]:
                    raise ValueError('Unknown accelerated clock')
                r['smoke_timing_secs'] = d['smoke_timing_secs']
            r['crawl_stats'].update(rounds(d['crawl_stats']))
        strata = d['crawl_stats'].get('recovery_trial_strata')
        if strata is not None:
            r['strata'] = []
            for a in strata:
                if a['source'] not in ('ignored_sample','values','announce','scheduled_failure'):
                    raise ValueError('Unknown source')
                r['strata'].append(dict(source=a['source'],from_hour=int(a['from_hour']),
                    control=numeric(a['control']),treatment=numeric(a['treatment'])))
        r['samples'] = []
        with open(path.removesuffix('.summary.json')+'.jsonl') as f:
            for w in map(json.loads,f):
                if tag in ('phase63hk','phase64hk','phase65hk','phase66hk','phase67','pr2hk','pr2main','pr2diag') and w['record_type']=='header':
                    r['frontier_queue_cap']=w['config']['frontier_queue_cap']
                    if tag in ('pr2hk','pr2main','pr2diag') and not (w['config']['allow_ipv6']
                            and w['config']['get_peers_timeout_ms']==2000 and w['config']['report_interval_secs']==30):
                        raise ValueError('Wrong PR 2 config')
                    if tag=='phase67' and (not w['config']['allow_ipv6'] or w['config']['get_peers_timeout_ms']!=2000
                            or w['config']['report_interval_secs']!=30 or any(bool(w['config'].get(k))!=r['candidate']
                            for k in ('adaptive_yield','observe_recovery','recovery_trial'))):
                        raise ValueError('Unexpected Phase 6.7 header')
                    if tag=='phase66hk' and not (w['config']['family_switchback'] and w['config']['allow_ipv6']
                            and w['config']['get_peers_timeout_ms']==2000 and w['config']['report_interval_secs']==30):
                        raise ValueError('Wrong switchback profile')
                    if tag in ('phase64hk','phase65hk','phase66hk','phase67','pr2hk','pr2main','pr2diag') and r['frontier_queue_cap']!=4096:
                        raise ValueError('Unexpected ABBA queue size')
                    if tag=='phase63hk' and (r['frontier_queue_cap']==2) != (run in ('120-r3','120-r4')):
                        raise ValueError('Unexpected queue profile')
                if w['record_type'] in ('window','final'):
                    r['samples'].append({**sample(w),**numeric(w),**numeric(w['crawl_stats']),**rounds(w['crawl_stats'])})
        if w['record_type']!='final' or w['unique_torrents']!=r['unique_torrents']:
            raise ValueError('Missing or inconsistent final window')
    elif path.endswith('_summary.json'):
        with open(path.replace('_summary.json','.jsonl')) as f:
            r['samples']=[sample(w) for w in map(json.loads,f) if 'interval_torrents_per_sec' in w]
    else:
        r['samples']=list(map(sample,d.get('samples',[])))
    print(json.dumps(r,separators=(',',':'),allow_nan=False),flush=True)

if __name__=='__main__':
    for pat in sys.argv[1:] or ['/var/tmp/phase6*/*.summary.json','/var/tmp/bench_*_summary.json','/tmp/dhtrawl-*.json','/tmp/phase1-*.json','/tmp/phase4-4h-compact.json']:
        for p in sorted(glob.glob(pat)):
            if os.stat(p).st_size:
                export(p)
