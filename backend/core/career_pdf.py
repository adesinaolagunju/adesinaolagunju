"""Minimal, dependency-free PDF rendering for the published printable profile."""

import textwrap


class PdfLines:
    def __init__(self, *, title, subtitle):
        self.pages = []
        self.lines = []
        self.add(title, size=18, bold=True, space_after=10)
        if subtitle:
            self.add(subtitle, size=11, muted=True, space_after=14)

    def heading(self, text):
        self.add(text, size=13, bold=True, space_before=12, space_after=5)

    def add(self, text, *, size=11, bold=False, muted=False, space_before=0, space_after=0):
        wrapped = textwrap.wrap(text, width=max(30, 96 - size), break_long_words=True, break_on_hyphens=False)
        if not wrapped:
            wrapped = ['']
        self.lines.append((space_before, size, bold, muted, wrapped[0], space_after))
        for line in wrapped[1:]:
            self.lines.append((0, size, bold, muted, line, 0))
        if len(self.lines) >= 52:
            self.pages.append(self.lines)
            self.lines = []

    def build(self):
        pages = self.pages + ([self.lines] if self.lines else [])
        objects = {}
        object_number = 5
        kids = []
        content_numbers = []
        for page_lines in pages:
            kids.append(object_number)
            page_number = object_number
            content_number = object_number + 1
            object_number += 2
            content_numbers.append((content_number, page_lines))
            objects[page_number] = (
                f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] '
                f'/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_number} 0 R >>'
            )
        objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
        objects[2] = f"<< /Type /Pages /Kids [{' '.join(f'{number} 0 R' for number in kids)}] /Count {len(kids)} >>"
        objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
        objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'

        for number, page_lines in content_numbers:
            commands = ['BT']
            y = 752
            for space_before, size, bold, _muted, text, space_after in page_lines:
                y -= space_before
                font = 'F2' if bold else 'F1'
                safe = _pdf_text(text)
                commands.append(f'/{font} {size} Tf 54 {y} Td ({safe}) Tj')
                y -= size + 5 + space_after
                if y < 48:
                    break
            commands.append('ET')
            stream = '\n'.join(commands).encode('latin-1', 'replace')
            objects[number] = b'<< /Length ' + str(len(stream)).encode() + b' >>\nstream\n' + stream + b'\nendstream'

        output = bytearray(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
        offsets = {}
        for number in sorted(objects):
            offsets[number] = len(output)
            output.extend(f'{number} 0 obj\n'.encode())
            value = objects[number]
            output.extend(value if isinstance(value, bytes) else value.encode('latin-1', 'replace'))
            output.extend(b'\nendobj\n')
        xref = len(output)
        output.extend(f'xref\n0 {len(objects) + 1}\n'.encode())
        output.extend(b'0000000000 65535 f \n')
        for number in sorted(objects):
            output.extend(f'{offsets[number]:010d} 00000 n \n'.encode())
        output.extend(f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())
        return bytes(output)


def _pdf_text(value):
    return value.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')
