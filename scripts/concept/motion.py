# Motion preview for the botanical plate. Two passes:
#   python3 motion.py states  -> motion/states.json (per-frame scene state, read by frames.mjs)
#   python3 motion.py compose -> motion/out/f0000.png ... (scene frame + type and UI drawn on top)
import json, sys, math, os
from PIL import Image, ImageDraw, ImageFont

F = '/tmp/fonts/'
M = '/tmp/render/motion/'
W, H, FPS = 1440, 900, 30
DUR = 11.5
N = int(DUR * FPS)
rep = json.load(open('/tmp/render/sample.json'))
S = rep['summary']
toks = rep['tokens']
bags = sorted([p for p in rep['positions'] if p['unrealizedUsd'] < -0.5], key=lambda p: p['unrealizedUsd'])
for b in bags:
    b['sym'] = toks[b['token']]['symbol']

def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))
def ease(v): v = clamp(v); return 1 - (1 - v) ** 3
def inout(v): v = clamp(v); return v * v * (3 - 2 * v)
def seg(t, a, b): return clamp((t - a) / (b - a))
def lerp(a, b, u): return a + (b - a) * u

T_DRAW = (0.25, 3.3)
T_MOVE = (3.5, 5.3)
T_TRANS = (5.3, 6.8)
T_CURSOR_SELL = (6.9, 7.7)
T_CLICK = 7.75
T_FALL = (7.8, 10.0)
SOL_LEAF = 4  # topmost withered leaf carries the biggest loss

# cursor path in pixels: enters from the right, drifts over the frond, then goes to the first Sell
SELL_XY = (1158, 297)
def cursor(t):
    if t < T_MOVE[0]: return None
    if t < T_MOVE[1]:
        u = inout(seg(t, *T_MOVE))
        return (lerp(1480, 1000, u) + 40 * math.sin(u * 5), lerp(260, 520, u) + 60 * math.sin(u * 3.4))
    p1 = (1000 + 40 * math.sin(5), 520 + 60 * math.sin(3.4))
    if t < T_CURSOR_SELL[0]: return p1
    u = inout(seg(t, *T_CURSOR_SELL))
    return (lerp(p1[0], SELL_XY[0], u), lerp(p1[1], SELL_XY[1], u))

def states():
    out = []
    prev = None
    stir = 0.0
    for i in range(N):
        t = i / FPS
        d = inout(seg(t, *T_DRAW))
        tr = inout(seg(t, *T_TRANS))
        c = cursor(t)
        if c:
            if prev: stir = min(1.0, stir * 0.9 + math.hypot(c[0] - prev[0], c[1] - prev[1]) / 60)
            px, py = c[0] / W * 2 - 1, -(c[1] / H * 2 - 1)
        else:
            px, py = 0.0, 0.0
        stir *= 0.94
        prev = c
        fall = [0.0] * 5
        fall[SOL_LEAF] = seg(t, *T_FALL)
        out.append(dict(draw=d, time=t, pointer=dict(x=px * 0.6, y=py * 0.6), stir=stir, fall=fall,
                        cam=[0, 0, 17.5], look=[lerp(-2.7, -1.75, tr), -0.15, 0]))
    json.dump(out, open(M + 'states.json', 'w'))
    print('states', len(out))

# ---------- type ----------
def font(name, size, axes=None):
    f = ImageFont.truetype(F + name, size)
    if axes: f.set_variation_by_axes(axes)
    return f
GM = lambda s, w=400: font('GeistMono.ttf', s, [w])
EB = lambda s, w=400: font('EBGaramond.ttf', s, [w])
EBi = lambda s, w=400: font('EBGaramond-Italic.ttf', s, [w])
INK, RED = (21, 21, 19), (255, 74, 28)
def col(c, a): return (c[0], c[1], c[2], int(255 * clamp(a)))
def money(v, signed=True):
    s = f"${abs(v):,.2f}"
    return (('+' if v > 0 else '−' if v < 0 else '') + s) if signed else s

