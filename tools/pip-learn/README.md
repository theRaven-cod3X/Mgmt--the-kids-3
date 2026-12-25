# Teaching a small model Pip's answers

The learning program of a learning phase. A small model learns which reviewed answer fits a question, in English, Slovak and Czech. It learns to reply with one letter and never writes a word that people read.

| Part | What it is |
| --- | --- |
| `learn.py` | The learning program |
| `../../server/pip-node/lessons/` | The lessons: 26 choices, 20 or 25 ways to ask for each answer and 120 questions that Pip should not answer, in each language |
| `../../server/pip-node/exam.js`, `exam-fresh.js`, `exam-third.js` | Three exams of 81 questions. None of them is a lesson |

The lessons are ours and hold nobody's conversation. The Slovak and Czech ones wait for a native speaker's look.

## Run it

It needs a computer with an AVX2 processor, Python 3.11 or newer with `torch` 2.16.0 (the CPU build is enough), `numpy` and `gguf`, llama.cpp's `llama-server`, and a model of the kind "llama" as a `.gguf` file, such as EuroLLM 1.7B Instruct.

```sh
llama-server --model MODEL.gguf --host /tmp/pip.sock --ctx-size 1024 &     # only cuts the text into tokens
python tools/pip-learn/learn.py MODEL.gguf /tmp/pip.sock server/pip-node/lessons OUT --threads 4
llama-server --model MODEL.gguf --lora OUT/pip-lora.gguf --host /tmp/taught.sock --ctx-size 1024 &
node scripts/pip-node.mjs exam /tmp/taught.sock OUT/taught.json
node scripts/pip-node.mjs fresh-exam /tmp/taught.sock OUT/taught.json
node scripts/pip-node.mjs third-exam /tmp/taught.sock OUT/taught.json
```

The model file stays as it is. What was learned is a separate small file, `pip-lora.gguf`. `taught.json` says which answer each letter stands for and how sure the model must be. `report.json` holds the checksums, the settings and the questions kept back for checking.

## Why it learns this way

- **On the compressed file itself.** The addition fits the very numbers it will work with, and nobody downloads the model twice.
- **Only the upper layers.** Each question passes through the lower layers once. That saves most of the time and memory.
- **One letter.** The shares of all letters add up to one, so they say how sure the model is. Below the limit Pip asks back.
- **Always the same result.** Threads, arithmetic and order are pinned, because the chain pays only for identical results. Two runs on one computer gave the same checksum. An AMD and an Intel computer have not been compared.
- **Saved after each round.** The best round so far is on the disk, so a stop loses nothing of it.

## What was measured

On 25 December 2026, with models of random numbers on four cloud cores: the choices of `learn.py` and of llama.cpp agreed on all 90 checks with an uncompressed model, and on 88 of 90 with a compressed one. A model of EuroLLM 1.7B's shape took 4.4 GB of memory.

EuroLLM 1.7B had its first lesson on the same day, on a laptop with a Ryzen 5 4600H and four threads, with half of today's lessons. It knew 1 of 90 check questions before, 64 after one round and 69 after two, and then did not improve. The lesson took up to 4.7 GB and was stopped in its last round when another program needed the memory. It was not saved, so it sat no exam. That is why there are twice as many lessons now, and why every round is saved.

The second lesson, later that day, was the first whole one: 26 minutes, up to 4.5 GB. It knew 150 of 180 check questions after four rounds, 3 before. In both exams of that time its first choice was right 75 of 81 times. Gemma 4 E2B had 67 and 61. No wrong answer was given, but the model was sure enough to answer only 15 and 22 times. Two things kept it unsure: a twentieth of the certainty was shared among all the other answers while it learned, and the limit counted mistakes that tell nobody anything wrong. Neither is so any more, and the answers it mixed up have more lessons. Whether that is enough shows only the third lesson, with an exam it has never sat.
