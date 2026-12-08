from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/pdf/Warren-Welding-Proposal.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(TTFont('Arial', 'C:/Windows/Fonts/arial.ttf'))
pdfmetrics.registerFont(TTFont('ArialBold', 'C:/Windows/Fonts/arialbd.ttf'))
pdfmetrics.registerFont(TTFont('Mono', 'C:/Windows/Fonts/consolab.ttf'))
INK='#17130f'; PAPER='#f4efe5'; GOLD='#d7a15b'; RUST='#8f3f21'; MUTED='#655c53'; LINE='#d8cdbd'
c=canvas.Canvas(str(OUT), pagesize=(612,792))
c.setTitle('Warren Welding & Generators | Website & Operations Proposal')
c.setAuthor('Bodark Systems')

def rect(x,y,w,h,color):
    c.setFillColor(HexColor(color)); c.rect(x,792-y-h,w,h,stroke=0,fill=1)
def txt(x,y,s,size=11,font='Arial',color=INK):
    c.setFillColor(HexColor(color)); c.setFont(font,size); c.drawString(x,792-y-size,s)
def right(x,y,s,size=11,font='Arial',color=INK):
    c.setFillColor(HexColor(color)); c.setFont(font,size); c.drawRightString(x,792-y-size,s)
def para(x,y,s,w=516,size=10.5,color=INK,leading=15):
    st=ParagraphStyle('body',fontName='Arial',fontSize=size,leading=leading,textColor=HexColor(color))
    p=Paragraph(s,st); _,h=p.wrap(w,700); p.drawOn(c,x,792-y-h); return y+h
def rule(y): rect(48,y,516,0.7,LINE)
def label(y,s): txt(48,y,s,9,'Mono',RUST)
def logo(x,y,scale=.62):
    # Original site's WarrenLogo: identical plate paths, rivets, colors and lettering.
    c.saveState(); c.translate(x,792-y); c.scale(scale,scale)
    for points,fill,stroke,width in [
        ([(12,3),(294,3),(307,16),(307,59),(294,72),(12,72),(1,61),(1,14)],INK,'#6f6256',2),
        ([(17,9),(289,9),(300,20),(300,55),(289,66),(17,66),(8,57),(8,18)],None,GOLD,1.5)]:
        p=c.beginPath(); p.moveTo(points[0][0],-points[0][1])
        for a,b in points[1:]: p.lineTo(a,-b)
        p.close(); c.setStrokeColor(HexColor(stroke)); c.setLineWidth(width)
        if fill: c.setFillColor(HexColor(fill))
        c.drawPath(p,stroke=1,fill=int(fill is not None))
    c.setFillColor(HexColor(GOLD))
    for a,b in [(18,20),(290,20),(18,55),(290,55)]: c.circle(a,-b,2.5,stroke=0,fill=1)
    def centered(s,font,size,space,y,color):
        width=pdfmetrics.stringWidth(s,font,size)+space*(len(s)-1)
        t=c.beginText(154-width/2,-y); t.setFont(font,size); t.setCharSpace(space); t.setFillColor(HexColor(color)); t.textOut(s); c.drawText(t)
    centered('WARREN','ArialBold',43,5.6,52,'#f7f0e2')
    c.setStrokeColor(HexColor(GOLD)); c.setLineWidth(2); c.line(39,-59,269,-59)
    centered('WELDING & GENERATORS','Mono',13,3.1,91,GOLD)
    c.restoreState()
def footer(n):
    rule(745); txt(48,758,'BODARK SYSTEMS  /  PREPARED FOR WARREN',8,'Mono',MUTED)
    right(564,758,f'SEP 10, 2026  /  0{n}',8,'Mono',MUTED)
def page(n,kicker,title):
    rect(0,0,612,792,PAPER); rect(0,0,612,122,INK); rect(0,122,612,3,GOLD)
    logo(48,27,.65); right(564,46,'PROJECT PROPOSAL',9,'Mono',GOLD)
    right(564,64,'DISCUSSION DRAFT',8,'Mono','#b9aea0')
    label(151,kicker); txt(48,172,title,29,'ArialBold'); footer(n)
def item(y,number,title,body):
    txt(48,y,number,11,'Mono',RUST); txt(80,y-3,title,17,'ArialBold')
    return para(80,y+24,body,484,10.5,leading=15)

