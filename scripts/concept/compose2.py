import json, sys
from PIL import Image, ImageDraw, ImageFont
F = '/tmp/fonts/'
R = '/tmp/render/r2/'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/render/r2/out/'
rep = json.load(open('/tmp/render/sample.json'))
S = rep['summary']
toks = rep['tokens']
bags = sorted([p for p in rep['positions'] if p['unrealizedUsd'] < -0.5], key=lambda p: p['unrealizedUsd'])
for b in bags:
    t = toks[b['token']]; b['sym'] = t['symbol']; b['longtail'] = not t.get('coingeckoCoinId')
DAYS = 20
WARN = []

def font(name, size, axes=None):
    f = ImageFont.truetype(F + name, size)
    if axes: f.set_variation_by_axes(axes)
    return f
IS = lambda s: font('InstrumentSerif-Regular.ttf', s)
ISi = lambda s: font('InstrumentSerif-Italic.ttf', s)
GM = lambda s, w=400: font('GeistMono.ttf', s, [w])
AR = lambda s, w=800, wd=62: font('Archivo.ttf', s, [w, wd])
EB = lambda s, w=400: font('EBGaramond.ttf', s, [w])
EBi = lambda s, w=400: font('EBGaramond-Italic.ttf', s, [w])

def hexc(h, a=255):
    h = h.lstrip('#'); return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)
def money(v, signed=True):
    s = f"${abs(v):,.2f}"
    return (('+' if v > 0 else '−' if v < 0 else '') + s) if signed else s

