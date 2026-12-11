// Draws the report's charts from ../data/*.csv as SVG, then prints each to a vector PDF
// with headless Chrome (for pdflatex):  node figures/make-figures.mjs
// Colours: a categorical palette validated for colour-vision deficiency on white
// (blue #2a78d6, orange #eb6834, aqua #1baf7a, yellow #eda100).
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const data = f => {
  const [head, ...rows] = readFileSync(join(here, '../data', f), 'utf8').trim().split('\n')
    .map(l => l.match(/("([^"]|"")*"|[^,]+)/g).map(v => v.replace(/^"|"$/g, '')));
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, isNaN(+r[i]) ? r[i] : +r[i]])));
};

const INK = '#1f2430', MUTED = '#5c6475', GRID = '#dde1e8', SURFACE = '#ffffff';
const BLUE = '#2a78d6', ORANGE = '#eb6834', AQUA = '#1baf7a', YELLOW = '#eda100';
const FONT = `font-family="Helvetica, Arial, sans-serif"`;
const text = (x, y, s, { size = 11, fill = MUTED, anchor = 'start', weight = 400 } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${s}</text>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${FONT}>\n<rect width="${w}" height="${h}" fill="${SURFACE}"/>\n${body}\n</svg>\n`;
/** A row of legend items, each placed after the previous one's label. */
function legend(items, x, y) {
  let b = '';
  for (const [label, color, kind] of items) {
    b += kind === 'box' ? `<rect x="${x}" y="${y - 9}" width="11" height="11" rx="2" fill="${color}"/>`
      : `<line x1="${x}" y1="${y - 4}" x2="${x + 22}" y2="${y - 4}" stroke="${color}" stroke-width="2"${kind === 'dash' ? ' stroke-dasharray="5 4"' : ''}/>`;
    b += text(x + (kind === 'box' ? 17 : 28), y, label, { fill: INK });
    x += 60 + label.length * 6.2;
  }
  return b;
}

/** Figure 1: four small multiples over training, the rule-based bot as a dashed reference. */
function evolution() {
  const agents = data('agents.csv'), byId = Object.fromEntries(agents.map(a => [a.agent_id, a]));
  const ids = ['early', 'L4', 'L5', 'L6', 'L7', 'final'], cats = ['Early', 'L4', 'L5', 'L6', 'L7', 'L8'];
  const panels = [['l1', 'Level 1 cards bought', 16], ['sages', 'Nobles taken', 1.4], ['reserves', 'Reserves', 8], ['elements3', 'Colours with 3 or more cards (of 5)', 5]];
  const W = 650, pw = 325, ph = 190, top0 = 30, H = top0 + 2 * ph;
  let b = legend([['Agent (checkpoints in training order)', BLUE, 'line'], ['Rule-based bot', ORANGE, 'dash']], 8, 16);
  panels.forEach(([key, title, max], p) => {
    const px = (p % 2) * pw, py = top0 + Math.floor(p / 2) * ph;
    const x0 = px + 40, x1 = px + pw - 20, top = py + 34, bottom = py + ph - 30;
    const X = i => x0 + i / (ids.length - 1) * (x1 - x0), Y = v => bottom - v / max * (bottom - top);
    b += text(px + 8, py + 20, title, { fill: INK, weight: 700, size: 12 });
    for (const v of [0, max / 2, max]) b += `<line x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}" stroke="${GRID}"/>` + text(x0 - 7, Y(v) + 4, +v.toFixed(1), { anchor: 'end', size: 10 });
    cats.forEach((c, i) => { b += text(X(i), bottom + 16, c, { anchor: 'middle', size: 10 }); });
    const ref = byId.bot[key];
    b += `<line x1="${x0}" x2="${x1}" y1="${Y(ref)}" y2="${Y(ref)}" stroke="${ORANGE}" stroke-width="2" stroke-dasharray="5 4"/>`;
    const vals = ids.map(id => byId[id][key]), cis = ids.map(id => byId[id][`${key}_ci`]);
    b += `<polyline fill="none" stroke="${BLUE}" stroke-width="2" stroke-linejoin="round" points="${vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/>`;
    vals.forEach((v, i) => {
      b += `<line x1="${X(i)}" x2="${X(i)}" y1="${Y(v - cis[i]).toFixed(1)}" y2="${Y(v + cis[i]).toFixed(1)}" stroke="${BLUE}" stroke-width="1.5"/>`;
      b += `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="3.5" fill="${BLUE}" stroke="${SURFACE}" stroke-width="1.5"/>`;
    });
    const last = vals.length - 1, v = vals[last];
    const ly = Y(v) - 9 > top - 4 && Math.abs(Y(v) - 9 - Y(ref)) > 10 ? Y(v) - 9 : Y(v) + 16;
    b += text(X(last) - 4, ly, v.toFixed(v < 2 ? 2 : 1), { anchor: 'end', fill: INK, size: 10 });
  });
  return svg(W, H, b);
}