# Page one: commercial overview.
rect(0,0,612,792,PAPER)
c.drawImage(ImageReader(str(ROOT/'apps/marketing/public/images/welding-shop-hero.png')),0,792-303,width=612,height=303,mask='auto',preserveAspectRatio=False)
c.saveState(); c.setFillAlpha(.82); rect(0,0,612,303,INK); c.restoreState()
logo(48,29,.72); right(564,43,'PROJECT PROPOSAL',9,'Mono',GOLD)
right(564,60,'SEPTEMBER 10, 2026',8,'Mono','#d8cdbd')
txt(48,126,'BUILT AROUND YOUR SHOP',10,'Mono',GOLD)
txt(48,151,'A better way to',33,'ArialBold',PAPER)
txt(48,190,'bring in work.',33,'ArialBold',PAPER)
para(48,246,'A professional website. An organized lead inbox.<br/>A shared schedule your team can carry with them.',516,12,PAPER,17)
rect(0,303,612,4,GOLD)
label(331,'01 / YOUR INVESTMENT')
txt(48,354,'Website + portal + scheduling',22,'ArialBold')
rows=[('Business Site website','$1,950'),('Basic staff admin portal','$1,000'),('Shared calendar integration','$600'),('Warren relationship discount','-$600')]
y=397
for name,price in rows:
    txt(48,y,name,11,color=RUST if 'discount' in name else INK)
    right(564,y,price,12,'ArialBold',RUST if 'discount' in name else INK)
    rule(y+24); y+=34
rect(48,543,516,81,INK)
txt(65,556,'ONE-TIME PROJECT',9,'Mono',GOLD); txt(65,573,'$2,950',30,'ArialBold',PAPER)
txt(355,556,'ONGOING CARE',9,'Mono',GOLD); txt(355,578,'$125 / month',21,'ArialBold',PAPER)
para(48,642,'<b>Start with $1,475.</b> The remaining $1,475 is due at launch.<br/>Website + portal only: <b>$2,450</b>. Scheduling adds $500 to that discounted package.',516,10.5,leading=16)
para(48,690,'Proposed pricing for the scope on the following pages. Third-party services and applicable taxes are additional. Final scope and delivery dates follow our meeting.',516,9,MUTED,13)
footer(1); c.showPage()

# Page two: tightly defined first phase.
page(2,'02 / THE FIRST PHASE','Made for everyday work.')
y=item(226,'01','A website customers can use',
    'A mobile-friendly, 8-12 page Business Site showcasing your services, company, service area and project examples, plus a simple news section. Includes a quote-request form, basic search setup, visitor analytics, two revision rounds and launch setup.')
para(80,y+9,'Warren provides or approves business information, service content, branding and photos.',484,9.5,MUTED,14)
rule(347)
y=item(366,'02','One place for incoming leads',
    'A secure portal for up to five owner/staff users at one location. View requests and contact details, add internal notes, assign a staff member and update each inquiry\'s status from a phone or computer. New website inquiries alert the designated office contact by email.')
para(80,y+9,'Includes one staff training session. Website page editing, customer accounts, invoicing, inventory and accounting integrations are additional scope.',484,9.5,MUTED,14)
rule(508)
y=item(527,'03','The schedule, off the whiteboard',
    'Set up one shared business calendar with job references, locations, times, assigned staff and work notes. Staff create or change appointments in the calendar and access it on compatible phones. The portal includes a calendar view or access link, depending on the provider.')
para(80,y+9,'Includes event invitations and update notices for assigned staff, device checks, and one session to transfer upcoming whiteboard appointments.',484,9.5,MUTED,14)
rect(48,669,516,55,'#e9dfd0')
para(62,680,'<b>Calendar scope:</b> This uses one existing calendar platform. A custom scheduling board, two-way sync with a separate job system, texts or all-staff alerts on every edit need a separate estimate.',488,9.3,INK,13)
c.showPage()

# Page three: recurring scope, optional future work and handoff.
page(3,'03 / CARE & NEXT STEPS','Start practical. Grow from there.')
label(228,'KEEP IT RUNNING / $125 PER MONTH')
para(48,249,'Hosting, backups, security updates, monitoring and maintenance of the delivered functionality. Includes up to 30 minutes each month for routine content changes or staff assistance; unused time does not roll over.',516,11,leading=16)
para(48,308,'Care starts at launch and continues month-to-month. Domain registration, business email/calendar licenses and paid third-party services are separate. Larger changes and new features are quoted separately.',516,9.5,MUTED,14)
rule(366)
label(385,'OPTIONAL NEXT PHASE / AI ASSISTANCE')
txt(48,406,'Capture the details. Prepare the estimate.',19,'ArialBold')
para(48,438,'<b>Lead intake:</b> Gather missing job details, summarize requests and prepare follow-up replies.<br/><br/><b>Quote drafting:</b> Use Warren-approved labor rates, material inputs, travel charges and templates to prepare an estimate for your review. Flag jobs that need measurements or an inspection.',516,10.5,leading=15)
para(48,541,'Warren approves estimates before they are sent. We will scope and price one useful workflow after reviewing actual inquiries and estimates together. Custom AI setup and ongoing AI costs are not included in this proposal.',516,9.5,MUTED,14)
rule(598)
label(615,'GETTING STARTED')
para(48,636,'Confirm the calendar platform, staff access and notification preferences. Then agree on final scope, provide content/account access and begin with the deposit. Planning target: <b>3-4 weeks</b>, subject to those inputs and confirmed availability.',516,10,leading=14)
para(48,690,'Before handoff, we will demonstrate a test inquiry, staff login, lead update, and an appointment creation/change reaching the agreed staff devices.',516,9.5,MUTED,14)
c.showPage(); c.save()
print(OUT)
