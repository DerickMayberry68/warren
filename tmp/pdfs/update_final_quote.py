from pathlib import Path
from shutil import copy2
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph, Table, TableStyle
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader

ROOT=Path(__file__).resolve().parents[2]
out=ROOT/'output/pdf/Warren-Welding-Quote.pdf'
backup=ROOT/'tmp/pdfs/Warren-Welding-Quote-before-pricing-update.pdf'
if not backup.exists(): copy2(out,backup)
for name,file in [('Sans','arial.ttf'),('Bold','arialbd.ttf'),('Body','georgia.ttf'),('BodyBold','georgiab.ttf'),('Mono','consola.ttf')]:
    pdfmetrics.registerFont(TTFont(name,'C:/Windows/Fonts/'+file))
pdfmetrics.registerFontFamily('Body',normal='Body',bold='BodyBold',italic='Body',boldItalic='BodyBold')
pdfmetrics.registerFontFamily('Sans',normal='Sans',bold='Bold',italic='Sans',boldItalic='Bold')
INK='#211c14'; GOLD='#8b611c'; RUST='#8f3f21'; CREAM='#f7f4ed'; GRAY='#6e655b'
c=canvas.Canvas(str(out),pagesize=(612,792))
c.setTitle('Warren Welding & Generators - Revised Quote')
c.setAuthor('Derick Mayberry | Bodark')
def box(x,y,w,h,color):
    c.setFillColor(HexColor(color)); c.rect(x,792-y-h,w,h,fill=1,stroke=0)
def text(x,y,s,size=11,font='Sans',color=INK):
    c.setFillColor(HexColor(color));c.setFont(font,size);c.drawString(x,792-y-size,s)
def para(y,s,x=48,w=516,size=10.7,font='Body',color=INK,lead=16):
    p=Paragraph(s,ParagraphStyle('p',fontName=font,fontSize=size,leading=lead,textColor=HexColor(color)))
    _,h=p.wrap(w,700);p.drawOn(c,x,792-y-h);return y+h
def label(y,s):text(48,y,s,8.5,'Mono',GOLD)
def heading(y,s):text(48,y,s,18,'Bold');box(48,y+29,516,.6,'#bcb5aa')
def start(n,title,sub):
    text(48,36,'BODARK / QUOTE FOR WARREN WELDING & GENERATORS',8,'Mono',GOLD)
    text(48,61,title,24,'Bold');para(98,sub,size=10,font='Sans',color=GRAY,lead=14)
    box(48,134,516,1.5,GOLD)
    box(48,748,516,.5,'#bcb5aa')
    text(48,760,'REVISED SEP 21, 2026  |  VALID UNTIL OCT 10, 2026',7.5,'Mono',GRAY)
    text(535,760,f'{n} / 5',8,'Mono',GRAY)
def panel(y,title,body,h):
    box(48,y,516,h,CREAM);box(48,y,2,h,GOLD)
    text(62,y+13,title,12,'Bold');return para(y+36,body,x=62,w=488)
def table(y,rows,widths):
    data=[[Paragraph(str(cell),ParagraphStyle('cell',fontName='Sans',fontSize=10,leading=14,textColor=HexColor(INK))) for cell in row] for row in rows]
    t=Table(data,colWidths=widths)
    t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),HexColor(CREAM)),('VALIGN',(0,0),(-1,-1),'TOP'),('LINEBELOW',(0,0),(-1,-1),.5,HexColor('#cfc7ba')),('TOPPADDING',(0,0),(-1,-1),11),('BOTTOMPADDING',(0,0),(-1,-1),11),('LEFTPADDING',(0,0),(-1,-1),10),('RIGHTPADDING',(0,0),(-1,-1),10)]))
    _,h=t.wrap(516,700);t.drawOn(c,48,792-y-h);return y+h

