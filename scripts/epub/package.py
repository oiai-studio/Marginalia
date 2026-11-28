"""Package and structurally validate a local EPUB using Python's standard library."""
import json
from pathlib import Path
import posixpath
import sys
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

source, target = map(Path, sys.argv[1:3])
with ZipFile(target, 'w') as archive:
    for file in [source / 'mimetype', *sorted(p for p in source.rglob('*') if p.is_file() and p.name != 'mimetype')]:
        name = file.relative_to(source).as_posix()
        info = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        info.compress_type = ZIP_STORED if name == 'mimetype' else ZIP_DEFLATED
        archive.writestr(info, file.read_bytes())

with ZipFile(target) as archive:
    names = set(archive.namelist())
    first = archive.infolist()[0]
    assert first.filename == 'mimetype' and first.compress_type == ZIP_STORED and not first.extra
    assert archive.read('mimetype') == b'application/epub+zip'
    trees = {name: ET.fromstring(archive.read(name)) for name in names if name.endswith(('.xml', '.xhtml', '.opf', '.ncx'))}
    container = trees['META-INF/container.xml']
    rootfile = container.find('.//{urn:oasis:names:tc:opendocument:xmlns:container}rootfile').attrib['full-path']
    opf = trees[rootfile]
    ns = {'opf': 'http://www.idpf.org/2007/opf', 'dc': 'http://purl.org/dc/elements/1.1/'}
    assert opf.attrib['version'] == '3.0'
    for field in ['identifier', 'title', 'language']:
        assert opf.find(f'opf:metadata/dc:{field}', ns).text
    items = {item.attrib['id']: item for item in opf.findall('opf:manifest/opf:item', ns)}
    assert len([i for i in items.values() if 'nav' in i.attrib.get('properties', '').split()]) == 1
    for item in items.values():
        assert posixpath.join('EPUB', item.attrib['href']) in names, item.attrib
    for ref in opf.findall('opf:spine/opf:itemref', ns):
        assert ref.attrib['idref'] in items
    links = 0
    for name, tree in trees.items():
        for element in tree.iter():
            for attr in ['href', 'src']:
                value = element.attrib.get(attr)
                if value is None:
                    continue
                url = urlsplit(value)
                if url.scheme:
                    assert url.scheme in ['http', 'https'], value
                    continue
                dest = posixpath.normpath(posixpath.join(posixpath.dirname(name), unquote(url.path))) if url.path else name
                assert dest in names, (name, value)
                if url.fragment:
                    assert any(e.attrib.get('id') == url.fragment for e in trees[dest].iter()), (name, value)
                links += 1
    result = {'archive': 'passed', 'xml': 'passed', 'manifest_and_spine': 'passed', 'internal_links_checked': links,
              'note': 'Structural checks are not a replacement for EPUBCheck or Kindle conversion/device testing.'}
    target.with_suffix('.validation.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result))