/** Figure 2: the first three turns as 100% stacked bars. */
function opening() {
  const rows = data('opening.csv');
  const kinds = [['three_different_pct', 'Three different gems', BLUE], ['two_of_a_kind_pct', 'Two of a kind', ORANGE], ['reserve_pct', 'Reserve', AQUA], ['buy_pct', 'Buy', YELLOW]];
  const W = 650, x0 = 150, x1 = W - 12, bh = 22;
  let b = kinds.map(([, label, color], i) => `<rect x="${8 + i * 150}" y="7" width="11" height="11" rx="2" fill="${color}"/>` + text(8 + i * 150 + 17, 17, label, { fill: INK })).join('');
  let y = 44;
  for (const agent of ['final network', 'rule-based bot']) {
    b += text(8, y + 4, agent === 'final network' ? 'Final network' : 'Rule-based bot', { fill: INK, weight: 700, size: 12 });
    y += 12;
    for (const r of rows.filter(r => r.agent === agent)) {
      b += text(x0 - 10, y + bh / 2 + 4, `Turn ${r.turn}`, { anchor: 'end' });
      const total = kinds.reduce((s, [k]) => s + r[k], 0);
      let x = x0;
      for (const [k, , color] of kinds) {
        if (!r[k]) continue;
        const w = r[k] / total * (x1 - x0);
        b += `<rect x="${(x + 1).toFixed(1)}" y="${y}" width="${Math.max(w - 2, 1).toFixed(1)}" height="${bh}" rx="3" fill="${color}"/>`;
        if (w > 30) b += text(x + w / 2, y + bh / 2 + 4, `${Math.round(r[k])}%`, { anchor: 'middle', fill: color === YELLOW || color === AQUA ? INK : SURFACE, weight: 700, size: 10 });
        x += w;
      }
      y += bh + 5;
    }
    y += 16;
  }
  return svg(W, y - 8, b);
}

/** Figure 3: average points at the start of each round. */
function points() {
  const rows = data('points_by_round.csv');
  const W = 650, H = 270, x0 = 40, x1 = W - 50, y0 = H - 34, y1 = 40, max = 10, n = rows.length;
  const X = r => x0 + (r - 1) / (n - 1) * (x1 - x0), Y = v => y0 - v / max * (y0 - y1);
  let b = legend([['Final network', BLUE, 'line'], ['Rule-based bot', ORANGE, 'dash']], 8, 16);
  for (const v of [0, 2.5, 5, 7.5, 10]) b += `<line x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}" stroke="${GRID}"/>` + text(x0 - 7, Y(v) + 4, v, { anchor: 'end', size: 10 });
  for (const r of [1, 5, 10, 15, 20, 26]) b += text(X(r), y0 + 16, r, { anchor: 'middle', size: 10 });
  b += text(x1, y0 + 30, 'Round', { anchor: 'end', size: 10 }) + text(x0 - 30, y1 - 10, 'Points', { size: 10 });
  const line = (key, color, dash) => `<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"${dash ? ' stroke-dasharray="5 4"' : ''} points="${rows.map(r => `${X(r.round).toFixed(1)},${Y(r[key]).toFixed(1)}`).join(' ')}"/>`;
  b += line('rule_based_bot', ORANGE, true) + line('final_network', BLUE, false);
  for (const [key, color] of [['final_network', BLUE], ['rule_based_bot', ORANGE]]) {
    const v = rows[n - 1][key];
    b += `<circle cx="${X(n)}" cy="${Y(v)}" r="3.5" fill="${color}" stroke="${SURFACE}" stroke-width="1.5"/>` + text(X(n) + 7, Y(v) + 4, v.toFixed(1), { fill: INK, size: 10 });
  }
  return svg(W, H, b);
}

/** Figure 1: the final network beside the rule-based bot, one row per habit. Each row has its
 *  own scale (the longer bar fills the row), so the bars compare the two players within a
 *  row, and the printed values carry the magnitudes. */
