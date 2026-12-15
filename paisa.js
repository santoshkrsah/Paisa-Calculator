// Loan EMI and savings (SIP, lumpsum, FD, RD) calculators.
'use strict';

const $ = id => document.getElementById(id);

/* ---------- Numbers in Indian style ---------- */

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const money = v => '₹' + inr.format(Math.round(v));
const trim = v => String(+v.toFixed(2));
function words(v) {
  v = Math.round(v);
  if (v >= 1e7) return trim(v / 1e7) + ' Crore';
  if (v >= 1e5) return trim(v / 1e5) + ' Lakh';
  if (v >= 1e3) return trim(v / 1e3) + ' Thousand';
  return '';
}
function short(v) { // for chart axes
  if (v >= 1e7) return '₹' + trim(v / 1e7) + 'Cr';
  if (v >= 1e5) return '₹' + trim(v / 1e5) + 'L';
  if (v >= 1e3) return '₹' + trim(v / 1e3) + 'K';
  return '₹' + Math.round(v);
}

/* ---------- Inputs ---------- */

// Each loan type: its starting values, the top ends of its amount and rate sliders,
// whether a flat rate and prepayment apply, and its own extra fields.
const LOANS = {
  home: { start: { amount: 3000000, rate: 8.5, time: 20, unit: 'y' }, max: 50000000 },
  vehicle: { start: { amount: 800000, rate: 9, time: 5, unit: 'y' }, max: 5000000 },
  personal: { start: { amount: 300000, rate: 12, time: 3, unit: 'y' }, max: 4000000 },
  education: { start: { amount: 1000000, rate: 10, time: 10, unit: 'y' }, max: 20000000, flat: false,
    fields: [['study', 'Study period and grace', 'months', 0, 84, 1]] },
  business: { start: { amount: 1000000, rate: 15, time: 3, unit: 'y' }, max: 50000000, rateMax: 30 },
  lap: { start: { amount: 2500000, rate: 10, time: 10, unit: 'y' }, max: 100000000 },
  card: { start: { amount: 50000, rate: 16, time: 12, unit: 'm' }, max: 1000000, rateMax: 42, flat: false, prepay: false,
    fields: [['fee', 'Processing fee', 'pct', 0, 3, 0.1]] },
};
const info = () => LOANS[state.emi.type] || LOANS.home;
const kindOf = v => LOANS[v.type]?.flat === false ? 'reducing' : v.kind;
const DEFAULTS = {
  emi: { type: 'home', amount: 3000000, rate: 8.5, time: 20, unit: 'y', kind: 'reducing', extra: 0, once: 0, at: 12, study: 54, studyPay: 'add', fee: 1 },
  sip: { amount: 10000, rate: 12, time: 10, step: 0 },
  lump: { amount: 100000, rate: 12, time: 10 },
  fd: { amount: 100000, rate: 7, time: 5, unit: 'y' },
  rd: { amount: 5000, rate: 7, time: 5, unit: 'y' },
};
// [key, label, kind, slider min, slider max, step]. Typed values may go past the
// slider, up to HARD. A "time" field also has a years/months choice.
const FIELDS = {
  emi: [['amount', 'Loan amount', 'money', 10000, () => info().max, 10000], ['rate', 'Interest rate', 'rate', 1, () => info().rateMax || 20, 0.05], ['time', 'Loan tenure', 'time', 1, 30, 1]],
  sip: [['amount', 'Monthly investment', 'money', 500, 200000, 500], ['rate', 'Expected return', 'rate', 1, 30, 0.5], ['time', 'Time period', 'years', 1, 40, 1], ['step', 'Yearly step-up', 'pct', 0, 50, 1]],
  lump: [['amount', 'Total investment', 'money', 1000, 10000000, 1000], ['rate', 'Expected return', 'rate', 1, 30, 0.5], ['time', 'Time period', 'years', 1, 40, 1]],
  fd: [['amount', 'Deposit amount', 'money', 1000, 10000000, 1000], ['rate', 'Interest rate', 'rate', 1, 15, 0.05], ['time', 'Time period', 'time', 1, 10, 1]],
  rd: [['amount', 'Monthly deposit', 'money', 100, 100000, 100], ['rate', 'Interest rate', 'rate', 1, 15, 0.05], ['time', 'Time period', 'time', 1, 10, 1]],
};
// Optional prepayments on a reducing balance loan. "at" is the month of the one-time payment.
const PREPAY = [['extra', 'Extra every month', 'money', 0, 100000, 500], ['once', 'One-time payment', 'money', 0, () => info().max, 10000],
  ['at', 'One-time payment in month', 'month', 1, () => loanMonths(state.emi), 1]];
