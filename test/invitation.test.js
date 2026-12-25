import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, chownSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// An invitation comes from another computer, so what deploy/dukat-laptop.sh takes from it is tried here with bad ones.
const PROGRAM = "a".repeat(64);
const letter = (more = {}) => JSON.stringify({ dukat_invitation: 1, chain_id: "dukat-workshop-test-1", program_sha256: PROGRAM, peers: [`${"b".repeat(40)}@192.168.1.20:26656`], genesis: '{"chain_id":"dukat-workshop-test-1"}', ...more });
const GOOD = [["versions", "world-of-the-day 1136\n"], ["data"], ["data/application.db"], ["data/application.db/000001.log", "blocks"], ["wasm"], ["wasm/wasm"], ["wasm/wasm/state"], ["wasm/wasm/state/wasm"], [`wasm/wasm/state/wasm/${"c".repeat(64)}`, "code"]];
const PACK = `
import io, json, sys, tarfile
out, entries = sys.argv[1], json.load(sys.stdin)
with tarfile.open(out, "w:gz") as tar:
    for name, *rest in entries:
        m = tarfile.TarInfo(name)
        if not rest:
            m.type = tarfile.DIRTYPE
        elif isinstance(rest[0], dict):
            m.type, m.linkname = tarfile.SYMTYPE, rest[0]["to"]
        else:
            m.size = len(rest[0])
        tar.addfile(m, io.BytesIO(rest[0].encode()) if m.isreg() else None)
`;

function take(t, content) {
	// The script refuses the administrator, so a test that runs as root steps down first.
	const as = process.getuid() === 0 ? { uid: 65534, gid: 65534 } : {};
	const own = (path) => as.uid && chownSync(path, as.uid, as.gid);
	const base = mkdtempSync(join(tmpdir(), "invitation-"));
	t.after(() => rmSync(base, { recursive: true, force: true }));
	const home = join(base, "node"), file = join(base, "invitation"), script = join(base, "dukat-laptop.sh");
	for (const dir of [home, join(home, "config"), join(home, "data"), join(home, "wasm")]) { mkdirSync(dir); own(dir); }
	own(base);
	writeFileSync(join(home, "program.sha256"), PROGRAM + "\n");
	writeFileSync(join(home, "data/priv_validator_state.json"), "own record");
	if (typeof content === "string") writeFileSync(file, content);
	else assert.equal(spawnSync("python3", ["-I", "-c", PACK, file], { input: JSON.stringify(content) }).status, 0);
	copyFileSync(new URL("../deploy/dukat-laptop.sh", import.meta.url), script);
	for (const path of [file, script, join(home, "program.sha256"), join(home, "data/priv_validator_state.json")]) chmodSync(path, 0o644);
	const done = spawnSync("bash", [script, "take-in", file, home], { ...as, cwd: base, env: { HOME: base, PATH: process.env.PATH }, encoding: "utf8" });
	return { base, home, status: done.status, said: done.stdout + done.stderr };
}
const only = { skip: process.platform !== "linux" && "The node runs on Linux only" };

test("an invitation to a young chain brings the first block alone", only, (t) => {
	const { home, status, said } = take(t, letter());
	assert.equal(status, 0, said);
	assert.equal(readFileSync(join(home, "config/genesis.json"), "utf8"), '{"chain_id":"dukat-workshop-test-1"}');
	assert.deepEqual(readdirSync(join(home, "data")), ["priv_validator_state.json"]);
	assert.ok(!existsSync(join(home, "versions")));
});

test("after an upgrade it brings the blocks, and the own signing record stays", only, (t) => {
	const { home, status, said } = take(t, [["invitation.json", letter()], ...GOOD]);
	assert.equal(status, 0, said);
	assert.equal(readFileSync(join(home, "data/application.db/000001.log"), "utf8"), "blocks");
	assert.equal(readFileSync(join(home, "data/priv_validator_state.json"), "utf8"), "own record");
	assert.equal(readFileSync(join(home, "versions"), "utf8"), "world-of-the-day 1136\n");
	assert.ok(existsSync(join(home, "config/genesis.json")) && !existsSync(join(home, "copy.part")));
});

test("a bad invitation changes nothing", only, (t) => {
	const first = ["invitation.json", letter()];
	const bad = {
		"no invitation": "{}",
		"another program": letter({ program_sha256: "d".repeat(64) }),
		"a chain that is no practice chain": letter({ chain_id: "cosmoshub-4", genesis: '{"chain_id":"cosmoshub-4"}' }),
		"the blocks come before the letter": [...GOOD, first],
		"a way out of the folder": [first, ...GOOD, ["data/../../outside", "x"]],
		"a whole path": [first, ...GOOD, ["/tmp/outside", "x"]],
		"a link": [first, ...GOOD, ["data/link", { to: "/etc" }]],
		"a signing record": [first, ...GOOD, ["data/priv_validator_state.json", "x"]],
		"a key": [first, ...GOOD, ["config/priv_validator_key.json", "x"]],
		"compiled contracts": [first, ...GOOD, ["wasm/wasm/cache"]],
		"the same file twice": [first, ...GOOD, ["data/application.db/000001.log", "x"]],
		"no contracts": [first, ...GOOD.filter(([name]) => !name.startsWith("wasm"))],
	};
	for (const [what, content] of Object.entries(bad)) {
		const { base, home, status, said } = take(t, content);
		assert.notEqual(status, 0, what);
		assert.match(said, /does not fit/, what);
		assert.deepEqual(readdirSync(home).sort(), ["config", "data", "program.sha256", "wasm"], what);
		assert.deepEqual(readdirSync(join(home, "config")), [], what);
		assert.deepEqual(readdirSync(join(home, "data")), ["priv_validator_state.json"], what);
		assert.deepEqual(readdirSync(base).sort(), ["dukat-laptop.sh", "invitation", "node"], what);
	}
});
