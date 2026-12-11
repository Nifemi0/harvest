# Round 3 concept stills: two bolder, easier-to-read takes on the botanical plate.
import json, sys
from PIL import Image, ImageDraw, ImageFont
F = '/tmp/fonts/'; IF = '/usr/share/fonts/opentype/inter/'
R = '/tmp/render/r3/'
OUT = sys.argv[1] if len(sys.argv) > 1 else R + 'out/'
rep = json.load(open('/tmp/render/sample.json'))
S = rep['summary']; toks = rep['tokens']
bags = sorted([p for p in rep['positions'] if p['unrealizedUsd'] < -0.5], key=lambda p: p['unrealizedUsd'])
for b in bags:
    t = toks[b['token']]; b['sym'] = t['symbol']; b['longtail'] = not t.get('coingeckoCoinId')
WARN = []
ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi']

def var(path, size, axes):
    f = ImageFont.truetype(path, size); f.set_variation_by_axes(axes); return f
FR = lambda s, w=800, opsz=144, soft=0: var(F + 'Fraunces.ttf', s, [opsz, w, soft, 0])
AR = lambda s, w=900, wd=100: var(F + 'Archivo.ttf', s, [w, wd])
IN = lambda s, wt='Regular': ImageFont.truetype(IF + f'Inter-{wt}.otf', s)
ID = lambda s, wt='Bold': ImageFont.truetype(IF + f'InterDisplay-{wt}.otf', s)

def hexc(h, a=255):
    h = h.lstrip('#'); return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)
def money(v, signed=True):
    s = f"${abs(v):,.2f}"
    return (('+' if v > 0 else '−' if v < 0 else '') + s) if signed else s

class Canvas:
    def __init__(self, bg, size=(1600, 1000)):
        self.size = size
        self.base = Image.new('RGBA', size, hexc(bg)); self.bg = hexc(bg)
        self.ov = Image.new('RGBA', size, (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.ov)
        self.scene = None
    def place(self, img, at):
        im = Image.open(R + img + '.png').convert('RGBA'); self.base.paste(im, at)
        self.scene = self.base.copy(); return json.load(open(R + img + '.json'))
    def clear(self, box, pad=10, tol=40):
        if self.scene is None: return
        x0, y0, x1, y1 = [int(v) for v in box]
        reg = self.scene.crop((max(0, x0 - pad), max(0, y0 - pad), min(self.size[0], x1 + pad), min(self.size[1], y1 + pad))).convert('RGB')
        bg = self.bg[:3]
        hits = sum(1 for px in reg.getdata() if max(abs(px[i] - bg[i]) for i in range(3)) > tol)
        if hits > 3: WARN.append((box, hits))
    def text(self, xy, s, f, fill, anchor='la', check=True, spacing=0):
        box = self.d.multiline_textbbox(xy, s, font=f, anchor=anchor, spacing=spacing)
        if check: self.clear(box)
        self.d.multiline_text(xy, s, font=f, fill=fill, anchor=anchor, spacing=spacing)
        return box
    def rect(self, box, fill=None, outline=None, width=1, r=0, check=True):
        if check: self.clear(box)
        self.d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)
    def w(self, s, f): return self.d.textlength(s, font=f)
    def save(self, name):
        Image.alpha_composite(self.base, self.ov).convert('RGB').save(OUT + name + '.png')

def pins(c, meta, at, color, dot):
    W, H = meta['W'], meta['H']
    return [(at[0] + x * W, at[1] + y * H) for x, y in meta['anchors']]