start(1,'A site that answers the phone.','Website, admin portal, AI intake and quoting, with a separately scoped shop scheduler.')
label(157,'WHAT GETS BUILT');heading(178,'A practical front office for the shop')
para(221,'Built around Warren Welding & Generators: in-shop and portable welding, truck and implement repair, DewEze and Deutz work, generators, parts and service. Give customers another way to reach you and keep inquiries organized alongside the work already coming by phone.')
panel(307,'The website and your admin portal','A custom Business Pro website and private dashboard for incoming requests, customer details and lead status. Includes accessibility review, page-speed optimization and three revision rounds. The existing site provides the starting point for your review and final content.',129)
panel(452,'An intake and quoting assistant','Answer routine questions, collect equipment and job details, prepare estimates using your pricing, and draft follow-ups when a lead goes quiet. The assistant drafts; you review and approve before anything goes to a customer.',118)
panel(586,'The shop schedule, off the wall','A separate scheduling project for jobs, crews and dates in the admin portal. Phase 1 gives phones read-only calendar access. Staff notifications and two-way updates belong to Phase 2 and are not included in the Phase 1 estimate.',119)
c.showPage()

start(2,'Same system. Two ways to pay.','The build costs $3,600 either way. Ongoing service costs $99 per month in both options.')
label(157,'THE MONEY / REVISED PAYMENT OPTIONS')
y=table(181,[['<b>Cost</b>','<b>Pay over 12 months</b>','<b>Buy the build outright</b>'],['Build payment','$300/month for 12 months','$3,600 upfront'],['Ongoing service','$99/month','$99/month'],['Monthly payment, year one','<b>$399/month</b>','<b>$99/month</b>'],['Due at signing','$0','$3,600'],['First 12 months of service + build','<b>$4,788 total</b>','<b>$4,788 total</b>'],['From month 13','<b>$99/month</b>','<b>$99/month</b>'],['Source-code ownership','When build is fully paid','When build is fully paid']],[194,161,161])
para(y+15,'Monthly billing starts at launch. The installment option has a 12-month build-payment commitment. Outright purchase has no minimum term on ongoing service. Scheduling is separate.',size=9.5,font='Sans',color=GRAY,lead=14)
heading(598,'Same ongoing service in either option')
para(641,'AI intake, FAQs and quote drafting; workflow automation for the agreed repetitive tasks; Google SEO and Business Profile upkeep; monthly content edits; hosting, SSL, backups and security patching; quarterly strategy calls and priority support.',size=10.3,lead=15)
c.showPage()

start(3,'Scheduling, priced separately.','The same scheduler estimate applies whichever website payment option you choose.')
label(157,'ESTIMATE / CONFIRMED AFTER SCOPING')
table(183,[['<b>Scheduling work</b>','<b>Separate charge</b>'],['<b>Scoping call</b><br/>30 minutes reviewing how the shop assigns jobs and crews. Confirm requirements and a fixed Phase 1 price.','No charge'],['<b>Phase 1: shared schedule</b><br/>Jobs, crews and dates in the admin portal. Subscribe from a phone calendar app; read-only on the phone.','<b>$2,000-$3,000</b><br/>One-time estimate'],['<b>Phase 2: notifications and two-way updates</b><br/>Staff alerts when jobs are added or moved, plus updates from the field such as marking jobs done.','<b>Not yet priced</b><br/>Scoped after Phase 1']],[366,150])
para(472,'Custom work uses the neighbor rate of $125/hour, reduced from $150/hour. Phase 1 remains an estimate until scoping; the quoted range does not include Phase 2.',size=9.5,font='Sans',color=GRAY,lead=14)
heading(516,'Combined first-year budget')
table(556,[['<b>Either payment option</b>','<b>Total</b>'],['Website build + 12 months of service','$4,788'],['Plus Phase 1 scheduler','$2,000-$3,000'],['<b>First-year total with Phase 1</b>','<b>$6,788-$7,788</b>']],[366,150])
para(713,'Phase 2 is additional and excluded from this total. Scheduler payment timing is agreed during scoping.',size=8.5,font='Sans',color=GRAY,lead=12)
c.showPage()