function profile() {
  const byId = Object.fromEntries(data('agents.csv').map(a => [a.agent_id, a]));
  const rows = [['cards', 'Cards bought', 1], ['l1', 'Level 1 cards bought', 1], ['reserves', 'Reserves', 1],
    ['twoOfAKind', 'Two-of-a-kind token takes', 2], ['sages', 'Nobles taken', 2], ['elements3', 'Colours with 3+ cards (of 5)', 2]];
  const W = 650, x0 = 196, x1 = W - 60, bh = 13, rowH = 46, top = 34;
  let b = legend([['Final network', BLUE, 'box'], ['Rule-based bot', ORANGE, 'box']], 8, 16);
  rows.forEach(([key, label, digits], i) => {
    const y = top + i * rowH, ai = byId.final[key], bot = byId.bot[key], max = Math.max(ai, bot);
    if (i) b += `<line x1="8" x2="${W - 8}" y1="${y - 6}" y2="${y - 6}" stroke="${GRID}"/>`;
    b += text(8, y + bh + 6, label, { fill: INK, size: 12 });
    [[ai, BLUE], [bot, ORANGE]].forEach(([v, color], k) => {
      const yy = y + k * (bh + 3), w = Math.max(v / max * (x1 - x0), 2);
      b += `<rect x="${x0}" y="${yy}" width="${w.toFixed(1)}" height="${bh}" rx="3" fill="${color}"/>`;
      b += text(x0 + w + 6, yy + bh - 2, v.toFixed(digits), { fill: INK, size: 11 });
    });
  });
  b += text(8, top + rows.length * rowH + 6, 'Per player per game, each player in games against itself. Each row has its own scale.', { size: 10 });
  return svg(W, top + rows.length * rowH + 14, b);
}

// ---------------------------------------------------------------- method diagrams
const LINE = '#9aa3b5', BOX = '#f5f7fa', AQUA_TEXT = '#128a5f'; // aqua darkened for text on white
const jpeg = f => `data:image/jpeg;base64,${readFileSync(join(here, f)).toString('base64')}`;
const shot = (f, x, y, w) => `<image href="${jpeg(f)}" x="${x}" y="${y}" width="${w}" height="${(w * 900 / 554).toFixed(1)}"/>` +
  `<rect x="${x}" y="${y}" width="${w}" height="${(w * 900 / 554).toFixed(1)}" rx="4" fill="none" stroke="${LINE}"/>`;
/** A box with a bold title and lines of small text (each line already short enough). */
const box = (x, y, w, h, title, lines, { accent = INK, fill = BOX } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${LINE}"/>` +
  text(x + 10, y + 19, title, { fill: accent, weight: 700, size: 12 }) +
  lines.map((l, i) => text(x + 10, y + 37 + i * 15, l, { fill: INK, size: 11 })).join('');
const arrow = (pts, label, at) => {
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ');
  const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1], a = Math.atan2(y2 - y1, x2 - x1);
  const head = [[x2, y2], [x2 - 8 * Math.cos(a - 0.45), y2 - 8 * Math.sin(a - 0.45)], [x2 - 8 * Math.cos(a + 0.45), y2 - 8 * Math.sin(a + 0.45)]];
  return `<path d="${d}" fill="none" stroke="${MUTED}" stroke-width="1.5"/><polygon points="${head.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="${MUTED}"/>` +
    (label ? text(at[0], at[1], label, { size: 10, anchor: at[2] ?? 'middle' }) : '');
};
const moveText = m => m.type === 'coin3' ? `Take ${m.colours.join(', ')}` : m.type === 'coin2' ? `Take two ${m.colours[0]}`
  : `${{ buy: 'Buy', buyReserved: 'Buy reserved', reserve: 'Reserve' }[m.type]} level ${m.card.level} ${m.card.colour} (${m.card.points} pt)`;

/** Training: self-play games feed PPO, which updates the network that plays them. */
function training() {
  const W = 650, H = 318;
  let b = text(8, 16, 'Self-play game', { fill: INK, weight: 700, size: 12 }) + shot('strategy-late-en.jpg', 8, 26, 140);
  b += box(204, 26, 188, 96, 'Game records', ['Every position and move,', 'and who won the game']);
  b += box(448, 26, 194, 96, 'PPO update', ['Moves that came before a win', 'become a little more likely;', 'the value head learns to', 'predict the winner'], { accent: BLUE });
  b += box(448, 150, 194, 112, 'Network', ['Transformer-style encoder', 'over cards, tokens, players', 'Policy head: a probability', 'for every legal move', 'Value head: chance to win'], { accent: BLUE });
  b += box(204, 150, 188, 112, 'Pool of earlier versions', ['Snapshots of the network', 'taken during training', '', 'Levels 4 to 8 of the game', 'are such snapshots']);
  b += arrow([[148, 72], [204, 72]]) + arrow([[392, 72], [448, 72]]) + arrow([[545, 122], [545, 150]]);
  b += arrow([[448, 206], [392, 206]], 'snapshot', [420, 198]);
  b += arrow([[204, 228], [148, 228]], 'opponent', [176, 220]);
  b += arrow([[545, 262], [545, 298], [78, 298], [78, 254]], 'the current network plays the next games', [312, 292]);
  return svg(W, H, b);
}