const HARD = { money: 1e10, rate: 50, pct: 100, years: 50, time: 50, month: 600, months: 120 };
const loanMonths = v => Math.max(1, Math.round(v.unit === 'm' ? v.time : v.time * 12)) || 1;

let saved = {};
try { saved = JSON.parse(localStorage.getItem('paisa')) || {}; } catch {}
const state = {};
for (const tab in DEFAULTS) state[tab] = { ...DEFAULTS[tab], ...(saved.values || {})[tab] };
let tab = DEFAULTS[saved.tab] ? saved.tab : 'emi';
const store = () => { try { localStorage.setItem('paisa', JSON.stringify({ tab, values: state })); } catch {} };

const isMonths = (kind, v) => kind === 'time' && v.unit === 'm';
const sliderMax = (f, v) => { const max = typeof f[4] === 'function' ? f[4]() : f[4]; return isMonths(f[2], v) ? max * 12 : max; };

function drawFields(list = FIELDS[tab], box = $('fields')) {
  const v = state[tab];
  box.textContent = '';
  for (const f of list) {
    const [key, , kind, min, , step] = f;
    const label = tab !== 'emi' ? f[1] : key === 'rate' && kindOf(v) === 'flat' ? 'Flat interest rate'
      : key === 'time' && v.type === 'education' ? 'Repayment tenure' : f[1];
    const field = document.createElement('div');
    field.className = 'field';
    const pre = kind === 'money' ? '<span>₹</span>' : '';
    const post = kind === 'rate' ? '<span>% a year</span>' : kind === 'pct' ? `<span>%${key === 'fee' ? ' of loan' : ''}</span>` : kind === 'years' ? '<span>years</span>'
      : kind === 'months' ? '<span>months</span>'
      : kind === 'time' ? `<select aria-label="${label} in"><option value="y">years</option><option value="m">months</option></select>` : '';
    field.innerHTML = `<div class="line"><label for="f-${key}">${label}</label><div class="box">${pre}<input id="f-${key}" type="number" inputmode="decimal" min="0">${post}</div></div>
      <input type="range" aria-label="${label}"><small class="words"></small>`;
    const [number, range] = field.querySelectorAll('input');
    const unit = field.querySelector('select');
    const setRange = () => {
      range.min = isMonths(kind, v) ? 1 : min;
      range.max = sliderMax(f, v);
      range.step = isMonths(kind, v) ? 1 : step;
      range.value = v[key];
    };
    const showWords = () => { field.querySelector('.words').textContent = kind === 'money' ? words(v[key]) : ''; };
    field.refresh = setRange;
    number.value = v[key];
    setRange();
    showWords();
    number.oninput = () => { v[key] = number.value === '' ? NaN : Math.min(+number.value, HARD[kind] * (isMonths(kind, v) ? 12 : 1)); range.value = v[key]; showWords(); update(); };
    number.onblur = () => { if (+number.value !== v[key] && Number.isFinite(v[key])) number.value = v[key]; };
    range.oninput = () => { v[key] = +range.value; number.value = range.value; showWords(); update(); };
    if (unit) {
      unit.value = v.unit;
      unit.onchange = () => {
        v[key] = v.unit === 'y' ? Math.round(v[key] * 12) : +(v[key] / 12).toFixed(2);
        v.unit = unit.value;
        number.value = v[key];
        setRange();
        update();
      };
    }
    box.append(field);
  }
}

