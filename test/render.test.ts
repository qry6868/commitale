import assert from 'node:assert/strict';
import { test } from 'node:test';
import { escapeXml as esc } from '../src/format.ts';
import { strings } from '../src/i18n.ts';
import { CARD_SIZES, renderCard, type CardFormat } from '../src/render/card.ts';
import { renderHtml } from '../src/render/html.ts';
import { icon, type FunIcon, type MomentIcon } from '../src/render/icons.ts';
import { LOOKS } from '../src/render/looks.ts';
import { renderPoster } from '../src/render/poster.ts';
import { PROJECT_LINK, PROJECT_URL, qrCode } from '../src/render/qr.ts';
import { change, computeStats, type PersonaId } from '../src/stats.ts';
import type { Commit } from '../src/types.ts';

const PERSONAS: PersonaId[] = ['nightOwl', 'earlyBird', 'weekendWarrior', 'marathoner', 'bugHunter', 'cleaner', 'polyglot', 'nineToFive', 'builder'];
const FORMATS: CardFormat[] = ['wide', 'square', 'story'];

function commits(): Commit[] {
  return ['2026-01-05', '2026-01-06', '2026-03-10'].map((date, i) => ({
    hash: `h${i}`,
    repo: '/code/secret-plans',
    authorName: 'Ada',
    authorEmail: 'ada@example.com',
    date,
    hour: 23,
    minute: 10,
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
    timestamp: Date.parse(`${date}T23:10:00Z`),
    subject: 'fix: <the> & "thing"',
    files: [{ path: 'src/a.ts', added: 40, deleted: 3 }],
  }));
}

test('change() is a rounded percent, undefined without a baseline', () => {
  assert.equal(change(132, 100), 32);
  assert.equal(change(88, 100), -12);
  assert.equal(change(5, 0), undefined);
  assert.equal(change(5, undefined), undefined);
});

