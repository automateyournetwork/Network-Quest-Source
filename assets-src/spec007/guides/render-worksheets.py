# Copyright 2026 John Capobianco and Network Quest contributors.
# Code: Apache-2.0. Original writing and illustrations: CC BY 4.0.
# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab==5.1.3", "pillow==13.0.0"]
# ///
"""Run uv run assets-src/spec007/guides/render-worksheets.py from the root.

Six US Letter pages for paper or keyboard. All measurements in points from
the top left. Standard PDF fonts and hand-drawn vector art only. The cases
are checked by tests/content/wilderness-worksheets.test.ts against the local
Network Quest models. The answer key lives in the spoiler edition.
"""
import os
from datetime import datetime, timezone
from math import cos, pi, sin
from pathlib import Path
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import letter
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[3]
OUTPUT = ROOT / 'public/guides/wilderness/worksheets.pdf'
W, H = letter
L, R = 36, W - 36
INK, TEAL, GREEN = '#152f30', '#0d3839', '#216362'
RUST, BRASS, GOLD = '#843e20', '#bf8545', '#efb66e'
CREAM, PAPER, SKY = '#f8efda', '#fffcf4', '#dbeae5'
RULE = '#978468'
SERIF, BOLD = 'Times-Roman', 'Times-Bold'
SANS, LABEL, CODE = 'Helvetica', 'Helvetica-Bold', 'Courier-Bold'
CREDIT = '© 2026 John Capobianco and Network Quest contributors  ·  CC BY 4.0'
EDITION = 'Volume III  ·  December 2026  ·  Campaign data 3.0.0  ·  Base build a7c9308'
os.environ['SOURCE_DATE_EPOCH'] = str(int(datetime(2026, 12, 26, tzinfo=timezone.utc).timestamp()))
C = Canvas(str(OUTPUT), pagesize=letter, invariant=1, pageCompression=1)
C.setTitle('Network Quest | Field engineering worksheets | Volume III')
C.setAuthor('John Capobianco and Network Quest contributors')
C.setSubject('The Endless Wilderness | Campaign data 3.0.0 | CC BY 4.0')
C.setCreator('Network Quest | The Pathfinder’s Field Guide')


def text(x, y, copy, size=12.5, face=SERIF, ink=INK, align='left', limit=None):
    width = stringWidth(copy, face, size)
    x -= {'left': 0, 'center': width / 2, 'right': width}[align]
    if x < L - 1 or x + width > R + 1 or limit and width > limit:
        raise ValueError(f'{copy} is too wide ({width:.2f} at {x:.2f}).')
    C.setFont(face, size)
    C.setFillColor(HexColor(ink))
    C.drawString(x, H-y, copy)


def pen(color=INK, weight=.8, fill=None):
    C.setStrokeColor(HexColor(color))
    C.setLineWidth(weight)
    if fill:
        C.setFillColor(HexColor(fill))


def line(x, y, x2, y2, color=INK, weight=.8):
    pen(color, weight)
    C.line(x, H-y, x2, H-y2)


def rect(x, y, width, height, fill, edge=BRASS, weight=.7, radius=3):
    pen(edge, weight, fill)
    C.roundRect(x, H-y-height, width, height, radius, stroke=int(weight > 0), fill=int(bool(fill)))


def dot(x, y, r, fill, edge=INK, weight=.7):
    pen(edge, weight, fill)
    C.circle(x, H-y, r, stroke=1, fill=int(bool(fill)))


def poly(points, fill, color=INK, weight=.75):
    pen(color, weight, fill)
    p = C.beginPath()
    p.moveTo(points[0][0], H-points[0][1])
    for x, y in points[1:]:
        p.lineTo(x, H-y)
    p.close()
    C.drawPath(p, stroke=1, fill=1)


def brass_rule(y):
    line(L+2, y, R-2, y, TEAL, .85)
    line(L+2, y+2, R-2, y+2, BRASS, .65)
    for x in [L+2, R-2]:
        dot(x, y+1, 1.65, GOLD, RUST, .6)