/* ---------- Calculations ---------- */

// Each returns the headline, the two parts of the total, and one entry per year:
// { a, b } are the two stacked parts, cells are the table row after the year.
const emiFor = (P, r, n) => r ? P * r * (1 + r) ** n / ((1 + r) ** n - 1) : P / n;
const span = m => [[Math.floor(m / 12), 'year'], [m % 12, 'month']].filter(([x]) => x).map(([x, w]) => `${x} ${w}${x > 1 ? 's' : ''}`).join(' ');

function loan(v) {
  const { amount: P0, rate } = v;
  const n = loanMonths(v);
  const type = LOANS[v.type] ? v.type : 'home';
  // Education loans: simple interest runs during study and the grace period. It is
  // either paid every month then, or added to the loan when the EMI starts.
  const study = type === 'education' ? Math.max(0, Math.round(v.study) || 0) : 0;
  const studyInterest = P0 * rate / 100 * study / 12;
  const P = study && v.studyPay !== 'pay' ? P0 + studyInterest : P0;
  const years = [];
  const add = (m, principal, interest, balance, prepaid) => {
    const year = years[Math.ceil(m / 12) - 1] ||= { a: 0, b: 0, months: 0, prepaid: 0 };
    year.a += principal;
    year.b += interest;
    year.prepaid += prepaid;
    year.months++;
    year.cells = [year.a, year.b, Math.max(0, balance), year.prepaid]; // the table shows as many as it has headings
  };
  const base = { chart: 'Paid each year', legend: ['Principal paid', 'Interest paid'], head: ['Principal paid', 'Interest paid', 'Loan left'], years, extra: [] };

  // Flat rate: interest on the full amount for the whole tenure.
  if (kindOf({ ...v, type }) === 'flat') {
    const interest = P * rate / 100 * n / 12, emi = (P + interest) / n;
    for (let m = 1; m <= n; m++) add(m, P / n, interest / n, P - P / n * m, 0);
    // The reducing balance rate that gives the same EMI, found by halving the range.
    let lo = 0, hi = 1;
    for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (emiFor(P, mid, n) < emi) lo = mid; else hi = mid; }
    const real = lo * 1200;
    return {
      ...base, hero: ['Monthly EMI', emi], parts: [['Principal amount', P], ['Total interest', interest]], total: ['Total amount to pay', P + interest],
      extra: [['Same cost as a reducing rate of', `${real.toFixed(2)}% a year`, 'info']],
      note: `A ${rate}% flat rate costs as much as ${real.toFixed(2)}% on a reducing balance, the way banks quote their rates.`,
    };
  }

  // Reducing balance, with optional extra payments that cut the tenure.
  const r = rate / 1200, emi = emiFor(P, r, n);
  const prepays = LOANS[type].prepay !== false;
  const extra = prepays && v.extra > 0 ? v.extra : 0, once = prepays && v.once > 0 ? v.once : 0, at = Math.round(v.at);
  let balance = P, paidInterest = 0, prepaidTotal = 0, m = 0;
  while (balance > 0.005 && m < n) {
    m++;
    const interest = balance * r, principal = Math.min(emi - interest, balance);
    balance -= principal;
    const prepaid = Math.min(balance, extra + (m === at ? once : 0));
    balance -= prepaid;
    paidInterest += interest;
    prepaidTotal += prepaid;
    add(m, principal + prepaid, interest, balance, prepaid);
  }
  const interestAll = paidInterest + studyInterest;
  const result = {
    ...base, hero: ['Monthly EMI', emi], parts: [['Principal amount', P0], ['Total interest', interestAll]], total: ['Total amount to pay', P0 + interestAll],
    note: `You pay ${money(emi)} every month for ${m} months.`,
  };
  if (study) {
    result.chart = 'Paid each year of repayment';
    result.extra = v.studyPay === 'pay'
      ? [['Interest to pay each month during study', money(P0 * rate / 1200), 'info']]
      : [['Interest during study, added to the loan', money(studyInterest), 'info'], ['Loan when the EMI starts', money(P), 'info']];
    result.note = `The EMI starts after ${span(study)} and runs for ${m} months.`;
  }

  // Credit card EMIs: a processing fee, and 18% GST on the interest and the fee.
  if (type === 'card') {
    const fee = P0 * (v.fee > 0 ? v.fee : 0) / 100, gst = 0.18 * (paidInterest + fee), cost = paidInterest + fee + gst;
    result.parts = [['Principal amount', P0], ['Interest, fee and GST', cost]];
    result.total = ['Total amount to pay', P0 + cost];
    result.extra = [['Interest', money(paidInterest), 'info'], ['Processing fee', money(fee), 'info'], ['GST at 18% on interest and fee', money(gst), 'info']];
    result.note = `Each bill has the EMI plus 18% GST on that month's interest, about ${money(P0 * r * 0.18)} in the first month. The fee and its GST usually come in the first bill.`;
  }

  if (prepaidTotal > 0) {
    result.head = [...base.head, 'Prepaid'];
    result.extra = [...result.extra, ['Interest saved', money(emi * n - P - paidInterest), 'gain'], ['Loan ends', m < n ? `${span(n - m)} earlier` : 'on time', 'gain']];
    result.note = `With ${money(prepaidTotal)} prepaid, you pay ${money(emi)} a month for ${m} months instead of ${n}. Your EMI stays the same.`;
  }
  return result;
}

