"""Write a self-contained A4 inventory to stdout from a single JSON snapshot."""
import json
import sys
from datetime import datetime
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import PageBreak, LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle


def write_report(data, output):
    # Alpine and Debian install DejaVu in different subdirectories.
    fonts = next(Path('/usr/share/fonts').rglob('DejaVuSans.ttf')).parent
    for face, filename in [('Inventory', 'DejaVuSans.ttf'), ('InventoryBold', 'DejaVuSans-Bold.ttf')]:
        pdfmetrics.registerFont(TTFont(face, str(fonts / filename)))
    pdfmetrics.registerFontFamily('Inventory', normal='Inventory', bold='InventoryBold')
    body = ParagraphStyle('body', fontName='Inventory', fontSize=9, leading=13, alignment=TA_LEFT)
    heading = ParagraphStyle('box', parent=body, fontName='InventoryBold', fontSize=12, leading=16)
    title = ParagraphStyle('title', parent=heading, fontSize=20, leading=27, spaceAfter=5)
    pdf = SimpleDocTemplate(output, pagesize=A4, leftMargin=16*mm, rightMargin=16*mm,
                            topMargin=14*mm, bottomMargin=18*mm, title='Verhuisinventaris')
    boxes = sorted(data['boxes'], key=lambda box: box['number'])
    labels = {label['id']: label for label in data['labels']}
    created = datetime.now().astimezone().strftime('%d-%m-%Y %H:%M %Z')
    count = sum(len(box['items']) for box in boxes)
    story = [Paragraph('Verhuisinventaris', title),
             Paragraph(f"Volledig overzicht · {len(boxes)} {'doos' if len(boxes)==1 else 'dozen'} · "
                       f"{count} {'item' if count==1 else 'items'} · {escape(created)}", body),
             Spacer(1, 12)]
    if not boxes:
        story.append(Paragraph('Er zijn nog geen dozen.', body))
    if data.get('etiketten') and boxes:
        story = []
        heading.fontSize, heading.leading = 22, 27
    for index, box in enumerate(boxes):
        if index and data.get('etiketten'):
            story.append(PageBreak())
        flags = [name for key, name in [('fragile', 'Breekbaar'), ('priority', 'Primair')] if box[key]]
        rows = [[Paragraph(f"Doos {box['number']}  ·  {escape(box['goal'])}" +
                           ''.join('  ·  ' + name for name in flags), heading)]]
        attached = [labels[i] for i in box['labelIds']]
        for kind, caption in [('room', 'Ruimtes'), ('category', 'Categorieën')]:
            names = sorted((label['name'] for label in attached if label['kind'] == kind), key=str.casefold)
            # Bound each row so even boxes with hundreds of labels paginate cleanly.
            for start in range(0, max(1, len(names)), 4):
                value = ' · '.join(escape(name) for name in names[start:start+4]) or '—'
                rows.append([Paragraph(f'<b>{caption}</b>  {value}', body)])
        rows.extend([Paragraph('•  ' + escape(item['name']), body)] for item in box['items'])
        if not box['items']:
            rows.append([Paragraph('Geen items', body)])
        story.extend([LongTable(rows, colWidths=[pdf.width - 12], repeatRows=1, hAlign='LEFT',
                                style=TableStyle([
                                    ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#e5ede6')),
                                    ('LINEBELOW', (0,0), (-1,0), 0.6, colors.HexColor('#628173')),
                                    ('LINEBELOW', (0,-1), (-1,-1), 0.35, colors.HexColor('#bac4bc')),
                                    ('TOPPADDING', (0,0), (-1,-1), 3),
                                    ('BOTTOMPADDING', (0,0), (-1,-1), 3),
                                ])), Spacer(1, 9)])

    def footer(canvas, document):
        canvas.setFont('Inventory', 8)
        canvas.drawString(16*mm, 10*mm, 'Verhuisinventaris')
        canvas.drawRightString(A4[0]-16*mm, 10*mm, f'Pagina {document.page}')

    pdf.build(story, onFirstPage=footer, onLaterPages=footer)


if __name__ == '__main__':
    write_report(json.load(sys.stdin), sys.stdout.buffer)