class Canvas:
    def __init__(self, bgimg, bgcol, size=(1920, 1200), at=(0, 0)):
        self.base = Image.new('RGBA', size, hexc(bgcol))
        if bgimg:
            self.base.paste(Image.open(bgimg).convert('RGBA'), at)
        self.scene = self.base.copy()
        self.bg = hexc(bgcol)
        self.ov = Image.new('RGBA', size, (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.ov)
    def clear(self, box, pad=14, tol=40):
        # warn when text would sit on top of the drawn scene
        x0, y0, x1, y1 = [int(v) for v in box]
        reg = self.scene.crop((max(0, x0 - pad), max(0, y0 - pad), min(self.scene.width, x1 + pad), min(self.scene.height, y1 + pad))).convert('RGB')
        bg = self.bg[:3]; hits = 0
        for px in reg.getdata():
            if max(abs(px[i] - bg[i]) for i in range(3)) > tol: hits += 1
        if hits > 3: WARN.append((box, hits))
    def text(self, xy, s, f, fill, anchor='la', check=True, spacing=0):
        box = self.d.multiline_textbbox(xy, s, font=f, anchor=anchor, spacing=spacing)
        if check: self.clear(box)
        self.d.multiline_text(xy, s, font=f, fill=fill, anchor=anchor, spacing=spacing)
        return box
    def rect(self, box, fill=None, outline=None, width=1, check=True):
        if check: self.clear(box)
        self.d.rectangle(box, fill=fill, outline=outline, width=width)
    def line(self, pts, fill, width=1):
        self.d.line(pts, fill=fill, width=width)
    def save(self, path):
        Image.alpha_composite(self.base, self.ov).convert('RGB').save(path)

def anchors(name):
    return json.load(open(R + name + '.json'))

# ---------------- A: seed head, dark ----------------
def A_landing():
    c = Canvas(R + 'A-landing.png', '#0b0b0a'); W = 1920
    ink, dim, red = hexc('#ecebe6'), hexc('#ecebe6', 150), hexc('#ff4a1c')
    m = 96
    c.text((m, 72), 'Harvest', IS(44), ink, 'ls')
    bf = GM(15, 500); bw = c.d.textlength('Connect wallet', font=bf) + 40
    c.rect((W - m - bw, 40, W - m, 88), outline=hexc('#ecebe6', 160))
    c.text((W - m - bw / 2, 64), 'Connect wallet', bf, ink, 'mm')
    c.text((m - 6, 250), 'Let the losers go', IS(150), ink, 'ls')
    c.text((m - 6, 400), 'before the year does.', ISi(150), ink, 'ls')
    c.text((m, 476), 'Harvest prices every swap you made in 2026 with\nCoinGecko, down to the smallest memecoin, then shows\nwhich losing bags to sell before December 31.', GM(18), dim, spacing=12)
    y = 660
    c.rect((m, y, m + 560, y + 68), outline=hexc('#ecebe6', 90))
    c.text((m + 24, y + 34), 'Paste a Solana wallet address', GM(17), hexc('#ecebe6', 110), 'lm')
    c.rect((m + 560, y, m + 800, y + 68), fill=red)
    c.text((m + 680, y + 34), 'Check my year', GM(17, 600), hexc('#0b0b0a'), 'mm')
    b = c.text((m, y + 112), 'or try a sample wallet', GM(15), dim, 'ls')
    c.line([(b[0], b[3] + 6), (b[2], b[3] + 6)], dim)
    c.text((m - 4, 1080), str(DAYS), IS(110), ink, 'ls')
    c.text((m + 128, 1050), 'days left to sell\nin 2026', GM(15), dim, 'ls', spacing=8)
    c.text((m + 380, 1080), 'Prices from CoinGecko. Swaps through Jupiter.\nNothing is signed without your wallet.', GM(13), hexc('#ecebe6', 100), 'ls', spacing=8)
    c.save(OUT + 'A-seedhead-landing.png')

def stat3(c, x, y, items, lab_f, val_f, ink, dim, gap):
    for i, (lab, val, col) in enumerate(items):
        c.text((x + i * gap, y), lab, lab_f, dim, 'ls')
        c.text((x + i * gap, y + 46), val, val_f, col or ink, 'ls')

def A_results():
    c = Canvas(R + 'A-results.png', '#0b0b0a'); W = 1920
    ink, dim, red = hexc('#ecebe6'), hexc('#ecebe6', 150), hexc('#ff4a1c')
    m = 96
    c.text((m, 72), 'Harvest', IS(44), ink, 'ls')
    bf = GM(15, 500); lab = 'Harv…1111'
    bw = c.d.textlength(lab, font=bf) + 40
    c.rect((W - m - bw, 40, W - m, 88), outline=hexc('#ecebe6', 160))
    c.text((W - m - bw / 2, 64), lab, bf, ink, 'mm')
    c.text((m, 190), 'Your 2026, net of every sale', GM(16), dim, 'ls')
    c.text((m - 6, 330), money(S['netRealizedUsd']), IS(156), ink, 'ls')
    stat3(c, m, 420, [('Gains', money(S['realizedGainUsd']), None), ('Losses', money(S['realizedLossUsd']), None), ('If you sell the five', money(S['netAfterHarvestUsd']), red)], GM(14), IS(44), ink, dim, 270)
    c.text((m - 2, 600), 'Five bags to let go', IS(56), ink, 'ls')
    c.text((m, 640), 'Selling them before Dec 31 books ' + money(S['harvestableLossUsd']) + ' against this year.', GM(15), dim, 'ls')
    y = 700; cols = [m, m + 170, m + 380, m + 580]
    for i, h in enumerate(['Token', 'Paid', 'Worth now', 'Loss']):
        c.text((cols[i], y), h, GM(13), hexc('#ecebe6', 110), 'ls')
    for k, b in enumerate(bags):
        yy = y + 26 + k * 62
        c.line([(m, yy), (m + 900, yy)], hexc('#ecebe6', 40))
        ty = yy + 40
        c.text((cols[0], ty), b['sym'], GM(19, 600), ink, 'ls')
        c.text((cols[1], ty), money(b['costUsd'], False), GM(17), dim, 'ls')
        c.text((cols[2], ty), money(b['valueUsd'], False), GM(17), dim, 'ls')
        c.text((cols[3], ty), money(b['unrealizedUsd']), GM(17, 500), red, 'ls')
        c.rect((m + 800, yy + 14, m + 900, yy + 50), outline=red)
        c.text((m + 850, yy + 32), 'Sell', GM(15, 600), red, 'mm')
    yy = y + 26 + 5 * 62
    c.line([(m, yy), (m + 900, yy)], hexc('#ecebe6', 40))
    b = c.text((m, yy + 50), 'Download CSV for your accountant', GM(15), dim, 'ls')
    c.line([(b[0], b[3] + 6), (b[2], b[3] + 6)], dim)
    a = anchors('A-results')
    lf = GM(14, 500); taken = []
    hit = lambda bx: any(not (bx[2] < t[0] or bx[0] > t[2] or bx[3] < t[1] or bx[1] > t[3]) for t in taken)
    for k, b in enumerate(bags):
        x, yv = a['loss%d' % k]
        lab = b['sym'] + '  ' + money(b['unrealizedUsd'])
        tw = c.d.textlength(lab, font=lf)
        placed = False
        for dx, dy in [(-40, 0), (40, 0), (40, 24), (40, 44), (-40, 34), (40, 34), (-90, 40), (90, 40), (-40, -34), (40, -34), (-140, 60), (30, 70), (-30, 70), (-60, -70), (-120, -110), (20, 110), (-20, -250), (-40, -280)]:
            lx = x + dx; ly = yv + 4 + dy
            box = (lx - tw - 8, ly - 12, lx + 8, ly + 12) if dx < 0 else (lx - 8, ly - 12, lx + tw + 8, ly + 12)
            before = len(WARN); c.clear(box, pad=6, tol=30)
            if len(WARN) == before and box[0] > 1010 and box[2] < 1900 and not hit(box):
                taken.append(box)
                ex = box[2] - 8 if dx < 0 else box[0] + 8
                c.line([(x, yv + 4), (ex + (6 if dx < 0 else -6), ly)], hexc('#ff4a1c', 200))
                c.text((lx, ly), lab, lf, red, 'rm' if dx < 0 else 'lm', check=False)
                placed = True; break
            del WARN[before:]
        if not placed: WARN.append(('label', b['sym']))
    c.save(OUT + 'A-seedhead-results.png')

# ---------------- B: farmland from above ----------------
def B_map_overlay(c, x0, w, h, anchors_=None, labels=None):
    white = hexc('#ffffff', 70)
    step = 160
    for i in range(1, w // step + 1):
        c.line([(x0 + i * step, 0), (x0 + i * step, h)], white)
    for j in range(1, h // step + 1):
        c.line([(x0, j * step), (x0 + w, j * step)], white)
    for i in range(0, w // step):
        c.text((x0 + i * step + step / 2, 22), 'ABCDEFGHIJ'[i], GM(13, 600), hexc('#ffffff', 220), 'mm', check=False)
    for j in range(0, h // step):
        c.text((x0 + 14, j * step + step / 2), str(j + 1), GM(13, 600), hexc('#ffffff', 220), 'lm', check=False)
    # scale bar and north mark
    sx, sy = x0 + w - 300, h - 56
    c.rect((sx, sy - 22, sx + 240, sy + 34), fill=hexc('#111311'), check=False)
    for i in range(4):
        c.rect((sx + 16 + i * 52, sy - 4, sx + 16 + (i + 1) * 52, sy + 4), fill=hexc('#ecebe6' if i % 2 == 0 else '#111311'), outline=hexc('#ecebe6'), check=False)
    c.text((sx + 16, sy + 22), '0', GM(11), hexc('#ecebe6'), 'lm', check=False)
    c.text((sx + 224, sy + 22), '1 km', GM(11), hexc('#ecebe6'), 'rm', check=False)

def B_panel(c, pw):
    c.rect((0, 0, pw, 1200), fill=hexc('#eceeea'), check=False)
    c.line([(pw, 0), (pw, 1200)], hexc('#111311'), 2)

def fit(c, s, mk, maxw, start):
    size = start
    while size > 20 and max(c.d.textlength(l, font=mk(size)) for l in s.split('\n')) > maxw: size -= 2
    return mk(size)

def B_landing():
    pw = 620
    c = Canvas(None, '#eceeea')
    c.base.paste(Image.open(R + 'B-landing.png').convert('RGBA').crop((0, 0, 1300, 1200)), (pw, 0))
    c.scene = c.base.copy()
    ink, dim, red = hexc('#111311'), hexc('#111311', 170), hexc('#ff4a1c')
    B_panel(c, pw); m = 64
    c.text((m, 78), 'HARVEST', AR(30, 900, 100), ink, 'ls', check=False)
    c.text((pw - m, 78), 'Connect wallet', GM(15, 600), ink, 'rs', check=False)
    c.line([(m, 104), (pw - m, 104)], ink, 2)
    head = 'CLEAR THE\nLOSING FIELDS\nBEFORE\nTHE YEAR\nTURNS.'
    f = fit(c, head, lambda s: AR(s, 850, 62), pw - 2 * m, 140)
    c.text((m - 4, 150), head, f, ink, 'la', check=False, spacing=-int(f.size * 0.14))
    c.text((m, 730), 'Every swap you made in 2026, priced by\nCoinGecko down to the smallest memecoin.\nHarvest marks the bags worth selling\nbefore December 31.', GM(16), dim, 'la', check=False, spacing=10)
    y = 880
    c.rect((m, y, pw - m, y + 62), outline=ink, width=2, check=False)
    c.text((m + 20, y + 31), 'Paste a Solana wallet address', GM(16), hexc('#111311', 120), 'lm', check=False)
    c.rect((m, y + 74, pw - m, y + 136), fill=ink, check=False)
    c.text(((m + pw - m) / 2, y + 105), 'CHECK MY YEAR', AR(22, 800, 100), hexc('#eceeea'), 'mm', check=False)
    b = c.text((m, y + 182), 'or try a sample wallet', GM(15), dim, 'ls', check=False)
    c.line([(b[0], b[3] + 5), (b[2], b[3] + 5)], dim)
    c.text((pw - m, y + 182), f'{DAYS} days left in 2026', GM(15, 600), red, 'rs', check=False)
    B_map_overlay(c, pw, 1300, 1200)
    c.save(OUT + 'B-farmland-landing.png')

def B_results():
    pw = 620
    c = Canvas(None, '#eceeea')
    c.base.paste(Image.open(R + 'B-results.png').convert('RGBA'), (pw, 0))
    c.scene = c.base.copy()
    ink, dim, red = hexc('#111311'), hexc('#111311', 170), hexc('#ff4a1c')
    B_panel(c, pw); m = 64
    c.text((m, 78), 'HARVEST', AR(30, 900, 100), ink, 'ls', check=False)
    c.text((pw - m, 78), 'Harv…1111', GM(15, 600), ink, 'rs', check=False)
    c.line([(m, 104), (pw - m, 104)], ink, 2)
    c.text((m, 168), 'NET THIS YEAR', AR(18, 800, 100), dim, 'ls', check=False)
    c.text((m - 4, 300), money(S['netRealizedUsd']), AR(124, 850, 62), ink, 'ls', check=False)
    rows = [('Gains', money(S['realizedGainUsd'])), ('Losses', money(S['realizedLossUsd'])), ('After selling the five', money(S['netAfterHarvestUsd']))]
    y = 360
    for i, (l, v) in enumerate(rows):
        c.line([(m, y + i * 46), (pw - m, y + i * 46)], hexc('#111311', 60))
        c.text((m, y + i * 46 + 31), l, GM(15), dim, 'ls', check=False)
        c.text((pw - m, y + i * 46 + 31), v, GM(16, 600), red if i == 2 else ink, 'rs', check=False)
    c.text((m, 560), 'FIVE FIELDS TO CLEAR', AR(30, 850, 75), ink, 'ls', check=False)
    c.text((m, 592), 'Sell before Dec 31 to book ' + money(S['harvestableLossUsd']) + ' of losses.', GM(14), dim, 'ls', check=False)
    y = 618
    for k, b in enumerate(bags):
        yy = y + k * 76
        c.line([(m, yy), (pw - m, yy)], hexc('#111311', 60))
        c.rect((m, yy + 22, m + 30, yy + 52), fill=red, check=False)
        c.text((m + 44, yy + 37), str(k + 1), GM(13, 600), ink, 'lm', check=False)
        c.text((m + 70, yy + 30), b['sym'], GM(18, 600), ink, 'lm', check=False)
        c.text((m + 70, yy + 54), 'paid ' + money(b['costUsd'], False), GM(13), dim, 'lm', check=False)
        c.text((pw - m - 110, yy + 37), money(b['unrealizedUsd']), GM(16, 600), red, 'rm', check=False)
        c.rect((pw - m - 86, yy + 20, pw - m, yy + 54), fill=ink, check=False)
        c.text((pw - m - 43, yy + 37), 'SELL', AR(16, 800, 100), hexc('#eceeea'), 'mm', check=False)
    yy = y + 5 * 76
    c.line([(m, yy), (pw - m, yy)], hexc('#111311', 60))
    b = c.text((m, yy + 44), 'Download CSV', GM(15, 600), ink, 'ls', check=False)
    c.line([(b[0], b[3] + 5), (b[2], b[3] + 5)], ink)
    B_map_overlay(c, pw, 1300, 1200)
    a = anchors('B-results')
    for k, b in enumerate(bags):
        x, yv = a['loss%d' % k]; x += pw
        c.d.ellipse((x - 18, yv - 18, x + 18, yv + 18), fill=hexc('#111311'), outline=hexc('#eceeea'), width=2)
        c.text((x, yv), str(k + 1), GM(15, 700), hexc('#eceeea'), 'mm', check=False)
        lab = b['sym'] + '  ' + money(b['unrealizedUsd'])
        tw = c.d.textlength(lab, font=GM(14, 600))
        if x + 70 + tw < 1900:
            c.line([(x + 18, yv), (x + 40, yv)], hexc('#111311'), 2)
            c.rect((x + 40, yv - 16, x + 60 + tw, yv + 16), fill=hexc('#111311'), check=False)
            c.text((x + 50, yv), lab, GM(14, 600), hexc('#eceeea'), 'lm', check=False)
        else:
            c.line([(x - 18, yv), (x - 40, yv)], hexc('#111311'), 2)
            c.rect((x - 60 - tw, yv - 16, x - 40, yv + 16), fill=hexc('#111311'), check=False)
            c.text((x - 50, yv), lab, GM(14, 600), hexc('#eceeea'), 'rm', check=False)
    c.save(OUT + 'B-farmland-results.png')

# ---------------- C: botanical plate ----------------
def plate_frame(c, ink):
    p = hexc('#f3f3ef')
    for box in [(0, 0, 1920, 40), (0, 1161, 1920, 1200), (0, 0, 40, 1200), (1881, 0, 1920, 1200)]:
        c.base.paste(p, box)
    c.line([(40, 40), (1880, 40), (1880, 1160), (40, 1160), (40, 40)], ink, 1)

def C_landing():
    c = Canvas(R + 'C-landing.png', '#f3f3ef')
    ink, dim, red = hexc('#151513'), hexc('#151513', 165), hexc('#ff4a1c')
    plate_frame(c, ink); m = 104
    c.text((m, 108), 'Harvest', EBi(40, 500), ink, 'ls')
    c.text((m + 170, 106), 'Plate XII, the year 2026', GM(14), dim, 'ls')
    c.text((1816, 106), 'Connect wallet', GM(15, 600), ink, 'rs')
    b = c.d.textbbox((1816, 106), 'Connect wallet', font=GM(15, 600), anchor='rs'); c.line([(b[0], b[3] + 6), (b[2], b[3] + 6)], ink)
    c.text((m - 4, 330), 'Prune the dead', EB(136, 420), ink, 'ls')
    c.text((m - 4, 460), 'leaves before', EB(136, 420), ink, 'ls')
    c.text((m - 4, 590), 'the year turns.', EBi(136, 420), ink, 'ls')
    c.text((m, 660), 'Every swap you made in 2026, priced by CoinGecko down to\nthe smallest memecoin. Harvest finds the losing bags worth\nselling before December 31.', GM(17), dim, spacing=11)
    y = 820
    c.line([(m, y + 62), (m + 560, y + 62)], ink, 1)
    c.text((m, y + 40), 'Paste a Solana wallet address', GM(17), hexc('#151513', 110), 'ls')
    c.rect((m + 590, y + 6, m + 820, y + 66), fill=ink)
    c.text((m + 705, y + 36), 'Check my year', GM(17, 600), hexc('#f3f3ef'), 'mm')
    b = c.text((m, y + 120), 'or try a sample wallet', GM(15), dim, 'ls')
    c.line([(b[0], b[3] + 5), (b[2], b[3] + 5)], dim)
    c.text((m, 1100), f'Fig. 1. Portfolium annuum, as it stands with {DAYS} days left in the year.', EBi(22), ink, 'ls')
    a = anchors('C-landing')
    # one annotation: a withered leaf, with a hairline out to the margin
    x, yv = a['loss1']
    c.d.ellipse((x - 4, yv - 4, x + 4, yv + 4), fill=ink)
    c.line([(x, yv), (1690, yv), (1690, yv)], ink)
    c.text((1700, yv - 2), 'withered', EBi(22), ink, 'ls', check=False)
    c.text((1700, yv + 24), 'sell before 31 Dec', GM(13), red, 'ls', check=False)
    c.save(OUT + 'C-botanical-landing.png')

def C_results():
    c = Canvas(R + 'C-results.png', '#f3f3ef')
    ink, dim, red = hexc('#151513'), hexc('#151513', 165), hexc('#ff4a1c')
    plate_frame(c, ink); m = 104
    c.text((m, 108), 'Harvest', EBi(40, 500), ink, 'ls')
    c.text((m + 170, 106), 'Specimen Harv…1111, collected 2026', GM(14), dim, 'ls')
    c.text((1816, 106), 'Disconnect', GM(15, 600), ink, 'rs')
    c.text((m, 230), 'Net, every sale this year', EBi(26), dim, 'ls')
    c.text((m - 4, 360), money(S['netRealizedUsd']), EB(140, 420), ink, 'ls')
    y = 430
    for i, (l, v, col) in enumerate([('gains', money(S['realizedGainUsd']), ink), ('losses', money(S['realizedLossUsd']), ink), ('after pruning', money(S['netAfterHarvestUsd']), red)]):
        c.text((m + i * 250, y), l, EBi(24), dim, 'ls')
        c.text((m + i * 250, y + 46), v, GM(22, 500), col, 'ls')
    c.line([(m, 540), (m + 760, 540)], ink)
    c.text((m, 600), 'Five withered leaves', EB(48, 450), ink, 'ls')
    c.text((m, 640), 'Sell them before 31 Dec to book ' + money(S['harvestableLossUsd']) + ' of losses this year.', GM(15), dim, 'ls')
    c.text((m, 690), '7 of the 10 tokens you traded are long-tail coins CoinGecko\nprices from onchain pools. 1 sale has no known cost and is\nleft out until you add one.', GM(14), dim, 'la', spacing=9)
    b = c.text((m, 840), 'Download the full record as CSV', GM(15, 600), ink, 'ls')
    c.line([(b[0], b[3] + 5), (b[2], b[3] + 5)], ink)
    a = anchors('C-results')
    numer = ['i', 'ii', 'iii', 'iv', 'v']
    pts = sorted([(a['loss%d' % k], k) for k in range(5)], key=lambda p: p[0][1])
    col_x = 1520
    for n, ((x, yv), k) in enumerate(pts):
        b_ = bags[n]
        ty = 330 + n * 150
        c.d.ellipse((x - 4, yv - 4, x + 4, yv + 4), fill=ink)
        c.line([(x, yv), (col_x - 30, ty - 8)], ink)
        c.text((col_x, ty), numer[n] + '.  ' + b_['sym'], EB(30, 500), ink, 'ls', check=False)
        c.text((col_x, ty + 30), money(b_['unrealizedUsd']) + '  on ' + money(b_['costUsd'], False) + ' paid', GM(13), red, 'ls', check=False)
        bb = c.text((col_x, ty + 62), 'Sell', GM(14, 600), ink, 'ls', check=False)
        c.line([(bb[0], bb[3] + 4), (bb[2], bb[3] + 4)], ink)
    c.save(OUT + 'C-botanical-results.png')

import os; os.makedirs(OUT, exist_ok=True)
for fn in [A_landing, A_results, B_landing, B_results, C_landing, C_results]:
    WARN.clear(); fn()
    print(fn.__name__, 'collisions:', WARN[:6])
