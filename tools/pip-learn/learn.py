"""Teach a small Llama-shaped model which reviewed answer fits a question (guide: README.md here).

  python learn.py MODEL.gguf SERVER.sock LESSONS_FOLDER OUT_FOLDER [--layers 8] [--epochs 4] [--threads 4]

It learns in pieces of 32 steps and saves after each one, so it can stop at any moment and go on later from the last whole
piece. In the background (--pieces, --room, --node) it does a few pieces and leaves by itself when the computer is needed.

With --lesson NUMBER it learns only the small lesson that the chain drew for a day, prints the diary of it, and keeps
nothing. That is how the chain sees that this computer can teach (../dukat-chain/dukat/proof.go).

The model file is read as it is, compressed, and is never changed. Only a small addition to its upper layers is learned
and saved as OUT/pip-lora.gguf, which llama.cpp loads with --lora. The model learns to reply with one letter, and
OUT/taught.json says which reviewed answer each letter (by its token number) stands for, and how sure the model must be.
It never learns to write anything that people read.

The same file, lessons, settings, thread count and kind of processor give the same result to the last bit, in one go or in
many pieces. That is what the chain compares (docs/CHARTER.md, Part X). Another kind of processor comes out a little
different, so each piece also has a diary: one sign for how wrong the model still was at each step, in coarse levels.
"""
import argparse, ctypes, hashlib, http.client, json, math, os, random, socket, string, sys, time, unicodedata, urllib.request
from datetime import datetime
from pathlib import Path

NOT_NOW = 75  # the exit code for "the computer is needed, try later"
PIECE = 32
NEEDS = 1200  # MB that learning itself takes with a model of 1.7 billion numbers and eight layers

args = argparse.ArgumentParser()
for name in ('model', 'server', 'lessons', 'out'): args.add_argument(name)
args.add_argument('--layers', type=int, default=8); args.add_argument('--epochs', type=int, default=4)
args.add_argument('--threads', type=int, default=4); args.add_argument('--rank', type=int, default=8)
args.add_argument('--rate', type=float, default=3e-4); args.add_argument('--batch', type=int, default=8)
args.add_argument('--soft', type=float, default=0.0)  # a share of the certainty given to all other answers
args.add_argument('--seed', type=int, default=7)
args.add_argument('--pieces', type=int, default=0)  # leave after so many, 0 for the whole course
args.add_argument('--room', type=int, default=0)  # MB of memory that must stay free for everything else
args.add_argument('--node', default='')  # the validator's own node, such as http://127.0.0.1:26657. Late blocks stop the learning
args.add_argument('--lesson', default='')  # the chain's number of the day
args = args.parse_args()
# Memory that is no longer used goes back at once. Otherwise the C library keeps a gigabyte of it.
try: ctypes.CDLL('libc.so.6').mallopt(-3, 1 << 20)  # M_MMAP_THRESHOLD
except (OSError, AttributeError): pass
# One pinned kind of arithmetic. It must be set before PyTorch is loaded.
os.environ.update(ATEN_CPU_CAPABILITY='avx2', MKL_CBWR='AVX2,STRICT', ONEDNN_MAX_CPU_ISA='AVX2',
                  OMP_NUM_THREADS=str(args.threads), MKL_NUM_THREADS=str(args.threads), MKL_DYNAMIC='FALSE', OMP_DYNAMIC='FALSE')
import numpy as np
import torch
import torch.nn.functional as F
from torch.utils.checkpoint import checkpoint
from gguf import GGUFReader, GGUFWriter
from gguf.quants import dequantize

torch.set_num_threads(args.threads); torch.use_deterministic_algorithms(True)
NONE = 'none'
LETTERS = string.ascii_uppercase + string.ascii_lowercase
ALPHA = 2 * args.rank
say = lambda text: print(text, flush=True, file=sys.stderr if args.lesson else sys.stdout)