# ============ A: night garden (dark) ============
A_BG, A_INK, A_RED, A_CARD = '#0e1410', '#efeadb', '#ff4a1c', '#18251c'
def A_landing():
    c = Canvas(A_BG); ink, red = hexc(A_INK), hexc(A_RED); dim = hexc(A_INK, 190)
    m = 96
    meta = c.place('darkL', (1040, 40))
    c.text((m, 86), 'Harvest', FR(38, 700, 72), ink, 'ls')
    bf = IN(17, 'Medium'); bw = c.w('Connect wallet', bf) + 48
    c.rect((1600 - m - bw, 52, 1600 - m, 100), outline=hexc(A_INK, 120), width=2, r=24, check=False)
    c.text((1600 - m - bw / 2, 76), 'Connect wallet', bf, ink, 'mm', check=False)
    pf = IN(17, 'SemiBold'); pw = c.w('20 days left in 2026', pf) + 40
    c.rect((m, 168, m + pw, 210), fill=red, r=21)
    c.text((m + pw / 2, 189), '20 days left in 2026', pf, hexc(A_BG), 'mm')
    hf = FR(118, 800, 96)
    c.text((m - 6, 346), 'Prune the', hf, ink, 'ls')
    x = c.text((m - 6, 470), 'dead', hf, red, 'ls')[2]
    c.text((x + 30, 470), 'leaves', hf, ink, 'ls')
    c.text((m - 6, 594), 'before it ends.', hf, ink, 'ls')
    c.text((m, 660), 'See every trade you made this year, and the\nlosing bags worth selling before December 31.', IN(25), dim, spacing=12)
    y = 776
    c.rect((m, y, m + 560, y + 76), fill=hexc(A_CARD), outline=hexc(A_INK, 70), width=2, r=14)
    c.text((m + 28, y + 38), 'Paste a Solana wallet address', IN(21), hexc(A_INK, 120), 'lm')
    c.rect((m + 576, y, m + 836, y + 76), fill=red, r=14)
    c.text((m + 706, y + 38), 'Check my year', IN(21, 'SemiBold'), hexc(A_BG), 'mm')
    c.text((m, y + 120), 'or try a sample wallet  →', IN(19, 'Medium'), ink, 'ls')
    p = min(pins(c, meta, (1040, 40), red, ink), key=lambda q: q[0])
    e = (1040, p[1] + 120)
    c.d.line([p, e], fill=ink, width=2); c.d.ellipse((p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5), fill=ink)
    c.text((e[0] - 12, e[1] - 4), 'withered', FR(32, 600, 48), ink, 'rs')
    c.text((e[0] - 12, e[1] + 24), 'sell before 31 Dec', IN(18, 'Medium'), red, 'rs')
    c.save('A-landing')

