"""Read-only export of numerical crawl diagnostics. Run on archive host with Python 3."""
import glob, json, os, datetime, sys

def numeric(data):
    return {k:v for k,v in data.items() if type(v) in (float,int,bool)}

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
    if path.endswith('_summary.json'):
        with open(path.replace('_summary.json','.jsonl')) as f:
            r['samples']=[sample(w) for w in map(json.loads,f) if 'interval_torrents_per_sec' in w]
    else:
        r['samples']=list(map(sample,d.get('samples',[])))
    print(json.dumps(r,separators=(',',':'),allow_nan=False),flush=True)

if __name__=='__main__':
    for pat in sys.argv[1:] or ['/var/tmp/bench_*_summary.json','/tmp/dhtrawl-*.json','/tmp/phase1-*.json','/tmp/phase4-4h-compact.json']:
        for p in sorted(glob.glob(pat)):
            if os.stat(p).st_size:
                export(p)