start(4,'From review to launch.','A four-week target for the website and assistant; scheduling follows its own agreed timeline.')
label(157,'HOW IT RUNS')
steps=[('WEEK 1','Content and pricing','Provide work photos, your service list and the pricing rules the quoting assistant should use.'),('WEEK 2','Site review and revisions','Review the existing site. Correct copy, photos and services to match how you describe your work.'),('WEEK 3','Assistant and admin walkthrough','Train the assistant on your services and pricing; walk the office team through the portal.'),('WEEK 4','Launch on your domain','Connect the domain, verify forms and launch. Monthly billing begins at launch.'),('AFTER LAUNCH','Scheduler build','Build the separately scoped scheduler at the fixed price agreed after the scoping call.')]
y=181
for when,title,body in steps:
    text(48,y,when,8,'Mono',GOLD);text(155,y-2,title,11,'Bold');para(y+19,body,x=155,w=409,size=10,lead=14);y+=77
heading(579,'What I need from you')
para(622,'Photos of finished work; your service list and corrections; estimate pricing or rules; domain-registrar access or authorization to register a domain; and one decision-maker for revisions. Timing depends on receiving these inputs and completing your reviews.',size=10.5,lead=16)
para(690,'Prepared by Derick Mayberry / Bodark for Warren Welding & Generators, 227 Apricot Lane, Berryville, AR 72616. Shop phone: (870) 423-2037.',size=9,font='Sans',color=GRAY,lead=13)
c.showPage()

start(5,'The terms, plainly stated.','Revised payment structure replaces the pricing and ownership terms in the September 10 quote.')
label(157,'PAYMENT, OWNERSHIP & SERVICE')
terms=[
('<b>One build price.</b> The neighbor build price is $3,600, reduced from $4,500 (20% off). Pay it upfront or in twelve $300 installments. There is no installment premium.',),
('<b>Monthly billing begins at launch.</b> Installment buyers pay $399/month for the first twelve months: $300 toward the build and $99 for service. Outright buyers pay $3,600 upfront and $99/month from launch.',),
('<b>After the build is paid.</b> Both options continue at $99/month for the same ongoing service, month-to-month. The twelve-month build commitment applies only to installment buyers.',),
('<b>Rate continuity.</b> The $99 service rate holds while service continues without a break. Returning after cancellation is subject to the rate in effect then.',),
('<b>Ownership.</b> You own your content and domain in both options. Source-code ownership transfers once the $3,600 build is paid in full, including after the final installment.',),
('<b>AI approval.</b> The assistant drafts; you approve. No customer-facing message goes out unreviewed unless you later authorize that workflow.',),
('<b>Scheduling.</b> Phase 1 is estimated at $2,000-$3,000 pending scoping. Phase 2 is unpriced and requires a separate agreement. Neither phase is included in the $4,788 base first-year total.',),
]
y=180
for (s,) in terms: y=para(y,s,size=10,lead=14)+13
box(48,595,516,115,CREAM);box(48,595,2,115,GOLD)
text(62,608,'About the neighbor rate',12,'Bold')
para(634,'You are friends, and I would appreciate permission to show the work in my portfolio, an honest testimonial and referrals to other shop owners. These are requests, not conditions of the price. The discount holds either way.',x=62,w=488,size=10,lead=15)
para(720,'Originally issued September 10, 2026. Revised September 21, 2026. Valid until October 10, 2026.',size=8.5,font='Mono',color=GRAY,lead=12)
c.showPage();c.save()
r=PdfReader(out);t='\n'.join(p.extract_text() for p in r.pages)
assert len(r.pages)==5
for value in ['$4,788','$3,600','$99','$399','$6,788-$7,788','$2,000-$3,000','Not yet priced']:
    assert value in t,value
for obsolete in ['$8,388','$2,100','$1,200','monthly holds at $399']:
    assert obsolete not in t,obsolete
print('Verified pricing, ownership terms and scheduler exclusions across 5 pages.')
