from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A3, landscape
from reportlab.lib.utils import ImageReader
from PIL import Image

ROOT = Path(__file__).parent
OUT = ROOT.parent.parent / 'Lucy_Sprint_12_Brand_Projects_Visual_Review.pdf'
W, H = landscape(A3)
c = canvas.Canvas(str(OUT), pagesize=(W, H), pageCompression=1)
INK = '#203038'
BLUE = '#254fc1'
PAPER = '#f2f0e9'
MUTED = '#526961'

def box(x, y, w, h, color):
    c.setFillColor(color)
    c.rect(x, y, w, h, stroke=0, fill=1)

def text(x, y, s, size=12, font='Helvetica', color=INK):
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawString(x, y, s)

def start(kicker, title, sub=''):
    box(0, 0, W, H, PAPER)
    box(0, H-19, W, 19, INK)
    text(43, H-14, 'MESSIGN / ENGAGE / LUCY     SPRINT 12     ISOLATED DESIGN STUDY', 8, 'Courier', '#f2f0e9')
    text(43, H-48, kicker.upper(), 10, 'Courier', MUTED)
    text(43, H-89, title, 31, 'Times-Roman')
    if sub: text(43, H-109, sub, 11, 'Helvetica', MUTED)
    c.setStrokeColor('#b7c6ba')
    c.line(43, H-123, W-43, H-123)

def place(file, x, y, w, h, crop=None):
    im = Image.open(ROOT/'captures'/file)
    if crop:
        im = im.crop(crop)
    iw, ih = im.size
    scale = min(w/iw, h/ih)
    dw, dh = iw*scale, ih*scale
    c.drawImage(ImageReader(im), x+(w-dw)/2, y+(h-dh)/2, dw, dh, preserveAspectRatio=True, mask='auto')
    c.setStrokeColor('#b7c6ba')
    c.rect(x+(w-dw)/2, y+(h-dh)/2, dw, dh, stroke=1, fill=0)

def foot(n, note):
    box(0, 0, W, 28, '#e8ede6')
    text(43, 10, note, 8, 'Helvetica', MUTED)
    text(W-70, 10, f'{n:02d}', 9, 'Courier', BLUE)
    c.showPage()

start('01 / product decision', 'Brand truth, project continuity, useful role views',
      'Artifact Desk / Paper. Fictional Still Objects fixtures. Owner visual approval remains open.')
place('home-en-1440.png', 43, 150, 725, 480)
box(788, 150, W-831, 480, '#e8ede6')
for y, a, b in [
    (590, 'BRAND', 'Confirmed facts and suggestions have different states.'),
    (490, 'PROJECTS', 'One identity groups work without copying records.'),
    (390, 'ROLES', 'Priority changes; the underlying truth does not.'),
    (290, 'LIMIT', 'No live tenant, AI, crawl, or permission service.')
]:
    text(807, y, a, 11, 'Courier', BLUE)
    text(807, y-21, b, 9, 'Helvetica', INK)
foot(1, 'English desktop first view / 1440 x 900')

for n, lang, label in [(2,'en','English'),(3,'tr','Turkish')]:
    start(f'0{n} / complete desktop surfaces', f'{label} / three destinations',
          'Home, Projects, Brand Hub. The current record and the next decision stay visible.')
    for x, name, heading, crop in [(43,'home','LUCY HOME',(0,235,990,860)),(418,'projects','PROJECTS',(350,195,1340,820)),(793,'brand','BRAND HUB',(0,205,990,830))]:
        text(x, H-147, heading, 9, 'Courier', BLUE)
        place(f'{name}-{lang}-1440.png', x, 382, 350, 250)
        text(x, 345, 'DETAIL / RECORD AND DECISION', 8, 'Courier', MUTED)
        place(f'{name}-{lang}-1440.png', x, 72, 350, 255, crop=crop)
    foot(n, 'Screens are browser-local and synthetic; role buttons are view presets, not authorization.')

start('04 / mobile composition', 'The first view works at 390 and 320',
      'The Home action and confirmed context move upward; Brand review remains in the natural scroll.')
for x, file, label in [(43,'home-en-390.png','EN / HOME'),(322,'projects-en-390.png','EN / PROJECTS'),
                       (601,'brand-en-390.png','EN / BRAND'),(880,'brand-tr-390.png','TR / BRAND')]:
    text(x, H-147, label, 9, 'Courier', BLUE)
    place(file, x, 79, 255, 552, crop=(0,0,390,844))
foot(4, '390 x 844 first screens / full-page captures scaled for comparison')

start('05 / fact lifecycle', 'A suggestion never silently becomes a fact',
      'Review, confirm or correct, remove. Lucy context responds to the user-controlled state.')
for x, file, label in [(43,'brand-en-390.png','UNVERIFIED'),(322,'brand-review-en-390.png','REVIEW'),
                       (601,'brand-confirmed-en-390.png','CONFIRMED'),(880,'brand-removed-en-390.png','REMOVED')]:
    text(x, H-147, label, 9, 'Courier', BLUE)
    place(file, x, 79, 255, 552, crop=(0,0,390,844))
foot(5, 'The edited tone advances to local V2; removal stops it appearing in Lucy available context.')

start('06 / project and view continuity', 'One task, three useful ways in',
      'Records remain direct; the last task survives refresh within the prototype browser.')
for x, file, label in [(43,'home-creative-en-390.png','CREATIVE HOME'),(322,'projects-recovered-en-390.png','RECOVERED PROJECT'),
                       (601,'home-tr-390.png','TURKISH HOME'),(880,'projects-tr-390.png','TURKISH PROJECTS')]:
    text(x, H-147, label, 9, 'Courier', BLUE)
    place(file, x, 79, 255, 552, crop=(0,0,390,844))
foot(6, 'Empty and archived projects do not imply a live campaign; no external action is simulated.')

start('07 / review gate', 'Strong design candidate. Production prerequisites remain.',
      'The visual direction is carried forward; this package does not authorize integration.')
box(43, 180, 538, 305, '#fffefa')
box(603, 180, 538, 305, '#e8ede6')
text(66, 445, 'VERIFIED IN THE ISOLATED STUDY', 12, 'Courier', BLUE)
for i, s in enumerate([
    '72 EN/TR layouts across three views, roles, and widths',
    '12 sampled axe WCAG A/AA runs',
    'Two locale-specific brand and project flows',
    'Correction, removal, restore, refresh, and edit guard',
    'No horizontal overflow at 320 px'
]): text(66, 412-i*38, f'{i+1:02d}  {s}', 11)
text(626, 445, 'NOT VERIFIED FOR PRODUCTION', 12, 'Courier', BLUE)
for i, s in enumerate([
    'Tenant records, isolation, and server authorization',
    'Real AI context invalidation and source provenance',
    'Cross-device persistence or concurrent edits',
    'Screen reader, physical device, and user research',
    'AI generation, send, publish, or automatic learning'
]): text(626, 412-i*38, f'{i+1:02d}  {s}', 11)
text(43, 143, 'OWNER DECISION', 10, 'Courier', BLUE)
text(43, 117, 'Accept Sprint 12 as a design baseline for progression, or request visual refinement.', 16, 'Times-Roman')
foot(7, 'Sprint 13 / Frontend Integration & Quality Engineering remains a separate authorization gate.')

c.save()
print(OUT)
