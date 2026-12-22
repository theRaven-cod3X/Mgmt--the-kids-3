# Pip compute lab

For a version that finalizes each job alongside a signed world generation, see [Proof of Game of Life](LIFE-CHAIN.md). The two experiments keep separate journals and use distinct signatures. Their balances cannot be combined.

This workshop runs public FAQ tasks on adult operators’ machines. A requesting validator sends a signed order, a worker returns a model or a topic ID, and independent validators check the result. The requester reconstructs the answer from Pip’s five approved FAQs. Only that requester operates the test ledger.

**Start here** with Node 22.13 or newer, from the repository root.

```sh
node scripts/pip-compute.mjs demo
node scripts/pip-compute.mjs catalog
```

The first command simulates four validator roles, a CPU training run, fifteen inference jobs and a hypothetical grant. The test identities and SQLite journal disappear on exit. It needs no account, wallet, network, GPU, install or build. The second command lists the finite work set. Item 0 is training, items 1 through 15 are public test questions in order.

## What this saves

For “How can my team score?” the old open chat path could call a model. Now the device recognizes the complete question, returns the published teams answer in the player's language and can refresh the suggestion using the canonical FAQ alone. An exact alias uses zero paid AI calls and zero daily credits. Extra words, including a request for help, prevent an alias match. Existing safety checks still run first. Other open questions still use the existing adult sign-in, wallet grant, moderation, review and shared budget.

Training uses 30 fixed public examples for a small nearest-centroid classifier. A separate set of 15 English questions checks its predictions. Each counts matrix must match the reference fit exactly. For local generation, a constrained model chooses a topic. It cannot change Pip’s words. Only whole approved questions can become shortcuts. The game ships a reviewed table, so even devices without an accelerator benefit offline. A lab result never writes into the app. A maintainer can compare the exported pairs against [the shipped table](../public/pip-chat.js) and propose changes in a PR.

No visitor messages, names, profiles, Firebase data, wallets, game histories, youth data or private books are work inputs. No validator API is mounted on the game server. No training happens on a visitor's device. The trial measures correctness on a small, public set. It tells us nothing about general language ability. Known labels can be copied. A signature attests to an operator's statement and a digest binds its bytes. Neither proves GPU work, energy use or independence.

## Economics for review

The [Charter](CHARTER.md), [tokenomics](TOKENOMICS.md) and [three chain proofs](CHAIN.md) stay in force. Genesis remains 11,666,667 DUKT. The locked founder pools cannot stake. Validator licences, delegated stake, game replay, the 2% initial inflation and one vote per member are unchanged. Compute never buys a vote, pays for game results or increases chain weight. This lab runs off chain and cannot sign a block.

The proposed baseline is **one million whole Beeps per UTC month at most**, separate from DUKT, the Beep opponent, Pip's daily credits and the OpenAI budget. The worker fraction is 666/777 or 6/7. Round down to 857,142 worker points and keep 142,858 for verification. The ceilings limit issuance. Idle months earn zero.

| Accepted task | Worker | Review pool | Each of two reviewers | Total credited with four nodes |
|---|---:|---:|---:|---:|
| One checked topic | 666 | 111 | 55 | 776 |
| One checked training batch | 2,664 | 444 | 222 | 3,108 |

The 4× training weight is a trial price for a complete reusable artifact. It is not a measurement of electricity, latency or token usage. Reviewers divide the review amount equally, rounding down. The requester earns nothing. Rejected, stale and duplicate work earns nothing. Each item can settle once for the lifetime of the catalogue in the authoritative journal. A new month alone never makes old work eligible again. With four equal operators the current catalogue earns just **14,748 Beeps**. The rest of the monthly allowance stays unissued. Do not generate busywork to consume it.

A closed month permits a signed voluntary **pledge preview**. A proposal allocates each eligible operator at most `floor(budget_udukat × pledged_beeps / 1,000,000)`. For example, 1,000 pledged points and a hypothetical 100 DUKT budget give a proposal for 100,000 micro-dukáty (0.1 DUKT). The full ceiling stays in the denominator even if only one person participates. There is no guaranteed exchange rate, balance lock, yield, public sale, automatic redemption or transaction. Beeps are local non-transferable workshop points. A real grant would come from already authorized funds, never new inflation.

