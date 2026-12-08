from pathlib import Path

source = Path(__file__).with_name('build_quote.py').read_text(encoding='utf-8')
replacements = {
    "Warren-Welding-Proposal.pdf": "Warren-Welding-Business-Pro-Proposal.pdf",
    "Website & Operations Proposal": "Business Pro Proposal",
    "'PROJECT PROPOSAL'": "'BUSINESS PRO PROPOSAL'",
    "A professional website. An organized lead inbox.": "A custom website. A dashboard built for your shop.",
    "Website + portal + scheduling": "Business Pro / built for Warren",
    "rows=[('Business Site website','$1,950'),('Basic staff admin portal','$1,000'),('Shared calendar integration','$600'),('Warren relationship discount','-$600')]": "rows=[('Business Pro custom website + workflow','$4,500'),('Custom lead dashboard','Included'),('Shared calendar setup','Included'),('Warren relationship discount','-$750')]",
    "'$2,950'": "'$3,750'",
    "<b>Start with $1,475.</b> The remaining $1,475 is due at launch.<br/>Website + portal only: <b>$2,450</b>. Scheduling adds $500 to that discounted package.": "<b>Start with $1,875.</b> The remaining $1,875 is due at launch.<br/>Custom design, lead dashboard and shared-calendar setup included.",
    "'02 / THE FIRST PHASE'": "'02 / BUSINESS PRO SCOPE'",
    "'A website customers can use'": "'A fully custom website'",
    "A mobile-friendly, 8-12 page Business Site showcasing your services, company, service area and project examples, plus a simple news section. Includes a quote-request form, basic search setup, visitor analytics, two revision rounds and launch setup.": "A fully custom, mobile-friendly website, scoped to 8-12 agreed pages. Showcase services, company details and project examples, plus news and a quote-request form. Includes search setup, analytics, accessibility review, page-speed optimization and three revision rounds.",
    "'One place for incoming leads'": "'A dashboard built for your workflow'",
    "A secure portal for up to five owner/staff users at one location. View requests and contact details, add internal notes, assign a staff member and update each inquiry\\'s status from a phone or computer. New website inquiries alert the designated office contact by email.": "A custom dashboard for up to five owner/staff users at one location. See lead counts by status, search and filter inquiries, review contact details, add notes and assign staff. Track agreed workflow stages from a phone or computer. New inquiries email the office contact.",
    "Planning target: <b>3-4 weeks</b>": "Planning target: <b>4-6 weeks</b>",
    "a test inquiry, staff login, lead update, and an appointment creation/change reaching the agreed staff devices.": "a test inquiry, dashboard filters and status updates, staff login, and an appointment creation/change reaching the agreed staff devices.",
}
for before, after in replacements.items():
    if before not in source:
        raise ValueError(f'Missing replacement: {before}')
    source = source.replace(before, after)
exec(compile(source, str(Path(__file__).with_name('build_quote.py')), 'exec'))