def compass(x, y):
    dot(x, y, 10.3, CREAM)
    dot(x, y, 8.1, PAPER, BRASS)
    for i in range(4):
        a = pi * i / 2
        dx, dy = cos(a), sin(a)
        tail = (x + 2*dy, y - 2*dx)
        head = (x + 12.6*dx, y + 12.6*dy)
        poly([tail, head, (x - 2*dy, y + 2*dx)], GOLD if i == 3 else GREEN)
    dot(x, y, 2.25, GOLD)


def plaque(x, y, code, width=36, size=11.5):
    rect(x, y, width, 18, TEAL, INK, .75, 4)
    rect(x+1.8, y+1.8, width-3.6, 14.4, None, GOLD, .5, 2.3)
    for d in [5, width-5]:
        dot(x+d, y+9, .9, GOLD, GOLD, .25)
    text(x+width/2, y+12.4, code, size, CODE, PAPER, 'center', width-12)


def start(n, location, heading, intro):
    C.bookmarkPage(f'WS{n:02}')
    C.addOutlineEntry(f'WS{n:02}   {heading}', f'WS{n:02}')
    compass(49, 35)
    text(69, 38.5, 'NETWORK QUEST', 10.5, SANS, TEAL)
    text(R, 38.5, 'THE PATHFINDER’S FIELD GUIDE     /     FIELD ENGINEERING', 9.5, SANS, RUST, 'right')
    brass_rule(52)
    text(L, 76, location, 10.5, LABEL, RUST, limit=465)
    plaque(R-53, 60.5, f'WS{n:02}', 53)
    text(L, 106, heading, 29, BOLD, limit=540)
    for y, copy in zip([126, 142], intro, strict=True):
        text(L, y, copy, 13, limit=540)
    rect(L, 155, R-L, 185, PAPER, BRASS, .9, 4)


def panel_title(name, detail):
    text(51, 175, name, 12, LABEL, TEAL, limit=300)
    text(R-15, 175, detail, 10, CODE, RUST, 'right', 214)
    line(51, 183, R-15, 183, BRASS, .55)


def field(name, prompt, x, baseline, width, limit, height=19, size=11.5):
    if limit*size*.6 > width - 8:
        raise ValueError('Insufficient space for the full response in ' + name)
    C.acroForm.textfield(
        name=name, tooltip=prompt, x=x, y=H-baseline+1, width=width, height=height,
        fontName='Courier', fontSize=size, maxlen=limit, textColor=HexColor(TEAL),
        fillColor=None, borderWidth=0, annotationFlags='print', fieldFlags='doNotScroll',
    )


def finish(n, tips, questions):
    for y, words in zip([360, 376], tips, strict=True):
        text(L, y, words, 12.5, SERIF, limit=R-L)
    for q, (title, prompt) in enumerate(questions, 1):
        y = 405 + (q-1)*109
        plaque(L, y-13.5, f'{q:02d}', 33)
        text(77, y, title, 17, BOLD, limit=R-77)
        text(77, y+17.5, prompt, 12, SERIF, RUST, limit=R-77)
        for row in range(3):
            baseline = y+42+21*row
            line(L, baseline, R, baseline, RULE, .5)
            field(f'WS{n:02}_Q{q}_L{row+1}',
                  f'WS{n:02} | {q}. {title} {prompt} Line {row+1} of 3.', L, baseline, R-L, 76)
    text(L, 731, f'Write or type. For answers, find [WS{n:02}] in the Volume III spoiler FAQ at guides/wilderness/faq.txt.',
         10.2, SANS, TEAL, limit=R-L)
    brass_rule(741)
    text(L, 757, EDITION, 10, SERIF, TEAL)
    text(L, 770, CREDIT, 10, SERIF, TEAL)
    text(R, 757, 'THE ENDLESS WILDERNESS', 9, LABEL, RUST, 'right')
    text(R, 770, f'{n}  /  6', 10.5, CODE, TEAL, 'right')
    C.showPage()