[Grant review](../server/compute/rewards.js) checks eligible adults with wallets, excludes senators and the serving founder, and applies the Computing field budget, individual limit and aggregate treasury ceiling. A signature authorizes a preview only. Independent review must still confirm the roster, spend history and the published work. The Assembly votes, observes the timelock and authorizes the usual two instalments. Neither the game nor the lab executes a transfer. Any economic launch needs the existing legal and DAO review.

## Optional acceleration

- **WebGPU training** uses an integer reduction over the public sample matrix. On a separate operator workstation run `node scripts/pip-gpu.mjs > model.json`. Open the temporary loopback URL printed on standard error and click **Run once** within two minutes. The local process checks every feature count against CPU training. The default refuses a fallback adapter. The test flag `--allow-software` is for parity checks only. The output contains counts, no secrets. An unavailable adapter or mismatched model produces no usable model.
- **Ollama inference** uses an operator-provided local installation. Pre-stage and verify the reviewed `qwen2.5:1.5b` model and licence. Run with `OLLAMA_NO_CLOUD=1 OLLAMA_HOST=127.0.0.1:11434 ollama serve` in a separate terminal with outbound network access denied. Use `node scripts/pip-compute.mjs benchmark ollama` to classify the 15 public cases without a reward. Inspect `ollama ps` during the run for actual GPU placement. The adapter does not pull a model, follow redirects, select a remote host, accept user prompts or fall back to a paid service. A local tag can be replaced. Pin the verified manifest on the operator machine.
- **CPU** is the reference path. These small tasks can be cheaper as a direct lookup. Keep compute processes off consensus hosts and away from voting keys. Set local power limits and run only on an explicit order. The CLI has no background miner or automatic startup.

### Results on the review machine

The CPU classifier matched all 15 held-out questions. Chromium ran the same integer kernel on a software WebGPU adapter and returned an identical model. There was no physical GPU. The test exercises the kernel and says nothing about accelerator speed.

