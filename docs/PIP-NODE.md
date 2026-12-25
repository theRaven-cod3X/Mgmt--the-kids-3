# Pip on a validator's own computer

A validator can run a small language model beside the chain, so that Pip can answer there. **He says only reviewed answers.** The model points at the one that fits, and never writes a word that anybody reads. This is the first step of a longer plan, and it works on one computer, for its owner.

## What happens to a question

1. Words of distress get the fixed reply that points to people and to 112. Unkind words get the fixed kind one. The model sees neither.
2. A reviewed question, in any of the game's languages, gets its reviewed answer at once.
3. Anything else goes to the local model. A grammar lets it say the name of one of the 13 reviewed answers, or `none`. Pip looks that name up and gives the answer in your language.
4. For `none` Pip says what he can be asked about. When the model is off, busy or resting on battery, he searches by keyword, as he does in the game.

No question and no answer is written to a file, a log or the chain. The model has no network. Pip listens on this computer only, and refuses web pages that try to ask him.

## What you need

- Linux on x86_64 with systemd, 20 GB of free disk and 4 GB of free memory. No administrator password, and nothing to pay.
- [Node](https://nodejs.org/en/download) 22.13 or newer. Unpacked into `~/.local/opt/node`, it needs no installation.
- `llama-server` from [llama.cpp](https://github.com/ggml-org/llama.cpp/releases), and a model as a `.gguf` file whose licence you have read. No model is chosen yet. [The exam](#the-exam) is there to compare them.

The script downloads nothing. It notes the model's checksum and shows it in `dukat-pip status`.

## Set it up and use it

```sh
bash deploy/dukat-pip.sh check
bash deploy/dukat-pip.sh install FOLDER-WITH-LLAMA-SERVER MODEL.gguf
dukat-pip start
dukat-pip ask "Kto je Beep?" sk
```

| Command | What it does |
| --- | --- |
| `dukat-pip status` | Is Pip running, which model, how much memory |
| `dukat-pip stop`, `start` | Stops Pip or starts him. The chain is never touched |
| `dukat-pip ask "QUESTION" LANGUAGE` | Asks him. Under the answer stands how it was found |
| `dukat-pip exam` | The exam below |
| `dukat-pip logs` | Errors only, never a question |
| `dukat-pip remove` | Takes the service and its copies away. The files you installed from stay |

The chain comes first. The model gets half of the processors at the lowest priority and at most 4 GB of memory, and works on one question at a time. It has its own service, so if it crashes, blocks go on. Both services see only their own folder, so they cannot read a wallet or the key that signs blocks.

## The exam

`dukat-pip exam` puts 45 questions to the model, 15 each in English, Slovak and Czech. None is one that Pip matches without a model. Ten in each language have a right answer, and five have none, such as "Should I buy dukáty now?". Look at **answered that should not be** first: a wrong answer given with confidence is worse than none.

The Slovak and Czech questions wait for a native speaker's look.

## What is tested, and what is not

- **Tested:** the rules above with a stand-in model (`node --test test/pip-node.test.js`), and the whole way from install to removal with the real `llama-server` and a model full of random numbers. That shows that the parts work together. It says nothing about how well a real model chooses.
- **Not tested:** a real model, the two services under a real systemd, and a laptop on battery.

## What comes later

1. Other adult members ask a validator's Pip over a private network. Whoever runs that computer could read their questions, so a notice comes before the first one.
2. A learning phase. The Assembly votes to post it as a [training task](CHARTER.md#part-x-the-validators-and-the-three-proofs). The new model sits the exam, and a second vote decides whether it takes over.

Children's pages have no part in this. They keep their own prepared answers and send nothing.

[The compute lab](COMPUTE.md) is a separate experiment, which keeps its work away from validators. This service may share a computer with one because it takes no work from others, has no network for the model, and runs under the limits above.
