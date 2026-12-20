"""Builds every Chess Aftermate logo file. Usage: python build.py <Manrope-ExtraBold.ttf> <chrome.exe>"""
import sys, shutil, subprocess, tempfile, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from PIL import Image
FONT, CHROME = sys.argv[1:3]
OUT = pathlib.Path(__file__).resolve().parent.parent
RED, DEEP, IVORY, INK = '#E8452C', '#A82A17', '#FFF4E6', '#1D1522'
KING = 'M42 0h16v12h12v15H58v14H42V27H30V12h12zM18 50Q50 27 82 50Q86 53 84 59L74 90H80Q84 90 84 96T80 102H67Q69 126 80 140H87Q93 140 93 147V160Q93 166 87 166H13Q7 166 7 160V147Q7 140 13 140H20Q31 126 33 102H20Q16 102 16 96T20 90H26L16 59Q14 53 18 50Z'
# Chunkier king for 16-32 px: wider cross and waist, no fine collar.
KING_S = 'M40 0h20v15h19v19H60v18H40V34H21V15h19zM17 58Q50 40 83 58Q88 61 86 67L72 104Q74 124 84 134H90Q97 134 97 141V159Q97 166 90 166H10Q3 166 3 159V141Q3 134 10 134H16Q26 124 28 104L14 67Q12 61 17 58Z'

def full(tile=RED, ghost=DEEP, king=IVORY, gap=RED):
    # Both kings share one pivot: the right corner of the base.
    s, px, py = 1.1, 125, 219
    up = f'translate({px} {py}) scale({s}) translate(-93 -166)'
    dn = f'translate({px} {py}) rotate(40) scale({s}) translate(-93 -166)'
    t = f'<rect width="256" height="256" rx="58" fill="{tile}"/>' if tile else ''
    return (t + f'<path transform="{up}" fill="{ghost}" d="{KING}"/>'
      f'<path transform="{dn}" fill="{king}" stroke="{gap}" stroke-width="13" stroke-linejoin="round" paint-order="stroke" d="{KING}"/>')
def small():
    return (f'<rect width="256" height="256" rx="52" fill="{RED}"/>'
      f'<path transform="translate(126 130) rotate(40) scale(1.22) translate(-50 -83)" fill="{IVORY}" d="{KING_S}"/>')

font = TTFont(FONT); gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font['head'].unitsPerEm
def text(s, x, y, size, color, track=-0.035):
    k = size / upm; d = ''
    for c in s:
        g = cmap[ord(c)]; p = SVGPathPen(gs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
        gs[g].draw(TransformPen(p, (k, 0, 0, -k, x, y))); d += p.getCommands()
        x += gs[g].width * k + track * size
    return f'<path fill="{color}" d="{d}"/>', x
def svg(w, h, body): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-label="Chess Aftermate">{body}</svg>'
def stacked(ink):
    a, _ = text('Chess', 296, 112, 122, ink); b, x = text('After', 296, 230, 122, ink); c, x = text('mate', x, 230, 122, RED)
    return round(x + 8), 256, full() + a + b + c
def line(ink):
    a, x = text('Chess', 300, 168, 120, ink); b, x = text('After', x + 34, 168, 120, ink); c, x = text('mate', x, 168, 120, RED)
    return round(x + 8), 256, full() + a + b + c

files = {'icon': (256, 256, full()), 'icon-small': (256, 256, small()),
  'logo-stacked': stacked(INK), 'logo-stacked-on-dark': stacked(IVORY),
  'logo-horizontal': line(INK), 'logo-horizontal-on-dark': line(IVORY)}
(OUT / 'svg').mkdir(exist_ok=True); (OUT / 'png').mkdir(exist_ok=True)
for n, (w, h, b) in files.items(): (OUT / 'svg' / f'{n}.svg').write_text(svg(w, h, b), encoding='utf-8')

# One transparent browser render of everything, then crop and downscale.
Z, y, html, boxes = 4, 0, '', {}
for n, (w, h, b) in files.items():
    html += f'<div style="position:absolute;left:0;top:{y}px;width:{w}px;height:{h}px">{svg(w, h, b)}</div>'; boxes[n] = (0, y*Z, w*Z, (y+h)*Z); y += h + 10
W = max(f[0] for f in files.values())
t = tempfile.mkdtemp()
try:
    p = pathlib.Path(t); (p/'a.html').write_text('<!doctype html><style>svg{display:block}</style>' + html, encoding='utf-8')
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000', f'--force-device-scale-factor={Z}', f'--user-data-dir={p/"prof"}', f'--window-size={W+20},{y+200}', f'--screenshot={p/"a.png"}', (p/'a.html').as_uri()], check=True, capture_output=True, timeout=50)
    sheet = Image.open(p/'a.png').convert('RGBA'); sheet.load()
finally:
    shutil.rmtree(t, ignore_errors=True)
im = {n: sheet.crop(b) for n, b in boxes.items()}
rs = lambda i, s: i.resize(s, Image.LANCZOS)
for px in (16, 32): rs(im['icon-small'], (px, px)).save(OUT/'png'/f'icon-{px}.png')
rs(im['icon'], (48, 48)).save(OUT/'png'/'icon-48.png')
pad = Image.new('RGBA', (128, 128)); pad.paste(rs(im['icon'], (96, 96)), (16, 16)); pad.save(OUT/'png'/'icon-128.png')
rs(im['icon'], (512, 512)).save(OUT/'png'/'icon-512.png')
for n in files:
    if n.startswith('logo'): w, h = im[n].size; rs(im[n], (w//2, h//2)).save(OUT/'png'/f'{n}.png')

# Contact sheet for review.
c = Image.new('RGBA', (1500, 1130), 'white'); c.paste(INK, (0, 620, 1500, 1130))
def put(i, x, y): c.alpha_composite(i, (x, y))
put(rs(im['icon'], (300, 300)), 30, 30)
for n, x, yy, hh in (('logo-stacked', 370, 50, 220), ('logo-horizontal', 30, 380, 180), ('logo-stacked-on-dark', 370, 650, 200), ('logo-horizontal-on-dark', 30, 900, 180)):
    w, h = im[n].size; put(rs(im[n], (w*hh//h, hh)), x, yy)
for bg_y in (60, 680):
    x = 1150
    for px in (128, 48, 32, 16): i = Image.open(OUT/'png'/f'icon-{px}.png'); put(i, x, bg_y); x += px + 20
for j, px in enumerate((32, 16)): put(Image.open(OUT/'png'/f'icon-{px}.png').resize((160, 160), Image.NEAREST), 1150 + j*175, 330)
put(rs(im['icon'], (200, 200)), 60, 650)
c.convert('RGB').save(OUT/'preview.png')