def subnet():
    start(1, 'W02   /   THE VALLEY OF FOUR NUMBERS', 'How far does the fence go?', (
        'The Voles want room for 25 devices on an ordinary IPv4 LAN. Their surveyor has found an',
        'address on the fence plan. Keep the network and directed broadcast addresses off the guest list.',
    ))
    panel_title('IPv4 subnetting', '10.20.0.214/27')
    for row, name in enumerate(['Bit value', 'Last octet', 'Mask octet']):
        text(52, 207+29*row, name, 11.5, LABEL, TEAL)
    for i in range(8):
        x = 156 + i*50.5
        text(x+24, 207, str(2**(7-i)), 12, CODE, RUST, 'center')
        rect(x, 217, 48, 25, CREAM, BRASS, .6, 2)
        text(x+24, 235, f'{214:08b}'[i], 15, CODE, TEAL, 'center')
        rect(x, 246, 48, 25, '#ffffff', BRASS, .6, 2)
        field(f'WS01_mask_{i+1}', f'Last octet of mask, bit value {2**(7-i)}. Enter 0 or 1.',
              x+15, 269, 18, 1, 21, 14)
    line(51, 284, R-15, 284, BRASS, .55)
    text(52, 305, 'Separate point-to-point bridge', 12, BOLD)
    text(52, 323, '10.20.0.240/31', 13, CODE, RUST)
    for y in (307, 311):
        line(326, y, 504, y, TEAL, 1.1)
    for x in (355, 385, 415, 445, 475):
        line(x, 303, x, 315, BRASS, 1.2)
    plaque(288, 300, 'West', 52)
    plaque(488, 300, 'East', 52)
    finish(1, (
        'The slash gives the number of network bits. Three complete octets already account for 24 bits.',
        'To find the block size, raise 2 to the number of host bits. Network boundaries fall at its multiples.',
    ), [
        ('Locate the fence.', 'Find the mask in dotted decimal, the block size and the network prefix for the surveyor’s address.'),
        ('Can the Voles fit?', 'Give the first and last usable addresses, the directed broadcast and the number of usable addresses.'),
        ('Count the bridge ends.', 'On the separate /31, give both endpoint addresses. Which address, if any, is a directed broadcast?'),
    ])


def routes():
    start(2, 'W05   /   THE HALL OF LIVING MAPS', 'Which sign wins?', (
        'Three sign painters claim the same district. A fourth has painted a shortcut to half of it.',
        'At router R5, install the routes first. Then choose a next hop for each letter.',
    ))
    panel_title('Route selection', 'R5   /   HALL   /   IPv4')
    xcols = [54, 231, 331, 410]
    for x, h in zip(xcols, ['Destination prefix', 'Source', 'AD', 'Next hop'], strict=True):
        text(x, 202, h, 10.5, LABEL, TEAL)
    for i, row in enumerate([
        ('198.51.100.0/24', 'Static', '1', '203.0.113.6'),
        ('198.51.100.0/24', 'eBGP', '20', '203.0.113.14'),
        ('198.51.100.0/24', 'OSPF', '110', '203.0.113.10'),
        ('198.51.100.0/25', 'OSPF', '110', '203.0.113.26'),
        ('0.0.0.0/0', 'Static', '1', '203.0.113.14'),
    ]):
        y = 222+i*20
        if not i % 2:
            rect(50, y-13, 511, 18, CREAM, weight=0, radius=1)
        for x, v in zip(xcols, row, strict=True):
            text(x, y, v, 12.5, CODE)
    text(53, 328, 'Single-path exercise. All next hops are reachable over connected links. The table lists offers.', 11.9)
    finish(2, (
        'Here the lowest administrative distance (AD) wins among sources for the same prefix.',
        'When forwarding, use the longest installed prefix that contains the destination.',
    ), [
        ('Settle the offers.', 'Name the winning source for each distinct prefix. Which two offers lose, and why?'),
        ('Send three letters.', 'Give the prefix length and next hop for 198.51.100.7, 198.51.100.200 and 192.0.2.99, in order.'),
        ('Erase the shortcut.', 'Only the /25 disappears. Where does 198.51.100.7 go now? Does that prove a reply can get home?'),
    ])


