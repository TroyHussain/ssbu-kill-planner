// CeruLedgetrapping UI: opponent, stage, one of Lucario's percents (whatever the page's buttons say), one table.
// At the default spot the numbers come straight from the shipped table (ceruledgetrapping-table.js), so they show at
// once. Any other distance is worked out on the device with the same code that built the table.
(function () {
	'use strict';
	const Ceru = CeruCore, $id = id => document.getElementById(id);
	const ORBS = [...$id('pct').querySelectorAll('button')];
	const PERCENTS = ORBS.map(b => +b.value);
	const BALL = $id('ball');   // the main page's dial: the ball carries the aura, and the buttons are the percents riding the ring
	const LOOKS = ['0', '50', '100', '150'];   // what the stylesheets call the first to fourth button; the dial marks only its last (data-look)
	const KEY = document.body.dataset.settingsKey || 'ceruledgetrapping.settings';

	// V2 drops moves that need more than this (the opponent's percent, optimal DI) to kill; 0 shows every move
	const HIDE_OVER = Number(document.body.dataset.hideOver) || 0;

	// V2's distance control stops here (units from the ledge); without it the slider reaches center stage
	const REACH = Number(document.body.dataset.reach) || 0;

	// V2 starts each session at its opening percent. V1 remembers the last pick.
	const opening = Number(document.body.dataset.openPercent);
	const rememberPercent = !PERCENTS.includes(opening);
	const state = { opp: 'Joker', stage: 'Final Destination', L: rememberPercent ? 0 : opening, fx: true, d: Ceru.DEFAULT_D, stock: '0' };
	try {
		// Seed the upgraded app from V1 once, keeping both versions independent.
		const legacy = document.body.dataset.legacyKey;
		const saved = localStorage.getItem(KEY) ?? (legacy && localStorage.getItem(legacy));
		const s = saved ? JSON.parse(saved) : {};
		if (KPCore.character(s.opp)) state.opp = s.opp;
		if (KP_DATA.stages[s.stage]) state.stage = s.stage;
		if (rememberPercent && PERCENTS.includes(s.L)) state.L = s.L;
		if (s.fx === false) state.fx = false;
	} catch (e) { /* storage unavailable: start from the defaults */ }
	const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ opp: state.opp, stage: state.stage, L: rememberPercent ? state.L : undefined, fx: state.fx })); } catch (e) { /* fine */ } };

	// ---------- Kill knockback: shipped table first, live physics otherwise ----------
	const shipped = window.CERU_TABLE && CERU_TABLE.key === Ceru.tableKey() ? CERU_TABLE : null;
	const live = new Map();        // opp|stage|d -> { combo|mode: kb }
	const spot = d => [state.opp, state.stage, d].join('|');
	const known = d => (shipped && d === Ceru.DEFAULT_D) || live.has(spot(d));
	function lookup() {
		if (shipped && state.d === Ceru.DEFAULT_D) {
			const row = shipped.kb[state.opp][shipped.stages.indexOf(state.stage)], n = Ceru.MODES.length;
			return (combo, mode) => { const v = row[Ceru.COMBOS.indexOf(combo) * n + Ceru.MODES.indexOf(mode)]; return v < 0 ? Infinity : v / 100; };
		}
		const kb = live.get(spot(state.d));
		return kb && ((combo, mode) => kb[combo + mode]);
	}
	// The distance on screen comes first. With a REACH, the others follow, nearest first, so dragging never waits.
	const wish = () => ({ opp: state.opp, stage: state.stage, d: state.d, reach: REACH, shipped: shipped ? Ceru.DEFAULT_D : -1 });
	function found(w, d, kb) {
		live.set([w.opp, w.stage, d].join('|'), kb);
		if (w.opp === state.opp && w.stage === state.stage && d === state.d) render();
	}
	// Off the page's own thread where possible, so the aura never drops a frame for it
	let worker = null;
	if (REACH) try {
		const { src } = document.currentScript;
		worker = new Worker(src.replace('ceruledgetrapping.js', 'ceruledgetrapping-worker.js'));
		worker.onmessage = ({ data }) => found(data, data.d, data.kb);
		worker.onerror = () => { worker = null; compute(); };
	} catch (e) { /* opened as a file, or an old browser: the slices below do it */ }
	const solver = Ceru.solver((w, d) => known(d), found);
	let timer = 0, waited = false;
	function slice() {
		const ahead = known(state.d);
		clearTimeout(timer);
		timer = solver.step(ahead ? 4 : 12) ? setTimeout(slice, ahead ? 8 : 0) : 0;
	}
	function compute() {
		if (worker) { worker.postMessage(wish()); return; }
		const waiting = !known(state.d);
		if (!solver.ask(wish())) return;
		// Working ahead lets the page open, or the new opponent settle, before it starts
		if (!timer || waiting !== waited) { clearTimeout(timer); timer = setTimeout(slice, waiting ? 0 : 700); }
		waited = waiting;
	}

	// ---------- Table ----------
	const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
	const COLUMNS = ['b', 'n', 'o'];   // optimal DI, no DI, DI out: left to right, as in the pages' headings
	const cells = [];   // { id, mode, el, shown }
	function buildTable() {
		$id('rows').innerHTML = Ceru.ROWS.map(r => {
			const g = r.group, name = g ? `<span class="up"><span class="${g === 'top' ? '' : 'vh'}">${r.move}</span></span>` : r.move;
			const hop = r.hop ? `<small class="${g ? '' : 'under'}" aria-hidden="true">${r.hop}</small>` : '';
			const cell = m => r.ids.map((id, i) => `${i ? '<i class="cut"></i>' : ''}${r.says ? `<span class="vh">${r.says[i]} </span>` : ''}<span class="${i ? 'sh' : 'main'}" data-id="${id}" data-m="${m}"></span>`).join('');
			return `<tr class="${g || ''}${g && g !== 'top' ? ' in' : ''}" data-group="${g ? 1 : ''}"><th scope="row">${name}${hop}</th>${COLUMNS.map(m => `<td class="${m}">${cell(m)}</td>`).join('')}</tr>`;
		}).join('') + (HIDE_OVER ? `<tr class="none" hidden><td colspan="4" style="color:var(--mist);font-size:4cqw">Nothing kills by ${HIDE_OVER}% with optimal DI</td></tr>` : '');
		$id('rows').querySelectorAll('[data-id]').forEach(el => cells.push({ id: el.dataset.id, mode: el.dataset.m, el, row: el.closest('tr'), shown: null }));
	}
	// Hides the moves whose Optimal DI number (of a pair, the first) is over HIDE_OVER, and re-forms the Upair group around
	// what's left. --rows tells the stylesheet how many rows to fit on the screen; a grouped one counts as 0.81.
	function hideRows(goal) {
		if (!HIDE_OVER) return false;
		const kill = new Map();
		cells.forEach((c, i) => { if (c.mode === 'b' && !kill.has(c.row)) kill.set(c.row, goal[i]); });
		const rows = [...kill.keys()], shown = rows.filter(tr => kill.get(tr) !== null && kill.get(tr) <= HIDE_OVER);
		rows.forEach(tr => { tr.hidden = !shown.includes(tr); });
		const group = shown.filter(tr => tr.dataset.group);
		group.forEach((tr, i) => {
			const last = i === group.length - 1;
			tr.classList.toggle('top', !i); tr.classList.toggle('mid', i > 0 && !last);
			tr.classList.toggle('end', last); tr.classList.toggle('in', i > 0);
			tr.querySelector('.up > span').classList.toggle('vh', i > 0);
		});
		$id('rows').querySelector('.none').hidden = shown.length > 0;
		$id('board').style.setProperty('--rows', Math.max(1, shown.length - 0.19 * group.length));
		return shown.length < rows.length;
	}
	let roll = 0, settle = 0;
	function render(animate) {
		const get = lookup(), weight = KPCore.character(state.opp).weight;
		$id('board').classList.toggle('busy', !get);
		$id('board').setAttribute('aria-busy', !get);
		$id('where').textContent = `${state.opp}'s percent, ${state.d === 0 ? 'at the ledge' : `${state.d} unit${state.d === 1 ? '' : 's'} from the ledge`}, ${$id('stock').selectedOptions[0].textContent.replace(/^Lucario/, 'you\u2019re').toLowerCase()}`;
		compute();
		if (!get) return;
		const goal = cells.map(c => { const p = Ceru.percent(c.id, state.L, get(Ceru.variant(c.id).combo, c.mode), weight, state.stock); return p === null ? null : Math.ceil(p - 1e-6); });
		if (hideRows(goal)) $id('where').textContent += ` · over ${HIDE_OVER}% hidden`;
		const from = cells.map(c => c.shown);
		const put = (c, v) => { c.shown = v; c.el.textContent = v === null ? '–' : v; c.el.classList.toggle('never', v === null); };
		cancelAnimationFrame(roll); clearTimeout(settle);
		if (!animate || aura.staticOnly || document.hidden || (still && still.matches)) { cells.forEach((c, i) => put(c, goal[i])); return; }
		const t0 = performance.now();
		const tick = now => {
			const t = Math.min(1, Math.max(0, now - t0) / 320), e = 1 - Math.pow(1 - t, 3);
			cells.forEach((c, i) => put(c, t === 1 || goal[i] === null || from[i] === null ? goal[i] : Math.round(from[i] + (goal[i] - from[i]) * e)));
			if (t < 1) roll = requestAnimationFrame(tick);
		};
		roll = requestAnimationFrame(tick);
		// If frames stall, the true numbers still land on time
		settle = setTimeout(() => { cancelAnimationFrame(roll); cells.forEach((c, i) => put(c, goal[i])); }, 400);
	}

	// ---------- Aura ----------
	const pressed = () => $id('pct').querySelector('[aria-pressed="true"]');
	const aura = AuraSmoke($id('aura'), {
		hold: location.hash === '#hold',   // testing: hand-stepped frames stay on screen
		source: () => (BALL || pressed()).getBoundingClientRect()
	});
	if (!aura.ok) document.documentElement.classList.add('noaura');

	function setPercent(L, byHand) {
		state.L = L;
		const l = PERCENTS.indexOf(L);
		ORBS.forEach((b, i) => b.setAttribute('aria-pressed', i === l));
		$id('app').dataset.l = ORBS[l].dataset.look ?? (BALL ? '' : LOOKS[l]);
		document.documentElement.style.setProperty('--aura', state.fx ? l / 3 : 0);
		aura.level(l, byHand);
		render(byHand); save();
	}

	// ---------- Inputs ----------
	function setDistance(d) {
		const max = Math.min(KPCore.stage(state.stage).maxD, REACH || Infinity);
		state.d = Math.min(d, max);
		$id('dist').max = max; $id('dist').value = state.d;
		$id('dOut').textContent = REACH
			? state.d === 0 ? 'At the ledge' : `${state.d} unit${state.d === 1 ? '' : 's'} from ledge`
			: state.d === 0 ? 'at the ledge' : state.d === max ? `${max} (center stage)` : state.d;
		document.dispatchEvent(new Event('spotchange'));   // V2's ledge view follows the stage and distance
	}
	const fill = (sel, names, current) => { sel.replaceChildren(...names.map(n => new Option(n, n, false, n === current))); };
	fill($id('opp'), KP_DATA.characters.map(c => c.name), state.opp);
	fill($id('stage'), Object.keys(KP_DATA.stages), state.stage);
	$id('stock').value = state.stock; $id('fx').checked = state.fx;
	buildTable(); setDistance(state.d);
	if (!state.fx) aura.enabled(false);
	setPercent(state.L, false);

	$id('opp').addEventListener('change', e => { state.opp = e.target.value; render(true); save(); });
	$id('stage').addEventListener('change', e => { state.stage = e.target.value; setDistance(state.d); render(true); save(); });
	$id('pct').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setPercent(+b.value, true); });
	// V2's wheel names the button it stopped at
	$id('pct').addEventListener('chamber', ({ detail }) => setPercent(PERCENTS[detail.index], true));
	$id('dist').addEventListener('input', e => { setDistance(+e.target.value); render(); });
	$id('stock').addEventListener('change', e => { state.stock = e.target.value; render(true); });
	$id('reset').addEventListener('click', () => { setDistance(Ceru.DEFAULT_D); state.stock = $id('stock').value = '0'; render(true); });
	$id('fx').addEventListener('change', e => { state.fx = e.target.checked; aura.enabled(state.fx); setPercent(state.L, false); });

	// Console helpers: Ceru.numbers() lists what the table shows; Ceru.aura.step(n) advances the smoke by n frames
	window.Ceru = { state, aura, shipped: !!shipped, numbers: () => Object.fromEntries(cells.map(c => [c.id + ' ' + c.mode, c.shown])) };
})();
