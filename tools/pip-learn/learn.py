"""Teach a small Llama-shaped model which reviewed answer fits a question (guide: README.md here).

  python learn.py MODEL.gguf SERVER.sock LESSONS_FOLDER OUT_FOLDER [--layers 8] [--epochs 6] [--threads 4]

The model file is read as it is, compressed, and is never changed. Only a small addition to its upper layers is learned
and saved as OUT/pip-lora.gguf, which llama.cpp loads with --lora. The model learns to reply with one letter, and
OUT/taught.json says which reviewed answer each letter (by its token number) stands for, and how sure the model must be.
It never learns to write anything that people read.

The same file, lessons, settings, thread count and kind of processor give the same result to the last bit. That is what
the chain compares (docs/CHARTER.md, Part X).
"""
import argparse, hashlib, http.client, json, math, os, random, socket, string, sys, time, unicodedata
from pathlib import Path

args = argparse.ArgumentParser()
for name in ('model', 'server', 'lessons', 'out'): args.add_argument(name)
args.add_argument('--layers', type=int, default=8); args.add_argument('--epochs', type=int, default=4)
args.add_argument('--threads', type=int, default=4); args.add_argument('--rank', type=int, default=8)
args.add_argument('--rate', type=float, default=3e-4); args.add_argument('--batch', type=int, default=8)
args.add_argument('--soft', type=float, default=0.0)  # a share of the certainty given to all other answers
args = args.parse_args()
# One pinned kind of arithmetic. It must be set before PyTorch is loaded.
os.environ.update(ATEN_CPU_CAPABILITY='avx2', MKL_CBWR='AVX2,STRICT', ONEDNN_MAX_CPU_ISA='AVX2',
                  OMP_NUM_THREADS=str(args.threads), MKL_NUM_THREADS=str(args.threads), MKL_DYNAMIC='FALSE', OMP_DYNAMIC='FALSE')
import numpy as np
import torch
import torch.nn.functional as F
from gguf import GGUFReader, GGUFWriter
from gguf.quants import dequantize

torch.set_num_threads(args.threads); torch.manual_seed(7); torch.use_deterministic_algorithms(True)
NONE = 'none'
LETTERS = string.ascii_uppercase + string.ascii_lowercase
ALPHA = 2 * args.rank
say = lambda text: print(text, flush=True)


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
    door = Door('localhost')
    door.request('POST', '/tokenize', json.dumps({'content': text, 'add_special': True, 'parse_special': True}), {'content-type': 'application/json'})
    return json.loads(door.getresponse().read())['tokens']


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


def weight(name):
    t = stored[name]
    return torch.from_numpy(np.array(dequantize(t.data, t.tensor_type), dtype=np.float32))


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
learn, check = read_lessons(args.lessons)
topics = sorted({topic for _, topic in learn} - {NONE}) + [NONE]
if len(topics) > len(LETTERS): sys.exit('There are more reviewed answers than letters.')
number = {topic: n for n, topic in enumerate(topics)}
lessons = learn + [(hasty(q), topic) for q, topic in learn]
every = lessons + check
ids = [tokens(prompt(question)) for question, _ in every]
plain = tokens(prompt('?'))
letters = []
for letter in LETTERS[:len(topics)]:
    whole = tokens(prompt('?') + letter)
    if whole[:-1] != plain: sys.exit(f'The letter {letter} is not one token of this model.')
    letters.append(whole[-1])
say(f'{len(learn)} questions to learn, each also as typed in haste, {len(check)} to check, {len(topics)} answers')

first = max(0, DEEP - args.layers)
with torch.no_grad():
    table = weight('token_embd.weight')
    out = weight('output.weight')[letters] if 'output.weight' in stored else table[letters].clone()
    state = [table[row] for row in ids]
    del table
    for n in range(first):  # the lower layers stay as they are, so each question passes through them only once
        w = block(n)
        for group in batches(range(len(every)), 32):
            for i, row in zip(group, run(torch.stack([state[i] for i in group]), w)): state[i] = row.clone()
    upper, last = [block(n) for n in range(first, DEEP)], weight('output_norm.weight')
say(f'{first} of {DEEP} layers done once in {time.time() - began:.0f} s, the upper {DEEP - first} learn')