def web():
    start(3, 'W09   /   THE OBSERVATORY OF THE OPEN SHORTEST PATH', 'Trace the web from A', (
        'At the Observatory, the web hums again. All five routers have the same link map. Soon the',
        'strand between C and B will snap. Predict what A will use after the routers agree again.',
    ))
    panel_title('OSPF shortest path first (SPF)', 'Area 0   /   IPv4')
    pos = {'A':(80,258), 'B':(195,208), 'C':(195,305), 'D':(331,208), 'E':(331,305)}
    for edge, cost in [('AB',10), ('AC',5), ('CB',3), ('BD',1), ('CD',9), ('DE',4), ('CE',2)]:
        a, b = edge
        x1,y1 = pos[a]
        x2,y2 = pos[b]
        line(x1,y1,x2,y2,TEAL,2.5)
        line(x1,y1,x2,y2,GOLD,.85)
        x,y = (x1+x2)/2,(y1+y2)/2
        dot(x, y, 10.3, PAPER, BRASS)
        text(x, y+4, str(cost), 12, CODE, RUST, 'center')
    for key, (x,y) in pos.items():
        dot(x,y,14.5,TEAL)
        dot(x,y,12.5,None,GOLD)
        text(x,y+4.5,key,13,CODE,PAPER,'center')
    line(367,194,367,327,BRASS,.6)
    text(384, 209, 'Two-way link costs', 13, BOLD)
    for i,label in enumerate(['AB  10      AC   5', 'CB   3      BD   1', 'CD   9      DE   4', 'CE   2']):
        text(384, 231+18*i, label, 12.5, CODE)
    text(384, 314, 'Failure removes C-B both ways.', 12, SERIF, RUST)
    finish(3, (
        'Add the configured link costs along each route. A route with fewer links can cost more.',
        'Keep every lowest-cost path to D. This exercise allows two equal-cost first hops.',
    ), [
        ('Before the break', 'From A, give the minimum cost to B, C, D and E. List the path to D and its first hop.'),
        ('After the break', 'Cross out C-B. Recalculate costs to B, C, D and E. Show the sums for all shortest paths to D.'),
        ('Brief the next courier.', 'Which first hops to D can A use now? What is the change in cost to D and to E?'),
    ])


def dual():
    start(4, 'W11   /   THE VALLEY OF DUALITY', 'Who can take the detour?', (
        'Eddie has three reports for one destination. One neighbour is already carrying the mail.',
        'One could take it at once. Use the distances to decide who gets a spare satchel.',
    ))
    panel_title('EIGRP and DUAL', 'R11   /   198.51.100.0/24')
    rect(52, 195, 507, 27, SKY, weight=0)
    text(64, 213, 'Prior feasible distance (FD) = 30', 12.5, BOLD)
    text(543, 213, 'Passive route  ·  Illustrative units', 11.8, SERIF, TEAL, 'right')
    cols = (57,172,344,463)
    for x,h in zip(cols, ['Neighbour','Reported distance (RD)','Link cost','Total'],strict=True):
        text(x,242,h,10.5,LABEL,TEAL)
    for i,(who,rd,link) in enumerate([('X',20,10), ('Y',25,15), ('Z',35,10)]):
        y=264+28*i
        plaque(66,y-13,who,30)
        text(190,y,str(rd),13,CODE)
        text(364,y,str(link),13,CODE)
        line(462,y+3,547,y+3,RULE,.65)
        field(f'WS04_total_{who}', f'Distance via {who}, RD {rd} plus link cost {link}.',
              462, y+3, 85, 3)
    finish(4, (
        'Here total = RD + link cost. Test feasibility with RD strictly below the prior FD.',
        'At variance 2, this trial admits feasible totals below twice the best total. There is room for three.',
    ), [
        ('Sort the reports.', 'Give all three totals. Name the successor, feasible backup and neighbour that fails the test.'),
        ('Share the load, then lose X.', 'Who shares at variance 2? If X then fails, who takes over? Must the router query for a route?'),
        ('Test the boundary.', 'Start again with Z reporting 30 and a link cost of 11. Is Z feasible? Does a failed test prove a loop?'),
    ])


