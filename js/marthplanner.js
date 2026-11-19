// Marth kill planner UI: Marth's kill moves (KP_DATA.marth), shown at the ledge, halfway to center and center
// stage. Marth has no aura and his rage is ignored, so his percent never enters: the kill percent depends only on
// the move, the opponent, the stage and where the opponent stands.
// Physics and the knockback formula live in killplanner-core.js.
(function () {
	'use strict';

	const Core = KPCore, S5 = Core.S5;
	const VERSION = 'marth-3';   // part of the saved-table key: bump when the move list or the spots change
	// Colour by move family (fsmash, uthrow, usmash, specials, aerials, ground moves); dashes and dots tell
	// sourspots and siblings apart within a family
	const STYLE = {
		fsmash: [0, []], fsmashSour: [0, [6, 4]], uthrow: [1, []], usmash: [2, []], usmashSour: [2, [6, 4]],
		db4: [3, []], shieldBreaker: [3, [6, 4]], dolphin: [3, [2, 3]], nair: [4, []], bair: [4, [6, 4]],
		dash: [5, []], ftilt: [5, [6, 4]], utilt: [5, [2, 3]]
	};
	const { VARIANTS, CLASSES, COMBOS } = Core.makeSet(KP_DATA.marth.map(m => ({ id: m.key, label: m.label, family: STYLE[m.key][0], dash: STYLE[m.key][1], move: m })));
	const $id = id => document.getElementById(id);
	const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	const familyColor = f => css('--s' + (f + 1));

	// ---------- Settings (remembered between visits) ----------
	const SETTINGS_KEY = 'marth-kill-planner.settings';
	const saved = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (e) { return {}; } })();
	const state = { opp: 'Mario', stage: 'Final Destination', hidden: new Set() };
	if (Core.character(saved.opp)) state.opp = saved.opp;
	if (KP_DATA.stages[saved.stage]) state.stage = saved.stage;
	if (Array.isArray(saved.hidden)) saved.hidden.forEach(id => state.hidden.add(id));
	function saveSettings() {
		try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ opp: state.opp, stage: state.stage, hidden: [...state.hidden] })); } catch (e) { /* settings just won't persist */ }
	}

	// ---------- Saved tables (IndexedDB): every exact KB* computed for an opponent + stage ----------
	const Store = (function () {
		let dbp = null;
		const open = () => dbp || (dbp = new Promise((resolve, reject) => {
			try {
				const r = indexedDB.open('marth-kill-planner', 1);
				r.onupgradeneeded = () => r.result.createObjectStore('kb');
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			} catch (e) { reject(e); }
		}));
		const run = (mode, fn) => open().then(db => new Promise((resolve, reject) => {
			const t = db.transaction('kb', mode), req = fn(t.objectStore('kb'));
			t.oncomplete = () => resolve(req.result);
			t.onerror = () => reject(t.error);
		}));
		return {
			get: k => run('readonly', s => s.get(k)).catch(() => undefined),
			put: (k, v) => run('readwrite', s => s.put(v, k)).catch(() => undefined),
			count: () => run('readonly', s => s.count()).catch(() => null),
			clear: () => run('readwrite', s => s.clear()).catch(() => undefined)
		};
	})();
	const storeKey = (opp, stage) => [VERSION, Core.VERSION, KP_DATA.hash, opp, stage].join('|');

	// ---------- Physics caches ----------
	// opponent -> { a: attributes, env: { class: { n: no-DI envelope, b: [envelope per S5 stick, with drift] } } }
	const phys = new Map();
	function physicsFor(opp) { if (!phys.has(opp)) phys.set(opp, { a: Core.character(opp), env: {} }); return phys.get(opp); }
	const envReady = (opp, all) => { const env = physicsFor(opp).env; return Object.keys(CLASSES).every(ck => env[ck] && (all ? env[ck].b.length === S5.length && env[ck].b.every(Boolean) : env[ck].n)); };
	const envsFor = (e, mode) => mode === 'n' ? [e.n] : e.b;

	let geo = Core.stage(state.stage);
	const spots = () => [{ label: 'At the ledge', d: 0 }, { label: 'Halfway to center', d: geo.ledgeX / 2 }, { label: 'Center stage', d: geo.ledgeX }];
	const exact = new Map(), est = new Map(), complete = new Set();
	const key = (combo, d, mode) => [state.opp, state.stage, combo, d, mode].join('|');
	const pairKey = () => state.opp + '|' + state.stage;
	function position(combo, d) {
		const [ck, h] = combo.split('@'), x0 = geo.ledgeX - d;
		return { ck, cls: CLASSES[ck], x0, y0: geo.floorY(x0) + +h };
	}
	function estimateFor(combo, d, mode) {
		const k = key(combo, d, mode);
		if (est.has(k)) return est.get(k);
		if (!envReady(state.opp, mode === 'b')) return undefined;
		const p = position(combo, d), v = Core.estimateStar(envsFor(physicsFor(state.opp).env[p.ck], mode), p.x0, p.y0, geo.blast, mode);
		est.set(k, v);
		return v;
	}
	function ensureExact(combo, d, mode) {
		const k = key(combo, d, mode);
		if (exact.has(k)) return exact.get(k);
		if (!envReady(state.opp, mode === 'b')) return undefined;
		const ph = physicsFor(state.opp), p = position(combo, d);
		const v = Core.kbStar(p.cls, envsFor(ph.env[p.ck], mode), ph.a, p.x0, p.y0, geo.blast, mode);
		exact.set(k, v);
		return v;
	}
	// Best available KB*: exact if settled, otherwise the smooth estimate
	const kbFor = (combo, d, mode) => { const e = exact.get(key(combo, d, mode)); return e !== undefined ? e : estimateFor(combo, d, mode); };
	// Marth: no aura, rage ignored
	const percent = (v, kb) => Core.percentForMove(v.move, kb, physicsFor(state.opp).a.weight);

	// ---------- Background work ----------
	// Order: neutral envelopes, exact no-DI at the three spots (the table), the DI sticks' envelopes, exact optimal DI
	// at the three spots, exact at every chart distance, then save the finished tables.
	let gen = 0, work = [], workTotal = 0, loadedFromStore = false;
	const chartDs = () => Array.from({ length: geo.maxD + 1 }, (_, d) => d);
	const exactJobs = (ds, modes) => {
		const jobs = [];
		for (const mode of modes) for (const d of ds) for (const c of COMBOS) if (!exact.has(key(c, d, mode))) jobs.push(() => ensureExact(c, d, mode));
		return jobs;
	};
	function envelopeJobs(all) {
		const ph = physicsFor(state.opp), jobs = [];
		for (const ck of Object.keys(CLASSES)) {
			const e = ph.env[ck] || (ph.env[ck] = { n: null, b: [] });
			if (!all && !e.n) jobs.push(() => { e.n = Core.envelope(CLASSES[ck], S5[0], ph.a, Core.MODEL.n); });
			if (all) for (let i = 0; i < S5.length; i++) if (!e.b[i]) jobs.push(() => { e.b[i] = Core.envelope(CLASSES[ck], S5[i], ph.a, Core.MODEL.b); });
		}
		return jobs;
	}
	function saveTables() {
		const entries = [], ds = spots().map(s => s.d).concat(chartDs());
		for (const mode of ['n', 'b']) for (const d of ds) for (const c of COMBOS) {
			const kb = exact.get(key(c, d, mode));
			if (kb === undefined) return;
			entries.push([c, d, mode, kb]);
		}
		complete.add(pairKey());
		Store.put(storeKey(state.opp, state.stage), { entries }).then(showStorage);
	}
	async function schedule() {
		const g = ++gen;
		work = []; loadedFromStore = false;
		const pk = pairKey();
		if (!complete.has(pk)) {
			const stored = await Store.get(storeKey(state.opp, state.stage));
			if (g !== gen) return;
			if (stored && Array.isArray(stored.entries)) {
				stored.entries.forEach(([c, d, mode, kb]) => exact.set(key(c, d, mode), kb));
				complete.add(pk); loadedFromStore = true;
			}
		}
		if (complete.has(pk)) { render(); showProgress(); return; }
		const spotDs = spots().map(s => s.d);
		const jobs = envelopeJobs(false).concat(exactJobs(spotDs, ['n']), envelopeJobs(true), exactJobs(spotDs, ['b']), exactJobs(chartDs(), ['n', 'b']));
		jobs.push(saveTables);
		work = jobs; workTotal = jobs.length;
		pump(g);
	}
	// Yield between slices with a MessageChannel: unlike setTimeout it isn't throttled in background tabs
	const channel = new MessageChannel();
	let next = null;
	channel.port1.onmessage = () => { const f = next; next = null; if (f) f(); };
	let lastRender = 0;
	function pump(g) {
		if (g !== gen) return;
		const t0 = performance.now();
		while (work.length && performance.now() - t0 < 30) work.shift()();
		const now = performance.now();
		if (!work.length || now - lastRender > 150) { render(); lastRender = now; }
		showProgress();
		if (work.length) { next = () => pump(g); channel.port2.postMessage(0); }
	}
	function showProgress() {
		const done = workTotal - work.length, pct = work.length ? Math.round(100 * done / (workTotal || 1)) : 100;
		$id('barFill').style.width = pct + '%';
		$id('status').textContent = !work.length
			? (loadedFromStore ? `Loaded ${state.opp} on ${state.stage} from saved tables.` : `Ready: ${state.opp} on ${state.stage}, exact everywhere and saved.`)
			: !envReady(state.opp, true) ? `Building ${state.opp}'s flight tables… ${pct}% (no-DI values are ready)`
			: `Refining to exact values… ${pct}% (charts are already within ~1%)`;
	}

	// ---------- Rendering ----------
	const fmt = x => x === undefined ? '…' : x === null ? 'No KO' : x.toFixed(1) + '%';
	const swatch = v => `<svg class="swatch" width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke="${familyColor(v.family)}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${v.dash.join(' ')}"/></svg>`;
	const colors = () => ({ grid: css('--grid'), axis: css('--axis'), muted: css('--muted'), ink: css('--ink'), ink2: css('--ink-2'), surface: css('--surface'), border: css('--border') });
	const chartOpts = { xTitle: 'Distance from the ledge', yTitle: "Opponent's kill % (before the move)", yMax: 240, yStep: 20, xStep: 10, colors };
	const chartNo = new KPChart.LineChart($id('chartNo'), chartOpts), chartDI = new KPChart.LineChart($id('chartDI'), chartOpts);
	const nul = p => p === undefined || p === null ? null : p;

	function renderTable() {
		const cols = [];
		spots().forEach(s => ['n', 'b'].forEach(mode => cols.push({ d: s.d, mode })));
		const cells = VARIANTS.map(v => cols.map(c => percent(v, kbFor(v.combo, c.d, c.mode))));
		// The 3 earliest kills in each column, once the whole column is known
		const third = cols.map((c, j) => cells.every(r => r[j] !== undefined) ? cells.map(r => r[j]).filter(x => x !== null).sort((p, q) => p - q)[2] : null);
		$id('rows').innerHTML = VARIANTS.map((v, i) => `<tr><td>${swatch(v)}${v.label}</td>` +
			cells[i].map((x, j) => `<td class="num${j % 2 ? '' : ' pair'}${x != null && third[j] != null && x <= third[j] ? ' best' : ''}">${fmt(x)}</td>`).join('') + '</tr>').join('');
	}

	function render() {
		const xs = chartDs(), half = geo.ledgeX / 2;
		const series = mode => VARIANTS.map(v => ({
			label: v.label, color: familyColor(v.family), dash: v.dash, hidden: state.hidden.has(v.id),
			ys: xs.map(d => nul(percent(v, kbFor(v.combo, d, mode))))
		}));
		chartNo.set(xs, series('n'), geo.maxD, [half]);
		chartDI.set(xs, series('b'), geo.maxD, [half]);
		renderTable();
		saveSettings();
	}

	// ---------- Inputs ----------
	function showOpponent() {
		const a = physicsFor(state.opp).a;
		$id('oppStats').textContent = `Weight ${a.weight} · gravity ${a.gravity} · fall speed ${a.fallSpeed}`;
	}
	function showStage() {
		const b = geo.blast;
		$id('stageStats').textContent = `Ledge at x = ${geo.ledgeX.toFixed(1)} · halfway = ${(geo.ledgeX / 2).toFixed(1)} from the ledge · blast zones: side ${Math.round(b[1])}, top ${Math.round(b[2])}`;
	}
	function showStorage() {
		Store.count().then(n => { $id('storage').textContent = n === null ? 'Saving is unavailable in this browser, so tables are rebuilt each visit.' : `${n} opponent/stage table${n === 1 ? '' : 's'} saved in this browser.`; });
	}

	function bind() {
		const opp = $id('opp'), stage = $id('stage');
		opp.innerHTML = KP_DATA.characters.map(c => `<option${c.name === state.opp ? ' selected' : ''}>${c.name}</option>`).join('');
		stage.innerHTML = Object.keys(KP_DATA.stages).map(s => `<option${s === state.stage ? ' selected' : ''}>${s}</option>`).join('');
		$id('legend').innerHTML = VARIANTS.map(v => `<button data-v="${v.id}" aria-pressed="${!state.hidden.has(v.id)}">${swatch(v)}${v.label}</button>`).join('');
		$id('legend').addEventListener('click', e => {
			const b = e.target.closest('button[data-v]'); if (!b) return;
			const id = b.dataset.v; if (state.hidden.has(id)) state.hidden.delete(id); else state.hidden.add(id);
			b.setAttribute('aria-pressed', !state.hidden.has(id)); render();
		});
		opp.addEventListener('change', () => { state.opp = opp.value; showOpponent(); render(); schedule(); });
		stage.addEventListener('change', () => { state.stage = stage.value; geo = Core.stage(state.stage); showStage(); render(); schedule(); });
		$id('clearStore').addEventListener('click', () => { Store.clear().then(() => { complete.clear(); showStorage(); }); });
		if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { $id('legend').querySelectorAll('svg line').forEach((l, i) => l.setAttribute('stroke', familyColor(VARIANTS[i].family))); render(); });
	}

	// End-to-end check against a value from the full engine, using the engine's own KO rule: Mario at FD's ledge,
	// fsmash tipper, no DI = 38.32%
	// (the engine's 0.02% search puts the true value in (38.30, 38.32])
	function selfCheck() {
		const a = Core.character('Mario'), st = Core.stage('Final Destination'), v = VARIANTS.find(x => x.id === 'fsmash'), cls = CLASSES[v.cls];
		const kb = Core.kbStar(cls, [Core.envelope(cls, S5[0], a, Core.ENGINE)], a, st.ledgeX, st.floorY(st.ledgeX), st.blast, 'n', Core.ENGINE);
		const J = Core.percentForMove(v.move, kb, a.weight);
		return { ok: Math.abs(J - 38.31) < 0.05, value: J };
	}

	function init() {
		bind(); showOpponent(); showStage(); showStorage();
		const check = selfCheck();
		$id('selfcheck').textContent = check.ok ? `Self-check passed (Mario at FD's ledge, fsmash tipper: ${check.value.toFixed(2)}%, matching the full engine).`
			: `Self-check FAILED: got ${check.value && check.value.toFixed(2)}%, expected 38.31%. The engine files may have changed; don't trust these numbers.`;
		if (!check.ok) $id('selfcheck').style.color = 'var(--bad)';
		render(); schedule();
	}

	// ---------- Console helpers ----------
	// MP.fast(id, d, mode): synchronous kill % for the current opponent and stage (builds what it needs)
	// MP.bench(): rebuilds the current opponent's physics from scratch and times each phase (ms)
	function buildAllSync() { envelopeJobs(false).forEach(f => f()); envelopeJobs(true).forEach(f => f()); }
	window.MP = {
		state, VARIANTS,
		fast: (id, d, mode) => { buildAllSync(); const v = VARIANTS.find(x => x.id === id); return percent(v, ensureExact(v.combo, d, mode)); },
		bench: () => {
			gen++; work = [];
			for (const m of [exact, est]) for (const k of [...m.keys()]) if (k.startsWith(pairKey() + '|')) m.delete(k);
			complete.delete(pairKey()); physicsFor(state.opp).env = {};
			const t = {}; let t0 = performance.now();
			const lap = name => { const now = performance.now(); t[name] = Math.round(now - t0); t0 = now; };
			const spotDs = spots().map(s => s.d);
			envelopeJobs(false).forEach(f => f()); lap('neutralEnvelopes');
			exactJobs(spotDs, ['n']).forEach(f => f()); lap('exactNoDIAtSpots');
			envelopeJobs(true).forEach(f => f()); lap('diEnvelopes');
			exactJobs(spotDs, ['b']).forEach(f => f()); lap('exactDIAtSpots');
			exactJobs(chartDs(), ['n', 'b']).forEach(f => f()); lap('exactEverywhere');
			saveTables(); render(); showProgress();
			return t;
		}
	};
	init();
})();