// Savings: value(m) gives { invested, value } at the end of month m.
function savings(months, value, heroLabel, partNames, note) {
  const years = [];
  for (let y = 1; (y - 1) * 12 < months; y++) {
    const m = Math.min(y * 12, months);
    const { invested, total } = value(m);
    years.push({ a: invested, b: total - invested, months: m - (y - 1) * 12, cells: [invested, total - invested, total] });
  }
  const end = value(months);
  return {
    hero: [heroLabel, end.total], parts: [[partNames[0], end.invested], [partNames[1], end.total - end.invested]], total: null,
    chart: 'Value at the end of each year', legend: partNames, head: [partNames[0], partNames[1], 'Total value'], years, note,
  };
}

function sip({ amount, rate, time, step }) {
  const i = rate / 1200, months = Math.round(time * 12);
  const list = []; // { invested, total } after each month; money goes in at the start of the month
  let invested = 0, total = 0, monthly = amount;
  for (let m = 1; m <= months; m++) {
    if (m > 1 && (m - 1) % 12 === 0) monthly *= 1 + (step || 0) / 100;
    invested += monthly;
    total = (total + monthly) * (1 + i);
    list.push({ invested, total });
  }
  const note = step ? `Your monthly investment goes up by ${step}% every year, to ${money(monthly)} in the last year.` : 'Money goes in at the start of each month and grows every month.';
  return savings(months, m => list[m - 1], 'Total value', ['Invested amount', 'Est. returns'], note);
}

function lump({ amount, rate, time }) {
  const months = Math.round(time * 12);
  return savings(months, m => ({ invested: amount, total: amount * (1 + rate / 100) ** (m / 12) }), 'Total value', ['Invested amount', 'Est. returns'], 'Returns grow once a year on the whole amount.');
}

// Indian banks add FD and RD interest every quarter.
function fd({ amount, rate, time, unit }) {
  const months = Math.round(unit === 'm' ? time : time * 12);
  return savings(months, m => ({ invested: amount, total: amount * (1 + rate / 400) ** (m / 3) }), 'Maturity amount', ['Deposit amount', 'Total interest'], 'Interest is added every 3 months, as most Indian banks do.');
}

function rd({ amount, rate, time, unit }) {
  const months = Math.round(unit === 'm' ? time : time * 12);
  const q = rate / 400;
  const value = m => {
    let total = 0;
    for (let k = 1; k <= m; k++) total += amount * (1 + q) ** ((m - k + 1) / 3);
    return { invested: amount * m, total };
  };
  return savings(months, value, 'Maturity amount', ['Total deposit', 'Total interest'], 'Interest is added every 3 months, as most Indian banks do.');
}