def paths():
    start(5, 'W14   /   THE PARLIAMENT OF A THOUSAND PATHS', 'When the treaty expires', (
        'Two delegates offer the same IPv4 prefix. Only one may carry the letter. Lord Local Preference',
        'will remove a treaty after the first vote. Hold both votes using the abridged council rules.',
    ))
    panel_title('BGP best path', '198.51.100.0/24')
    text(53, 203, 'Offer', 10.5, LABEL, TEAL)
    text(125, 203, 'LOCAL_PREF', 10.5, LABEL, TEAL)
    text(250, 203, 'AS_PATH    /    nearest autonomous system first', 10.5, LABEL, TEAL)
    for i, (offer, pref, path) in enumerate([
        ('P',100,['64497','64498']),
        ('Q',200,['64499','64510','64498']),
    ]):
        y = 232 + i*45
        plaque(53,y-10,offer,36)
        text(156,y+4,str(pref),14,CODE,TEAL,'center')
        for index,asn in enumerate(path):
            x = 251+index*108
            if index:
                line(x-32,y,x,y,TEAL,1.6)
                poly([(x-12,y-3),(x-6,y),(x-12,y+3)],TEAL)
            rect(x,y-13,76,26,CREAM,RUST,.7,5)
            text(x+38,y+4,asn,12.5,CODE,INK,'center')
    line(51,302,R-15,302,BRASS,.6)
    text(52,325,'Both next hops are reachable. Both offers are external with weight 0. Neither is locally originated.',11.7)
    finish(5, (
        'In this profile the higher LOCAL_PREF wins before AS_PATH length is compared.',
        'If preference ties here, the shorter AS sequence wins. Count each printed AS number once.',
    ), [
        ('With the treaty', 'Count both path lengths. Which offer wins? Give the deciding attribute and its two values.'),
        ('Without the treaty', 'Reset Q to the default preference of 100. Which offer wins now? Give the first deciding difference.'),
        ('Check the claim.', 'Which origin AS do both paths name? Does a shorter AS path guarantee a faster return trip? Explain.'),
    ])


def lanterns():
    start(6, 'W19   /   THE GATES OF HEXADECIMAL', 'Read the crystal address', (
        'Colonel Colon has hung eight lanterns for each IPv6 address. Each lantern holds one',
        '16-bit field in hexadecimal. Copy the addresses in canonical form without changing a bit.',
    ))
    panel_title('IPv6 notation and prefixes', 'Eight fields   /   128 bits')
    for row, words in enumerate([
        ['2001','0DB8','0000','0000','0001','0000','0000','0001'],
        ['2001','0DB8','0000','0001','0001','0001','0001','0001'],
    ]):
        y = 221+57*row
        plaque(51,y-9,'AB'[row],30)
        line(93,y-19,561,y-19,TEAL,1)
        for i, word in enumerate(words):
            x=121+i*58.8
            line(x, y-19, x, y-14, INK)
            dot(x, y-19, 1.8, GOLD)
            poly([(x-21,y-12),(x-23,y),(x-21,y+11),(x,y+15),
                  (x+21,y+11),(x+23,y),(x+21,y-12),(x,y-15)],SKY if i < 4 else CREAM)
            text(x,y+4,word,12.5,CODE,TEAL,'center')
    line(51, 308, 561, 308, BRASS, .55)
    text(52, 328, 'For the prefix test, use /64 on both addresses. The first four fields make up the prefix.',12)
    finish(6, (
        'Use lowercase and drop leading zeros within a field. Keep a single zero for an isolated zero field.',
        'Write :: once for the longest run of two or more zero fields. If runs tie, shorten the first one.',
    ), [
        ('Transcribe A.', 'Write the canonical address. Identify both zero runs by field number and explain which one to shorten.'),
        ('Transcribe B.', 'Write the canonical address. Why does its single all-zero field stay visible?'),
        ('Compare the networks.', 'Write both /64 network prefixes. Do they match? Explain why 2001:db8::1::1 is invalid.'),
    ])


for render in [subnet, routes, web, dual, paths, lanterns]:
    render()
C.save()