def A_results():
    c = Canvas(A_BG); ink, red, card = hexc(A_INK), hexc(A_RED), hexc(A_CARD); dim = hexc(A_INK, 175)
    m = 96
    meta = c.place('darkR', (1000, 96))
    c.text((m, 86), 'Harvest', FR(38, 700, 72), ink, 'ls')
    wf = IN(16, 'Medium'); ww = c.w('Harv…1111', wf) + 40
    c.rect((m + 190, 54, m + 190 + ww, 92), fill=card, r=19); c.text((m + 190 + ww / 2, 73), 'Harv…1111', wf, ink, 'mm')
    c.text((m, 196), 'Your 2026 so far', IN(24, 'Medium'), dim, 'ls')
    c.text((m - 6, 340), money(S['netRealizedUsd']), FR(140, 700, 48), ink, 'ls')
    cards = [('Gains', money(S['realizedGainUsd']), None), ('Losses', money(S['realizedLossUsd']), None), ('After pruning', money(S['netAfterHarvestUsd']), red)]
    x = m
    for lab, val, acc in cards:
        c.rect((x, 392, x + 262, 512), fill=card, outline=acc, width=2 if acc else 0, r=18)
        c.text((x + 24, 432), lab, IN(19, 'Medium'), acc or dim, 'ls')
        c.text((x + 24, 486), val, ID(34), ink, 'ls')
        x += 278
    c.text((m - 4, 624), '5 bags to prune', FR(60, 700, 72), ink, 'ls')
    c.text((m, 668), f"Sell before Dec 31 to book {money(S['harvestableLossUsd'])} in losses.", IN(22), dim, 'ls')
    y = 708
    for i, b in enumerate(bags[:5]):
        c.d.line([(m, y), (m + 812, y)], fill=hexc(A_INK, 40), width=1)
        cy = y + 28
        c.d.ellipse((m, cy - 15, m + 30, cy + 15), outline=red, width=2)
        c.text((m + 15, cy), ROMAN[i], IN(15, 'SemiBold'), red, 'mm')
        sx = c.text((m + 48, cy), b['sym'], IN(24, 'Bold'), ink, 'lm')[2]
        if b['longtail']:
            tw = c.w('long tail', IN(13, 'Medium')) + 20
            c.rect((sx + 12, cy - 13, sx + 12 + tw, cy + 13), outline=hexc(A_INK, 90), width=1, r=13)
            c.text((sx + 12 + tw / 2, cy), 'long tail', IN(13, 'Medium'), dim, 'mm')
        c.text((m + 600, cy), money(b['unrealizedUsd']), IN(24, 'SemiBold'), red, 'rm')
        c.rect((m + 650, cy - 19, m + 812, cy + 19), fill=hexc(A_INK), r=19)
        c.text((m + 731, cy), 'Sell', IN(17, 'SemiBold'), hexc(A_BG), 'mm')
        y += 56
    P = pins(c, meta, (1000, 96), red, ink)
    for k, i in enumerate(sorted(range(len(P)), key=lambda j: P[j][1])):
        px, py = P[i]
        c.d.ellipse((px - 5, py - 5, px + 5, py + 5), fill=ink)
        lx = 1428; ly = 250 + k * 118
        c.d.line([(px, py), (lx - 12, ly - 8)], fill=hexc(A_INK, 200), width=2)
        c.text((lx, ly), f"{ROMAN[i]}. {bags[i]['sym']}", IN(22, 'Bold'), ink, 'ls', check=False)
        c.text((lx, ly + 28), money(bags[i]['unrealizedUsd']), IN(17, 'Medium'), red, 'ls', check=False)
    c.save('A-results')

# ============ B: poster (light, vermillion block) ============
B_BG, B_INK, B_RED = '#ffffff', '#0b0b0a', '#ff3d0f'
def fit(c, s, f_of, maxw, start):
    size = start
    while c.w(s, f_of(size)) > maxw: size -= 2
    return size
def B_landing():
    c = Canvas(B_BG); ink, red, white = hexc(B_INK), hexc(B_RED), hexc('#ffffff')
    meta = c.place('lightL', (900, -70))
    c.rect((0, 0, 760, 1000), fill=red, check=False)
    m = 80
    c.text((m, 88), 'HARVEST', AR(34, 900, 110), ink, 'ls', check=False)
    lines = ['PRUNE THE', 'DEAD LEAVES', 'BEFORE 2026', 'ENDS.']
    hf_of = lambda s: AR(s, 900, 62)
    size = min(fit(c, l, hf_of, 600, 170) for l in lines)
    size = min(size, 104)
    y = 210 + size
    for l in lines:
        c.text((m - 4, y), l, hf_of(size), ink, 'ls', check=False); y += int(size * 0.9)
    pf = IN(17, 'Bold'); pw = c.w('20 DAYS LEFT', pf) + 36
    c.rect((m, 140, m + pw, 180), fill=ink, check=False); c.text((m + pw / 2, 160), '20 DAYS LEFT', pf, white, 'mm', check=False)
    c.text((m, y - int(size * 0.9) + 60), 'See every trade you made this year, and the\nlosing bags worth selling before Dec 31.', IN(24, 'Medium'), ink, spacing=10, check=False)
    yy = y - int(size * 0.9) + 170
    c.rect((m, yy, m + 600, yy + 76), fill=white, outline=ink, width=3, check=False)
    c.text((m + 24, yy + 38), 'Paste a Solana wallet address', IN(20), hexc(B_INK, 120), 'lm', check=False)
    c.rect((m, yy + 90, m + 600, yy + 166), fill=ink, check=False)
    c.text((m + 300, yy + 128), 'CHECK MY YEAR  →', AR(24, 800, 100), white, 'mm', check=False)
    c.text((m, yy + 206), 'or try a sample wallet', IN(19, 'SemiBold'), ink, 'ls', check=False)
    bf = AR(17, 800, 100); bw = c.w('CONNECT WALLET', bf) + 44
    c.rect((1600 - 64 - bw, 48, 1600 - 64, 96), fill=ink, check=False)
    c.text((1600 - 64 - bw / 2, 72), 'CONNECT WALLET', bf, white, 'mm', check=False)
    c.save('B-landing')

