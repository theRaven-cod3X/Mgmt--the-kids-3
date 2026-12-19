/*! Generated from ui/src/lib. Run npm run generate in ui/.
Svelte
Copyright (c) 2016-2026 [Svelte Contributors](https://github.com/sveltejs/svelte/graphs/contributors)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

*/
import { t as e } from "./i18n.js";
import { pipFace as t } from "./scenes.js";
import { INVITE_GAMES as n, inviteBoard as r, offlineCode as i, privateLink as a, publicLink as o, readInvitation as s, seededGame as c } from "./invite-code.js";
import { gameBadge as l, sceneGames as u } from "./scene-games.js";
import { cover as d } from "./arcade-art.js";
import { PIP_FAQ as f } from "./pip-chat.js";
import { PIP_GAME_TIPS as p } from "./pip-game-tips.js";
import { IN_APP as m } from "./config.js";
import { safePlayerNumber as h } from "./handle.js";
import { canScanInvite as g, saveInviteQr as _, scanInvite as v } from "./invite-qr.js";
import { qrSvg as y } from "./qr.js";
// node_modules/svelte/src/internal/shared/utils.js
var b = Array.isArray, ee = Array.prototype.indexOf, x = Array.prototype.includes, S = Array.from, C = Object.defineProperty, w = Object.getOwnPropertyDescriptor, te = Object.getOwnPropertyDescriptors, ne = Object.prototype, re = Array.prototype, ie = Object.getPrototypeOf, ae = Object.isExtensible, oe = () => {};
function se() {
	var e, t;
	return {
		promise: new Promise((n, r) => {
			e = n, t = r;
		}),
		resolve: e,
		reject: t
	};
}
// node_modules/svelte/src/internal/client/constants.js
var ce = 1 << 24, le = 1024, ue = 2048, de = 4096, fe = 8192, pe = 16384, me = 32768, he = 1 << 25, ge = 65536, _e = 1 << 19, et = 1 << 25, tt = 1 << 21, nt = 1 << 22, rt = 1 << 23, it = 1 << 26, at = Symbol("$state"), ot = Symbol("component"), st = Symbol("attributes"), ct = Symbol("class"), lt = Symbol("style"), ut = Symbol("text"), dt = Symbol("form reset"), ft = !!globalThis.document?.contentType && /* @__PURE__ */ globalThis.document.contentType.includes("xml"), pt = {}, T = Symbol("uninitialized"), mt = "http://www.w3.org/2000/svg", ht = "http://www.w3.org/1998/Math/MathML";
function gt(e) {
	console.warn("https://svelte.dev/e/hydration_mismatch");
}
function _t() {
	console.warn("https://svelte.dev/e/svelte_boundary_reset_noop");
}
// node_modules/svelte/src/internal/client/dom/hydration.js
var E = !1;
function en(e) {
	E = e;
}
var D;
function tn(e) {
	if (e === null) throw gt(), pt;
	return D = e;
}
function nn() {
	return tn(/* @__PURE__ */ mo(D));
}
function O(e) {
	if (E) {
		if (/* @__PURE__ */ mo(D) !== null) throw gt(), pt;
		D = e;
	}
}
function rn(e = 1) {
	if (E) {
		for (var t = e, n = D; t--;) n = /* @__PURE__ */ mo(n);
		D = n;
	}
}
function an(e = !0) {
	for (var t = 0, n = D;;) {
		if (is(n) === 8) {
			var r = ds(n) ?? "";
			if (r === "]") {
				if (t === 0) return n;
				--t;
			} else (r === "[" || r === "[!" || r.startsWith("[?") || r[0] === "[" && !isNaN(Number(r.slice(1)))) && (t += 1);
		}
		var i = /* @__PURE__ */ mo(n);
		e && us(n), n = i;
	}
}
function on(e) {
	if (!e || is(e) !== 8) throw gt(), pt;
	return ds(e) ?? "";
}
// node_modules/svelte/src/internal/client/reactivity/equality.js
function sn(e) {
	return e === this.v;
}
function cn(e) {
	return !function(e, t) {
		return e == e ? e !== t || typeof e == "object" && !!e || typeof e == "function" : t == t;
	}(e, this.v);
}
// node_modules/svelte/src/internal/shared/errors.js
function ln(e) {
	throw Error("https://svelte.dev/e/lifecycle_outside_component");
}
function un() {
	throw Error("https://svelte.dev/e/effect_update_depth_exceeded");
}
function dn() {
	throw Error("https://svelte.dev/e/invalid_bundler_config");
}
function fn() {
	throw Error("https://svelte.dev/e/svelte_boundary_reset_onerror");
}
// node_modules/svelte/src/internal/client/dom/task.js
var pn = [];
function mn() {
	var e = pn;
	pn = [], function(e) {
		for (var t = 0; t < e.length; t++) e[t]();
	}(e);
}
function hn(e) {
	if (pn.length === 0 && !ai) {
		var t = pn;
		queueMicrotask(() => {
			t === pn && mn();
		});
	}
	pn.push(e);
}
function gn() {
	for (; pn.length > 0;) mn();
}
// node_modules/svelte/src/internal/client/reactivity/status.js
var _n = ~(ue | de | le);
function k(e, t) {
	e.f = e.f & _n | t;
}
function er(e) {
	e.f & 512 || e.edges === null ? k(e, le) : k(e, de);
}
// node_modules/svelte/src/internal/client/context.js
var A = null;
function tr(e) {
	A = e;
}
function nr(e, t = !1, n) {
	A = {
		p: A,
		i: !1,
		c: null,
		e: null,
		s: e,
		x: null,
		r: G,
		l: null
	};
}
function rr(e) {
	var t = A, n = t.e;
	if (n !== null) {
		t.e = null;
		for (var r of n) sc(r);
	}
	return e !== void 0 && (t.x = e), t.i = !0, A = t.p, ir(e);
}
function ir(e = {}) {
	return C(e, ot, { value: !0 }), e;
}
function ar() {
	return !0;
}
// node_modules/svelte/src/internal/client/custom-renderer/state.js
var or = null;
function sr(e) {
	for (; e.merged !== null;) e = e.merged;
	return e;
}
/*#__NO_SIDE_EFFECTS__*/
function cr(e) {
	var t = 2 | ue;
	return G !== null && (G.f |= _e), {
		ctx: A,
		deps: null,
		dv: null,
		edges: null,
		effects: null,
		equals: sn,
		f: t,
		fn: e,
		reactions: null,
		rv: 0,
		v: T,
		wv: 0,
		parent: G,
		ac: null
	};
}
/*#__NO_SIDE_EFFECTS__*/
function j(e) {
	let t = /* @__PURE__ */ cr(e);
	return iu(t), t;
}
/*#__NO_SIDE_EFFECTS__*/
function lr(e) {
	let t = /* @__PURE__ */ cr(e);
	return t.equals = cn, t;
}
function ur(e) {
	var t = e.effects;
	if (t !== null) {
		e.effects = null;
		for (var n = 0; n < t.length; n += 1) tl(t[n]);
	}
}
function dr(e) {
	var t = G, n = e.parent;
	if (!pl && n !== null && e.v !== T && n.f & 24576) return console.warn("https://svelte.dev/e/derived_inert"), er(e), e.v;
	nu(n);
	try {
		return ur(e), cd(e);
	} finally {
		nu(t);
	}
}
function fr(e) {
	var t = e;
	if (ad(t)) {
		var n = F?.records, r = n?.get(t), i = r === void 0 ? null : rd(t);
		if (r !== void 0 && ed(r.deps, r.dv, i)) {
			if (id(i)) return;
			n.delete(t), md(t, r);
		} else dr(t);
	}
}
function pr(e) {
	return e;
}
function mr(e) {
	if (e.effects !== null) for (let t of e.effects) t.teardown && t.fn !== null && nf(t);
}
// node_modules/svelte/src/internal/client/reactivity/batch.js
var hr = null, gr = null, M = null, _r = null, N = null;
function ei(e) {
	N = e;
}
function ti(e) {
	var t = N = {
		reverted_values: new Map(N?.reverted_values),
		derived_cache: /* @__PURE__ */ new Map(),
		parent: N
	};
	for (let [n, r] of e ?? []) t.reverted_values.set(n, r);
	return t;
}
function ni(e) {
	for (var t = N; t !== null; t = t.parent) t.reverted_values.delete(e), t.derived_cache.clear();
}
var P = null, ri = null, F = null, ii = null, ai = !1, oi = null, si = null, ci = 0, li = null, ui = 0, di = 1, fi = null, pi = 0, mi = [], hi = [], gi = class e {
	id = di++;
	started = !1;
	linked = !0;
	prev = null;
	next = null;
	async_deriveds = /* @__PURE__ */ new Map();
	current = /* @__PURE__ */ new Map();
	previous = /* @__PURE__ */ new Map();
	records = null;
	folded = [];
	#e = null;
	#t = null;
	#n = /* @__PURE__ */ new Map();
	#r = [];
	#i = null;
	#a = /* @__PURE__ */ new Map();
	#o = [];
	#s = /* @__PURE__ */ new Set();
	#c = /* @__PURE__ */ new Set();
	is_fork = !1;
	merged = null;
	merge_requests = /* @__PURE__ */ new Set();
	constructor() {
		gr === null ? hr = gr = this : (gr.next = this, this.prev = gr), gr = this;
	}
	#l() {
		return !1;
	}
	#u(e) {
		if (this.#s.has(e)) return !0;
		if (this.#c.has(e)) return !1;
		if (e.f & 33554432) return !0;
		for (var t = this.folded.length - 1; t >= 0; t--) {
			var n = this.folded[t];
			if (n.#s.has(e)) return !0;
			if (n.#c.has(e)) return !1;
		}
		return !1;
	}
	is_skipped(e) {
		for (var t = e; t !== null; t = t.parent) if (this.#u(t)) return !0;
		return !1;
	}
	is_blocked_by(e, t = null) {
		return !1;
	}
	is_boundary_ready(e) {
		return !0;
	}
	skip_effect(e) {
		this.#s.add(e), this.#c.delete(e);
	}
	unskip_effect(e) {
		(this.#s.delete(e) || !this.#c.has(e) && e.f & 33554432) && this.revalidate_branch(e), this.#c.add(e);
	}
	get has_skipped_branches() {
		return this.#s.size > 0;
	}
	unskip_new_effect(e) {
		this.#c.add(e);
	}
	revalidate_branch(e) {
		for (var t = e.first; t !== null; t = t.next) {
			var n = t.f;
			!(n & 24576) && !this.#u(t) && (!(n & 131168) && t.fn !== null && this.schedule(t, de), this.revalidate_branch(t));
		}
	}
	#d(e) {
		var t = [];
		for (let i of this.#o) if (!(i.f & 24576 || !(i.f & 6144))) {
			for (var n = i, r = !1; n.parent !== null;) if ((n = n.parent).f & 96) {
				if (n.wv === e) {
					r = !0;
					break;
				}
				n.wv = e;
			}
			r || t.push(n);
		}
		return this.#o = [], t;
	}
	#f() {
		for (var e = this; e !== null;) e = e.#p();
	}
	#p() {
		if (M = _r = this, this.#r.length > 0) {
			for (let e of this.#r) {
				var t = this.#n.get(e) ?? 0;
				t <= 1 ? this.#n.delete(e) : this.#n.set(e, t - 1);
			}
			this.#r.length = 0;
		}
		if (N?.derived_cache.clear(), this.started = !0, fi = this.id, this.#a.size > 0) {
			for (let [e, t] of this.#a) this.#x(e, t);
			this.#a.clear();
		}
		this.activate();
		var n = oi = [], r = [], i = si = [];
		for (pi + 1; this.#o.length > 0;) {
			ci++ > 1e3 && (this.#C(), ea());
			var a = ++pi, o = this.#d(a);
			mi.push(o), hi.push(a);
			try {
				for (let e = 0; e < o.length; e++) {
					var s = o[e];
					s.f & 16384 || this.#m(s, n, r, a);
				}
			} catch (e) {
				let t = this.#l();
				if (t) this.#y(r), this.#y(n), this.#y(this.#o), this.#y(i);
				else {
					for (let e of this.#o) k(e, le);
					for (let e of i) k(e, le);
				}
				this.#o = [];
				for (let e of o) ua(e, 0);
				throw t || this.discard(), e;
			} finally {
				mi.pop(), hi.pop();
			}
			if (this.#o.length > 0) {
				for (let e of r) this.#o.push(e);
				for (let e of n) this.#o.push(e);
				r.length = 0, n.length = 0;
			}
		}
		if (M = null, i.length > 0) {
			var c = e.ensure();
			for (let e of i) e.f & 1024 || c.schedule(e, de);
		}
		if (si = oi = null, this.merge_requests.size > 0) {
			let e = Array.from(this.merge_requests, sr).filter((e) => e !== this && e.linked && !e.is_fork).sort((e, t) => e.id - t.id);
			if (this.merge_requests.clear(), e.length > 0) {
				this.#y(r), this.#y(n);
				for (var l = this, u = e.length; u--;) {
					var d = e[u];
					d !== l && (d.#_(l), l = d);
				}
				return l;
			}
		}
		let f = this.#h();
		if (f) return this.#y(r), this.#y(n), f.#_(this), f;
		this.#S(!0), this.#b(this.#e);
		var p = ta, m = na;
		try {
			ta = !0, oa(n, oa(r));
		} finally {
			ta = p, na = m;
		}
		this.#i?.resolve();
		var h = M;
		if (this.#n.size === 0 && (this.#o.length === 0 || h !== null) && this.#C(), h !== null && N !== null) for (let [e, t] of N.reverted_values) h.previous.get(e)?.wv !== t.wv && N.reverted_values.delete(e);
		return h;
	}
	#m(e, t, n, r) {
		e.wv = r - 1;
		for (var i = e.first; i !== null;) {
			var a = i.f, o = !!(a & 96);
			if (!(o && i.wv < r || a & 139264 || this.#u(i)) && i.fn !== null) {
				o ? a & 64 && (i.wv = r - 1) : a & 4 ? t.push(i) : a & 1048576 ? n.push(i) : ad(i) && nf(i);
				var s = i.first;
				if (s !== null) {
					i = s;
					continue;
				}
			}
			for (; i !== null;) {
				var c = i.next;
				if (c !== null) {
					i = c;
					break;
				}
				i = i.parent;
			}
		}
	}
	#h() {
		for (var e = this.prev; e !== null; e = e.prev) if (!e.is_fork && this.#g(e)) return e;
		return null;
	}
	#g(e) {
		for (let t of this.current.keys()) if (e.current.has(t)) return !0;
		return !1;
	}
	#_(e) {
		for (let t of e.merge_requests) this.merge_requests.add(t);
		e.merge_requests.clear();
		for (let [t, n] of e.current) {
			if (!this.previous.has(t)) {
				let n = e.previous.get(t);
				n && this.previous.set(t, n);
			}
			this.current.set(t, n);
		}
		for (let [t, n] of e.records ?? []) t.f & 16 || (this.records?.get(t), (this.records ??= /* @__PURE__ */ new Map()).set(t, n), e.records?.delete(t));
		if (e.#r.length > 0) {
			for (let t of e.#r) this.#r.push(t);
			e.#r.length = 0;
		}
		if (e.#a.size > 0) {
			for (let [t, n] of e.#a) this.#v(t, n);
			e.#a.clear();
		}
		let t = () => e.discard();
		this.oncommit(t), this.ondiscard(t), e.merged = this, e.#C();
	}
	#v(e, t) {
		(t === 2048 || this.#a.get(e) !== 2048) && this.#a.set(e, t);
	}
	#y(e) {
		for (var t = 0; t < e.length; t += 1) {
			var n = e[t], r = n.f & (ue | de);
			r !== 0 && (this.#v(n, n.dv === null ? de : r), k(n, le));
		}
	}
	capture(e, t, n, r = !1, i = null) {
		var a = this.previous.get(e), o = sa(this, e);
		a === void 0 && ((a = o?.previous.get(e)) !== void 0 || e.v === T && e.f & 4194306 || (a = {
			v: e.v,
			wv: e.wv,
			e: (e.f & rt) !== 0,
			assigned: (e.f & it) !== 0
		}), a !== void 0 && this.previous.set(e, a)), pl ? ni(e) : a !== void 0 && (N?.reverted_values.set(e, a), N?.derived_cache.clear());
		var s = {
			v: t,
			wv: n ? e.wv : gu(),
			e: r,
			assigned: !!(e.f & 2),
			async: (e.f & nt) !== 0
		};
		this.current.set(e, s), ta && (na ??= /* @__PURE__ */ new Set()).add(e), P?.set(e, s), n && mu(), ri?.delete(e), !this.is_fork && o !== null && o.previous.set(e, s), !this.is_fork && !n && o === null && ca(e, s), n || (li = null, ui = 0, this.mark(e, ue, i), li = null, cc && da.size > 0 && fa === 0 && eo());
	}
	deactivate() {
		M = _r = P = ri = F = null;
	}
	flush() {
		var e = ti(this.previous);
		try {
			this.#f();
		} finally {
			ci = 0, si = oi = ii = null, N = e.parent, this.deactivate();
		}
	}
	discard() {
		this.#b(this.#t), this.#C(), this.#i?.resolve();
	}
	commit_writes() {}
	increment(e) {}
	decrement(e) {}
	oncommit(e) {
		(this.#e ??= /* @__PURE__ */ new Map()).set(e, ia?.size ? ia : null);
	}
	ondiscard(e) {
		(this.#t ??= /* @__PURE__ */ new Map()).set(e, ia?.size ? ia : null);
	}
	#b(e) {
		e !== null && e.size !== 0 && (cf(() => {
			for (let [n, r] of e) if (r === null) n(this);
			else {
				var t = ti();
				for (let [e, n] of r) t.reverted_values.has(e) && t.reverted_values.set(e, n);
				try {
					n(this);
				} finally {
					N = t.parent;
				}
			}
		}), e.clear());
	}
	settled() {
		return (this.#i ??= se()).promise;
	}
	static ensure() {
		if (M === null) {
			let t = M = new e();
			_r === null && !ai && hn(() => {
				t.started || t.flush();
			});
		}
		return M;
	}
	activate() {
		M = this, F = this, fi !== this.id && (fi = null), P = ri = null;
	}
	with_view(e) {
		return F === this ? e() : la(() => (this.activate(), e()));
	}
	get_record(e) {
		return this.records?.get(e);
	}
	mark(e, t, n = null) {
		var r = e.reactions;
		if (r !== null) {
			var i = ar(), a = r.length;
			if ((ui += a) > 1e5 && li === null && (li = /* @__PURE__ */ new Set()), li !== null) {
				if (li.has(e)) return;
				li.add(e);
			}
			for (var o = 0; o < a; o++) {
				var s = r[o], c = s.f;
				if (i || s !== G) {
					var l = (c & ue) === 0;
					if (cc && c & 131072) this.is_fork || (l && k(s, t), da.add(s));
					else if (c & 2) {
						l && k(s, t);
						var u = s;
						ri?.delete(u), this.mark(u, de, n);
					} else if (l) {
						var d = s;
						c & 16 && ra !== null && (k(d, t), ra.add(d)), n === null ? this.schedule(d, t) : (k(d, t), n.push(d));
					}
				}
			}
		}
	}
	schedule(e, t) {
		ii = e, _r === this || !this.started && !this.is_fork && e === W || !this.started && !this.is_fork && this.prev === null && this.next === null && F === null ? this.#x(e, t) : (e.f & 2097152 || (t = de), this.#v(e, t));
	}
	#x(e, t) {
		e.f & 2048 || k(e, t), this.#o.push(e);
	}
	#S(e = !1) {
		var t = this.records;
		if (t !== null) {
			this.records = null;
			for (let [n, r] of t) n.f & 16386 || (e && md(n, r), gd(n));
		}
	}
	#C() {
		if (this.linked) {
			var e = this.prev, t = this.next;
			e === null ? hr = t : e.next = t, t === null ? gr = e : t.prev = e, this.linked = !1, this.#S();
		}
	}
};
function _i(e) {
	var t = ai, n = F === M ? null : F;
	ai = !0;
	try {
		var r;
		for (e && (_i(), r = e());;) {
			if (gn(), M === null) return r;
			M.flush();
		}
	} finally {
		ai = t, F = n;
	}
}
function ea() {
	try {
		un();
	} catch (e) {
		nc(e, ii);
	}
}
var ta = !1, na = null, ra = null, ia = null;
function aa(e) {
	if ((e.f & 32772) != 4) return !1;
	for (var t = e.b; t !== null; t = t.parent) if (t.is_pending) return t.defer_effect(e), !0;
	return !1;
}
function oa(e, t = null) {
	var n = e.length;
	if (n === 0) return t;
	for (var r = 0; r < n;) {
		var i = e[r++];
		if (!(i.f & 24576) && !M?.is_skipped(i) && !aa(i) && ad(i)) {
			ra = /* @__PURE__ */ new Set();
			var a = su;
			if (nf(i), i.edges === null && i.first === null && i.nodes === null && i.teardown === null && i.ac === null && rl(i), ra?.size > 0) {
				var o = N;
				t !== null && ti(t);
				var s = ia;
				ia = new Map(t);
				try {
					for (let e of ra) {
						if (e.f & 24576 || M?.is_skipped(e)) continue;
						let t = [e], n = e.parent;
						for (; n !== null;) ra.has(n) && (ra.delete(n), t.push(n)), n = n.parent;
						for (let e = t.length - 1; e >= 0; e--) {
							let n = t[e];
							n.f & 24576 || M?.is_skipped(n) || nf(n);
						}
					}
				} finally {
					ia = s, ra?.clear(), N = o;
				}
			}
			if (su !== a && M !== null && na !== null) for (let e of na) {
				var c = M.current.get(e);
				c !== void 0 && c.wv > a && (t ??= /* @__PURE__ */ new Map()).set(e, c);
			}
		}
		na?.clear();
	}
	return ra = null, t;
}
function sa(e, t) {
	for (var n = e.next; n !== null && (n.is_fork || !n.current.has(t));) n = n.next;
	return n;
}
function ca(e, t) {
	mu(), e.v = t.v, e.wv = t.wv, e.f = t.e ? e.f | rt : e.f & ~rt, e.f & 2 && (e.f |= it, er(e));
}
function la(e) {
	var t = P, n = ri, r = F;
	P = ri = F = null;
	try {
		return e();
	} finally {
		P = t, ri = n, F = r;
	}
}
function ua(e, t) {
	if (!(t !== 0 && e.f & 32 && e.wv < t)) {
		k(e, le);
		for (var n = e.first; n !== null;) ua(n, t), n = n.next;
	}
}
// node_modules/svelte/src/internal/client/reactivity/sources.js
var da = /* @__PURE__ */ new Set(), fa = 0;
function pa(e, t) {
	return {
		f: 0,
		v: e,
		reactions: null,
		equals: sn,
		rv: 0,
		wv: 0
	};
}
/*#__NO_SIDE_EFFECTS__*/
function I(e, t) {
	let n = pa(e, t);
	return iu(n), n;
}
/*#__NO_SIDE_EFFECTS__*/
function ma(e, t = !1, n = !0) {
	let r = pa(e);
	return t || (r.equals = cn), r;
}
function ha(e) {
	W !== null && (!eu || W.f & 131072) && ar() && W.f & 4325394 && (ru === null || !ru.has(e)) && function() {
		throw Error("https://svelte.dev/e/state_unsafe_mutation");
	}();
}
function L(e, t, n = !1) {
	return ha(e), ga(e, t, n);
}
function ga(e, t, n = !1) {
	return _a(e, n ? ao(t) : t, si);
}
function _a(e, t, n = null) {
	var r = e.equals(t) && !(e.f & 8388608), i = P?.get(e);
	if (!r || i !== void 0 && (i.e || !e.equals.call(i, t))) {
		var a = gi.ensure();
		(e.f & 67110914) == 2050 && dr(e), a.capture(e, t, r, !1, n), ar() && G !== null && G.f & 1024 && !(G.f & 96) && (ou === null ? function(e) {
			ou = e;
		}([e]) : ou.push(e));
	} else pl && ni(e);
	return t;
}
function eo() {
	la(to);
}
function to() {
	for (let e of da) {
		e.f & 1024 && k(e, de);
		let t;
		try {
			t = ad(e);
		} catch {
			t = !0;
		}
		t && nf(e);
	}
	da.clear();
}
function no(e) {
	ga(e, e.v + 1);
}
function ro(e) {
	return (P?.get(e) ?? e).v;
}
function io(e) {
	return ((pl && e.wv <= ml ? N?.reverted_values.get(e) : void 0) ?? P?.get(e) ?? e).v;
}
function ao(e) {
	if (typeof e != "object" || !e || at in e || ot in e) return e;
	let t = ie(e);
	if (t !== ne && t !== re) return e;
	var n = /* @__PURE__ */ new Map(), r = b(e), i = /* @__PURE__ */ I(0), a = null, o = lu, s = (e) => {
		if (lu === o) return e();
		var t = W, n = lu;
		tu(null), uu(o);
		var r = e();
		return tu(t), uu(n), r;
	};
	r && n.set("length", /* @__PURE__ */ I(e.length, a));
	var c = (e, t) => s(() => {
		var e = t?.writable ? t.value : T, n = /* @__PURE__ */ I(e, a);
		try {
			n.v = ao(e);
		} catch {}
		return n;
	});
	return new Proxy(e, {
		defineProperty(e, t, r) {
			"value" in r && r.configurable !== !1 && r.enumerable !== !1 && r.writable !== !1 || function() {
				throw Error("https://svelte.dev/e/state_descriptors_fixed");
			}(), ha(i);
			var o = n.get(t);
			return o === void 0 ? s(() => {
				var e = /* @__PURE__ */ I(r.value, a);
				return n.set(t, e), e;
			}) : ga(o, r.value, !0), !0;
		},
		deleteProperty(e, t) {
			ha(i);
			var r = n.get(t);
			return r === void 0 && t in e && (r = c(t, w(e, t)), n.set(t, r)), r !== void 0 && (ga(r, T), no(i)), !0;
		},
		get(t, r, i) {
			if (r === at) return e;
			var o = n.get(r), c = r in t;
			if (o === void 0 && (!c || w(t, r)?.writable) && (o = s(() => /* @__PURE__ */ I(ao(c ? t[r] : T), a)), n.set(r, o)), o !== void 0) {
				var l = J(o);
				return l === T ? void 0 : l;
			}
			return Reflect.get(t, r, i);
		},
		getOwnPropertyDescriptor(e, t) {
			this.has?.(e, t);
			var r = Reflect.getOwnPropertyDescriptor(e, t), i = n.get(t);
			if (i !== void 0) {
				var a = J(i);
				if (a === T) return;
				if (r && "value" in r) r.value = a;
				else return {
					enumerable: !0,
					configurable: !0,
					value: a,
					writable: !0
				};
			}
			return r;
		},
		has(e, t) {
			if (t === at) return !0;
			var r = n.get(t), i = r === void 0 && Reflect.has(e, t);
			return r !== void 0 || (G !== null || W !== null) && (!i || w(e, t)?.writable) ? (r === void 0 && (r = s(() => /* @__PURE__ */ I(i ? ao(e[t]) : T, a)), n.set(t, r)), J(r) !== T) : i;
		},
		set(e, t, a, o) {
			ha(i);
			var l = n.get(t), u = t in e;
			if (r && t === "length") for (var d = a; d < ro(l); d += 1) {
				var f = n.get(d + "");
				f === void 0 && d in e && (f = c(d + "", w(e, d)), n.set(d + "", f)), f !== void 0 && ga(f, T);
			}
			var p = w(e, t);
			if (l === void 0) (!u || p?.writable) && (l = c(t, p), ga(l, ao(a)), n.set(t, l));
			else {
				u = ro(l) !== T;
				var m = s(() => ao(a));
				ga(l, m);
			}
			if (p?.set && p.set.call(o, a), !u) {
				if (r && typeof t == "string") {
					var h = n.get("length"), g = Number(t);
					Number.isInteger(g) && g >= ro(h) && ga(h, g + 1);
				}
				no(i);
			}
			return !0;
		},
		ownKeys(e) {
			J(i);
			var t = Reflect.ownKeys(e).filter((e) => {
				var t = n.get(e);
				return t === void 0 || io(t) !== T;
			});
			for (var [r, a] of n) io(a) !== T && !(r in e) && t.push(r);
			return t;
		},
		setPrototypeOf() {
			throw Error("https://svelte.dev/e/state_prototype_fixed");
		}
	});
}
function oo(e) {
	try {
		if (typeof e == "object" && e && at in e) return e[at];
	} catch {}
	return e;
}
function so(e, t) {
	return Object.is(oo(e), oo(t));
}
// node_modules/svelte/src/internal/client/dom/operations.js
var co, lo = dn, uo = dn;
function fo() {
	return document.createTextNode("");
}
function po() {
	return document.createTextNode("");
}
/*@__NO_SIDE_EFFECTS__*/
function R(e) {
	return lo.call(e);
}
/*@__NO_SIDE_EFFECTS__*/
function mo(e) {
	return uo.call(e);
}
function z(e, t) {
	if (!E) return /* @__PURE__ */ R(e);
	var n = /* @__PURE__ */ R(D);
	if (n === null) n = cs(D, fo());
	else if (t && is(n) !== 3) {
		var r = fo();
		return ls(n, r), tn(r), r;
	}
	return t && rs(n), tn(n), n;
}
function B(e, t = !1) {
	if (!E) {
		var n = /* @__PURE__ */ R(e);
		return n instanceof Comment && ds(n) === "" ? /* @__PURE__ */ mo(n) : n;
	}
	if (t) {
		if (is(D) !== 3) {
			var r = fo();
			return D && ls(D, r), tn(r), r;
		}
		rs(D);
	}
	return D;
}
function V(e, t = !1) {
	if (!E) return /* @__PURE__ */ R(e);
	var n = z(e, t);
	return O(e), n;
}
function H(e, t = 1, n = !1) {
	let r = E ? D : e;
	for (var i; t--;) i = r, r = /* @__PURE__ */ mo(r);
	if (!E) return r;
	if (n) {
		if (is(r) !== 3) {
			var a = fo();
			return r === null ? i && function(e, t) {
				e.after(t);
			}(i, a) : ls(r, a), tn(a), a;
		}
		rs(r);
	}
	return tn(r), r;
}
function ho(e) {
	e.textContent = "";
}
function go() {
	return ia !== null && (G.f & me) !== 0;
}
function _o(e, t, n) {
	return t == null || t === "http://www.w3.org/1999/xhtml" ? n ? document.createElement(e, { is: n }) : document.createElement(e) : n ? document.createElementNS(t, e, { is: n }) : document.createElementNS(t, e);
}
function es() {
	return document.createDocumentFragment();
}
function ts(e = "") {
	return document.createComment(e);
}
function ns(e, t, n = "") {
	if (t.startsWith("xlink:")) e.setAttributeNS("http://www.w3.org/1999/xlink", t, n);
	else return e.setAttribute(t, n);
}
function rs(e) {
	if (e.nodeValue.length < 65536) return;
	let t = e.nextSibling;
	for (; t !== null && is(t) === 3;) t.remove(), e.nodeValue += t.nodeValue, t = e.nextSibling;
}
function is(e) {
	if (e != null) return e.nodeType;
}
function as(e) {
	return e.nodeName;
}
function os(e) {
	return e.lastChild;
}
function ss(e) {
	return e.parentNode;
}
function cs(e, t) {
	return e.appendChild(t);
}
function ls(e, t) {
	e.before(t);
}
function us(e) {
	e.remove();
}
function ds(e) {
	return e.nodeValue;
}
function fs(e, t) {
	return e.getAttribute(t);
}
function ps(e, t) {
	e.removeAttribute(t);
}
function ms(e, t) {
	return e.hasAttribute(t);
}
function hs(e, t) {
	e.innerHTML = t;
}
function gs(e, t) {
	return document.importNode(e, t);
}
function _s(e, t, n, r) {
	e.addEventListener(t, n, r);
}
function ec(e, t, n) {
	e.classList.toggle(t, n);
}
// node_modules/svelte/src/internal/client/error-handling.js
function tc(e) {
	var t = G;
	if (t === null) return e;
	if (!(t.f & 32768) && !(t.f & 4)) throw e;
	nc(e, t);
}
function nc(e, t) {
	if (e === pt) throw e;
	if (!(t !== null && t.f & 16384)) {
		for (; t !== null;) {
			if (t.f & 128 && !(t.f & 33570816)) {
				if (!(t.f & 32768)) throw e;
				try {
					t.b.error(e);
					return;
				} catch (t) {
					e = t;
				}
			}
			t = t.parent;
		}
		throw e;
	}
}
// node_modules/svelte/src/internal/client/reactivity/effects.js
function rc(e) {
	G === null && (W === null && function(e) {
		throw Error("https://svelte.dev/e/effect_orphan");
	}(e), function() {
		throw Error("https://svelte.dev/e/effect_in_unowned_derived");
	}()), pl && function(e) {
		throw Error("https://svelte.dev/e/effect_in_teardown");
	}(e);
}
function ic(e, t) {
	var n = G;
	n !== null && n.f & 8192 && (e |= fe);
	var r = {
		ctx: A,
		deps: null,
		dv: null,
		edges: null,
		nodes: null,
		f: e | ue | 512,
		first: null,
		fn: t,
		last: null,
		next: null,
		parent: n,
		b: n && n.b,
		prev: null,
		teardown: null,
		wv: 0,
		ac: null,
		r: or
	}, i = r;
	if (e & 4) oi === null ? gi.ensure().schedule(r, ue) : oi.push(r);
	else if (t !== null) {
		try {
			nf(r);
		} catch (e) {
			throw tl(r), e;
		}
		i.edges === null && i.teardown === null && i.nodes === null && i.first === i.last && !(i.f & 524288) && (i = i.first, e & 16 && e & 65536 && i !== null && (i.f |= ge));
	}
	if (i !== null && (i.parent = n, n !== null && function(e, t) {
		var n = t.last;
		n === null ? t.last = t.first = e : (n.next = e, e.prev = n, t.last = e);
	}(i, n), W !== null && W.f & 2 && !(e & 64))) {
		var a = W;
		(a.effects ??= []).push(i);
	}
	return r;
}
function ac(e) {
	let t = ic(8, null);
	return k(t, le), t.teardown = e, t;
}
function oc(e) {
	rc("$effect");
	var t = G.f;
	if (!W && t & 32 && A !== null && !A.i) {
		var n = A;
		(n.e ??= []).push(e);
	} else return sc(e);
}
function sc(e) {
	return ic(4, e);
}
var cc = !1;
function lc(e) {
	gi.ensure();
	let t = ic(64 | _e, e);
	return (e = {}) => new Promise((n) => {
		e.outro ? il(t, () => {
			tl(t), n(void 0);
		}) : (tl(t), n(void 0));
	});
}
function uc(e) {
	return ic(4, e);
}
function dc(e, t = 0) {
	return ic(8 | t, e);
}
function U(e, t = [], n = [], r = []) {
	(function(e, t, n, r) {
		r(t.map(ar() ? cr : lr));
	})(r, t, n, (t) => {
		ic(8, () => {
			e(...t.map(J));
		});
	});
}
function fc(e, t = 0) {
	return ic(16 | t, e);
}
function pc(e, t = 0) {
	return ic(ce | t, e);
}
function mc(e) {
	return ic(32 | _e, e);
}
function hc(e) {
	var t = e.teardown;
	if (t !== null) {
		e.teardown = null;
		let n = pl, r = ml, i = N, a = W;
		hl(!0), tu(null);
		try {
			t.call(null);
		} catch (t) {
			nc(t, e.parent);
		} finally {
			hl(n, r), ei(i), tu(a);
		}
	}
}
function gc(e, t = !1, n = null) {
	var r = n === null ? e.first : n.next;
	for (n === null && (e.first = e.last = null); r !== null;) {
		var i = r.next;
		r.f & 64 ? (n !== null && rl(r), el(r)) : tl(r, t), r = i;
	}
}
function _c(e) {
	for (var t = e.first; t !== null;) {
		var n = t.next;
		t.f & 64 ? (rl(t), el(t)) : t.f & 32 || tl(t), t = n;
	}
}
function el(e) {
	e.parent = e.prev = e.next = null, function(e) {
		for (let t = hi.length - 1; t >= 0; t--) e.wv >= hi[t] && mi[t].push(e);
	}(e);
}
function tl(e, t = !0) {
	var n = !1;
	try {
		(t || e.f & 262144) && e.nodes !== null && e.nodes.end !== null && (nl(e.nodes.start, e.nodes.end), n = !0), e.f |= he, gc(e, t && !n), tf(e);
		var r = e.nodes && e.nodes.t;
		if (r !== null) for (let e of r) e.stop();
		hc(e);
	} finally {}
	e.f ^= he, e.f |= pe;
	var i = e.parent;
	i !== null && i.first !== null && rl(e), e.next = e.prev = e.teardown = e.ctx = e.deps = e.dv = e.edges = e.fn = e.nodes = e.ac = e.b = e.r = null;
}
function nl(e, t) {
	for (; e !== null;) {
		var n = e === t ? null : /* @__PURE__ */ mo(e);
		us(e), e = n;
	}
}
function rl(e) {
	var t = e.parent, n = e.prev, r = e.next;
	n !== null && (n.next = r), r !== null && (r.prev = n), t !== null && (t.first === e && (t.first = r), t.last === e && (t.last = n));
}
function il(e, t, n = !0) {
	var r = [];
	e.f |= 256, al(e, r, !0);
	var i = () => {
		n && tl(e), t && t();
	}, a = r.length;
	if (a > 0) {
		var o = N, s = () => {
			if (!--a) {
				var e = N;
				try {
					o && (o.derived_cache.clear(), ei(o)), i();
				} finally {
					o && ei(e);
				}
			}
		};
		for (var c of r) c.out(s);
	} else i();
}
function al(e, t, n) {
	if (!(e.f & 8192)) {
		e.f ^= fe;
		var r = e.nodes && e.nodes.t;
		if (r !== null) for (let e of r) (e.is_global || n) && t.push(e);
		for (var i = e.first; i !== null;) {
			var a = i.next;
			if (!(i.f & 33554496)) {
				var o = !!(i.f & 65536) || !!(i.f & 32) && !!(e.f & 16);
				al(i, t, o ? n : !1);
			}
			i = a;
		}
	}
}
function ol(e) {
	if (e.f & 8448) {
		var t = (e.f & et) === 0;
		t && (e.f &= -257), sl(e, !0, t);
	}
}
function sl(e, t, n) {
	e.f &= ~fe, e.f & 1024 || gi.ensure().schedule(e, de);
	for (var r = e.first; r !== null;) {
		var i = r.next, a = !!(r.f & 65536) || !!(r.f & 32);
		r.f & 33554752 || sl(r, a ? t : !1, n), r = i;
	}
	var o = e.nodes && e.nodes.t;
	if (n && o !== null) for (let e of o) (e.is_global || t) && e.in();
}
function cl(e, t) {
	if (e.nodes) try {
		for (var n = e.nodes.start, r = e.nodes.end; n !== null;) {
			var i = n === r ? null : /* @__PURE__ */ mo(n);
			cs(t, n), n = i;
		}
	} finally {}
}
// node_modules/svelte/src/internal/client/legacy.js
var ll = null, ul = !1;
function dl() {
	ul || (ul = !0, _s(document, "reset", (e) => {
		Promise.resolve().then(() => {
			if (!e.defaultPrevented) for (let t of e.target.elements) t[dt]?.();
		});
	}, { capture: !0 }));
}
// node_modules/svelte/src/internal/client/dom/elements/bindings/shared.js
function fl(e) {
	var t = W, n = G;
	tu(null), nu(null);
	try {
		return e();
	} finally {
		tu(t), nu(n);
	}
}
// node_modules/svelte/src/internal/client/runtime.js
var pl = !1, ml = 0;
function hl(e, t = su) {
	pl = e, ml = t;
}
var gl = {
	v: void 0,
	wv: 0,
	e: !1,
	assigned: !1
}, W = null, _l = null, eu = !1;
function tu(e) {
	W = e;
}
var G = null;
function nu(e) {
	G = e;
}
var ru = null;
function iu(e) {
	W !== null && (W.f & 2097152 || W.f & 2) && (ru ??= /* @__PURE__ */ new Set()).add(e);
}
var K = null, q = 0, au = null, ou = null, su = 1, cu = 0, lu = cu;
function uu(e) {
	lu = e;
}
var du = 0, fu = null, pu = 0;
function mu() {
	du !== 0 && (fu?.clear(), pu++);
}
function hu() {
	du = 0, fu = null;
}
function gu(e = !1) {
	return e || mu(), ++su;
}
function _u(e) {
	return P === null ? (fr(e), e.wv) : e.f & 2 ? pr(e).wv : (P.get(e) ?? e).wv;
}
function ed(e, t, n = null) {
	if (e !== null) {
		du !== 0 && P !== null && (du += t.length) > 1e5 && (fu ??= /* @__PURE__ */ new Map());
		for (var r = 0; r < t.length; r++) {
			var i = _u(e[r]);
			if (id(n)) return !0;
			if (i !== t[r]) return !1;
		}
	}
	return !0;
}
function td(e, t, n = null, r = null) {
	if (e !== null) for (var i = 0; i < e.length; i++) {
		if (id(n)) return !1;
		var a = e[i];
		if (a.f & 2) {
			var o = a;
			if (P === null ? fr(a) : o = pr(a), id(n)) return !1;
			if (o.wv > t) {
				if (o === a ? a.f & 67108864 : !("dv" in o)) return !0;
				if (r === null) r = /* @__PURE__ */ new Set();
				else if (r.has(o)) continue;
				if (td(o.deps, t, n, r)) return !0;
				r.add(o);
			}
		} else if (_u(a) > t) return !0;
	}
	return !1;
}
function nd(e) {
	return !!(e.f & 4194320) && F?.get_record(e) || e;
}
function rd(e) {
	var t = e.f & 2 ? e.parent : e;
	return id(t) ? null : t;
}
function id(e) {
	return e !== null && !!(e.f & 16384);
}
function ad(e) {
	var t = e.f;
	if (!(t & 6144)) return !1;
	if ((t & 67110912) == 2048) return !0;
	var n = rd(e);
	if (t & 67108864) {
		if (td(e.deps, e.wv, n)) return !0;
	} else {
		var r = nd(e), i = r.deps, a = r.dv;
		if (a === null) return !0;
		if (P === null) {
			var o = du !== 0, s = pu;
			if (o && (du += a.length) > 1e5 && (fu ??= /* @__PURE__ */ new Map(), !(t & 512) && fu.get(e) === null)) return !1;
			if (!ed(i, a, n)) return !0;
			o && (t & 514) == 2 && s === pu && !id(n) && fu?.set(e, null);
		} else if (!ed(i, a, n)) return !0;
	}
	return id(n) || t & 512 && k(e, le), !1;
}
function od(e, t, n) {
	var r = e.reactions;
	if (r !== null && !(ru !== null && ru.has(e))) for (var i = n === void 0 ? ue : de, a = 0; a < r.length; a++) {
		var o = r[a];
		if (o.f & 2) {
			var s = o;
			if ((n ??= /* @__PURE__ */ new Set()).has(s)) continue;
			n.add(s), od(s, t, n);
		} else t === o && gi.ensure().schedule(t, i);
	}
}
var sd = null;
function cd(e) {
	var t = K, n = q, r = au, i = ou, a = W, o = _l, s = ru, c = A, l = eu, u = lu, d = e.f;
	K = null, q = 0, ou = au = null, W = d & 96 ? null : e, ru = null, _l = e, tr(e.ctx), eu = !1, lu = ++cu;
	var f = sd;
	sd = null;
	try {
		e.f |= tt;
		var p = (0, e.fn)();
		if (e.f |= me, ld(e, d, p, !1), ar() && ou !== null && !eu && (K !== null || q > 0) && !(e.f & 6146)) for (var m = 0; m < ou.length; m++) od(ou[m], e);
		return a !== null && a !== e && ou !== null && (i === null ? i = ou : i.push(...ou)), p;
	} catch (t) {
		var h = t;
		try {
			h = tc(t);
		} finally {
			ld(e, d, h, h === t);
		}
		return h;
	} finally {
		if (sd?.signal, o !== null && o !== e) {
			if (cu++, o.deps !== null) for (let e = 0; e < n; e += 1) o.deps[e].rv = cu;
			if (t !== null) for (let e of t) e.rv = cu;
		}
		e.f ^= tt, K = t, q = n, au = r, ou = i, W = a, _l = o, ru = s, tr(c), eu = l, lu = u, sd = f;
	}
}
function ld(e, t, n, r) {
	var i = e.deps, a = q + (K === null ? 0 : K.length), o = e.dv;
	if (!(e.f & 16384)) {
		if (t & 2 && pl) {
			for (var s = 0, c = 0; c < a; c++) {
				var l = c < q ? i[c] : K[c - q];
				s = Math.max(s, sf(l));
			}
			gl = {
				v: n,
				wv: s,
				e: r,
				assigned: (t & it) !== 0
			};
		} else if (t & 2 && P === null && hr !== null && hr.next !== null && fd(e, t), K === null && P === null && o !== null && a === i?.length && e.edges === i && !(t & 4194320)) {
			for (var u = 0; u < a; u++) o[u] = i[u].wv;
			o.length !== a && (o.length = a), t & 2 && ud(e, n, r);
		} else dd(e, t, a, n, r);
	}
}
function ud(e, t, n) {
	var r = e.f & ~it;
	(n || r & 8388608 || !e.equals(t)) && (e.v = t, e.wv = gu(!0), r = n ? r | rt : r & ~rt), e.f = r, er(e);
}
function dd(e, t, n, r, i) {
	var a = !(t & 4194304) && (t & 32784) != 32784 ? !1 : F !== null && F === M;
	if (P !== null && t & 2) {
		var o = P.get(e);
		o !== void 0 && o.wv !== e.wv && (a = !0);
	}
	var s = e.deps, c = s;
	(K !== null || q !== s?.length) && (c = q === 0 ? K : s.slice(0, q).concat(K ?? []));
	for (var l = !a && P === null && e.dv !== null ? e.dv : [], u = 0; u < n; u++) {
		var d = c[u];
		l[u] = pd(d), P !== null && t & 2 && (l[u] !== d.wv || (d.f & 1026) == 2) && (a = !0);
	}
	l.length !== n && (l.length = n), !a && P !== null && t & 2 && fd(e, t);
	var f = a || hd(e), p = W !== null && !eu && !!(e.f & 512), m = e.edges;
	if (a && m !== null) {
		if (K !== null) {
			e.edges = m = m.slice();
			for (d of K) x.call(m, d) || (m.push(d), p && (d.reactions ??= []).push(e));
		}
	} else if (!f && m === s) {
		if (m !== null) for (u = q; u < m.length; u++) ef(e, m[u]);
		if (p && K !== null) for (d of K) (d.reactions ??= []).push(e);
		e.edges = c;
	} else {
		var h = new Set(c);
		if (f) for (var g = hr; g !== null; g = g.next) for (d of g.records?.get(e)?.deps ?? []) h.add(d);
		var _ = f ? Array.from(h) : c;
		for (d of m ?? []) h.delete(d) || ef(e, d);
		if (p) for (d of h) (d.reactions ??= []).push(e);
		e.edges = _;
	}
	if (a) {
		var v = F;
		(v.records ??= /* @__PURE__ */ new Map()).set(e, t & 2 ? {
			deps: c,
			dv: l,
			v: r,
			e: i,
			wv: function(e, t, n, r) {
				return e.wv;
			}(e, v, r, i),
			ac: sd
		} : {
			deps: c,
			dv: l,
			ac: sd
		});
	} else e.deps = c, e.dv = l, t & 2 && (ud(e, r, i), F?.records?.delete(e));
}
function fd(e, t) {
	var n = e.dv;
	if (!(n === null || n.length === 0 || t & 67108864)) for (var r, i = hr; i !== null; i = i.next) i !== F && !i.records?.has(e) && (r ??= {
		deps: e.deps,
		dv: n.slice(),
		v: e.v,
		wv: e.wv,
		e: (t & rt) !== 0
	}, (i.records ??= /* @__PURE__ */ new Map()).set(e, r));
}
function pd(e) {
	if (P === null) return e.wv;
	if (e.f & 2) {
		var t = ri.get(e);
		return t === void 0 ? au?.get(e) ?? -1 : t.wv;
	}
	return (P.get(e) ?? e).wv;
}
function md(e, t) {
	if (e.deps = t.deps, e.dv = e.f & 2 ? t.dv.slice() : t.dv, e.f & 2) {
		var n = e;
		n.v = t.v, n.wv = t.wv, n.f = (t.e ? n.f | rt : n.f & ~rt) & ~it, er(n);
	}
	e.ac = t.ac ?? null, t.ac = null;
}
function hd(e) {
	for (var t = hr; t !== null; t = t.next) if (t.records?.has(e)) return !0;
	return !1;
}
function gd(e) {
	var t = e.edges, n = e.deps;
	if (!(t === n || hd(e))) {
		for (var r of t) n !== null && x.call(n, r) || ef(e, r);
		e.edges = n;
	}
}
function _d(e, t) {
	var n = e.reactions ??= [];
	x.call(n, t) || n.push(t);
}
function ef(e, t) {
	let n = t.reactions;
	if (n !== null) {
		var r = ee.call(n, e);
		if (r !== -1) {
			var i = n.length - 1;
			i === 0 ? n = t.reactions = null : (n[r] = n[i], n.pop());
		}
	}
	if (n === null && t.f & 2 && (K === null || !x.call(K, t))) {
		var a = t;
		a.f & 512 && (a.f ^= 512, ri?.delete(a)), a.v !== T && er(a), function(e) {
			if (e.effects !== null) for (let t of e.effects) (t.teardown || t.f & 0x8000000) && (t.teardown?.(), t.fn !== null && (t.teardown = oe), tf(t), gc(t));
		}(a), tf(a);
	}
}
function tf(e) {
	var t = e.edges;
	if (t !== null) for (var n = 0; n < t.length; n++) ef(e, t[n]);
}
function nf(e) {
	var t = e.f;
	if (!(t & 16384)) {
		k(e, le);
		var n = G;
		G = e;
		try {
			if (t & 16777232 ? _c(e) : gc(e), hc(e), e.f & 16384) return;
			var r = cd(e);
			e.teardown = typeof r == "function" ? r : null, t & 96 || (e.wv = su);
		} finally {
			G = n;
		}
	}
}
async function rf() {
	await Promise.resolve(), function(e) {
		return _i(e);
	}();
}
function J(e) {
	var t = e.f, n = !!(t & 2), r = !1;
	ll?.add(e);
	var i = null;
	if (W !== null && !eu && !(G !== null && G.f & 16384) && (ru === null || !ru.has(e))) {
		r = n && !(e.f & 512) && !!(W.f & 512);
		var a = W.deps;
		if (W.f & 2097152) e.rv < cu && (e.rv = cu, K === null && a !== null && a[q] === e ? q++ : K === null ? K = [e] : K.push(e));
		else {
			i = W;
			var o = W.edges;
			o !== null && x.call(o, e) || (W.edges = o === null ? [e] : [...o, e]), _d(e, W);
		}
	}
	if (pl) {
		var s = of(e);
		if (s !== void 0) {
			if (s.e) throw s.v;
			return s.v;
		}
	}
	var c;
	if (n) {
		var l = e, u = (l.f & me) === 0;
		if (r && (l.f |= 512), !(t & 512) && !u && du === 0) {
			du = 1;
			try {
				P === null ? fr(l) : c = pr(l);
			} finally {
				hu();
			}
		} else P === null ? fr(l) : c = pr(l);
		if (c !== void 0 && !(l.f & 512) && W !== null && !eu && W.f & 2097152) {
			var d = (au ??= /* @__PURE__ */ new Map()).get(l);
			au.set(l, d === void 0 || d === c.wv ? c.wv : -1);
		}
		r && !u && (mr(l), af(l));
	} else P !== null && (c = P.get(e));
	if (i !== null && function(e, t, n) {
		var r = nd(e), i = r.deps;
		r.dv === null || i !== null && x.call(i, t) || (r.deps = i === null ? [t] : [...i, t], r.dv.push(n));
	}(i, e, c === void 0 ? e.wv : c.wv), c !== void 0 && c !== e) {
		if (c.e) throw c.v;
		return c.v;
	}
	if (e.f & 8388608) throw e.v;
	return e.v;
}
function af(e) {
	if (e.f |= 512, e.edges !== null) for (let t of e.edges) _d(t, e), t.f & 2 && !(t.f & 512) && (mr(t), af(t));
}
function of(e) {
	var t = e.wv > ml ? void 0 : N?.reverted_values.get(e);
	if (!(e.f & 2)) return t;
	var n = e, r = (N ?? ti()).derived_cache, i = r.get(n);
	if (i !== void 0) return i;
	var a = t ?? P?.get(n), o = a === void 0 ? (n.f & it) !== 0 : a.assigned, s = a === void 0 && !o ? n.dv : null, c = n.deps ?? [], l = o || s !== null, u = s?.length ?? c.length;
	a ??= {
		v: n.v,
		wv: n.wv,
		e: (n.f & rt) !== 0,
		assigned: (n.f & it) !== 0
	};
	for (var d = 0; l && d < u; d++) {
		var f = sf(c[d]);
		l = s === null ? f <= a.wv : f === s[d];
	}
	return l ? i = a : (dr(n), i = gl, a.wv < i.wv && !a.e && !i.e && n.equals.call(a, i.v) && (i.wv = a.wv)), r.set(n, i), i;
}
function sf(e) {
	return (of(e) ?? P?.get(e) ?? e).wv;
}
function cf(e) {
	var t = eu;
	try {
		return eu = !0, e();
	} finally {
		eu = t;
	}
}
[.../* @__PURE__ */ "allowfullscreen.async.autofocus.autoplay.checked.controls.default.disabled.formnovalidate.indeterminate.inert.ismap.loop.multiple.muted.nomodule.novalidate.open.playsinline.readonly.required.reversed.seamless.selected.webkitdirectory.defer.disablepictureinpicture.disableremoteplayback".split(".")];
var lf = ["touchstart", "touchmove"];
function uf(e) {
	return lf.includes(e);
}
// node_modules/svelte/src/internal/client/dom/elements/events.js
var df = Symbol("events"), ff = Symbol("propagation stopped at"), pf = /* @__PURE__ */ new Set(), mf = /* @__PURE__ */ new Set();
function hf(e, t, n, r = {}) {
	var i = or != null;
	function a(...e) {
		if (i) return fl(() => n?.apply(this, e));
		var a = e[0];
		if (r.capture || ip.call(t, a), r.capture || a[ff] !== t) return fl(() => n?.call(this, a));
	}
	return _s(t, e, a, r), a;
}
function gf(e, t, n, r, i) {
	var a = {
		capture: r,
		passive: i
	}, o = hf(e, t, n, a);
	or == null && (t === document.body || t === window || t === document || t instanceof HTMLMediaElement) && ac(() => {
		{
			let n = t, r = e, i = o, s = a;
			n.removeEventListener(r, i, s);
		}
	});
}
function Y(e, t, n) {
	(t[df] ??= {})[e] = n;
}
function _f(e) {
	for (var t = 0; t < e.length; t++) pf.add(e[t]);
	for (var n of mf) n(e);
}
var ep = /* @__PURE__ */ new Map();
function tp(e) {
	var t = /* @__PURE__ */ new Set(), n = (n) => {
		for (var r = 0; r < n.length; r++) {
			var i = n[r];
			if (!t.has(i)) {
				t.add(i);
				var a = uf(i);
				for (let t of [e, document]) {
					var o = ep.get(t);
					o === void 0 && (o = /* @__PURE__ */ new Map(), ep.set(t, o));
					var s = o.get(i);
					s === void 0 ? (t.addEventListener(i, ip, { passive: a }), o.set(i, 1)) : o.set(i, s + 1);
				}
			}
		}
	};
	return n(S(pf)), mf.add(n), () => {
		for (var r of t) for (let t of [e, document]) {
			var i = ep.get(t), a = i.get(r);
			--a == 0 ? (t.removeEventListener(r, ip), i.delete(r), i.size === 0 && ep.delete(t)) : i.set(r, a);
		}
		mf.delete(n);
	};
}
var np = null, rp = !1;
function ip(e) {
	var t = this, n = e.cancelBubble;
	if (!(n && e[ff] === t)) {
		n || delete e[ff];
		var r = t.ownerDocument, i = e.type, a = e.composedPath?.() || [], o = a[0] || e.target;
		np = e, rp || (rp = !0, setTimeout(() => {
			rp = !1, np = null;
		}));
		var s = 0, c = np === e && e[df];
		if (c) {
			var l = a.indexOf(c);
			if (l !== -1 && (t === document || t === window)) {
				e[df] = t;
				return;
			}
			var u = a.indexOf(t);
			if (u === -1) return;
			l <= u && (s = l);
		}
		if ((o = a[s] || e.target) !== t) {
			C(e, "currentTarget", {
				configurable: !0,
				get() {
					return o || r;
				}
			});
			var d = W, f = G;
			tu(null), nu(null);
			try {
				for (var p, m = []; o !== null && o !== t;) {
					try {
						var h = o[df]?.[i];
						h == null || o.disabled && e.target !== o || h.call(o, e);
					} catch (e) {
						p ? m.push(e) : p = e;
					}
					if (e.cancelBubble) {
						n || (e[ff] = t);
						break;
					}
					s++, o = s < a.length ? a[s] : null;
				}
				if (p) {
					for (let e of m) queueMicrotask(() => {
						throw e;
					});
					throw p;
				}
			} finally {
				o = null, e[df] = t, delete e.currentTarget, tu(d), nu(f);
			}
		}
	}
}
// node_modules/svelte/src/internal/client/dom/reconciler.js
var ap = globalThis?.window?.trustedTypes && /* @__PURE__ */ globalThis.window.trustedTypes.createPolicy("svelte-trusted-html", { createHTML: (e) => e });
function op(e) {
	var t, n = _o("template");
	return hs(n, (t = e.replaceAll("<!>", "<!---->"), ap?.createHTML(t) ?? t)), n.content;
}
// node_modules/svelte/src/internal/client/dom/template.js
function sp(e, t) {
	var n = G;
	n.nodes === null && (n.nodes = {
		start: e,
		end: t,
		a: null,
		t: null
	});
}
/*#__NO_SIDE_EFFECTS__*/
function X(e, t) {
	var n = !!(t & 1), r, i = !e.startsWith("<!>");
	return () => {
		if (E) return sp(D, null), D;
		r === void 0 && (r = op(i ? e : "<!>" + e), n || (r = /* @__PURE__ */ R(r)));
		var t = gs(r, !0);
		return n ? sp(/* @__PURE__ */ R(t), os(t)) : sp(t, t), t;
	};
}
/*#__NO_SIDE_EFFECTS__*/
function cp(e, t, n = "svg") {
	var r = !e.startsWith("<!>"), i = !!(t & 1), a = `<${n}>${r ? e : "<!>" + e}</${n}>`, o;
	return () => {
		if (E) return sp(D, null), D;
		if (!o) {
			var e = /* @__PURE__ */ R(op(a));
			if (i) for (o = es(); /* @__PURE__ */ R(e);) cs(o, /* @__PURE__ */ R(e));
			else o = /* @__PURE__ */ R(e);
		}
		var t = gs(o, !0);
		return i ? sp(/* @__PURE__ */ R(t), os(t)) : sp(t, t), t;
	};
}
/*#__NO_SIDE_EFFECTS__*/
function lp(e, t) {
	return /* @__PURE__ */ cp(e, t, "svg");
}
function up() {
	if (E) return sp(D, null), D;
	var e = es(), t = ts(""), n = po();
	return cs(e, t), cs(e, n), sp(t, n), e;
}
function Z(e, t) {
	if (E) {
		var n = G;
		n.f & 32768 && n.nodes.end !== null || (n.nodes.end = D), nn();
	} else e !== null && ls(e, t);
}
// node_modules/svelte/src/internal/client/dom/blocks/boundary.js
var dp = ge | _e, fp = class {
	parent;
	is_pending = !1;
	transform_error;
	#e;
	#t = E ? D : null;
	#n;
	#r;
	#i;
	#a = null;
	#o = null;
	#s = null;
	#c = null;
	local_pending_count = 0;
	#l = [];
	effect_pending = null;
	effect_pending_subscriber = null;
	constructor(e, t, n, r) {
		this.#e = e, this.#n = t, this.#r = (e) => {
			var t = G;
			t.b = this, t.f |= 128, n(e);
		}, this.parent = G.b, this.transform_error = r ?? this.parent?.transform_error ?? ((e) => e), this.#i = fc(() => {
			if (E) {
				let e = on(this.#t);
				if (nn(), e.startsWith("[?")) {
					let t = JSON.parse(e.slice(2));
					this.#d(t);
				} else this.#u();
			} else this.#m();
		}, dp), E && (this.#e = D);
	}
	#u() {
		var e = E;
		try {
			this.#a = mc(() => this.#r(this.#e));
		} catch (t) {
			e && en(!0), this.error(t);
		}
	}
	#d(e) {
		let t = this.#n.failed, { reset: n, invoke_onerror: r } = this.#f(e);
		hn(r), t && (this.#s = mc(() => {
			t(this.#e, () => e, () => n);
		}));
	}
	#f(e) {
		var t = !1, n = !1;
		let r = () => {
			this.#p() || (t ? _t() : (t = !0, n && fn(), this.#s !== null && il(this.#s, () => {
				this.#s = null;
			}), this.#h(() => {
				this.#m();
			})));
		};
		return {
			reset: r,
			invoke_onerror: () => {
				if (!this.#p()) try {
					n = !0, this.#n.onerror?.(e, r), n = !1;
				} catch (e) {
					nc(e, this.#i && this.#i.parent);
				}
			}
		};
	}
	#p() {
		return (this.#i.f & (pe | he)) !== 0;
	}
	#m() {
		try {
			this.local_pending_count = 0, this.#a = mc(() => {
				this.#r(this.#e);
			}), gi.ensure();
		} catch (e) {
			this.error(e);
		}
	}
	defer_effect(e) {
		this.#l.push(e);
	}
	#h(e) {
		var t = G, n = W, r = A;
		nu(this.#i), tu(this.#i), tr(this.#i.ctx);
		try {
			return gi.ensure().with_view(e);
		} finally {
			nu(t), tu(n), tr(r);
		}
	}
	is_ready(e) {
		return e.is_boundary_ready(this.#a);
	}
	reveal() {
		if (this.is_pending = !1, this.#o && il(this.#o, () => {
			this.#o = null;
		}), this.#c) try {
			ls(this.#e, this.#c), this.#c = null;
		} finally {}
	}
	queue_effects(e) {
		for (let t of this.#l) k(t, ue), e.push(t);
		this.#l.length = 0;
	}
	update_effect_pending(e) {}
	error(e) {
		throw e;
	}
};
function Q(e, t) {
	var n = t == null ? "" : typeof t == "object" ? `${t}` : t;
	n !== (e[ut] ??= ds(e)) && (e[ut] = n, function(e, t) {
		e.nodeValue = t;
	}(e, `${n}`));
}
function pp(e, { target: t, anchor: n, props: r = {}, events: i, context: a, intro: o = !0, transformError: s, renderer: c }) {
	var l = void 0, u = lc(() => {
		var o = n ?? cs(t, po());
		new fp(o, { pending: () => {} }, (t) => {
			nr({});
			var n = A;
			if (a && (n.c = a), i && (r.$$events = i), E && sp(t, null), l = e(t, r) || ir(), E && (G.nodes.end = D, D === null || is(D) !== 8 || ds(D) !== "]")) throw gt(), pt;
			rr();
		}, s);
		var u = c ? null : tp(t);
		return () => {
			if (u?.(), o !== n) {
				var e = ss(o);
				e && function(e, t) {
					return e.removeChild(t);
				}(e, o);
			}
		};
	});
	return mp.set(l, u), l;
}
var mp = /* @__PURE__ */ new WeakMap(), hp = class {
	anchor;
	#e = /* @__PURE__ */ new Map();
	#t = /* @__PURE__ */ new Map();
	#n = /* @__PURE__ */ new Map();
	#r = /* @__PURE__ */ new Set();
	#i = !0;
	#a = null;
	constructor(e, t = !0) {
		this.anchor = e, this.#i = t, this.#a = or;
	}
	#o = (e) => {
		if (this.#e.has(e)) try {
			var t = this.#e.get(e), n = this.#t.get(t);
			if (n) ol(n), this.#r.delete(t);
			else {
				var r = this.#n.get(t);
				r && (this.#t.set(t, r.effect), this.#n.delete(t), us(os(r.fragment)), ls(this.anchor, r.fragment), n = r.effect, n.f &= ~et, ol(n));
			}
			this.#s(e);
			for (let [e, r] of this.#t) {
				if (e === t || this.#r.has(e)) continue;
				let i = () => {
					if (Array.from(this.#e.values()).includes(e)) {
						var t = es();
						cl(r, t), r.f |= et, ol(r), cs(t, po()), this.#n.set(e, {
							effect: r,
							fragment: t
						});
					} else tl(r);
					this.#r.delete(e), this.#t.delete(e);
				};
				this.#i || !n ? (this.#r.add(e), il(r, i, !1)) : i();
			}
		} finally {}
	};
	#s = (e) => {
		for (let t of this.#e.keys()) t !== e && t.linked || this.#e.delete(t);
		let t = Array.from(this.#e.values());
		for (let [e, n] of this.#n) t.includes(e) || (tl(n.effect), this.#n.delete(e));
	};
	ensure(e, t) {
		var n = M, r = go();
		if (t && !this.#t.has(e) && !this.#n.has(e)) {
			if (r) {
				var i = es(), a = po();
				cs(i, a);
				var o = mc(() => t(a));
				o.f |= et, n.unskip_new_effect(o), this.#n.set(e, {
					effect: o,
					fragment: i
				});
			} else this.#t.set(e, mc(() => t(this.anchor)));
		}
		if (this.#e.set(n, e), E && (this.anchor = D), r) {
			for (let [t, r] of this.#t) t === e ? n.unskip_effect(r) : n.skip_effect(r);
			for (let [t, r] of this.#n) t === e ? n.unskip_effect(r.effect) : n.skip_effect(r.effect);
			n.oncommit(this.#o), n.ondiscard(this.#s);
		} else if (this.#o(n), n !== null && n.has_skipped_branches) {
			var s = this.#t.get(e);
			s !== void 0 && n.unskip_effect(s);
		}
	}
};
// node_modules/svelte/src/internal/client/dom/blocks/if.js
function $(e, t, n = !1) {
	var r;
	E && (r = D, nn());
	var i = new hp(e);
	function a(e, t) {
		if (E) {
			var n = on(r);
			if (e !== parseInt(n.substring(1))) {
				var a = an();
				tn(a), i.anchor = a, en(!1), i.ensure(e, t), en(!0);
				return;
			}
		}
		i.ensure(e, t);
	}
	fc(() => {
		var e = !1;
		t((t, n = 0) => {
			e = !0, a(n, t);
		}), e || a(-1, null);
	}, n ? ge : 0);
}
// node_modules/svelte/src/internal/client/dom/blocks/key.js
var gp = Symbol("NaN");
function _p(e, t, n) {
	E && nn();
	var r = new hp(e), i = !ar();
	fc(() => {
		var e = t();
		e !== e && (e = gp), i && typeof e == "object" && e && (e = {}), r.ensure(e, n);
	});
}
// node_modules/svelte/src/internal/shared/attributes.js
var em = [..." 	\n\r\f\xA0\v﻿"];
function tm(e, t, n) {
	var r = e == null ? "" : "" + e;
	if (t && (r = r ? r + " " + t : t), n) {
		for (var i of Object.keys(n)) if (n[i]) r = r ? r + " " + i : i;
		else if (r.length) for (var a = i.length, o = 0; (o = r.indexOf(i, o)) >= 0;) {
			var s = o + a;
			(o === 0 || em.includes(r[o - 1])) && (s === r.length || em.includes(r[s])) ? r = (o === 0 ? "" : r.substring(0, o)) + r.substring(s + 1) : o = s;
		}
	}
	return r === "" ? null : r;
}
// node_modules/svelte/src/internal/client/dom/blocks/each.js
function nm(e, t, n) {
	for (var r = [], i = t.length, a, o = 0; o < i; o++) {
		let n = t[o];
		il(n, () => {
			if (a) {
				if (a.pending.delete(n), a.done.add(n), a.pending.size === 0) {
					var t = e.outrogroups;
					im(e, S(a.done)), t.delete(a), t.size === 0 && (e.outrogroups = null);
				}
			} else r.push(n);
		}, !1);
	}
	if (r.length === i) {
		var s = n !== null && e.pending.size === 0;
		if (s) {
			var c = n, l = ss(c);
			ho(l), cs(l, c), e.items.clear();
		}
		im(e, t, !s);
	} else {
		a = {
			pending: new Set(t),
			done: new Set(r)
		};
		for (let e of r) a.pending.delete(e);
		(e.outrogroups ??= /* @__PURE__ */ new Set()).add(a);
	}
}
function rm(e) {
	var t = /* @__PURE__ */ new Set();
	for (let n of e.pending.values()) for (let r of n) t.add(e.items.get(r).e);
	return t;
}
function im(e, t, n = !0) {
	for (var r = e.pending.size > 0 ? rm(e) : void 0, i = 0; i < t.length; i++) {
		var a = t[i];
		r?.has(a) ? (a.f |= et, cl(a, es()), ol(a), a !== e.effect.last && (mm(e, a.prev, a.next), mm(e, e.effect.last, a), mm(e, a, null))) : tl(t[i], n);
	}
}
function am(e, t) {
	if (e.outrogroups !== null) {
		for (let n of e.outrogroups) if (n.pending.has(t) || n.done.has(t)) return !0;
	}
	return !1;
}
var om = /* @__PURE__ */ new WeakMap(), sm = {};
function cm() {
	var e = om.get(or ?? sm);
	if (e) return e;
	var t = po();
	return om.set(or ?? sm, t), t;
}
function lm(e, t, n, r, i, a = null) {
	var o = e, s = /* @__PURE__ */ new Map();
	if (t & 4) {
		var c = e;
		o = E ? tn(/* @__PURE__ */ R(c)) : cs(c, po());
	}
	E && nn();
	var l = null, u = /* @__PURE__ */ lr(() => {
		var e = n();
		return b(e) ? e : e == null ? [] : S(e);
	}), d = /* @__PURE__ */ new Map(), f = 0;
	function p(e) {
		if (!(g.effect.f & 16384)) {
			try {
				if (g.pending.delete(e), f === 1) return;
				var n = J(u);
				g.fallback = l, dm(g, n, o, t, r), l !== null && (n.length === 0 ? l.f & 33554432 ? (l.f ^= et, pm(l, null, o)) : ol(l) : il(l, () => {
					l = null;
				}));
			} finally {}
			h();
		}
	}
	function m(e) {
		g.pending.delete(e), g.effect.f & 16384 || h();
	}
	function h() {
		for (var e, t = g.effect.last; t !== null;) {
			var n = t.prev;
			if (t.f & 32 && t !== l) {
				if (!(t.f & 33554432)) break;
				!(e ??= rm(g)).has(t) && !am(g, t) && tl(t);
			}
			t = n;
		}
	}
	var g = {
		effect: fc(() => {
			var e = ++f === 1, c = J(u), h = c.length;
			let g = !1;
			E && on(o) === "[!" != (h === 0) && (o = an(), tn(o), en(!1), g = !0);
			for (var _ = /* @__PURE__ */ new Set(), v = M, y = go() || !1, b = 0; b < h; b += 1) {
				E && is(D) === 8 && ds(D) === "]" && (o = D, g = !0, en(!1));
				var ee = c[b], x = r(ee, b), S = e ? null : s.get(x);
				S ? (S.v && _a(S.v, ee), S.i && _a(S.i, b), y && v.unskip_effect(S.e)) : (S = fm(s, e ? o : cm(), ee, x, b, i, t, n), e || (S.e.f |= et), y && v.unskip_new_effect(S.e), s.set(x, S)), _.add(x);
			}
			if (h === 0 && a && !l && (e ? l = mc(() => a(o)) : (l = mc(() => a(cm())), l.f |= et, y && v.unskip_new_effect(l))), y && l !== null && (h === 0 ? v.unskip_effect(l) : v.skip_effect(l)), h > _.size && function(e, t, n) {
				throw Error("https://svelte.dev/e/each_key_duplicate");
			}("", "", ""), E && h > 0 && tn(an()), !e || y) {
				if (d.set(v, _), y) {
					if (s.size !== _.size) for (let [e, t] of s) _.has(e) || v.skip_effect(t.e);
					v.oncommit(p), v.ondiscard(m);
				} else if (p(v), v !== null && v.has_skipped_branches) {
					for (let e of _) {
						var C = s.get(e);
						C !== void 0 && v.unskip_effect(C.e);
					}
					h === 0 && l !== null && v.unskip_effect(l);
				}
			}
			g && en(!0), J(u);
		}),
		flags: t,
		items: s,
		pending: d,
		outrogroups: null,
		fallback: l
	};
	E && (o = D);
}
function um(e) {
	for (; e !== null && !(e.f & 32);) e = e.next;
	return e;
}
function dm(e, t, n, r, i) {
	var a = !!(r & 8), o = t.length, s = e.items, c = um(e.effect.first), l, u = null, d, f = [], p = [], m, h, g, _;
	if (a) for (_ = 0; _ < o; _ += 1) m = t[_], h = i(m, _), (g = s.get(h).e).f & 33554432 || (g.nodes?.a?.measure(), (d ??= /* @__PURE__ */ new Set()).add(g));
	for (_ = 0; _ < o; _ += 1) {
		if (m = t[_], h = i(m, _), g = s.get(h).e, e.outrogroups !== null) for (let t of e.outrogroups) t.pending.delete(g), t.done.delete(g);
		if (g.f & 8192 && (ol(g), a && (g.nodes?.a?.unfix(), (d ??= /* @__PURE__ */ new Set()).delete(g))), g.f & 33554432) {
			if (g.f ^= et, a && g.nodes?.a?.unfix(), g === c) pm(g, null, n), ol(g);
			else {
				var v = u ? u.next : c;
				g === e.effect.last && (e.effect.last = g.prev), g.prev && (g.prev.next = g.next), g.next && (g.next.prev = g.prev), mm(e, u, g), mm(e, g, v), pm(g, v, n), ol(g), u = g, f = [], p = [], c = um(u.next);
				continue;
			}
		}
		if (g !== c) {
			if (l !== void 0 && l.has(g)) {
				if (f.length < p.length) {
					var y = p[0], b;
					u = y.prev;
					var ee = f[0], x = f[f.length - 1];
					for (b = 0; b < f.length; b += 1) pm(f[b], y, n);
					for (b = 0; b < p.length; b += 1) l.delete(p[b]);
					mm(e, ee.prev, x.next), mm(e, u, ee), mm(e, x, y), c = y, u = x, --_, f = [], p = [];
				} else l.delete(g), pm(g, c, n), mm(e, g.prev, g.next), mm(e, g, u === null ? e.effect.first : u.next), mm(e, u, g), u = g;
				continue;
			}
			for (f = [], p = []; c !== null && c !== g;) (l ??= /* @__PURE__ */ new Set()).add(c), p.push(c), c = um(c.next);
			if (c === null) continue;
		}
		g.f & 33554432 || f.push(g), u = g, c = um(g.next);
	}
	if (e.outrogroups !== null) {
		for (let t of e.outrogroups) t.pending.size === 0 && (im(e, S(t.done)), e.outrogroups?.delete(t));
		e.outrogroups.size === 0 && (e.outrogroups = null);
	}
	if (c !== null || l !== void 0) {
		var C = [];
		if (l !== void 0) for (g of l) g.f & 8192 || C.push(g);
		for (; c !== null;) !(c.f & 33562624) && c !== e.fallback && C.push(c), c = um(c.next);
		var w = C.length;
		if (w > 0) {
			var te = r & 4 && o === 0 ? n : null;
			if (a) {
				for (_ = 0; _ < w; _ += 1) {
					var ne = C[_].nodes?.a;
					ne?.measure(), ne?.capture_size();
				}
				for (_ = 0; _ < w; _ += 1) C[_].nodes?.a?.set_position();
				for (_ = 0; _ < w; _ += 1) C[_].nodes?.a?.set_transform();
			}
			nm(e, C, te);
		}
	}
	a && hn(() => {
		if (d !== void 0) for (g of d) g.nodes?.a?.apply();
	});
}
function fm(e, t, n, r, i, a, o, s) {
	var c = o & 1 ? o & 16 ? pa(n) : /* @__PURE__ */ ma(n, !1, !1) : null, l = o & 2 ? pa(i) : null;
	return {
		v: c,
		i: l,
		e: mc(() => (a(t, c ?? n, l ?? i, s), () => {
			e.delete(r);
		}))
	};
}
function pm(e, t, n) {
	if (e.nodes) for (var r = e.nodes.start, i = e.nodes.end, a = t && !(t.f & 33554432) ? t.nodes.start : n; r !== null;) {
		var o = /* @__PURE__ */ mo(r);
		if (ls(a, r), r === i) return;
		r = o;
	}
}
function mm(e, t, n) {
	t === null ? e.effect.first = n : t.next = n, n === null ? e.effect.last = t : n.prev = t;
}
// node_modules/svelte/src/internal/client/dom/blocks/html.js
function hm(e, t, n = !1, r = !1, i = !1, a = !1, o) {
	var s = e, c = "";
	if (n) {
		var l = e;
		E && (s = tn(/* @__PURE__ */ R(l)));
	}
	U(() => {
		var e = G;
		if (c === (c = t() ?? "")) E && nn();
		else if (n && !E) e.nodes = null, hs(l, c), c !== "" && sp(/* @__PURE__ */ R(l), os(l));
		else if (e.nodes !== null && (nl(e.nodes.start, e.nodes.end), e.nodes = null), c !== "") {
			if (E) {
				ds(D);
				for (var a = nn(), o = a; a !== null && (is(a) !== 8 || ds(a) !== "");) o = a, a = /* @__PURE__ */ mo(a);
				if (a === null) throw gt(), pt;
				sp(D, o), s = tn(a);
			} else {
				var u = _o(r ? "svg" : i ? "math" : "template", r ? mt : i ? ht : void 0);
				hs(u, c);
				var d = r || i ? u : u.content;
				if (sp(/* @__PURE__ */ R(d), os(d)), r || i) for (; /* @__PURE__ */ R(d);) ls(s, /* @__PURE__ */ R(d));
				else ls(s, d);
			}
		}
	});
}
// node_modules/svelte/src/internal/client/dom/elements/attachments.js
function gm(e, t) {
	var n = void 0, r;
	pc(() => {
		n !== (n = t()) && (r &&= (tl(r), null), n && (r = mc(() => {
			uc(() => n(e));
		})));
	});
}
// node_modules/svelte/src/internal/client/dom/elements/class.js
function _m(e, t, n, r, i, a) {
	var o = e[ct];
	if (E || o !== n || o === void 0) {
		var s = tm(n, r, a);
		E && s === fs(e, "class") || (s == null ? ps(e, "class") : t ? e.className = s : ns(e, "class", s)), e[ct] = n;
	} else if (a && i !== a) for (var c in a) {
		var l = !!a[c];
		(i == null || l !== !!i[c]) && ec(e, c, l);
	}
	return a;
}
// node_modules/svelte/src/internal/client/dom/elements/bindings/select.js
function eh(e, t) {
	t ? ms(e, "selected") || ns(e, "selected", "") : ps(e, "selected");
}
function th(e, t) {
	var n = e.__defaultValue, r = e.multiple, i = r ? n ?? [] : null;
	if (!r || b(i)) {
		var a = e.selectedIndex, o = t && r ? new Set(e.selectedOptions) : null;
		for (var s of e.options) {
			var c = ih(s);
			eh(s, r ? i.includes(c) : so(c, n));
		}
		if (t) {
			if (o !== null) for (s of e.options) {
				var l = o.has(s);
				s.selected !== l && (s.selected = l);
			}
			else e.selectedIndex !== a && (e.selectedIndex = a);
		}
	}
}
function nh(e, t, n = !1) {
	if (e.multiple) {
		if (t == null) return;
		if (!b(t)) return console.warn("https://svelte.dev/e/select_multiple_invalid_value"), void 0;
		for (var r of e.options) r.selected = t.includes(ih(r));
	} else {
		for (r of e.options) if (so(ih(r), t)) {
			r.selected = !0;
			return;
		}
		n && t === void 0 || (e.selectedIndex = -1);
	}
}
function rh(e) {
	var t = new MutationObserver((t) => {
		t.every(ah) || ("__defaultValue" in e && th(e, !1), "__value" in e && nh(e, e.__value));
	});
	t.observe(e, {
		childList: !0,
		subtree: !0,
		attributes: !0,
		attributeFilter: ["value"]
	}), ac(() => {
		t.disconnect();
	});
}
function ih(e) {
	return "__value" in e ? e.__value : e.value;
}
function ah(e) {
	if (e.target.closest("selectedcontent") !== null) return !0;
	if (e.type === "childList") {
		var t = [...e.addedNodes, ...e.removedNodes];
		return t.length > 0 && t.every((e) => e.nodeName === "SELECTEDCONTENT");
	}
	return !1;
}
// node_modules/svelte/src/internal/client/dom/elements/attributes.js
var oh = Symbol("is custom element"), sh = Symbol("is html"), ch = ft ? "link" : "LINK";
function lh(e) {
	if (E) {
		var t = !1, n = () => {
			if (!t) {
				if (t = !0, ms(e, "value")) {
					var n = e.value;
					dh(e, "value", null), e.value = n;
				}
				if (ms(e, "checked")) {
					var r = e.checked;
					dh(e, "checked", null), e.checked = r;
				}
			}
		};
		e[dt] = n, hn(n), dl();
	}
}
function uh(e, t) {
	var n = fh(e);
	n.value === (n.value = t ?? void 0) || or == null && typeof t == "string" && e.value === t || function(e, t) {
		e.value = t ?? "";
	}(e, t);
}
function dh(e, t, n, r) {
	var i = fh(e);
	if (!(E && (i[t] = fs(e, t), t === "src" || t === "srcset" || t === "href" && as(e) === ch))) {
		var a = i[t];
		a !== (i[t] = n) && (n == null ? ps(e, t) : typeof n != "string" && mh(e).has(t) ? e[t] = n : (!E || typeof n != "number" && typeof n != "boolean" || a !== String(n)) && ns(e, t, n));
	}
}
function fh(e) {
	return e[st] ??= {
		[oh]: as(e).includes("-"),
		[sh]: or == null && e.namespaceURI === "http://www.w3.org/1999/xhtml"
	};
}
var ph = /* @__PURE__ */ new Map();
function mh(e) {
	var t = fs(e, "is"), n = t || as(e), r = ph.get(n);
	if (r) return r;
	r = /* @__PURE__ */ new Set(), customElements && (t || n.includes("-")) && !customElements.get(t || n.toLowerCase()) || ph.set(n, r);
	for (var i, a = e, o = Element.prototype; o !== a;) {
		for (var s in i = te(a)) i[s].set && s !== "innerHTML" && s !== "textContent" && s !== "innerText" && r.add(s);
		a = ie(a);
	}
	return r;
}
// node_modules/svelte/src/internal/client/dom/elements/bindings/this.js
function hh(e, t) {
	return e === t || e?.[at] === t;
}
function gh(e = ir(), t, n, r) {
	var i = A.r, a = G;
	return uc(() => {
		var o, s;
		return dc(() => {
			o = s, s = r?.() || [], cf(() => {
				hh(n(...s), e) || (t(e, ...s), o && hh(n(...o), e) && t(null, ...o));
			});
		}), () => {
			let r = a;
			for (; r !== i && r.parent !== null && r.parent.f & 33554432;) r = r.parent;
			let o = () => {
				s && hh(n(...s), e) && t(null, ...s);
			}, c = r.teardown;
			r.teardown = () => {
				o(), c?.();
			};
		};
	}), e;
}
// node_modules/svelte/src/index-client.js
function _h(e) {
	A === null && ln("onMount"), oc(() => {
		let t = cf(e);
		if (typeof t == "function") return t;
	});
}
function eg(e) {
	A === null && ln("onDestroy"), _h(() => () => cf(e));
}
// node_modules/svelte/src/internal/disclose-version.js
(function() {
	if (co === void 0) {
		co = window;
		var e = Element.prototype, t = Node.prototype, n = Text.prototype;
		lo = w(t, "firstChild").get, uo = w(t, "nextSibling").get, ae(e) && (e[ct] = void 0, e[st] = null, e[lt] = void 0, e.__e = void 0), ae(n) && (n[ut] = void 0);
	}
})(), typeof window < "u" && ((globalThis.__svelte ??= {}).v ??= /* @__PURE__ */ new Set()).add("5");
// src/lib/model.ts
var tg = [
	"games",
	"pip",
	...n.slice(8, 13),
	...n.slice(1, 8),
	"life"
], ng = [
	"public",
	"private",
	"offline"
];
function rg(t) {
	switch (t) {
		case "falling": return e("Falling Garden");
		case "beat": return e("Bonnie’s Beat");
		case "mail": return e("Mars Mail");
		case "comet": return e("Comet Curling");
		case "seed": return e("One Seed of Life");
		case "life": return e("The Game of Life");
		case "games": return e("Pip’s games");
		case "pip": return "Pip the Bot";
		default: return u().find((e) => e.id === t)?.title ?? "";
	}
}
function ig(t) {
	switch (t) {
		case "public": return e("Public online");
		case "private": return e("Private online");
		case "offline": return e("Private offline");
	}
}
function ag(t) {
	switch (t) {
		case "public": return e("Anyone with the link can play. No profile or score is included.");
		case "private": return e("One signed-in friend. One use. Expires in 24 hours.");
		case "offline": return e("Play nearby without an account. Anyone with the code can play this board.");
	}
}
function og(t) {
	switch (t.kind) {
		case "choose": return e("Invite a friend");
		case "receive": return e("Join a game");
		case "pip": return "Pip the Bot";
		case "tips": return e("Pip’s game tips");
		case "ready": return e("Ready to play?");
		case "cancel": return e("Cancel invite");
		case "private": return ig("private");
		case "ticket": return ig(t.ticket.mode);
	}
}
function sg(e) {
	switch (e.kind) {
		case "ready": return e.back;
		case "private": return { kind: e.code ? "receive" : "choose" };
		case "cancel": return e.previous ? {
			kind: "ticket",
			ticket: e.previous
		} : {
			kind: "private",
			code: null
		};
		default: return { kind: "choose" };
	}
}
function cg(e) {
	return e.kind === "private" ? {
		kind: "private",
		code: e.code
	} : {
		kind: "ready",
		back: { kind: "receive" }
	};
}
// src/lib/Banner.svelte
var lg = /* @__PURE__ */ X("<div class=\"iv-art\" aria-hidden=\"true\"><span class=\"iv-ghost\"></span></div>"), ug = /* @__PURE__ */ X("<div class=\"iv-art\" aria-hidden=\"true\"></div>"), dg = /* @__PURE__ */ X("<option> </option>"), fg = /* @__PURE__ */ X("<label for=\"invite-game\"> </label> <select id=\"invite-game\"></select>", 1), pg = /* @__PURE__ */ X("<strong> </strong>"), mg = /* @__PURE__ */ X("<div class=\"iv-board\"><!> <div class=\"iv-info\"><!></div></div>");
function hg(r, i) {
	nr(i, !0);
	function a(e) {
		let t = u().find((e) => e.id === i.game);
		e.replaceChildren(c(i.game) ? d(i.game) : l(t?.id ?? "life"));
	}
	var o = mg(), s = z(o), f = (e) => {
		var n = lg(), r = z(n);
		hm(r, () => t("", "#fff8e9"), !0), O(r), O(n), Z(e, n);
	}, p = (e) => {
		var t = ug();
		gm(t, () => a), Z(e, t);
	};
	$(s, (e) => {
		i.game === "pip" || i.game === "games" ? e(f) : e(p, -1);
	});
	var m = H(s, 2), h = z(m), g = (t) => {
		var r = fg(), a = B(r), o = V(a, !0), s = H(a, 2);
		lm(s, 20, () => tg, (e) => e, (e, t) => {
			var r = dg(), i = V(r, !0), a = {};
			U((e) => {
				Q(i, e), a !== (a = t) && (r.value = (r.__value = a) ?? "");
			}, [() => function(e) {
				let t = n.indexOf(e);
				return (t >= 1 && t <= 12 ? t + " · " : "") + rg(e);
			}(t)]), Z(e, r);
		}), O(s);
		var c;
		rh(s), U((e) => {
			Q(o, e), c !== (c = i.game) && (s.value = (s.__value = c) ?? "", nh(s, c));
		}, [() => e("Choose a game")]), Y("change", s, (e) => i.pick?.(e.currentTarget.value)), Z(t, r);
	}, _ = (e) => {
		var t = pg(), n = V(t, !0);
		U((e) => Q(n, e), [() => rg(i.game)]), Z(e, t);
	};
	$(h, (e) => {
		i.pick ? e(g) : e(_, -1);
	}), O(m), O(o), Z(r, o), rr();
}
_f(["change"]);
// src/lib/Glyph.svelte
var gg = /* @__PURE__ */ lp("<circle cx=\"16\" cy=\"16\" r=\"13\"></circle><ellipse cx=\"16\" cy=\"16\" rx=\"6\" ry=\"13\"></ellipse><path d=\"M4 12h24M4 20h24\"></path>", 1), _g = /* @__PURE__ */ lp("<rect x=\"5\" y=\"13\" width=\"22\" height=\"16\" rx=\"5\"></rect><path d=\"M10 13V9a6 6 0 0 1 12 0v4M16 20v3\"></path><circle cx=\"16\" cy=\"20\" r=\"1\"></circle>", 1), e_ = /* @__PURE__ */ lp("<rect x=\"2\" y=\"4\" width=\"12\" height=\"21\" rx=\"3\"></rect><rect x=\"18\" y=\"7\" width=\"12\" height=\"21\" rx=\"3\"></rect><path d=\"M7 21h2M23 24h2M6 13l1.5 2L11 11m11 5h4m-2-2v4\"></path>", 1), t_ = /* @__PURE__ */ lp("<path d=\"M3 11V4h7M22 4h7v7M29 21v7h-7M10 28H3v-7M1 16h30\"></path><rect x=\"9\" y=\"9\" width=\"4\" height=\"3\"></rect><path d=\"M20 9h3v3m-12 8v3h3m5-3v3h4\"></path>", 1), n_ = /* @__PURE__ */ X("<span class=\"iv-mark\" aria-hidden=\"true\"><svg viewBox=\"0 0 32 32\" width=\"32\" height=\"32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><!></svg></span>");
function r_(e, t) {
	var n = n_(), r = z(n), i = z(r), a = (e) => {
		var t = gg();
		rn(2), Z(e, t);
	}, o = (e) => {
		var t = _g();
		rn(2), Z(e, t);
	}, s = (e) => {
		var t = e_();
		rn(2), Z(e, t);
	}, c = (e) => {
		var t = t_();
		rn(2), Z(e, t);
	};
	$(i, (e) => {
		t.icon === "public" ? e(a) : t.icon === "private" ? e(o, 1) : t.icon === "offline" ? e(s, 2) : e(c, -1);
	}), O(r), O(n), Z(e, n);
}
// src/lib/Composer.svelte
var i_ = /* @__PURE__ */ X("<button type=\"button\" class=\"iv-btn iv-mode\"><!> <span class=\"iv-desc\"><strong> </strong><span> </span></span> <span class=\"iv-forward\" aria-hidden=\"true\">›</span></button>"), a_ = /* @__PURE__ */ X("<!> <!> <div class=\"iv-actions\"><a class=\"iv-btn iv-text\" href=\"#games\"> </a> <button type=\"button\" class=\"iv-btn iv-text\" id=\"invite-pip\"> </button> <button type=\"button\" class=\"iv-btn iv-text\"> </button></div>", 1);
function o_(t, n) {
	nr(n, !0);
	var r = a_(), i = B(r);
	hg(i, {
		get game() {
			return n.game;
		},
		get pick() {
			return n.pick;
		}
	});
	var a = H(i, 2);
	lm(a, 16, () => ng, (e) => e, (e, t) => {
		var r = i_(), i = z(r);
		r_(i, { get icon() {
			return t;
		} });
		var a = H(i, 2), o = z(a), s = V(o, !0), c = V(H(o), !0);
		O(a), rn(2), O(r), U((e, n) => {
			dh(r, "data-invite-mode", t), Q(s, e), Q(c, n);
		}, [() => ig(t), () => ag(t)]), Y("click", r, () => n.choose(t)), Z(e, r);
	});
	var o = H(a, 2), s = z(o), c = V(s, !0), l = H(s, 2), u = V(l, !0), d = H(l, 2), f = V(d, !0);
	O(o), U((e, t, n) => {
		Q(c, e), Q(u, t), Q(f, n);
	}, [
		() => e("Pip’s games"),
		() => e("Share Pip"),
		() => e("Pip’s game tips")
	]), Y("click", l, async function() {
		n.pick("pip"), await rf(), document.getElementById("invite-game")?.focus();
	}), Y("click", d, function(...e) {
		n.tips?.apply(this, e);
	}), Z(t, r), rr();
}
_f(["click"]);
// src/lib/Guide.svelte
var s_ = /* @__PURE__ */ X("<button type=\"button\" class=\"iv-btn\"> </button>"), c_ = /* @__PURE__ */ X("<details><summary> </summary> <p> </p> <!></details>"), l_ = /* @__PURE__ */ X("<div class=\"iv-tips\" lang=\"en\" dir=\"ltr\"><small class=\"iv-note\">English</small> <!></div>"), u_ = /* @__PURE__ */ X("<div class=\"iv-speech\" role=\"status\"> </div> <!> <button type=\"button\" class=\"iv-btn iv-primary\"> </button>", 1);
function d_(t, n) {
	nr(n, !0);
	let r = /* @__PURE__ */ I(ao(f[0].answer)), i = /* @__PURE__ */ I(void 0);
	async function a(e) {
		L(r, e, !0), await rf(), J(i)?.scrollIntoView({ block: "nearest" });
	}
	var o = up(), s = B(o), l = (t) => {
		var r = l_();
		lm(H(z(r), 2), 17, () => p, (e) => e.id, (t, r) => {
			let i = /* @__PURE__ */ j(() => J(r).id.split("-")[1]);
			var a = c_(), o = z(a), s = V(o, !0), l = H(o, 2), u = V(l, !0), d = H(l, 2), f = (t) => {
				var r = s_(), a = V(r, !0);
				U((e) => Q(a, e), [() => e("Play")]), Y("click", r, () => n.play(J(i))), Z(t, r);
			}, p = /* @__PURE__ */ j(() => c(J(i)));
			$(d, (e) => {
				J(p) && e(f);
			}), O(a), U(() => {
				Q(s, J(r).question), Q(u, J(r).answer);
			}), Z(t, a);
		}), O(r), U(() => r.dir = r.dir), Z(t, r);
	}, u = (t) => {
		var o = u_(), s = B(o), c = V(s, !0);
		gh(s, (e) => L(i, e), () => J(i));
		var l = H(s, 2);
		lm(l, 17, () => f, (e) => e.question, (t, n) => {
			var r = s_(), i = V(r, !0);
			U((e) => Q(i, e), [() => e(J(n).question)]), Y("click", r, () => a(J(n).answer)), Z(t, r);
		});
		var u = H(l, 2), d = V(u, !0);
		U((e, t) => {
			Q(c, e), Q(d, t);
		}, [() => e(J(r)), () => e("Pip’s game tips")]), Y("click", u, function(...e) {
			n.showTips?.apply(this, e);
		}), Z(t, o);
	};
	$(s, (e) => {
		n.tips ? e(l) : e(u, -1);
	}), Z(t, o), rr();
}
_f(["click"]);
// src/lib/PrivateInvite.svelte
var f_ = /* @__PURE__ */ X("<p class=\"iv-note\"> </p>"), p_ = /* @__PURE__ */ X("<button type=\"button\" class=\"iv-btn iv-primary\"> </button>"), m_ = /* @__PURE__ */ X("<button type=\"button\" class=\"iv-btn\"> </button>"), h_ = /* @__PURE__ */ X("<!> <!> <button type=\"button\"> </button> <!>", 1), g_ = /* @__PURE__ */ X("<button type=\"button\" class=\"iv-btn iv-danger\" id=\"invite-confirm\"> </button>"), __ = /* @__PURE__ */ X("<button type=\"button\" class=\"iv-btn iv-primary\" id=\"invite-accept\"> </button> <button type=\"button\" class=\"iv-btn\" id=\"invite-switch\"> </button>", 1), e1 = /* @__PURE__ */ X("<form class=\"iv-content\"><label for=\"invite-recipient\"> </label> <input id=\"invite-recipient\" type=\"text\" autocomplete=\"off\" maxlength=\"13\" placeholder=\"0_000000\" dir=\"ltr\" spellcheck=\"false\" aria-describedby=\"invite-status\"/> <p class=\"iv-note\"> </p> <button type=\"submit\" class=\"iv-btn iv-primary\" id=\"invite-create\"> </button> <p class=\"iv-note\"> <bdi> </bdi></p> <button type=\"button\" class=\"iv-btn iv-text\" id=\"invite-revoke\"> </button></form>"), t1 = /* @__PURE__ */ X("<!> <p class=\"iv-note\"> </p> <!>", 1);
function n1(t, n) {
	nr(n, !0);
	let r = new AbortController(), i = cf(() => n.options.client(r.signal));
	eg(() => r.abort());
	let a = /* @__PURE__ */ j(() => n.step.kind === "private" ? n.step.code : null), o = /* @__PURE__ */ j(() => n.options.playerNumber), s = /* @__PURE__ */ I(!1), c = /* @__PURE__ */ I(!1), l = /* @__PURE__ */ I(!1), u = /* @__PURE__ */ I(void 0);
	async function d(t, i) {
		if (!J(s)) {
			L(s, !0), n.report(e("Loading…"));
			try {
				let e = await t();
				r.signal.aborted || i(e);
			} catch (t) {
				if (r.signal.aborted) return;
				let i = t && typeof t == "object" && "status" in t ? t.status : null;
				i === 401 || !n.options.client(r.signal) ? (L(c, !0), n.report(e("Sign in to use private invites."))) : n.report(e(i === 404 ? "This invite expired, was cancelled or is for another player." : "That did not work. Try again."));
			} finally {
				L(s, !1);
			}
		}
	}
	function f(t) {
		if (t.preventDefault(), !i || J(s) || !J(u)) return;
		let r = h(J(u).value.trim());
		!r || r === J(o) ? (L(l, !0), J(u).focus(), n.report(e("Enter a different player number."))) : (L(l, !1), d(() => i.create(n.board, r), (e) => n.created({
			mode: "private",
			...e
		})));
	}
	function p() {
		let e = J(a);
		i && e && d(() => i.accept(e), n.accepted);
	}
	function g() {
		if (!i || n.step.kind !== "cancel") return;
		let e = n.step.previous?.code;
		d(() => i.revoke(e), n.cancelled);
	}
	var _ = t1(), v = B(_), y = (t) => {
		var r = up(), i = B(r), o = (t) => {
			var n = f_(), r = V(n, !0);
			U((e) => Q(r, e), [() => e("This invite opens a private game.")]), Z(t, n);
		}, s = (e) => {
			hg(e, { get game() {
				return n.board.game;
			} });
		};
		$(i, (e) => {
			J(a) ? e(o) : e(s, -1);
		}), Z(t, r);
	};
	$(v, (e) => {
		n.step.kind === "private" && e(y);
	});
	var b = H(v, 2), ee = V(b, !0), x = H(b, 2), S = (t) => {
		var n = f_(), r = V(n, !0);
		U((e) => Q(r, e), [() => e("For private invites, open gameoflife.digital in your browser.")]), Z(t, n);
	}, C = (t) => {
		var r = h_(), i = B(r), o = (t) => {
			var n = f_(), r = V(n, !0);
			U((e) => Q(r, e), [() => e("Sign in to use private invites.")]), Z(t, n);
		};
		$(i, (e) => {
			J(c) || e(o);
		});
		var s = H(i, 2), l = (t) => {
			var r = p_(), i = V(r, !0);
			U((e) => Q(i, e), [() => e("Sign in")]), Y("click", r, () => n.options.signIn(J(a), "login", n.board)), Z(t, r);
		};
		$(s, (e) => {
			n.options.unlocked && e(l);
		});
		var u = H(s, 2);
		let d;
		var f = V(u, !0), p = H(u, 2), m = (t) => {
			var r = m_(), i = V(r, !0);
			U((e) => Q(i, e), [() => e("New player")]), Y("click", r, () => n.options.signIn(J(a), "new", n.board)), Z(t, r);
		};
		$(p, (e) => {
			n.options.unlocked || e(m);
		}), U((e) => {
			d = _m(u, 1, "iv-btn", null, d, { "iv-primary": !n.options.unlocked }), Q(f, e);
		}, [() => e("Choose player")]), Y("click", u, () => n.options.signIn(J(a), "switch", n.board)), Z(t, r);
	}, w = (t) => {
		var n = g_(), r = V(n, !0);
		U((e) => {
			n.disabled = J(s), Q(r, e);
		}, [() => e("Cancel invite")]), Y("click", n, g), Z(t, n);
	}, te = (t) => {
		var r = __(), i = B(r), o = V(i, !0), c = H(i, 2), l = V(c, !0);
		U((e, t) => {
			i.disabled = J(s), Q(o, e), c.disabled = J(s), Q(l, t);
		}, [() => e("Open invite"), () => e("Choose player")]), Y("click", i, p), Y("click", c, () => n.options.signIn(J(a), "switch", n.board)), Z(t, r);
	}, ne = (t) => {
		var r = e1(), i = z(r), a = V(i, !0), c = H(i, 2);
		gh(c, (e) => L(u, e), () => J(u));
		var d = H(c, 2), p = V(d, !0), m = H(d, 2), h = V(m, !0), g = H(m, 2), _ = z(g), v = V(H(_), !0);
		O(g);
		var y = H(g, 2), b = V(y, !0);
		O(r), U((e, t, n, i, u) => {
			dh(r, "aria-busy", J(s)), Q(a, e), dh(c, "aria-invalid", J(l) || void 0), c.disabled = J(s), c.dir = c.dir, Q(p, t), m.disabled = J(s), Q(h, n), Q(_, `${i ?? ""} · `), Q(v, J(o)), y.disabled = J(s), Q(b, u);
		}, [
			() => e("Enter your friend’s player number."),
			() => e("New invites replace your previous private invite."),
			() => e("Create invite"),
			() => e("Player number"),
			() => e("Cancel invite")
		]), gf("submit", r, f), Y("input", c, () => {
			L(l, !1), n.report("");
		}), Y("click", y, function(...e) {
			n.cancel?.apply(this, e);
		}), Z(t, r);
	};
	$(x, (e) => {
		m ? e(S) : !i || !J(o) || J(c) ? e(C, 1) : n.step.kind === "cancel" ? e(w, 2) : J(a) ? e(te, 3) : e(ne, -1);
	}), U((e) => Q(ee, e), [() => ag("private")]), Z(t, _), rr();
}
_f(["click", "input"]);
// src/lib/Receive.svelte
var r1 = /* @__PURE__ */ X("<input type=\"file\" accept=\"image/png,image/jpeg,image/webp\" hidden=\"\"/> <button id=\"invite-scan\" type=\"button\" class=\"iv-btn\"> </button>", 1), i1 = /* @__PURE__ */ X("<form class=\"iv-content\"><label for=\"invite-input\"> </label> <input id=\"invite-input\" type=\"text\" dir=\"ltr\" maxlength=\"160\" autocomplete=\"off\" spellcheck=\"false\" aria-describedby=\"invite-status\"/> <button id=\"invite-open\" type=\"submit\" class=\"iv-btn iv-primary\"> </button> <!> <p class=\"iv-note\"> </p></form>");
function a1(t, n) {
	nr(n, !0);
	let r, i = /* @__PURE__ */ I(void 0), a = /* @__PURE__ */ I(!1), o;
	eg(() => o?.abort());
	function c() {
		o?.abort(), L(a, !1), n.report("");
	}
	function l(t) {
		c();
		let i = s(t);
		i ? (r.value = "", n.open(i)) : (L(a, !0), r.focus(), n.report(e("Invalid invite")));
	}
	function u() {
		if (!J(i)) return;
		let t = J(i).files?.[0];
		J(i).value = "", t && (c(), o = new AbortController(), v(t, o.signal, l, () => {
			r.focus(), n.report(e("Enter the code instead."));
		}));
	}
	var d = i1(), f = z(d), p = V(f, !0), m = H(f, 2);
	gh(m, (e) => r = e, () => r);
	var h = H(m, 2), _ = V(h, !0), y = H(h, 2), b = (t) => {
		var n = r1(), r = B(n);
		gh(r, (e) => L(i, e), () => J(i));
		var a = H(r, 2), o = V(a, !0);
		U((e) => Q(o, e), [() => e("Choose a QR image")]), Y("change", r, u), Y("click", a, () => J(i)?.click()), Z(t, n);
	}, ee = /* @__PURE__ */ j(() => g());
	$(y, (e) => {
		J(ee) && e(b);
	});
	var x = V(H(y, 2), !0);
	O(d), U((e, t, n) => {
		Q(p, e), dh(m, "aria-invalid", J(a) || void 0), m.dir = m.dir, Q(_, t), Q(x, n);
	}, [
		() => e("Paste a link or enter a code"),
		() => e("Open invite"),
		() => e("No player details are shared.")
	]), gf("submit", d, function(e) {
		e.preventDefault(), l(r.value);
	}), Y("input", m, c), Z(t, d), rr();
}
_f([
	"input",
	"change",
	"click"
]);
// src/lib/Ticket.svelte
var o1 = /* @__PURE__ */ X("<input id=\"invite-link\" class=\"iv-local-code\" dir=\"ltr\" readonly=\"\"/>"), s1 = /* @__PURE__ */ X("<textarea id=\"invite-link\" dir=\"ltr\" readonly=\"\" spellcheck=\"false\"></textarea>"), c1 = /* @__PURE__ */ X("<button id=\"invite-share\" type=\"button\" class=\"iv-btn\"> </button>"), l1 = /* @__PURE__ */ X("<time class=\"iv-note\"> </time>"), u1 = /* @__PURE__ */ X("<button id=\"invite-revoke\" type=\"button\" class=\"iv-btn iv-text\"> </button>"), d1 = /* @__PURE__ */ X("<a class=\"iv-btn iv-text\" href=\"/invite-cards.html\" target=\"_blank\" rel=\"noopener noreferrer\"> <span lang=\"en\" dir=\"ltr\">(English)</span></a>"), f1 = /* @__PURE__ */ X("<p class=\"iv-note\"> </p> <button id=\"invite-handoff\" type=\"button\" class=\"iv-btn iv-primary\"> </button> <!>", 1), p1 = /* @__PURE__ */ X("<button id=\"invite-handoff\" type=\"button\" class=\"iv-btn\"> </button>"), m1 = /* @__PURE__ */ X("<div class=\"iv-ticket\"><div class=\"iv-qr\"></div> <div class=\"iv-ticket-info\"><strong> </strong> <p class=\"iv-note\"> </p> <label for=\"invite-link\"> </label> <!> <div class=\"iv-actions\"><button id=\"invite-copy\" type=\"button\" class=\"iv-btn iv-primary\"> </button> <!></div> <!></div></div> <button id=\"invite-save\" type=\"button\" class=\"iv-btn iv-text\"> </button> <!> <!>", 1);
function h1(t, n) {
	nr(n, !0);
	let r = /* @__PURE__ */ j(() => n.ticket.mode === "offline"), s = /* @__PURE__ */ j(() => J(r) ? e("Offline code") : e("Invite link")), l = /* @__PURE__ */ j(() => n.ticket.mode === "private" ? a(n.ticket.code) : J(r) ? i(n.board) : o(n.board)), u = /* @__PURE__ */ j(() => y(J(l), {
		level: "Q",
		label: J(s) + " (QR)"
	})), d = /* @__PURE__ */ I(void 0), f = new AbortController();
	eg(() => f.abort());
	async function p() {
		try {
			await navigator.share({
				title: e("Pip’s games"),
				url: J(l)
			});
		} catch (t) {
			!f.signal.aborted && !(t instanceof DOMException && t.name === "AbortError") && n.report(e("That did not work. Try again."));
		}
	}
	var h = m1(), g = B(h), v = z(g);
	hm(v, () => J(u), !0), O(v);
	var b = H(v, 2), ee = z(b), x = V(ee, !0), S = H(ee, 2), C = V(S, !0), w = H(S, 2), te = V(w, !0), ne = H(w, 2), re = (e) => {
		var t = o1();
		lh(t), gh(t, (e) => L(d, e), () => J(d)), U(() => {
			uh(t, J(l)), t.dir = t.dir;
		}), gf("focus", t, (e) => e.currentTarget.select()), Z(e, t);
	}, ie = (e) => {
		var t = s1();
		(function(e) {
			E && /* @__PURE__ */ R(e) !== null && ho(e);
		})(t), gh(t, (e) => L(d, e), () => J(d)), U(() => {
			uh(t, J(l)), dh(t, "rows", n.ticket.mode === "private" ? 3 : 2), t.dir = t.dir;
		}), gf("focus", t, (e) => e.currentTarget.select()), Z(e, t);
	};
	$(ne, (e) => {
		J(r) ? e(re) : e(ie, -1);
	});
	var ae = H(ne, 2), oe = z(ae), se = V(oe, !0), ce = H(oe, 2), le = (t) => {
		var n = c1(), r = V(n, !0);
		U((e) => Q(r, e), [() => e("Share…")]), Y("click", n, p), Z(t, n);
	};
	$(ce, (e) => {
		!J(r) && typeof navigator < "u" && typeof navigator.share == "function" && e(le);
	}), O(ae);
	var ue = H(ae, 2), de = (e) => {
		var t = l1(), r = V(t, !0);
		U((e) => {
			dh(t, "datetime", n.ticket.expiresAt), Q(r, e);
		}, [() => new Date(n.ticket.expiresAt).toLocaleString()]), Z(e, t);
	};
	$(ue, (e) => {
		n.ticket.mode === "private" && e(de);
	}), O(b), O(g);
	var fe = H(g, 2), pe = V(fe, !0), me = H(fe, 2), he = (t) => {
		var r = u1(), i = V(r, !0);
		U((e) => Q(i, e), [() => e("Cancel invite")]), Y("click", r, function(...e) {
			n.revoke?.apply(this, e);
		}), Z(t, r);
	};
	$(me, (e) => {
		n.ticket.mode === "private" && e(he);
	});
	var ge = H(me, 2), _e = (t) => {
		var r = f1(), i = B(r), a = V(i, !0), o = H(i, 2), s = V(o, !0), c = H(o, 2), l = (t) => {
			var n = d1(), r = z(n), i = H(r);
			O(n), U((e) => {
				Q(r, `${e ?? ""} `), i.dir = i.dir;
			}, [() => e("Printable QR cards")]), Z(t, n);
		};
		$(c, (e) => {
			m || e(l);
		}), U((e, t) => {
			Q(a, e), Q(s, t);
		}, [() => e("Use the same board on another device with the game installed."), () => e("Play on this device")]), Y("click", o, function(...e) {
			n.handoff?.apply(this, e);
		}), Z(t, r);
	}, et = (t) => {
		var r = p1(), i = V(r, !0);
		U((e) => Q(i, e), [() => e("Play the same board")]), Y("click", r, function(...e) {
			n.handoff?.apply(this, e);
		}), Z(t, r);
	}, tt = /* @__PURE__ */ j(() => c(n.board.game));
	$(ge, (e) => {
		J(r) ? e(_e) : J(tt) && e(et, 1);
	}), U((e, t, n, r) => {
		Q(x, e), Q(C, t), Q(te, J(s)), Q(se, n), Q(pe, r);
	}, [
		() => rg(n.board.game),
		() => ag(n.ticket.mode),
		() => J(r) ? e("Copy code") : e("Copy link"),
		() => e("Save QR code")
	]), Y("click", oe, async function() {
		let t = J(l);
		try {
			await navigator.clipboard.writeText(t), !f.signal.aborted && t === J(l) && n.report(J(r) ? e("Done") : e("Link copied."));
		} catch {
			if (f.signal.aborted || t !== J(l)) return;
			J(d)?.focus(), J(d)?.select(), n.report(J(r) ? e("Offline code") : e("Select the link and copy it."));
		}
	}), Y("click", fe, async function() {
		try {
			await _(J(l), f.signal);
		} catch {
			f.signal.aborted || n.report(e("That did not work. Try again."));
		}
	}), Z(t, h), rr();
}
_f(["click"]);
// src/lib/Panel.svelte
var g1 = /* @__PURE__ */ X("<button type=\"button\" class=\"iv-btn iv-join\" id=\"invite-join\"><!> </button>"), _1 = /* @__PURE__ */ X("<button type=\"button\" class=\"iv-btn iv-back\"><span aria-hidden=\"true\">‹</span> </button>"), e0 = /* @__PURE__ */ X("<button type=\"button\" id=\"invite-pass\" class=\"iv-btn\"> </button>"), t0 = /* @__PURE__ */ X("<!> <p class=\"iv-note\"> </p> <button type=\"button\" id=\"invite-play\" class=\"iv-btn iv-primary\"> </button> <!>", 1), n0 = /* @__PURE__ */ X("<div class=\"iv-content\"><!></div>"), r0 = /* @__PURE__ */ X("<header class=\"iv-head\"><div class=\"iv-brand\"><span class=\"iv-ghost\" aria-hidden=\"true\"></span> <h1 id=\"iv-heading\" tabindex=\"-1\"> </h1></div> <div class=\"iv-tabs\"><!></div></header> <!> <p id=\"invite-status\" class=\"iv-status\" role=\"status\"> </p>", 1);
function i0(n, i) {
	nr(i, !0);
	let a = cf(() => i.options), o = a.incoming, s = /* @__PURE__ */ I(o && o !== "invalid" && o.kind !== "private" ? o.board : a.board ?? r("games")), l = /* @__PURE__ */ I(a.showPip ? { kind: "pip" } : a.incoming === "invalid" ? { kind: "receive" } : a.incoming ? cg(a.incoming) : a.createPrivate ? {
		kind: "private",
		code: null
	} : { kind: "choose" }), u = /* @__PURE__ */ I(ao(o === "invalid" ? e("Invalid invite") : "")), d = /* @__PURE__ */ j(() => og(J(l))), f = /* @__PURE__ */ j(() => c(J(s).game)), p;
	function m(e) {
		L(u, e, !0);
	}
	async function h(e, t = "") {
		L(l, e), L(u, t, !0), await rf(), p?.isConnected && e === J(l) && (p.focus({ preventScroll: !0 }), p.closest("#view")?.scrollTo(0, 0));
	}
	function g(e) {
		e.kind !== "private" && L(s, e.board), h(cg(e));
	}
	function _(e) {
		h(e === "private" ? {
			kind: "private",
			code: null
		} : {
			kind: "ticket",
			ticket: { mode: e }
		});
	}
	function v(e, t) {
		L(s, e), h({
			kind: "ready",
			back: t
		});
	}
	var y = r0(), b = B(y), ee = z(b), x = z(ee);
	hm(x, () => t("", "#fff8e9"), !0), O(x);
	var S = H(x, 2), C = V(S, !0);
	gh(S, (e) => p = e, () => p), O(ee);
	var w = H(ee, 2), te = z(w), ne = (t) => {
		var n = g1(), r = z(n);
		r_(r, { icon: "scan" });
		var i = H(r, 1, !0);
		O(n), U((e) => Q(i, e), [() => e("Join a game")]), Y("click", n, () => h({ kind: "receive" })), Z(t, n);
	}, re = (t) => {
		var n = _1(), r = H(z(n), 1, !0);
		O(n), U((e) => Q(r, e), [() => e("Back")]), Y("click", n, () => h(sg(J(l)))), Z(t, n);
	};
	$(te, (e) => {
		J(l).kind === "choose" ? e(ne) : e(re, -1);
	}), O(w), O(b);
	var ie = H(b, 2);
	_p(ie, () => J(l), (t) => {
		var n = n0(), a = z(n), o = (e) => {
			o_(e, {
				get game() {
					return J(s).game;
				},
				pick: (e) => L(s, r(e)),
				choose: _,
				tips: () => h({ kind: "tips" })
			});
		}, c = (e) => {
			a1(e, {
				open: g,
				report: m
			});
		}, u = (e) => {
			let t = /* @__PURE__ */ j(() => J(l).ticket);
			h1(e, {
				get board() {
					return J(s);
				},
				get ticket() {
					return J(t);
				},
				report: m,
				handoff: () => v(J(s), J(l)),
				revoke: () => function(e) {
					e.mode === "private" && h({
						kind: "cancel",
						previous: e
					});
				}(J(t))
			});
		}, d = (t) => {
			n1(t, {
				get step() {
					return J(l);
				},
				get board() {
					return J(s);
				},
				get options() {
					return i.options;
				},
				report: m,
				created: (e) => h({
					kind: "ticket",
					ticket: e
				}),
				accepted: (e) => v(e, { kind: "receive" }),
				cancel: () => h({ kind: "cancel" }),
				cancelled: () => h({ kind: "choose" }, e("Invite cancelled"))
			});
		}, p = (t) => {
			var n = t0(), r = B(n);
			hg(r, { get game() {
				return J(s).game;
			} });
			var a = H(r, 2), o = V(a, !0), c = H(a, 2), l = V(c, !0), u = H(c, 2), d = (t) => {
				var n = e0(), r = V(n);
				U((e, t) => Q(r, `${e ?? ""} · ${t ?? ""}`), [() => e("Play together"), () => e("Pass the device")]), Y("click", n, () => i.options.play(J(s), !0)), Z(t, n);
			};
			$(u, (e) => {
				J(f) && e(d);
			}), U((e, t) => {
				Q(o, e), Q(l, t);
			}, [() => i.options.unlocked ? e("Opening the game locks your player. Nothing is saved.") : e("Nothing is saved."), () => J(f) ? e("Play alone") : e("Play")]), Y("click", c, () => i.options.play(J(s), !1)), Z(t, n);
		}, y = (e) => {
			{
				let t = /* @__PURE__ */ j(() => J(l).kind === "tips");
				d_(e, {
					get tips() {
						return J(t);
					},
					showTips: () => h({ kind: "tips" }),
					play: (e) => v(r(e), { kind: "tips" })
				});
			}
		};
		$(a, (e) => {
			J(l).kind === "choose" ? e(o) : J(l).kind === "receive" ? e(c, 1) : J(l).kind === "ticket" ? e(u, 2) : J(l).kind === "private" || J(l).kind === "cancel" ? e(d, 3) : J(l).kind === "ready" ? e(p, 4) : e(y, -1);
		}), O(n), Z(t, n);
	});
	var ae = V(H(ie, 2), !0);
	U(() => {
		Q(C, J(d)), Q(ae, J(u));
	}), Z(n, y), rr();
}
_f(["click"]);
// src/lib/mount.ts
var a0 = (e, t) => {
	let n = function(e, t) {
		return function(e, t) {
			return pp(e, t);
		}(e, t);
	}(i0, {
		target: e,
		props: { options: t }
	});
	return () => {
		(function(e, t) {
			let n = mp.get(e);
			return n ? (mp.delete(e), n(t)) : Promise.resolve();
		})(n);
	};
};
export { a0 as mountPanel };