for (const lang of ['en', 'zh'] as const) {
  test(`every personality renders every card size cleanly (${lang})`, () => {
    const t = strings(lang);
    for (const persona of PERSONAS) {
      for (const previous of [undefined, { year: 2025, commits: 2, added: 200, activeDays: 4, longestStreak: 1, partial: false }]) {
        const ai = previous ? { tokens: 1_240_000_000, input: 1, output: 1, cacheRead: 1, cacheWrite: 1, sessions: 40, activeDays: 3, tools: [{ name: 'Claude Code', tokens: 1_240_000_000 }], models: [], byMonth: new Array(12).fill(0), busiestDay: { date: '2026-01-05', tokens: 9 }, previous: { year: 2025, tokens: 620_000_000, partial: false } } : undefined;
        const w = { ...computeStats(commits(), { year: 2026, name: 'Ada <&>' }), personas: [persona], previous, ai };
        const cards = Object.fromEntries(FORMATS.map((f) => [f, renderCard(w, t, f)])) as Record<CardFormat, string>;
        for (const f of FORMATS) {
          const [width, height] = CARD_SIZES[f];
          assert.ok(cards[f].startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"`));
          // Share images never name a repo; the report the user keeps can.
          assert.doesNotMatch(cards[f], /NaN|undefined|Ada <&>|secret-plans/, `${persona} ${f}`);
          assert.ok(cards[f].includes(`id="${f}-bg"`), 'ids are unique per format');
          assert.doesNotMatch(cards[f], /Gradient|<filter/, `${persona} card ${f} is flat`);
          assert.equal(cards[f].includes(t.cardVs(50, 2025, false)), Boolean(previous), `${persona} ${f} comparison`);
        }
        const posters = Object.fromEntries(FORMATS.map((f) => [f, renderPoster(w, t, f)])) as Record<CardFormat, string>;
        for (const f of FORMATS) {
          assert.doesNotMatch(posters[f], /NaN|undefined|Ada <&>|secret-plans/, `${persona} poster ${f}`);
          // Someone scrolling past should see at once that this is about code.
          assert.ok(posters[f].toLowerCase().includes(t.cardTitle(2026).toLowerCase()), `${persona} poster ${f} says what it is`);
          // The fact behind the personality, and the waveform's month axis.
          assert.ok(posters[f].includes(t.punchlines[persona](w)), `${persona} poster ${f} has its punchline`);
          assert.ok(posters[f].includes(`>${t.months[11]}</text>`), `${persona} poster ${f} labels the months`);
          // A square poster drops its lists when a two-line name leaves no room.
          if (f !== 'square') assert.ok(posters[f].includes(t.types.fix), `${persona} poster ${f} lists commit types`);
          assert.ok(posters[f].includes(`id="poster-${f}-bg"`), 'poster ids differ from the stats cards');
          // Every share image says where it came from: the command, the address, and on posters a QR code.
          assert.ok(posters[f].includes('npx commitale') && posters[f].includes(PROJECT_LINK) && posters[f].includes('fill="#111"'), `${persona} poster ${f} leads back to the project`);
          assert.ok(posters[f].lastIndexOf('fill="#111"') > posters[f].lastIndexOf('mix-blend-mode'), `${persona} poster ${f} keeps texture off its QR code`);
          assert.ok(cards[f].includes(PROJECT_LINK), `${persona} card ${f} names the project`);
          // Posters are flat like the report, and only paint and riso need filters.
          assert.doesNotMatch(posters[f], /Gradient/, `${persona} poster ${f} is flat`);
          assert.equal(/id="poster-\w+-(brush|speck)"/.test(posters[f]), ['painterly', 'riso'].includes(LOOKS[persona]), `${persona} poster ${f} filters`);
          // Names are uppercased for the headline face, and CJK names must stay on one line.
          assert.ok(posters[f].toLowerCase().includes(t.personas[persona].name.split(' ').pop()!.toLowerCase()), `${persona} poster names the personality`);
        }
        const html = renderHtml(w, t, { poster: posters, data: cards });
        assert.doesNotMatch(html, /NaN|undefined/, persona);
        assert.equal(html.includes(t.vsYear(50, 2025, false)), Boolean(previous));
        // The reveal spins through the other badges twice and lands on this personality's,
        // and screen readers get the name whole.
        const main = t.personas[persona];
        const faces = [...html.matchAll(/class="face( on)?" data-persona="(\w+)"/g)].map((m) => m[2]);
        assert.equal(faces.length, PERSONAS.length, `${persona} reel has every badge`);
        assert.ok(html.includes(`class="face on" data-persona="${persona}"`), `${persona} shows its own badge without the script`);
        const order = JSON.parse(/data-reel="([^"]+)"/.exec(html)![1]) as number[];
        assert.equal(order.length, 2 * (PERSONAS.length - 1) + 1, `${persona} reel length`);
        assert.equal(faces[order[order.length - 1]], persona, `${persona} reel lands on its badge`);
        assert.ok(order.slice(0, -1).every((i) => faces[i] !== persona), `${persona} reel spins through the others first`);
        assert.ok(html.includes(`aria-label="${main.name}"`), `${persona} name is labelled whole`);
        // Drawn badges replace the emoji on the cards; with this many clip paths, ids must not repeat.
        // The poster's badge and the reveal's last face carry the user's own number.
        const [value, label] = t.figures[persona](w);
        const landing = html.slice(html.indexOf(`class="face on" data-persona="${persona}"`));
        assert.ok(landing.slice(0, landing.indexOf('</svg>')).includes(`>${esc(value)}</text>`), `${persona} reveal shows its number`);
        const style = w.ai ? t.aiStyles.pairProgrammer : undefined;
        for (const f of FORMATS) {
          assert.ok(posters[f].includes(`id="art-poster-${f}-sticker-tile"`) && !posters[f].includes(main.emoji), `${persona} poster ${f} badge`);
          assert.ok(posters[f].includes(`>${esc(value)}</text>`) && posters[f].includes(`>${esc(label)}</text>`), `${persona} poster ${f} badge number`);
          assert.ok(cards[f].includes(`id="art-${f}-persona-tile"`) && !cards[f].includes(main.emoji), `${persona} card ${f} badge`);
          if (style) {
            assert.ok(posters[f].includes(`id="art-poster-${f}-ai-tile"`) && !posters[f].includes(style.emoji), `${persona} poster ${f} AI badge`);
            assert.ok(cards[f].includes(`id="art-${f}-ai-tile"`) && !cards[f].includes(style.emoji), `${persona} card ${f} AI badge`);
          }
        }
        if (style) assert.ok(html.includes('id="art-ai-slide-tile"') && !html.includes(style.emoji), `${persona} report AI badge`);
        // Flat print backdrops: colour fields and dark data pages, the reveal on its own stage,
        // and no glows or gradients anywhere on the page.
        const kinds = [...html.matchAll(/<section class="slide (\w+)" data-tone="(light|dark)" style="--bg:#[0-9A-F]{6};/g)].map((m) => m[1]);
        assert.equal(kinds.length, [...html.matchAll(/<section class="slide/g)].length, `${persona} every page has a backdrop`);
        assert.ok(kinds[0] === 'field' && kinds.includes('data') && kinds.filter((k) => k === 'stage').length === 1, `${persona} page kinds ${kinds}`);
        assert.doesNotMatch(html, /(linear|radial)-gradient\(/, `${persona} has no gradients`);
        // Moments and quirks carry drawn icons, and the charts keep to the palette.
        assert.ok([...html.matchAll(/<div class="moment[^"]*"[^>]*>\s*<span class="icon"><svg class="ico"/g)].length >= 3, `${persona} moment icons`);
        assert.doesNotMatch(html, /#86efac|#fda4af|#3987e5/, `${persona} no off-palette colours`);
        // (The text people share, in the page's script, may carry an emoji.)
        assert.doesNotMatch(html.slice(0, html.indexOf('<script>')), /[🌅🌙💥🏁]/u, `${persona} no emoji icons`);
        // Each personality's report is drawn in its own look; only the painterly one needs filters.
        assert.ok(html.includes(`<body class="look-${LOOKS[persona]}">`), `${persona} look`);
        assert.equal(html.includes('id="lk-paint"'), LOOKS[persona] === 'painterly', `${persona} paint filters`);
        // The opening headline rises word by word, and screen readers still get it whole.
        assert.ok(html.includes(`aria-label="${esc(t.hello(w.name, 2026))}"`) && html.includes('class="kin hero"'), `${persona} opening headline`);
        assert.ok(html.includes(esc(t.teaser(w))), `${persona} opening hook`);
        // The rhythm page asks before it answers: four choices, one of them right (commits are at 11 PM).
        assert.equal([...html.matchAll(/<button data-pick="(\w+)">/g)].length, 4, `${persona} guess choices`);
        assert.ok(html.includes('class="guess" data-answer="night"'), `${persona} guess answer`);
        // The first page is shown before the music is set up, so the name must exist by then.
        assert.ok(html.indexOf('let Music = null') > 0 && html.indexOf('let Music = null') < html.indexOf('function show('), `${persona} music declared before the first page`);
        // Sharing: copy the picture, share it, post it, or download it, and the caption carries the address.
        for (const action of ['image', 'share', 'png', 'copy', 'x', 'svg']) assert.ok(html.includes(`data-action="${action}"`), `${persona} share button ${action}`);
        assert.ok(t.shareText(w).includes(PROJECT_LINK), `${persona} caption names the project`);
        const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
        assert.equal(new Set(ids).size, ids.length, `${persona} page ids are unique`);
      }
    }
  });
}

test('every fun fact and moment has its own drawn icon', () => {
  const ids: FunIcon[] = ['fridayNight', 'reverts', 'typos', 'wip', 'tiny', 'fixStreak', 'session', 'newYear', 'valentine', 'aprilFools', 'halloween', 'christmasEve', 'newYearsEve'];
  const marks = [...ids, ...(['first', 'latest', 'biggest', 'last'] as MomentIcon[])].map(icon);
  assert.ok(marks.every((m) => m.startsWith('<svg class="ico"') && !/NaN|undefined/.test(m)));
  assert.equal(new Set(marks).size, marks.length, 'no two icons look alike');
});

test('the QR code is a square of modules with its three corner markers', () => {
  const svg = qrCode(0, 0, 330);
  assert.ok(PROJECT_URL.endsWith(PROJECT_LINK));
  // 29 modules and a quiet margin of two each side: 33 units across a 330-wide tile.
  assert.ok(svg.includes('scale(10)'));
  // Each corner marker starts with a run of seven dark modules: top-left, top-right, bottom-left.
  for (const corner of ['M2 2h7v1', 'M24 2h7v1', 'M2 24h7v1']) assert.ok(svg.includes(corner), corner);
  // The fourth corner has no marker.
  assert.ok(!svg.includes('M24 24h7v1'));
});