const CALC = { emi: loan, sip, lump, fd, rd };

/* ---------- Results ---------- */

function problem(v) {
  const names = Object.fromEntries(FIELDS[tab].map(f => [f[0], f[1].toLowerCase()]));
  if (!(v.amount > 0)) return `Enter the ${names.amount}.`;
  if (!(v.rate >= 0)) return 'Enter the interest rate.';
  if (!(v.time > 0) || Math.round(v.unit === 'm' ? v.time : v.time * 12) < 1) return `Enter the ${names.time}.`;
  if ('step' in v && !(v.step >= 0)) return 'Enter the yearly step-up, or 0.';
  return '';
}

let current = null;
function update() {
  store();
  const v = state[tab];
  const error = problem(v);
  $('error').textContent = error;
  $('error').hidden = !error;
  for (const id of ['hero', 'heroWords', 'summary', 'note', 'yearly']) $(id).hidden = !!error;
  $('heroLabel').textContent = '';
  if (error) return;

  const r = current = CALC[tab](v);
  $('heroLabel').textContent = r.hero[0];
  $('hero').textContent = money(r.hero[1]);
  $('heroWords').textContent = r.hero[1] >= 1e5 ? words(r.hero[1]) : '';
  $('heroWords').hidden = r.hero[1] < 1e5;
  const whole = r.parts[0][1] + r.parts[1][1];
  const share = x => whole > 0 ? Math.round(x / whole * 100) : 0;
  $('bar1').style.flex = r.parts[0][1];
  $('bar2').style.flex = r.parts[1][1];
  $('bar2').hidden = r.parts[1][1] <= 0;
  const rows = r.parts.map(([name, value], i) => `<div><span class="sw s${i + 1}"></span>${name}<b>${money(value)}</b><small>${share(value)}%</small></div>`);
  if (r.total) rows.push(`<div class="total">${r.total[0]}<b>${money(r.total[1])}</b></div>`);
  for (const [label, text, cls] of r.extra || []) rows.push(`<div class="${cls}">${label}<b>${text}</b></div>`);
  if (tab === 'emi') for (const field of $('prepayFields').children) field.refresh();
  $('rows').innerHTML = rows.join('');
  $('note').textContent = r.note;

  $('chartTitle').textContent = r.chart;
  $('legend').innerHTML = r.legend.map((name, i) => `<span><i class="sw s${i + 1}"></i>${name}</span>`).join('');
  $('thead').innerHTML = `<tr><th>Year</th>${r.head.map(h => `<th>${h}</th>`).join('')}</tr>`;
  $('tbody').innerHTML = r.years.map((y, i) => `<tr><td>${yearName(y, i)}</td>${y.cells.slice(0, r.head.length).map(c => `<td>${money(c)}</td>`).join('')}</tr>`).join('');
  drawChart();
}

const yearName = (y, i) => `Year ${i + 1}` + (y.months < 12 ? ` (${y.months} month${y.months > 1 ? 's' : ''})` : '');

/* ---------- Chart: one stacked column per year ---------- */

function niceStep(x) {
  const p = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= x);
}

// A column part with its top corners rounded (the data end); square at the bottom.
function part(x, top, w, h, cls, rounded) {
  if (h <= 0) return '';
  const r = rounded ? Math.min(4, h, w / 2) : 0;
  return `<path class="${cls}" d="M${x},${top + h}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${top + h}Z"/>`;
}