class Layer:
    def __init__(self): self.im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.im)
    def text(self, xy, s, f, c, a, anchor='ls', dy=0):
        if a <= 0.003: return self.d.textbbox(xy, s, font=f, anchor=anchor)
        self.d.text((xy[0], xy[1] + dy), s, font=f, fill=col(c, a), anchor=anchor)
        return self.d.textbbox((xy[0], xy[1] + dy), s, font=f, anchor=anchor)
    def under(self, box, c, a, frac=1.0, off=4):
        if a <= 0.003 or frac <= 0: return
        self.d.line([(box[0], box[3] + off), (box[0] + (box[2] - box[0]) * frac, box[3] + off)], fill=col(c, a), width=1)
    def line(self, p, q, c, a, frac=1.0, width=1):
        if a <= 0.003 or frac <= 0: return
        self.d.line([p, (lerp(p[0], q[0], frac), lerp(p[1], q[1], frac))], fill=col(c, a), width=width)

def frame_lines(L, t):
    u = ease(seg(t, 0.0, 0.9))
    m = 30
    L.line((m, m), (W - m, m), INK, 1, u)
    L.line((W - m, m), (W - m, H - m), INK, 1, u)
    L.line((W - m, H - m), (m, H - m), INK, 1, u)
    L.line((m, H - m), (m, m), INK, 1, u)

def stamp(base, t, at, alpha):
    if alpha <= 0.003: return
    u = seg(t, 3.2, 3.45)
    sc = lerp(1.5, 1.0, ease(u))
    a = alpha * min(1, u * 3)
    if a <= 0.003: return
    s = Image.new('RGBA', (300, 130), (0, 0, 0, 0)); d = ImageDraw.Draw(s)
    c = col(RED, a * 0.92)
    d.rectangle((6, 6, 293, 123), outline=c, width=3)
    d.rectangle((13, 13, 286, 116), outline=c, width=1)
    d.text((150, 50), 'SELL BEFORE', font=GM(17, 700), fill=c, anchor='mm')
    d.text((150, 86), '31 · XII · 2026', font=EB(34, 600), fill=c, anchor='mm')
    s = s.rotate(7, resample=Image.BICUBIC, expand=True)
    sc *= 0.85
    s = s.resize((int(s.width * sc), int(s.height * sc)), Image.BICUBIC)
    base.alpha_composite(s, (int(at[0] - s.width / 2), int(at[1] - s.height / 2)))

def cursor_img(L, p, click_u):
    if not p: return
    x, y = p
    pts = [(0, 0), (0, 17), (4.5, 13), (7.5, 20), (10, 19), (7, 12.5), (12.5, 12.5)]
    poly = [(x + a * 1.2, y + b * 1.2) for a, b in pts]
    L.d.polygon(poly, fill=(255, 255, 255, 255))
    L.d.line(poly + [poly[0]], fill=(21, 21, 19, 255), width=1)
    if 0 < click_u < 1:
        r = 6 + 22 * ease(click_u)
        L.d.ellipse((x - r, y - r, x + r, y + r), outline=col(RED, 1 - click_u), width=2)

