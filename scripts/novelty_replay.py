"""Chronological paired-block diagnostic for the Phase 6.8 six-hour run."""
import json
from pathlib import Path
from statistics import mean
from random import Random


def advantage(pair, metric):
    control, candidate = sorted(pair, key=lambda block: block['candidate'])
    assert not control['candidate'] and candidate['candidate']
    def value(block):
        if metric == 'delivery':
            return block['unique_at_delivery'] / 30
        fresh = block['fresh']
        if metric == 'wall':
            return fresh['new_hashes'] / 30
        return fresh['new_hashes'] * 1e6 / fresh['rpc_micros']
    return value(candidate) - value(control)


def replay(pairs, metric, memory, end):
    gains = []
    choices = []
    for index in range(end):
        history = pairs[max(0, index-memory):index]
        use_candidate = len(history) == memory and sum(advantage(p, metric) for p in history) > 0
        choices.append(use_candidate)
        gains.append(advantage(pairs[index], 'delivery') if use_candidate else 0.)
    return gains, choices


def main():
    data = (Path(__file__).resolve().parents[1] / 'public/data/runs.js').read_text()
    runs = json.loads(data.strip().removeprefix('const RUNS=').removesuffix(';'))
    run = next(r for r in runs if r['id'] == 'phase68-21600')
    blocks = run['novelty_blocks'][:720]
    assert len(blocks) == 720
    pairs = list(zip(blocks[::2], blocks[1::2]))
    def rpc_yield(segment, kind):
        hashes = sum(b[kind]['new_hashes'] for b in segment)
        seconds = sum(b[kind]['rpc_micros'] for b in segment) / 1e6
        return hashes / seconds if seconds else 0.

    for hour in range(6):
        segment = blocks[hour*120:(hour+1)*120]
        print('hour, fresh and revisit new/RPC s:', hour+1,
              rpc_yield(segment, 'fresh'), rpc_yield(segment, 'revisit'))

    # Predict which observed class yields more new hashes in the following
    # five minutes. This forecasts rates among requests already admitted.
    hits = revisit_actual = revisit_predicted = 0
    for offset in range(480, 720, 10):
        past, future = blocks[offset-10:offset], blocks[offset:offset+10]
        predict = rpc_yield(past, 'revisit') > rpc_yield(past, 'fresh')
        actual = rpc_yield(future, 'revisit') > rpc_yield(future, 'fresh')
        hits += int(predict == actual)
        revisit_predicted += int(predict)
        revisit_actual += int(actual)
    print('late five-minute windows: correct / 24, predicted revisit, actual revisit:',
          hits, revisit_predicted, revisit_actual)
    # Fit rule and memory on hours 0-4, then freeze both for hours 4-6.
    candidates = [('main', 0, 0.)]
    for metric in ('delivery', 'wall', 'rpc'):
        for memory in (5, 15, 30):
            gains, _ = replay(pairs, metric, memory, 240)
            candidates.append((metric, memory, mean(gains)))
    metric, memory, training = max(candidates, key=lambda row: row[2])
    if metric == 'main':
        gains, choices = [0.] * 360, [False] * 360
    else:
        gains, choices = replay(pairs, metric, memory, 360)
    late = gains[240:]
    baseline = mean(next(b['unique_at_delivery'] for b in p if not b['candidate']) / 30 for p in pairs[240:])
    print('selected, memory in minutes, training gain/s:', metric, memory, training)
    print('late control/s, candidate choices, proxy gain/s, percent:',
          baseline, sum(choices[240:]), mean(late), 100 * mean(late) / baseline)
    print('per-hour proxy gains/s:', mean(late[:60]), mean(late[60:]))
    # Descriptive uncertainty under approximately exchangeable 10-minute chunks.
    chunks = [mean(late[i:i+10]) for i in range(0, 120, 10)]
    rng = Random(68)
    draws = sorted(mean(rng.choices(chunks, k=len(chunks))) for _ in range(10000))
    print('10-minute chunk bootstrap percentiles, gains/s:', draws[249], draws[9749])
    print('late always-candidate minus control/s:', mean(advantage(p, 'delivery') for p in pairs[240:]))


if __name__ == '__main__':
    main()