function drawChart() {
  if (!current || $('yearly').hidden) return;
  const data = current.years;
  const W = $('chart').clientWidth || 600, H = 240, L = 52, R = 4, T = 8, B = 22;
  const max = Math.max(...data.map(d => d.a + Math.max(0, d.b))) || 1;
  const step = niceStep(max / 4), top = Math.ceil(max / step) * step;
  const y = v => T + (H - T - B) * (1 - v / top);
  const slot = (W - L - R) / data.length;
  const bar = Math.max(2, Math.min(24, slot * 0.6));
  const every = Math.ceil(30 / slot);
  let svg = '';
  for (let t = 0; t <= top + step / 2; t += step) svg += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${short(t)}</text>`;
  data.forEach((d, i) => {
    const x = L + slot * i + (slot - bar) / 2;
    const ya = y(d.a), yb = y(d.a + Math.max(0, d.b));
    const hb = ya - yb - 2; // 2px gap between the two parts
    svg += part(x, ya, bar, y(0) - ya, 'p1', hb < 1);
    if (hb >= 1) svg += part(x, yb, bar, hb, 'p2', true);
    if (i % every === 0 || i === data.length - 1 && data.length > 1 && (i % every) * slot > 24) svg += `<text x="${x + bar / 2}" y="${H - 6}" text-anchor="middle">${i + 1}</text>`;
    svg += `<rect class="hit" data-i="${i}" tabindex="0" x="${L + slot * i}" y="${T}" width="${slot}" height="${H - T - B}" aria-label="${yearName(d, i)}"/>`;
  });
  $('chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${current.chart}. The table below has every value.">${svg}</svg>`;
}

function showTip(e) {
  const hit = e.target.closest('.hit');
  if (!hit) return;
  const i = +hit.dataset.i, d = current.years[i];
  const tip = $('tip');
  tip.innerHTML = `<b>${yearName(d, i)}</b>` + current.head.map((h, k) => `<div>${k < 2 ? `<span class="sw s${k + 1}"></span>` : ''}${h}<em>${money(d.cells[k])}</em></div>`).join('');
  tip.hidden = false;
  const box = $('chart').getBoundingClientRect(), rect = hit.getBoundingClientRect();
  let left = rect.left - box.left + rect.width / 2 - tip.offsetWidth / 2;
  left = Math.max(0, Math.min(left, box.width - tip.offsetWidth));
  tip.style.left = left + 'px';
  tip.style.top = Math.max(0, -tip.offsetHeight + 40) + 'px';
}
const hideTip = () => { $('tip').hidden = true; };
$('chart').addEventListener('pointerover', showTip);
$('chart').addEventListener('focusin', showTip);
$('chart').addEventListener('pointerleave', hideTip);
$('chart').addEventListener('focusout', hideTip);
new ResizeObserver(() => drawChart()).observe($('chart'));

/* ---------- Tabs ---------- */

function showTab(name) {
  tab = name;
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === tab);
  $('types').hidden = $('loanMore').hidden = tab !== 'emi';
  for (const b of $('types').children) b.setAttribute('aria-pressed', b.dataset.type === state.emi.type);
  const kind = kindOf(state.emi), flat = kind === 'flat';
  for (const b of $('kinds').children) b.setAttribute('aria-pressed', b.dataset.kind === kind);
  $('kindBox').hidden = info().flat === false;
  $('prepay').hidden = flat || info().prepay === false;
  $('loanMore').hidden ||= $('kindBox').hidden && $('prepay').hidden;
  $('flatNote').hidden = !flat;
  $('studyBox').hidden = tab !== 'emi' || state.emi.type !== 'education';
  for (const b of $('studyPay').children) b.setAttribute('aria-pressed', b.dataset.pay === state.emi.studyPay);
  drawFields();
  $('typeFields').textContent = '';
  if (tab === 'emi') {
    drawFields(info().fields || [], $('typeFields'));
    drawFields(PREPAY, $('prepayFields'));
    if (state.emi.extra > 0 || state.emi.once > 0) $('prepay').open = true;
  }
  update();
}
$('studyPay').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  state.emi.studyPay = b.dataset.pay;
  showTab('emi');
};
$('kinds').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  state.emi.kind = b.dataset.kind;
  showTab('emi');
};
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); };
$('types').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  Object.assign(state.emi, LOANS[b.dataset.type].start, { type: b.dataset.type });
  showTab('emi');
};
showTab(tab);