def compose():
    anchors = json.load(open(M + 'raw/anchors.json'))
    os.makedirs(M + 'out', exist_ok=True)
    m = 78
    for i in range(N):
        t = i / FPS
        fr = Image.open(M + 'raw/r%04d.png' % i).convert('RGBA')
        L = Layer()
        tr = inout(seg(t, *T_TRANS))
        land = 1 - seg(t, T_TRANS[0], T_TRANS[0] + 0.45)
        res = seg(t, T_TRANS[0] + 0.55, T_TRANS[1])
        rise = lambda a: (1 - ease(a)) * 18
        frame_lines(L, t)
        # header, shared by both plates
        a = ease(seg(t, 0.3, 0.9))
        L.text((m, 81), 'Harvest', EBi(31, 500), INK, a)
        meta = 'Plate XII, the year 2026' if t < T_TRANS[0] + 0.3 else 'Specimen Harv…1111, collected 2026'
        ma = a * (land if t < T_TRANS[0] + 0.3 else res)
        L.text((m + 128, 80), meta, GM(11), INK, ma * 0.7)
        top = 'Connect wallet' if t < T_TRANS[0] + 0.3 else 'Disconnect'
        b = L.text((W - m, 80), top, GM(12, 600), INK, a * (land if t < T_TRANS[0] + 0.3 else res), 'rs')
        if t < T_TRANS[0] + 0.3: L.under(b, INK, a * land)

        # ---- landing plate ----
        if land > 0:
            lines = [('Prune the', EB(98, 400), INK, ''), ('dead', EBi(98, 500), RED, 'leaves'), ('before the', EB(98, 400), INK, ''), ('year turns.', EBi(98, 400), INK, '')]
            y0 = 232
            for k, (s, f, c, rest) in enumerate(lines):
                u = seg(t, 0.75 + 0.16 * k, 1.45 + 0.16 * k)
                al = ease(u) * land
                y = y0 + k * 92
                bb = L.text((m - 3, y), s, f, c, al, dy=rise(u) - (1 - land) * 24)
                if rest: L.text((bb[2] + 26, y), rest, EB(98, 400), INK, al, dy=rise(u) - (1 - land) * 24)
            u = seg(t, 1.7, 2.3); al = ease(u) * land; dy = rise(u) - (1 - land) * 24
            body = ['Every swap you made in 2026, priced by CoinGecko down', 'to the smallest memecoin. Harvest finds the losing bags', 'worth selling before December 31.']
            for k, s in enumerate(body): L.text((m, 590 + k * 22), s, GM(13), INK, al * 0.72, dy=dy)
            u = seg(t, 2.0, 2.6); al = ease(u) * land; dy = rise(u) - (1 - land) * 24
            L.text((m, 692), 'Paste a Solana wallet address', GM(13), INK, al * 0.45, 'ls', dy)
            L.line((m, 706 + dy), (m + 420, 706 + dy), INK, al, ease(seg(t, 2.0, 2.8)))
            if al > 0: L.d.rectangle((m + 442, 664 + dy, m + 615, 710 + dy), fill=col(INK, al))
            L.text((m + 528, 693), 'Check my year', GM(13, 600), (243, 243, 239), al, 'ms', dy)
            bb = L.text((m, 750), 'or try a sample wallet', GM(12), INK, al * 0.8, 'ls', dy)
            L.under(bb, INK, al * 0.8)
            u = seg(t, 2.5, 3.1)
            L.text((m, 822), 'Fig. 1.  Portfolium annuum, as it stands with 20 days left in the year.', EBi(19), INK, ease(u) * land * 0.85)
            # one annotation pinned to a withered leaf
            ax, ay = anchors[i][2]
            u = seg(t, 3.0, 3.6)
            if u > 0:
                tx, ty = 1272, 648
                L.d.ellipse((ax - 3, ay - 3, ax + 3, ay + 3), fill=col(INK, ease(u) * land))
                L.line((ax, ay), (tx - 10, ty - 6), INK, land, ease(u))
                L.text((tx, ty), 'withered', EBi(22), INK, ease(seg(t, 3.3, 3.7)) * land)
                L.text((tx, ty + 22), 'sell before 31 Dec', GM(10.5), RED, ease(seg(t, 3.3, 3.7)) * land)

        # ---- results plate ----
        if res > 0:
            fall = seg(t, *T_FALL)
            gone = ease(seg(t, T_FALL[0] + 0.3, T_FALL[0] + 1.4))
            sol = next(b for b in bags if b['sym'] == 'SOL')
            ra = ease(res); dy = (1 - ra) * 24
            L.text((m, 172), 'Net, every sale this year', EBi(20), INK, ra * 0.7, dy=dy)
            net = S['netRealizedUsd'] + sol['unrealizedUsd'] * gone
            loss = S['realizedLossUsd'] + sol['unrealizedUsd'] * gone
            L.text((m - 3, 268), money(net), EB(104, 420), INK, ra, dy=dy)
            stats = [('gains', money(S['realizedGainUsd']), INK), ('losses', money(loss), INK), ('after pruning', money(S['netAfterHarvestUsd']), RED)]
            for k, (l_, v, c) in enumerate(stats):
                u = ease(seg(t, T_TRANS[0] + 0.7 + 0.1 * k, T_TRANS[1] + 0.1 * k))
                L.text((m + k * 188, 322), l_, EBi(18), INK, u * 0.7, dy=(1 - u) * 16)
                L.text((m + k * 188, 356), v, GM(16, 500), c, u, dy=(1 - u) * 16)
            u = ease(seg(t, T_TRANS[0] + 0.8, T_TRANS[1] + 0.3))
            L.line((m, 405), (m + 570, 405), INK, 1, u)
            count = 'Four withered leaves' if gone > 0.5 else 'Five withered leaves'
            L.text((m, 450), count, EB(36, 450), INK, u, dy=(1 - u) * 16)
            left = S['harvestableLossUsd'] - sol['unrealizedUsd'] * gone
            L.text((m, 480), 'Sell them before 31 Dec to book ' + money(left) + ' of losses this year.', GM(11.5), INK, u * 0.72, dy=(1 - u) * 16)
            for k, s in enumerate(['7 of the 10 tokens you traded are long-tail coins CoinGecko', 'prices from onchain pools. 1 sale has no known cost and is', 'left out until you add one.']):
                L.text((m, 528 + k * 19), s, GM(10.5), INK, u * 0.65, dy=(1 - u) * 16)
            bb = L.text((m, 630), 'Download the full record as CSV', GM(11.5, 600), INK, u, dy=(1 - u) * 16)
            L.under(bb, INK, u)
            # numbered specimens pinned to each withered leaf
            pts = sorted([(anchors[min(i, int(T_TRANS[1] * FPS))][k], k) for k in range(5)], key=lambda p: p[0][1])
            numer = ['i', 'ii', 'iii', 'iv', 'v']
            colx = 1140
            for n, (_, k) in enumerate(pts):
                bg = bags[n]
                ty = 248 + n * 112
                u = ease(seg(t, T_TRANS[0] + 0.7 + 0.12 * n, T_TRANS[1] + 0.2 + 0.12 * n))
                sold = bg['sym'] == 'SOL'
                fade = 1 - 0.75 * (gone if sold else 0)
                ax, ay = anchors[i][k]
                lead = u * (1 - (ease(seg(t, T_FALL[0], T_FALL[0] + 0.35)) if sold else 0))
                if lead > 0:
                    L.d.ellipse((ax - 3, ay - 3, ax + 3, ay + 3), fill=col(INK, lead))
                    L.line((colx - 22, ty - 6), (ax, ay), INK, 1, lead)
                L.text((colx, ty), numer[n] + '.  ' + bg['sym'], EB(23, 500), INK, u * fade, dy=(1 - u) * 12)
                L.text((colx, ty + 23), money(bg['unrealizedUsd']) + '  on ' + money(bg['costUsd'], False) + ' paid', GM(10), RED, u * fade, dy=(1 - u) * 12)
                if sold and gone > 0:
                    bx = L.d.textbbox((colx, ty), numer[n] + '.  ' + bg['sym'], font=EB(23, 500), anchor='ls')
                    L.line((bx[0], ty - 8), (bx[2] + 6, ty - 8), INK, 1, gone)
                    L.text((colx, ty + 47), 'Sold, loss booked', GM(10.5, 600), INK, gone, dy=0)
                else:
                    sb = L.text((colx, ty + 47), 'Sell', GM(10.5, 600), INK, u * (1 - (gone if sold else 0)), dy=(1 - u) * 12)
                    L.under(sb, INK, u * (1 - (gone if sold else 0)), off=3)
        cu = (t - T_CLICK) / 0.45
        cursor_img(L, cursor(t), cu)
        out = fr.copy()
        pd = ImageDraw.Draw(out); pc = (243, 243, 239, 255)
        for box in [(0, 0, W, 30), (0, H - 30, W, H), (0, 0, 30, H), (W - 30, 0, W, H)]: pd.rectangle(box, fill=pc)
        stamp(out, t, (850, 772), land)
        out.alpha_composite(L.im)
        out.convert('RGB').save(M + 'out/f%04d.png' % i)
    print('composed', N)

if __name__ == '__main__':
    states() if sys.argv[1] == 'states' else compose()