The local [Ollama](https://docs.ollama.com/api/chat) CPU benchmark used version 0.40.24 and [Qwen2.5 1.5B](https://ollama.com/library/qwen2.5:1.5b), manifest SHA-256 `65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b`. The two-thread run took 28.37 seconds for 15 questions. It matched 14. It chose rules for item 4, “Is Beep my opponent?” The verifier refused that result before signing, with zero credit. A longer prompt fixed item 4 and missed two others, so the shorter prompt stays. The verified lookup handles all fifteen.

On these examples, serve the reviewed table directly. For future trials, compare monthly avoided provider spend with measured electricity (wall kWh × local price), hardware amortization, operator time and verification costs. Count approvals, failures and idle time in those costs. If there are no paid calls to avoid, there is no provider saving. Use public fixtures for measurements. No visitor tracking is needed.

## Operating separate nodes

Use a private Unix workstation per operator and a trusted channel for transferring the small JSON files. Use the same reviewed code revision and same public roster on every machine. No public listener, discovery server or tunnel is required. This is a manually connected lab. Its operator statements are inputs, independent verification of licences and stake against a live Cosmos chain is still needed.

1. Set `PIP_LAB_HOME` to a new absolute directory outside the checkout, owned by this operator with mode 0700. Use a private working directory and `umask 077`. Set `PIP_LAB_NODE` to the assigned ID. Keep one authoritative requester journal and protect it against deletion or rollback. The SQLite database belongs only to node-01.
2. Install a locally reviewed `roster.json` there. It is a JSON array with 4–99 rows named node-01, node-02 and so on. The first is the requester. Each row has exactly the fields below. The lab rejects duplicate keys, expired or revoked licences, early membership, a self-bond below 1,000 DUKT, excess stake or a senator. Only the unlocked genesis treasury is available to this trial. Operators are responsible for independent control and the source of delegated stake.
3. Set `PIP_LAB_SIGNER` to an absolute path to the dedicated operator's signing adapter. It receives no arguments or inherited environment. Standard input contains four newline-terminated fields, the protocol, role, operator ID and SHA-256 digest. It must return exactly 64 raw Ed25519 signature bytes on stdout within 30 seconds. The command checks the signature against the pinned public key. Use a separate, restricted lab signer. Never reuse a wallet, chain, treasury or release key. Signer provisioning is external. No private key belongs in a setting, roster, game process, work packet or repository.

| Roster fields | Values |
|---|---|
| operator, key | Node ID and canonical base64 DER SubjectPublicKeyInfo of a distinct Ed25519 public key |
| member, adult, senator, revoked | true, true, false, false respectively |
| joinedAt, grantedAt, until | UTC milliseconds as integers, with membership mature at grant |
| playDays | Integer distinct days from approved membership evidence |
| selfBond, stake | Canonical positive decimal strings in micro-dukáty, including the operator's own bond in total stake |

The order fixes the catalogue, roster, role assignment, price, nonce and 15-minute expiry, shortened at month or licence end. Workers rotate by item, skipping the requester. The deterministic reviewer set must include at least two other nodes, strictly exceed two thirds of independent stake and, together with the worker, strictly exceed two thirds of total stake. All assigned reviewers must sign. If one is unavailable the reservation expires. A single SQLite transaction settles each order once. Expired reservations are reclaimed on the next ledger operation.

### One exchange with four operators

Run each command on the named operator, copying only the preceding public files through the private channel. Item 4 is a question about Beep. The signed ticket shows the assigned worker and reviewers.

```sh
# node-01
node scripts/pip-compute.mjs request 4 > ticket.json
# node-03
node scripts/pip-compute.mjs work ticket.json cpu > result.json
# node-04
node scripts/pip-compute.mjs review result.json > review-04.json
# node-02
node scripts/pip-compute.mjs review result.json > review-02.json
# node-01
node scripts/pip-compute.mjs settle result.json review-04.json review-02.json
node scripts/pip-compute.mjs balance
```

Use `ollama` instead of `cpu` for the worker's optional local model. For item 0, use `work ticket.json gpu model.json` with the verified training output or `work ticket.json cpu`. Do not send model downloads or executable code between peers. After all items pass, `node scripts/pip-compute.mjs aliases` emits the reviewed public question and topic pairs for manual comparison.

For a past month use `balance YYYY-MM` with its original roster. A participating node can run `pledge YYYY-MM 1000 > offer.json` via the same CLI. The requester runs `preview YYYY-MM plan.json offer.json`. A plan contains decimal strings for `budget`, `treasury`, `treasuryAtYearStart`, `spentThisYear` and `fieldSpent` in micro-dukáty, plus `eligible` keyed by operator ID. Each entry has four booleans, `adult`, `wallet`, `senator` and `founderInFoundingTerm`. Do not include an address or identity. A preview is repeatable and has no financial effect.

## Design choices and next checks

| Source | Lesson for Pip |
|---|---|
| [Bittensor emissions](https://www.bittensor.com/docs/concepts/emissions) | Separate useful outputs and validator evaluation. We use deterministic checks and independent signers on a fixed catalogue. |
| [Akash leases and escrow](https://akash.network/docs/getting-started/core-concepts/) | Reserve a maximum before dispatch. Free an expired hold and pay only for accepted results. |
| [Livepeer orchestrators](https://docs.livepeer.org/network/explanation/orchestrators) and [delegators](https://docs.livepeer.org/network/explanation/delegators) | Keep service fees and staking incentives distinct. Allocate work by capability and price only after measured trials. |
| [Gensyn RL Swarm](https://docs.gensyn.ai/testnet/rl-swarm/how-it-works) and [reproducible execution](https://docs.gensyn.ai/tech/ree) | Hold evaluation data outside training and use replayable integer work. General model generation can vary across hardware. |

Before considering real rewards, test independent operators and recovery from journal loss, add a trusted source of chain membership, rotate keys with an auditable history, prevent duplicate credit across journal copies and introduce independent, blinded evaluation of genuinely requested work. Publishing the same task under a new catalogue hash is not useful work. Validate model rights and measure correctness, wall energy, operator and review costs against the paid calls actually avoided. Test retrieval, translations and accessibility captions on public material before considering larger training runs. Private chat stays outside the worker protocol.
