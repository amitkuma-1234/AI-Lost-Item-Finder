"""Builds the Blifark AI logo files. Usage: python scripts/make-logo.py path/to/Exo2-Italic[wght].ttf
Wordmark letters are outlined from Exo 2 Italic (SIL Open Font License)."""
import sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
out = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'brand'
out.mkdir(parents=True, exist_ok=True)

DEFS = '''<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#22E0FF"/><stop offset="1" stop-color="#1557F5"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="1" y2=".5"><stop stop-color="#1E8BFF"/><stop offset=".55" stop-color="#7A3CFF"/><stop offset="1" stop-color="#D46BFF"/></linearGradient><linearGradient id="c" x1="0" y1=".6" x2="1" y2=".2"><stop stop-color="#1B4DF0"/><stop offset=".5" stop-color="#7B35FF"/><stop offset="1" stop-color="#C865FF"/></linearGradient><linearGradient id="d" x1="0" y1=".7" x2="1" y2=".2"><stop stop-color="#1FE3FF"/><stop offset=".5" stop-color="#8FA8FF"/><stop offset="1" stop-color="#F07BFF"/></linearGradient></defs>'''
STEM = '<path fill="url(#a)" d="M186 32 94 370Q90 388 108 388H160L238 104Q242 91 256 92L212 18Q192 13 186 32Z"/>'
TOP = '<path fill="url(#b)" d="M212 18 398 72C454 90 478 140 442 178 424 196 400 212 368 224 392 198 406 162 388 140 376 126 350 118 256 92Z"/>'
LOW = '<path fill="url(#c)" d="M368 224C390 212 408 208 424 209 476 218 512 268 496 318 480 366 424 394 330 394L108 388 166 366 172 344C300 352 396 340 420 304 436 276 416 242 368 224Z"/>'
PIN = '<path fill="{c}" fill-rule="evenodd" d="M292 190a35 35 0 0 1 35 35c0 24-20 36-35 60-15-24-35-36-35-60a35 35 0 0 1 35-35Zm0 20a15 15 0 1 0 0 30 15 15 0 0 0 0-30Z"/>'
AIM = '<g class="aim" fill="none" stroke="#2B8CFF" stroke-width="5" stroke-linecap="round"><circle cx="292" cy="232" r="82" opacity=".75"/><circle cx="292" cy="232" r="61" opacity=".5"/><path stroke="#25D8FF" d="M292 138V178M292 286V326M198 232H238M346 232H386"/></g>'
ORBIT = '<path fill="url(#d)" d="M112 240C0 284-30 350 60 366 220 392 590 312 570 222 564 186 500 184 458 188 520 192 552 206 546 232 532 300 230 370 82 348 8 336 40 288 112 240Z"/>'
STAR = '<path class="star" fill="{c}" d="M480 40Q484 73 517 77 484 81 480 114 476 81 443 77 476 73 480 40Z"/>'
def mark(c='#F4F6FF', full=True):
    return STEM + LOW + TOP + (AIM if full else '') + PIN.format(c=c) + (ORBIT + STAR.format(c=c) if full else '')

def write(name, box, body, label='Blifark AI'):
    (out / name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" role="img" aria-label="{label}"><title>{label}</title>{DEFS}{body}</svg>\n', encoding='utf-8')

write('icon.svg', '-10 -80 600 600', mark())
write('icon-light.svg', '-10 -80 600 600', mark('#0B1030'))
BG = '<defs><radialGradient id="bg" cx=".5" cy=".35" r=".8"><stop stop-color="#101A5C"/><stop offset="1" stop-color="#03040F"/></radialGradient></defs>'
# Full-bleed: phones apply their own mask, so the mark stays in the central safe zone.
write('app-icon.svg', '0 0 512 512', BG + '<rect width="512" height="512" fill="url(#bg)"/><g transform="translate(74 114) scale(.64)">' + mark() + '</g>')
# Small sizes drop the crosshair, orbit and star so the B and pin stay readable.
BIG = '<g transform="translate(-204 -164) scale(1.7)">' + PIN.format(c='#fff') + '</g>'
write('favicon.svg', '0 0 512 512', '<rect width="512" height="512" rx="112" fill="#03040F"/><g transform="translate(-52 34) scale(1.08)">' + STEM + LOW + TOP + BIG + '</g>')
CSS = '''<style>.aim{transform-origin:292px 232px;animation:t 2.4s cubic-bezier(.6,0,.3,1) infinite}.star{transform-origin:480px 77px;animation:s 2.4s ease-in-out infinite}@keyframes t{0%{transform:rotate(0) scale(1.12)}60%{transform:rotate(180deg) scale(.94)}100%{transform:rotate(360deg) scale(1.12)}}@keyframes s{0%,55%{transform:scale(.25);opacity:.3}72%{transform:scale(1.25);opacity:1}100%{transform:scale(.25);opacity:.3}}@media(prefers-reduced-motion:reduce){.aim,.star{animation:none}}</style>'''
write('loading.svg', '-10 -80 600 600', CSS + mark(), 'Loading')

font = instantiateVariableFont(TTFont(sys.argv[1]), {'wght': 760})
gs, cmap = font.getGlyphSet(), font.getBestCmap()
def text(s, x, size, base):
    k, d = size / font['head'].unitsPerEm, ''
    for ch in s:
        g = gs[cmap[ord(ch)]]; p = SVGPathPen(gs, lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
        g.draw(TransformPen(p, (k, 0, 0, -k, x, base))); d += p.getCommands(); x += g.width * k
    return d, x
word, end = text('Blifark', 0, 130, 104)
ai, ai_end = text('AI', end + 34, 92, 91)
BADGE = f'<path fill="url(#c)" stroke="#6FB8FF" stroke-width="2.5" d="M{end+38:.0f} 12H{ai_end+22:.0f}q18 0 14 18L{ai_end+22:.0f} 94q-4 14-18 14H{end+22:.0f}q-18 0-14-18L{end+18:.0f} 26q4-14 20-14Z"/>'
def wm(c): return f'<path fill="{c}" d="{word}"/>{BADGE}<path fill="#fff" d="{ai}"/>'
W = ai_end + 42
write('wordmark.svg', f"0 0 {W:.0f} 138", wm("#F4F6FF")); write('wordmark-light.svg', f"0 0 {W:.0f} 138", wm("#0B1030"))