/** Search: one real position, what the network says and what eight simulations add. */
function searchExample() {
  const ex = JSON.parse(readFileSync(join(here, '../data/search_example.json'), 'utf8'));
  const W = 650, H = 344, pct = v => `${Math.round(v * 100)}%`;
  let b = text(8, 16, 'Round 13, bottom player to move', { fill: INK, weight: 700, size: 12 }) + shot('strategy-mid-en.jpg', 8, 26, 150);
  // Network: policy bars and value.
  const nx = 196, ny = 26, nw = 446;
  b += `<rect x="${nx}" y="${ny}" width="${nw}" height="122" rx="6" fill="${BOX}" stroke="${LINE}"/>`;
  b += text(nx + 10, ny + 19, 'Network (one evaluation)', { fill: BLUE, weight: 700, size: 12 });
  ex.policy.slice(0, 3).forEach((p, i) => {
    const y = ny + 32 + i * 20, bw = Math.max(p.p * 150, 1.5);
    b += text(nx + 10, y + 11, moveText(p.move), { fill: INK, size: 11 });
    b += `<rect x="${nx + 200}" y="${y + 2}" width="${bw.toFixed(1)}" height="11" rx="2" fill="${BLUE}"/>` + text(nx + 206 + bw, y + 11, p.p < 0.01 ? '<1%' : pct(p.p), { fill: INK, size: 11 });
  });
  b += text(nx + 10, ny + 106, `Policy over ${ex.legalMoves} legal moves (top 3 shown) · value head: ${pct(ex.networkWinChance)} chance to win`, { size: 10.5 });
  // Search: the tree that eight simulations built.
  const sy = 166;
  b += `<rect x="${nx}" y="${sy}" width="${nw}" height="152" rx="6" fill="${BOX}" stroke="${LINE}"/>`;
  b += text(nx + 10, sy + 19, `Search (MCTS, ${ex.search.simulations} simulations)`, { fill: AQUA_TEXT, weight: 700, size: 12 });
  b += text(nx + 10, sy + 36, 'Each simulation reshuffles the face-down decks, follows the policy, and', { fill: INK, size: 10.5 });
  b += text(nx + 10, sy + 50, 'scores the position it reaches with the value head.', { fill: INK, size: 10.5 });
  const rx = nx + 16, ry = sy + 74;
  b += `<circle cx="${rx}" cy="${ry}" r="5" fill="${INK}"/>`;
  b += `<line x1="${rx + 5}" y1="${ry}" x2="${rx + 26}" y2="${ry}" stroke="${MUTED}" stroke-width="1.5"/>`;
  b += text(rx + 32, ry + 4, `${moveText(ex.search.chosen)}: ${ex.search.visits} of ${ex.search.simulations}`, { fill: INK, size: 11, weight: 700 });
  const groups = {};
  for (const r of ex.search.opponentReplies) {
    const k = r.move.type === 'reserve' ? `reserve a level ${r.move.card.level} card` : r.move.type === 'coin3' ? 'take three different' : moveText(r.move).toLowerCase();
    groups[k] = (groups[k] ?? 0) + r.visits;
  }
  const replies = Object.entries(groups).sort((a, c) => c[1] - a[1]).map(([k, v]) => `${k} (${v})`).join(', ');
  b += text(rx + 32, ry + 20, 'Opponent replies examined:', { size: 10.5 });
  b += text(rx + 32, ry + 34, replies, { size: 10.5 });
  b += text(nx + 10, sy + 140, `Plays: ${moveText(ex.search.chosen).toLowerCase()} · win chance after search: ${pct(ex.search.winChance)}`, { fill: INK, size: 11, weight: 700 });
  b += arrow([[158, 87], [196, 87]]) + arrow([[158, 233], [196, 233]]);
  return svg(W, H, b);
}

const figs = { 'fig-training': training(), 'fig-search': searchExample(), 'fig-profile': profile(), 'fig-evolution': evolution(), 'fig-opening': opening(), 'fig-points': points() };
for (const [name, s] of Object.entries(figs)) writeFileSync(join(here, `${name}.svg`), s);

// Print each SVG to a one-page PDF of the same size (96 px = 1 in), vector throughout.
const chromePath = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(chromePath)) { console.log('SVGs written; set CHROME to also print PDFs.'); process.exit(0); }
const port = 9461, chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'fig-'))}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets; for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); pending.get(m.id)?.(m.result); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
for (const [name, s] of Object.entries(figs)) {
  const [, w, h] = s.match(/width="(\d+)" height="(\d+)"/).map(Number);
  const html = `<!doctype html><meta charset="utf-8"><title>${name}</title><style>@page{margin:0}html,body{margin:0}svg{display:block}</style>${s}`;
  await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') }); await sleep(400);
  const pdf = await send('Page.printToPDF', { paperWidth: w / 96, paperHeight: h / 96, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, printBackground: true, pageRanges: '1' });
  writeFileSync(join(here, `${name}.pdf`), Buffer.from(pdf.data, 'base64'));
}
chrome.kill();
console.log(`Wrote ${Object.keys(figs).length} figures (SVG and PDF) to ${here}`);