def B_results():
    c = Canvas(B_BG); ink, red, white = hexc(B_INK), hexc(B_RED), hexc('#ffffff'); dim = hexc(B_INK, 160)
    m = 80
    meta = c.place('lightR', (1000, 100))
    c.rect((0, 0, 1600, 128), fill=ink, check=False)
    c.text((m, 80), 'HARVEST', AR(34, 900, 110), white, 'ls', check=False)
    c.text((m + 240, 78), 'Harv…1111  ·  sample data', IN(18, 'Medium'), hexc('#ffffff', 170), 'ls', check=False)
    c.text((m, 212), 'YOUR 2026 SO FAR', IN(18, 'Bold'), ink, 'ls')
    c.text((m - 6, 372), money(S['netRealizedUsd']), AR(170, 900, 66), ink, 'ls')
    cards = [('GAINS', money(S['realizedGainUsd']), False), ('LOSSES', money(S['realizedLossUsd']), False), ('AFTER PRUNING', money(S['netAfterHarvestUsd']), True)]
    x = m
    for lab, val, acc in cards:
        c.rect((x, 412, x + 270, 528), fill=red if acc else white, outline=ink, width=3)
        c.text((x + 22, 450), lab, IN(16, 'Bold'), ink, 'ls')
        c.text((x + 22, 504), val, AR(36, 800, 90), ink, 'ls')
        x += 286
    c.text((m - 2, 630), '5 BAGS TO PRUNE', AR(64, 900, 70), ink, 'ls')
    c.text((m, 672), f"Sell before Dec 31 to book {money(S['harvestableLossUsd'])} in losses.", IN(22, 'Medium'), ink, 'ls')
    y = 704; mx = max(-b['unrealizedUsd'] for b in bags[:5])
    for i, b in enumerate(bags[:5]):
        cy = y + 28
        c.d.line([(m, y), (m + 830, y)], fill=ink, width=2)
        c.text((m, cy), f"{ROMAN[i]}.", IN(18, 'Bold'), red, 'lm')
        c.text((m + 44, cy), b['sym'], AR(28, 850, 100), ink, 'lm')
        bw = max(6, 220 * (-b['unrealizedUsd']) / mx)
        c.rect((m + 230, cy - 9, m + 230 + bw, cy + 9), fill=red)
        c.text((m + 610, cy), money(b['unrealizedUsd']), AR(26, 800, 90), ink, 'rm')
        c.rect((m + 660, cy - 20, m + 830, cy + 20), fill=ink)
        c.text((m + 745, cy), 'SELL', AR(18, 800, 100), white, 'mm')
        y += 56
    c.d.line([(m, y), (m + 830, y)], fill=ink, width=2)
    P = pins(c, meta, (1000, 100), red, ink)
    for k, i in enumerate(sorted(range(len(P)), key=lambda j: P[j][1])):
        px, py = P[i]
        c.d.ellipse((px - 6, py - 6, px + 6, py + 6), fill=ink)
        lx = 1420; ly = 262 + k * 116
        c.d.line([(px, py), (lx - 12, ly - 8)], fill=ink, width=2)
        c.text((lx, ly), f"{ROMAN[i]}. {bags[i]['sym']}", AR(24, 850, 100), ink, 'ls', check=False)
        c.text((lx, ly + 28), money(bags[i]['unrealizedUsd']), IN(17, 'Bold'), red, 'ls', check=False)
    c.save('B-results')

for fn in (A_landing, A_results, B_landing, B_results): fn()
print('warn', WARN)
