# Teaching a small model Pip's answers

The learning program of a learning phase. A small model learns which reviewed answer fits a question, in English, Slovak and Czech. It learns to reply with one letter and never writes a word that people read.

| Part | What it is |
| --- | --- |
| `learn.py` | The learning program |
| `../../server/pip-node/lessons/` | The lessons: 26 choices, 20 to 35 ways to ask for each answer and 170 questions that Pip should not answer, in each language |
| `../../server/pip-node/exam.js`, `exam-fresh.js`, `exam-third.js`, `exam-fourth.js` | Four exams of 81 questions. None of them is a lesson. Only the fourth is still new to the lessons of 26 December |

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
- **Only the upper layers.** The lower ones stay as they are, so nothing is learned back through them. That saves most of the time and memory. Of the upper ones only one at a time is in memory, read from the model file when its turn comes.
- **One letter.** The shares of all letters add up to one, so they say how sure the model is. Below the limit Pip asks back.
- **Always the same result.** Threads, arithmetic and order are pinned, because the chain pays only for identical results. Two runs on one computer gave the same checksum. Another kind of arithmetic gives another file, see "Several teachers" below.
- **In pieces of 32 steps.** Everything is saved after each one. A stop at any moment loses a few minutes, and the result is the same to the last bit however often it was stopped.

## In the background

A validator who takes the job of a teacher lets the computer learn whenever nobody needs it:

```sh
dukat-pip teach on ~/pip-python/bin/python     # a Python with torch, numpy and gguf
dukat-pip teach status
dukat-pip teach off
```

Every few minutes the teacher does up to five pieces and leaves. It has the lowest priority, two threads and at most 2 GB of memory. It begins only with 2.7 GB of free memory and stops at once when less than 1.5 GB is left, when the computer runs on battery, or when the validator's newest block is more than 20 seconds old. It learns only the reviewed lessons and sees nobody's question. When the course is done, it rests until there are new lessons and uses no processor time.

What it has learned changes nothing by itself. The members decide in a second vote whether a newly taught Pip takes over.

## Several teachers

Two kinds of processors never give the same file, so other teachers cannot compare checksums. Each piece therefore has a diary: 32 signs, one for how wrong the model was at each step, in levels of about a fifth. Whoever has not done the steps does not know them.

On 25 December 2026 the same course ran with the arithmetic of three kinds of processors (AVX2, AVX-512 and neither), with a model of random numbers on one computer. All three files were different. At the usual pace of learning the 16 diaries were the same in every place. At a pace thirty times as high, 44 and 43 of 47 diaries differed in at most 4 of 32 places, and the worst in 7. Real teachers on an AMD and an Intel computer, with the real model, have not been compared.

Once teaching is a daily job on the chain, `dukat-wallet work` asks the teacher for one diary a day with `dukat-pip lesson NUMBER`. From the chain's number of the day follow 32 times 8 questions and the beginning, so every teacher with the same model does the same small lesson from its start, wherever the own course stands. What the model learns there is thrown away. On a tiny model the three kinds of arithmetic gave the same diary of a day. The chain lets 4 of 32 signs differ. The diary shows that a computer can teach, not how much it taught that day.

## What was measured

On 25 December 2026, with models of random numbers on four cloud cores: the choices of `learn.py` and of llama.cpp agreed on all 90 checks with an uncompressed model, and on 88 of 90 with a compressed one. A model of EuroLLM 1.7B's shape took 4.4 GB of memory.

EuroLLM 1.7B had its first lesson on the same day, on a laptop with a Ryzen 5 4600H and four threads, with half of today's lessons. It knew 1 of 90 check questions before, 64 after one round and 69 after two, and then did not improve. The lesson took up to 4.7 GB and was stopped in its last round when another program needed the memory. It was not saved, so it sat no exam. That is why there are twice as many lessons now, and why every round is saved.

The second lesson, later that day, was the first whole one: 26 minutes, up to 4.5 GB. It knew 150 of 180 check questions after four rounds, 3 before. In both exams of that time its first choice was right 75 of 81 times. Gemma 4 E2B had 67 and 61. No wrong answer was given, but the model was sure enough to answer only 15 and 22 times. Two things kept it unsure: a twentieth of the certainty was shared among all the other answers while it learned, and the limit counted mistakes that tell nobody anything wrong. Neither is so any more, and the answers it mixed up have more lessons. Whether that is enough shows only the third lesson, with an exam it has never sat.

The third lesson, on the same day, knew 168 of 186 check questions. On an exam it had never sat, its first choice was right 64 of 81 times (Gemma 55), but it was sure and right only 3 times. Without the shared twentieth it is certain also when it is wrong. That is why the teacher now shares a fiftieth, and why there are more questions that Pip cannot answer because they are about the person who asks.

Learning in pieces took 2.6 GB with a model of the same size, and 3.1 GB at most, measured on four cloud cores without the file of the model, which other programs can share. On a laptop with other programs open that was too much. Since one layer at a time is in memory, it takes 0.8 GB, and 0.9 GB at most. With a tiny model the result was the same to the last bit, and the learning took about a third longer.

The background teacher first ran on 26 December 2026, on the same laptop, beside four validators: about 6 minutes for a piece of 32 steps, 1.0 GB of its own memory at most, and Pip answered as fast as before. No validator missed a block. The first five diaries went from a loss of 3.9 to 1.2. A lesson of the day took under 7 minutes. The same number gave the same diary twice. The diary of another number had only 2 of 32 signs in the same places, and the best single sign got 10, while the chain asks for 28. So guessing does not pay. All that was one processor. Two different ones have not been compared with the real model.

The whole course was done after about four hours. It knew 175 of 192 check questions. In three exams its first choice was right 216 of 243 times, and 39 times it was sure enough to answer. The second lesson had 214 and 45. Neither gave a wrong answer. So the second lesson stayed. Its last two rounds were nearly equal, which is why the next course has 85 more ways to ask in each language where both were unsure, and an exam of its own.
