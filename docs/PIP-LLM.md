# Pip’s five-question language experiment

**Research only.** Pip’s prepared answers already work without a language model. A separate offline experiment asks whether a small decoder can reproduce a reviewed answer and choose the right next question. The game has no dependency on the experiment or its weights.

[Prepared answers](../public/pip-chat.js) · [Pip’s safety rules](PIP.md) · [Service runbook](../deploy/PIP.md) · [Project guide](README.md)

## What a reader can try

Start with “What’s your name?” and follow Pip’s suggested question. The five public English cards make one complete path.

| Topic ID | Reviewed question | Next |
| --- | --- | --- |
| `name` | What’s your name? | `beep` |
| `beep` | Who is Beep? | `rules` |
| `rules` | How do I play? | `teams` |
| `teams` | How do teams work? | `life` |
| `life` | How does a cell come to life? | `name` |

These cards are a small, specific source. The operator’s reviewed memory catalogue and the offline handbook have separate lifecycles. Changes to any of them need their own review. The children’s garden and teenage workshop use their own age-appropriate local choices. They must never send an open prompt to the experiment.

## What was measured

The private developer exercise adapts the MIT [babyLLM decoder](https://github.com/inomisay/babyLLM/blob/767ffd12f3ee8a57abb8288563774af99db42caf/train_lm/model.py) with its license retained. It trains from scratch on the five canonical questions and forty synthetic variants. It excludes fifteen additional phrases from training. No upstream checkpoint, visitor messages, account data, wallet data or books enter the lesson.

The 102,976-parameter CPU exercise reproduced all five canonical sequences and all fifteen held-out variants in the reviewed run. These closely related examples measure recall. They cannot establish general language ability, safety or coverage in other languages. A second check compares the entire sequence, including the follow-up and end token. Only the original reviewed answer can appear. A mismatch suppresses the response.

## Propose a better card

1. Write a new example from scratch. Describe the missing concept without repeating anyone’s words or identifying a visitor.
2. Ask a community reviewer to check the answer against the [manual](MANUAL.md) and mark which audience can use it. Keep medical, financial and account advice out of Pip’s answers.
3. Check all translations and the path to the next question. Run the existing Pip tests and `node scripts/untranslated.mjs --check`.
4. If the private lesson is affected, compare its source, rerun training and evaluate on separate prompts. Publishing an app change, updating memory and approving model use are independent decisions.

[Return to community review](../GOVERNANCE.md) · [Next · READMEs](README.md) · [Start again at wallets](WALLETS.md)