extra = [{part: (torch.nn.Parameter(torch.randn(args.rank, w[part].shape[1]) / math.sqrt(w[part].shape[1])),
                 torch.nn.Parameter(torch.zeros(w[part].shape[0], args.rank))) for part in PARTS} for w in upper]
learned = [p for layer in extra for pair in layer.values() for p in pair]


def answer(group, with_extra=True, forget=0.0):
    x = torch.stack([state[i] for i in group])
    for w, e in zip(upper, extra): x = run(x, w, e if with_extra else None, forget)
    return F.linear(norm(x[:, -1], last), out)


def exam(with_extra=True):
    rows = []
    with torch.no_grad():
        for group in batches(range(len(lessons), len(every)), 32):
            for i, p in zip(group, answer(group, with_extra).softmax(-1)): rows.append((i, int(p.argmax()), float(p.max())))
    return sorted(rows)


right = lambda rows: sum(topics[got] == every[i][1] for i, got, _ in rows)
say(f'before learning: {right(exam(False))} of {len(check)} right')

# ---- learning ----
folder = Path(args.out); folder.mkdir(parents=True, exist_ok=True)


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
    sums = {'model': hashlib.file_digest(open(args.model, 'rb'), 'sha256').hexdigest(),
            'lessons': hashlib.sha256(b''.join(f.read_bytes() for f in sorted(Path(args.lessons).glob('*.txt')))).hexdigest(),
            'result': hashlib.sha256((folder / 'pip-lora.gguf').read_bytes() + (folder / 'taught.json').read_bytes()).hexdigest()}
    (folder / 'report.json').write_text(json.dumps({**sums, 'round': epoch, 'settings': {k: getattr(args, k) for k in ('layers', 'epochs', 'threads', 'rank', 'rate', 'batch', 'soft')},
        'torch': torch.__version__, 'check': [{'question': every[i][0], 'want': every[i][1], 'got': topics[got], 'sure': round(sure, 4)} for i, got, sure in rows]}, ensure_ascii=False, indent=1) + '\n')
    return sums['result']


# One round learns the questions as they are written, the next one as they are typed in haste.
rounds = [batches(range(half * len(learn), (half + 1) * len(learn)), args.batch) for half in (0, 1)]
steps = sum(len(rounds[epoch % 2]) for epoch in range(args.epochs))
rule = torch.optim.AdamW(learned, lr=args.rate, weight_decay=0.01, foreach=False)
pace = torch.optim.lr_scheduler.LambdaLR(rule, lambda s: min(1, (s + 1) / 30) * (1 - 0.95 * s / steps))
order, best, result = random.Random(7), -1, ''
for epoch in range(args.epochs):
    mixed = [i + (epoch % 2) * len(learn) for i in range(len(learn))]; order.shuffle(mixed)
    todo = batches(mixed, args.batch); order.shuffle(todo)
    total, since = 0.0, time.time()
    for group in todo:
        loss = F.cross_entropy(answer(group, forget=0.1), torch.tensor([number[every[i][1]] for i in group]), label_smoothing=args.soft)
        rule.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(learned, 1.0, foreach=False); rule.step(); pace.step()
        total += loss.item() * len(group)
    rows = exam()
    # The best round so far is saved at once, so a stop loses nothing of it.
    if right(rows) >= best: best, result, kept, best_rows = right(rows), save(rows, epoch + 1), epoch + 1, rows
    say(f'round {epoch + 1}: loss {total / len(learn):.3f}, {right(rows)} of {len(check)} right, {time.time() - since:.0f} s, saved is round {kept}')

for i, got, sure in best_rows:
    if topics[got] != every[i][1]: say(f'  wrong: {every[i][0]} -> {topics[got]} ({sure:.2f}), not {every[i][1]}')
limit = json.loads((folder / 'taught.json').read_text())['sure']
firm = [(got, i) for i, got, sure in best_rows if sure >= limit and topics[got] != NONE]
say(f'sure from {limit}: {sum(topics[got] == every[i][1] for got, i in firm)} right answers given, {sum(topics[got] != every[i][1] for got, i in firm)} wrong ones')
say(f'result {result} of round {kept}, {time.time() - began:.0f} s in all')
