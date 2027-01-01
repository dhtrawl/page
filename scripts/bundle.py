"""Build a standalone download and support Pages sites served from main /."""
from pathlib import Path

public = Path('public')
html = (public/'index.html').read_text()
html = html.replace('<link rel="stylesheet" href="style.css">',
                    '<style>' + (public/'style.css').read_text() + '</style>')
for js in ['chart.umd.js', 'data/runs.js', 'data/interrupted.js', 'app.js']:
    html = html.replace(f'<script defer src="{js}"></script>', '')
    source = (public/js).read_text().replace('</script>', r'<\/script>')
    html = html.replace('</body>', '<script>' + source + '\n</script></body>')
Path('index.html').write_text(html)
