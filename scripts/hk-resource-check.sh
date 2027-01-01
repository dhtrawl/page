#!/bin/bash
# Run as a transient service only on the designated test host. The directory
# must contain the previously verified main binary as binary.sha256 describes.
set -euo pipefail
umask 077
export TZ=Asia/Shanghai TOKIO_WORKER_THREADS=1
cd "$(dirname "$0")"
set -C
exec 9>>/var/tmp/dhtrawl-bench.lock
flock -n 9 || exit 2
if ps -eo comm= | grep -E '^(bitmagnet|dhtrawl)(-bench.*)?$' || ss -lun | grep -E ':3334[[:space:]]'; then exit 2; fi
test "$(df -Pm . | awk 'NR==2{print $4}')" -gt 1500
test ! -e 1800.jsonl
test ! -e 1800.summary.json
sha256sum -c binary.sha256
self=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)
root=/sys/fs/cgroup
test -r "$self/memory.events"
# Refuse to run unless the requested per-service ceiling is active.
read -r quota period <"$self/cpu.max"
[[ "$quota" =~ ^[0-9]+$ && "$period" =~ ^[0-9]+$ ]]
(( quota > 0 && period > 0 && quota * 100 == period * ${1:?expected percent} ))
echo "quota=$quota period=$period" >quota.log
exec 8>resources.csv
echo 'epoch,rss_kib,hwm_kib,fds,available_kib,swap_free_kib,cgroup_bytes,cgroup_swap_bytes,anon_bytes,file_bytes,sock_bytes,slab_bytes,psi_full_us,oom,oom_kill,service_bytes,service_oom,service_kill,cpu_usec,periods,throttled,throttled_usec,cpu_full_us,service_cpu_usec,service_periods,service_throttled,service_throttled_usec,service_cpu_full_us' >&8
sample() {
  local k v more rss=0 hwm=0 avail=0 swap=0 anon=0 file=0 sock=0 slab=0 full=0
  local oom=0 killed=0 soom=0 skilled=0
  local -a fds
  local path use periods limited delay stall cpu=""
  for path in "$root" "$self"; do
    use=0 periods=0 limited=0 delay=0 stall=0
    while read -r k v; do
      case "$k" in
        usage_usec) use=$v ;;
        nr_periods) periods=$v ;;
        nr_throttled) limited=$v ;;
        throttled_usec) delay=$v ;;
      esac
    done < "$path/cpu.stat"
    while read -r k v; do
      if [[ $k == full ]]; then stall=${v##*total=}; fi
    done < "$path/cpu.pressure"
    cpu+=",$use,$periods,$limited,$delay,$stall"
  done
  if [[ -r /proc/$pid/status ]]; then
    while read -r k v more; do
      case "$k" in VmRSS:) rss=$v ;; VmHWM:) hwm=$v ;; esac
    done < "/proc/$pid/status" || true
  fi
  shopt -s nullglob
  fds=(/proc/"$pid"/fd/*)
  while read -r k v more; do
    case "$k" in MemAvailable:) avail=$v ;; SwapFree:) swap=$v ;; esac
  done </proc/meminfo
  while read -r k v more; do
    case "$k" in anon) anon=$v ;; file) file=$v ;; sock) sock=$v ;; slab) slab=$v ;; esac
  done < "$root/memory.stat"
  while read -r k v; do
    if [[ $k == full ]]; then full=${v##*total=}; fi
  done < "$root/memory.pressure"
  while read -r k v; do
    case "$k" in oom) oom=$v ;; oom_kill) killed=$v ;; esac
  done < "$root/memory.events"
  while read -r k v; do
    case "$k" in oom) soom=$v ;; oom_kill) skilled=$v ;; esac
  done < "$self/memory.events"
  printf '%s\n' "$EPOCHSECONDS,$rss,$hwm,${#fds[@]},$avail,$swap,$(<"$root/memory.current"),$(<"$root/memory.swap.current"),$anon,$file,$sock,$slab,$full,$oom,$killed,$(<"$self/memory.current"),$soom,$skilled$cpu" >&8
}
pid=0
sample
echo "$EPOCHSECONDS start" >lifecycle.log
/tmp/bitmagnet-bench15 crawl --duration-secs 1800 --scaling-factor 10 --allow-ipv6 \
  --get-peers-timeout-ms 2000 --report-interval-secs 30 --windows-jsonl 1800.jsonl --json \
  >1800.summary.json 2>1800.err 8>&- &
pid=$!
echo "$pid" >1800.pid
while kill -0 "$pid" 2>/dev/null; do
  sample || echo "$EPOCHSECONDS telemetry error" >>lifecycle.log
  sleep 5
done
rc=0
wait "$pid" || rc=$?
echo "$EPOCHSECONDS exit=$rc" >>lifecycle.log
sample
exit "$rc"
