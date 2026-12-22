/**
 * The demo site's film page: the promo film (scripts/promo.ts) in a player, with the
 * command and the ways on from it. GitHub won't play a video kept in a repository from a
 * README, so the README links here. Built by scripts/site.ts.
 */
import { escapeXml as esc } from '../src/format.ts';
import type { Lang } from '../src/i18n.ts';
import { DISPLAY_FAMILY, FONT_FACE, HEADLINE_FAMILY } from '../src/render/font.ts';

export const filmFile = (lang: Lang): string => (lang === 'zh' ? 'zh-film.html' : 'film.html');

const COPY = {
  en: {
    title: 'Commitale in 30 seconds',
    lead: 'Your year in code and with AI, told as a story. Every report page in the film is the real thing, running on sample data.',
    sound: 'Narrated, with music. Turn the sound on.',
    sample: 'See a sample report',
    all: 'Every personality and style',
    label: 'The Commitale film: a terminal runs npx commitale, then report pages in five styles, a personality reel, share posters, and the command again.',
    other: { label: '中文', lang: 'zh' },
    report: './',
    gallery: 'personalities.html',
  },
  zh: {
    title: '30 秒看懂 Commitale',
    lead: '把你这一年写的代码、用的 AI，讲成一个故事。片中的每一页报告都是真的，用示例数据运行。',
    sound: '有旁白和配乐，建议打开声音。',
    sample: '看示例报告',
    all: '全部人格和风格',
    label: 'Commitale 宣传片：终端里运行 npx commitale，随后是五种风格的报告页面、人格转盘、分享海报，最后再次出现命令。',
    other: { label: 'English', lang: 'en' },
    report: 'zh.html',
    gallery: 'zh-personalities.html',
  },
} as const;

export function renderFilmPage(lang: Lang, repo: string): string {
  const c = COPY[lang];
  const other = lang === 'zh' ? 'en' : 'zh';
  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.title)} · Commitale</title>
<style>${FONT_FACE}
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:#0b0b12;color:#f3ebdd;font-family:'${DISPLAY_FAMILY}',system-ui,sans-serif;line-height:1.5}
main{max-width:1120px;margin:0 auto;padding:56px 20px 72px}
.top{display:flex;justify-content:space-between;align-items:center;gap:16px;font-size:14px;margin-bottom:40px}
.top a{color:inherit;text-decoration:none;opacity:.75}.top a:hover{opacity:1}
.kicker{font-weight:700;letter-spacing:.18em;font-size:13px;color:#f2c14e}
h1{font-family:'${HEADLINE_FAMILY}',Impact,sans-serif;font-weight:400;font-size:clamp(40px,7vw,76px);line-height:1;letter-spacing:.01em;text-transform:uppercase;margin:14px 0 18px}
/* The headline face has no Chinese, and the system's regular weight beside it looks thin. */
html[lang=zh-CN] h1{font-family:'${DISPLAY_FAMILY}','Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif;font-weight:700;font-size:clamp(34px,6vw,64px);line-height:1.1;text-transform:none}
.lead{font-size:18px;max-width:680px;color:#cfc8bb;margin:0}
/* The film's own print look: a hard, offset block of colour behind the frame. */
.frame{margin:34px 12px 0 0;border-radius:14px;background:#e0452f;box-shadow:12px 12px 0 #e0452f}
video{display:block;width:100%;height:auto;aspect-ratio:16/9;border-radius:14px;background:#000}
.sound{margin:28px 0 0;font-size:14px;color:#9d978c}
.cta{display:flex;flex-wrap:wrap;gap:12px;margin:18px 0 0}
.cta a{font:600 15px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;padding:10px 16px;border-radius:999px;background:#f3ebdd;color:#0b0b12;text-decoration:none}
.cta a.ghost{font-family:inherit;background:none;color:#f3ebdd;border:1px solid rgba(243,235,221,.3)}
footer{margin-top:56px;font-size:13px;color:#9d978c}footer a{color:inherit}
@media (max-width:520px){.frame{margin-right:8px;box-shadow:8px 8px 0 #e0452f}}
</style>
</head>
<body>
<main>
<div class="top"><span class="kicker">COMMITALE</span><a href="${filmFile(other)}" lang="${c.other.lang}">${c.other.label}</a></div>
<h1>${esc(c.title)}</h1>
<p class="lead">${esc(c.lead)}</p>
<div class="frame"><video controls playsinline preload="metadata" poster="film-${lang}.jpg" aria-label="${esc(c.label)}"><source src="film-${lang}.mp4" type="video/mp4"></video></div>
<p class="sound">${esc(c.sound)}</p>
<div class="cta"><a href="${repo}">npx commitale ↗</a><a class="ghost" href="${c.report}">${esc(c.sample)} →</a><a class="ghost" href="${c.gallery}">${esc(c.all)} →</a></div>
<footer><a href="${repo}">github.com/qry6868/commitale</a></footer>
</main>
</body>
</html>
`;
}