# ---- the computer comes first ----
def needed(more=0):
    """Why this is no moment to learn, or nothing. What cannot be read never stops anything but late blocks."""
    if args.room:
        free = next(int(line.split()[1]) // 1024 for line in open('/proc/meminfo') if line.startswith('MemAvailable'))
        if free < args.room + more: return f'only {free} MB of memory are left'
    if args.pieces:
        try: plugs = [p for p in Path('/sys/class/power_supply').iterdir() if (p / 'type').read_text().strip() == 'Mains']
        except OSError: plugs = []
        try:
            if plugs and all((p / 'online').read_text().strip() == '0' for p in plugs): return 'it runs on battery'
        except OSError: pass
    if args.node:
        try:
            with urllib.request.urlopen(args.node + '/status', timeout=5) as reply: sync = json.load(reply)['result']['sync_info']
            late = time.time() - datetime.fromisoformat(sync['latest_block_time'][:19] + '+00:00').timestamp()
        except Exception: return 'its node does not answer'
        if sync['catching_up'] or late > 20: return 'its chain is behind'


def leave_if_needed(more=0):
    why = needed(more)
    if why: say(f'Not now: {why}. Everything up to the last whole piece is saved.'); sys.exit(NOT_NOW)


# ---- the lessons ----
def read_lessons(folder):
    """Every tenth way to ask is kept for checking, in all languages at once, so that no translation gives it away."""
    learn, check = [], []
    for file in sorted(Path(folder).glob('*.txt')):
        for line in file.read_text('utf8').splitlines():
            topic, _, questions = line.partition(': ')
            for n, question in enumerate(questions.split('; ')):
                (check if n % 10 == 7 else learn).append((question, topic))
    return learn, check


def hasty(question):
    """As people type on a phone: small letters, no accents, no question mark."""
    plain = ''.join(c for c in unicodedata.normalize('NFD', question) if not unicodedata.combining(c))
    return plain.lower().rstrip('?.!')


def prompt(question):
    return f'<|im_start|>user\n{question.replace("<|", "< |")}<|im_end|>\n<|im_start|>assistant\n'


class Door(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX); self.sock.connect(args.server)


def tokens(text):
    """llama.cpp cuts the text into tokens itself, so learning and answering see the same ones."""
    try:
        door = Door('localhost')
        door.request('POST', '/tokenize', json.dumps({'content': text, 'add_special': True, 'parse_special': True}), {'content-type': 'application/json'})
        return json.loads(door.getresponse().read())['tokens']
    except (OSError, KeyError): say('Not now: the model does not answer.'); sys.exit(NOT_NOW)


# ---- the model ----
reader = GGUFReader(args.model)
field = lambda name, other=None: reader.fields[name].contents() if name in reader.fields else other
arch = field('general.architecture')
if arch != 'llama': sys.exit(f'This program knows models of the kind "llama", not "{arch}".')
DEEP, HEADS = field('llama.block_count'), field('llama.attention.head_count')
KV, EPS = field('llama.attention.head_count_kv', HEADS), field('llama.attention.layer_norm_rms_epsilon')
WIDTH, BASE = field('llama.embedding_length'), field('llama.rope.freq_base', 10000.0)
HEAD = field('llama.attention.key_length', WIDTH // HEADS)
stored = {t.name: t for t in reader.tensors}
PARTS = ('attn_q', 'attn_k', 'attn_v', 'attn_output', 'ffn_gate', 'ffn_up', 'ffn_down')


def numbers(t, data):
    n = dequantize(data, t.tensor_type).astype(np.float32, copy=False)
    return torch.from_numpy(n if n.flags.writeable else n.copy())


def weight(name): return numbers(stored[name], stored[name].data)


def block(n):
    return {part: weight(f'blk.{n}.{part}.weight') for part in (*PARTS, 'attn_norm', 'ffn_norm')}


norm = lambda x, w: x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + EPS) * w


def turn(x):
    """Rotary positions the way llama.cpp stores them: neighbouring numbers form a pair."""
    length = x.shape[2]
    angle = torch.arange(length, dtype=torch.float32)[:, None] * BASE ** (-torch.arange(0, HEAD, 2, dtype=torch.float32) / HEAD)
    cos, sin, a, b = angle.cos(), angle.sin(), x[..., 0::2], x[..., 1::2]
    return torch.stack((a * cos - b * sin, a * sin + b * cos), -1).flatten(-2)


def run(x, w, extra=None, forget=0.0):
    def line(part, v):
        out = F.linear(v, w[part])
        if extra: out = out + F.linear(F.linear(F.dropout(v, forget) if forget else v, extra[part][0]), extra[part][1]) * (ALPHA / args.rank)
        return out
    size, length, _ = x.shape
    cut = lambda v, heads: v.view(size, length, heads, HEAD).transpose(1, 2)
    v = norm(x, w['attn_norm'])
    q, k, u = turn(cut(line('attn_q', v), HEADS)), turn(cut(line('attn_k', v), KV)), cut(line('attn_v', v), KV)
    k, u = (t.repeat_interleave(HEADS // KV, 1) for t in (k, u))
    score = q @ k.transpose(-1, -2) / math.sqrt(HEAD)
    score = score.masked_fill(torch.ones(length, length, dtype=torch.bool).triu(1), -math.inf)
    x = x + line('attn_output', (score.softmax(-1) @ u).transpose(1, 2).reshape(size, length, HEADS * HEAD))
    v = norm(x, w['ffn_norm'])
    return x + line('ffn_down', F.silu(line('ffn_gate', v)) * line('ffn_up', v))


def batches(items, size):
    """Questions of one length go together, so nothing has to be filled up."""
    groups = {}
    for i in items: groups.setdefault(len(ids[i]), []).append(i)
    return [group[at:at + size] for _, group in sorted(groups.items()) for at in range(0, len(group), size)]


# ---- before learning ----
began = time.time()
leave_if_needed(NEEDS)  # before the model file is read, which takes a while on battery too
folder = Path(args.out)
file_sum = lambda path: hashlib.file_digest(open(path, 'rb'), 'sha256').hexdigest()
settings = {k: getattr(args, k) for k in ('layers', 'epochs', 'threads', 'rank', 'rate', 'batch', 'soft', 'seed')}
sums = {'model': file_sum(args.model), 'lessons': hashlib.sha256(b''.join(f.read_bytes() for f in sorted(Path(args.lessons).glob('*.txt')))).hexdigest()}
course = hashlib.sha256(json.dumps([sums, settings, torch.__version__], sort_keys=True).encode()).hexdigest()

# "best" is the best round so far: how many it got right, its number and its checksum.
now = {'course': course, 'piece': 0, 'pieces': 0, 'best': [-1, 0, ''], 'diaries': []}
kept = folder / 'course.npz'
old = np.load(kept, allow_pickle=False) if kept.exists() and not args.lesson else None
if old:
    now = json.loads(str(old['now']))
    if now['course'] != course: sys.exit(f'{folder} holds another course, with another model, other lessons or settings. Choose a new folder.')
    if now['piece'] == now['pieces']: (folder / 'finished').touch(); say(f'This course is finished. Result {now["best"][2]} of round {now["best"][1]}, {now["best"][0]} check questions right.'); sys.exit(0)
learn, check = read_lessons(args.lessons)
topics = sorted({topic for _, topic in learn} - {NONE}) + [NONE]
if len(topics) > len(LETTERS): sys.exit('There are more reviewed answers than letters.')
number = {topic: n for n, topic in enumerate(topics)}
every = learn + [(hasty(q), topic) for q, topic in learn] + check
CHECKS = range(2 * len(learn), len(every))
plain = tokens(prompt('?'))
letters = []
for letter in LETTERS[:len(topics)]:
    whole = tokens(prompt('?') + letter)
    if whole[:-1] != plain: sys.exit(f'The letter {letter} is not one token of this model.')
    letters.append(whole[-1])
ids = [tokens(prompt(question)) for question, _ in every]
say(f'{len(learn)} questions to learn, each also as typed in haste, {len(check)} to check, {len(topics)} answers')

first = max(0, DEEP - args.layers)


def rows_of(name, rows):
    """Only the rows that are needed, because the whole table takes a gigabyte."""
    return numbers(stored[name], stored[name].data[rows])


def lower(some):
    """The lower layers stay as they are, so each question of a piece passes through them only once."""
    with torch.no_grad():
        for i in some: state[i] = rows_of('token_embd.weight', ids[i])
        for n in range(first):
            w = block(n)
            for group in batches(some, 32):
                for i, row in zip(group, run(torch.stack([state[i] for i in group]), w)): state[i] = row.clone()
            leave_if_needed()


state = {}
out = rows_of('output.weight' if 'output.weight' in stored else 'token_embd.weight', letters)
last = weight('output_norm.weight')
say(f'{first} of {DEEP} layers stay, the upper {DEEP - first} learn')

drawn = f'dukat-lesson/1\n{args.lesson}'
torch.manual_seed(int(hashlib.sha256(drawn.encode()).hexdigest()[:15], 16) if args.lesson else args.seed)
extra = [{part: (torch.nn.Parameter(torch.randn(args.rank, w[part].shape[1]) / math.sqrt(w[part].shape[1])),
                 torch.nn.Parameter(torch.zeros(w[part].shape[0], args.rank))) for part in PARTS} for w in map(block, range(first, DEEP))]
learned = [p for layer in extra for pair in layer.values() for p in pair]


def answer(group, with_extra=True, forget=0.0):
    """A layer is read from the model file when its turn comes, and once more on the way back. That takes a little longer,
    but only one layer at a time is in memory instead of all that learn."""
    x = torch.stack([state[i] for i in group])
    for n, e in enumerate(extra, first):
        layer = lambda x, n=n, e=e: run(x, block(n), e if with_extra else None, forget)
        x = checkpoint(layer, x, use_reentrant=False) if torch.is_grad_enabled() else layer(x)
    return F.linear(norm(x[:, -1], last), out)


def exam(with_extra=True):
    rows = []
    if CHECKS[0] not in state: lower(CHECKS)
    with torch.no_grad():
        for group in batches(CHECKS, 32):
            for i, p in zip(group, answer(group, with_extra).softmax(-1)): rows.append((i, int(p.argmax()), float(p.max())))
    return sorted(rows)


right = lambda rows: sum(topics[got] == every[i][1] for i, got, _ in rows)

def level(loss):
    """How wrong the model was, in steps of a fifth, as one sign from 0 to z."""
    return (string.digits + string.ascii_lowercase)[min(35, max(0, round(4 * math.log2(max(loss, 1e-9))) + 24))]


def learn_step(group, forget=0.0, soft=0.0):
    loss = F.cross_entropy(answer(group, forget=forget), torch.tensor([number[every[i][1]] for i in group]), label_smoothing=soft)
    rule.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(learned, 1.0, foreach=False); rule.step()
    return loss.item()


rule = torch.optim.AdamW(learned, lr=args.rate, weight_decay=0.01, foreach=False)

# ---- the lesson of the day ----
if args.lesson:
    todo = [group for group in batches(range(len(learn)), 8) if len(group) == 8]
    random.Random(drawn).shuffle(todo)
    lower([i for group in todo[:PIECE] for i in group])
    diary = ''
    for step, group in enumerate(todo[:PIECE]):
        diary += level(learn_step(group))
        if step % 4 == 3: leave_if_needed()
    print(diary)
    sys.exit(0)

# ---- the plan of the course ----
# One round learns the questions as they are written, the next one as they are typed in haste.
order, steps, ends = random.Random(args.seed), [], []
for epoch in range(args.epochs):
    mixed = [i + (epoch % 2) * len(learn) for i in range(len(learn))]; order.shuffle(mixed)
    todo = batches(mixed, args.batch); order.shuffle(todo)
    steps += todo; ends.append(len(steps))
pieces = [range(at, min(at + PIECE, len(steps))) for at in range(0, len(steps), PIECE)]


def replace(name, write):
    """A stop in the middle of writing leaves the older file as it was."""
    new = folder / (name + '.new')
    with open(new, 'wb') as file: write(file); file.flush(); os.fsync(file.fileno())
    os.replace(new, folder / name)


def save(rows, epoch):
    file = GGUFWriter(folder / 'pip-lora.gguf', arch)
    file.add_string('general.type', 'adapter'); file.add_string('adapter.type', 'lora'); file.add_float32('adapter.lora.alpha', ALPHA)
    for n, layer in enumerate(extra, first):
        for part, (a, b) in layer.items():
            file.add_tensor(f'blk.{n}.{part}.weight.lora_a', a.detach().numpy()); file.add_tensor(f'blk.{n}.{part}.weight.lora_b', b.detach().numpy())
    file.write_header_to_file(); file.write_kv_data_to_file(); file.write_tensors_to_file(); file.close()
    # Sure enough is halfway between its surest wrong answer and full certainty, and never less than 0.8. To say that no
    # answer fits, when one does, tells nobody anything wrong, so it does not count here.
    wrong = [sure for i, got, sure in rows if topics[got] not in (every[i][1], NONE)]
    taught = {'tokens': {str(token): topic for token, topic in zip(letters, topics)}, 'sure': round(max(0.8, (1 + max(wrong, default=0)) / 2), 3)}
    (folder / 'taught.json').write_text(json.dumps(taught, indent=1) + '\n')
    result = hashlib.sha256((folder / 'pip-lora.gguf').read_bytes() + (folder / 'taught.json').read_bytes()).hexdigest()
    (folder / 'report.json').write_text(json.dumps({**sums, 'result': result, 'round': epoch, 'settings': settings,
        'torch': torch.__version__, 'check': [{'question': every[i][0], 'want': every[i][1], 'got': topics[got], 'sure': round(sure, 4)} for i, got, sure in rows]}, ensure_ascii=False, indent=1) + '\n')
    return result


# ---- learning ----
folder.mkdir(parents=True, exist_ok=True)
pace = lambda step: args.rate * min(1, (step + 1) / 30) * (1 - 0.95 * step / len(steps))
now['pieces'] = len(pieces)
if old:
    with torch.no_grad():
        for n, p in enumerate(learned):
            p.copy_(torch.from_numpy(old[f'p{n}']))
            rule.state[p] = {'step': torch.tensor(float(pieces[now['piece'] - 1].stop)), 'exp_avg': torch.from_numpy(old[f'm{n}']), 'exp_avg_sq': torch.from_numpy(old[f'v{n}'])}
    say(f'goes on after piece {now["piece"]} of {len(pieces)}')
else:
    say(f'before learning: {right(exam(False))} of {len(check)} right')


done = 0
while now['piece'] < len(pieces) and not (args.pieces and done == args.pieces):
    piece, since, diary, total = pieces[now['piece']], time.time(), '', 0.0
    lower([i for step in piece for i in steps[step]])
    torch.manual_seed(args.seed * 100_003 + now['piece'] + 1)
    for step in piece:
        group = steps[step]
        for one in rule.param_groups: one['lr'] = pace(step)
        loss = learn_step(group, 0.1, args.soft)
        diary += level(loss); total += loss
        if step % 4 == 3: leave_if_needed()
        if step + 1 in ends:  # The best round so far is kept, so more learning never makes it worse.
            rows, epoch = exam(), ends.index(step + 1) + 1
            if right(rows) >= now['best'][0]: now['best'] = [right(rows), epoch, save(rows, epoch)]
            say(f'round {epoch}: {right(rows)} of {len(check)} right, kept is round {now["best"][1]}')
    for i in [i for step in piece for i in steps[step]]: state.pop(i, None)
    done += 1; now['piece'] += 1; now['diaries'].append(diary)
    data = {'now': np.array(json.dumps(now))}
    for n, p in enumerate(learned):
        data[f'p{n}'], data[f'm{n}'], data[f'v{n}'] = p.detach().numpy(), rule.state[p]['exp_avg'].numpy(), rule.state[p]['exp_avg_sq'].numpy()
    replace('course.npz', lambda file: np.savez(file, **data))
    say(f'piece {now["piece"]} of {len(pieces)}: loss {total / len(piece):.3f}, diary {diary}, {time.time() - since:.0f} s')

if now['piece'] < len(pieces): sys.exit(0)
report = json.loads((folder / 'report.json').read_text())
rows = report['check']
for row in rows:
    if row['got'] != row['want']: say(f'  wrong: {row["question"]} -> {row["got"]} ({row["sure"]:.2f}), not {row["want"]}')
limit = json.loads((folder / 'taught.json').read_text())['sure']
firm = [row['got'] == row['want'] for row in rows if row['sure'] >= limit and row['got'] != NONE]
say(f'sure from {limit}: {sum(firm)} right answers given, {len(firm) - sum(firm)} wrong ones')
(folder / 'finished').touch()  # the background teacher rests until there is another course
say(f'result {now["best"][2]} of round {now["best"][1]}, {time.time() - began:.0f} s in all')
