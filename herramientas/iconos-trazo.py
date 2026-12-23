#!/usr/bin/env python3
"""Hace v1/fuentes/iconos/iconos.woff2: los emojis de los botones, dibujados a trazo (los usa v1/base/iconos.js).

Uso: pip install fonttools brotli skia-pathops && python3 herramientas/iconos-trazo.py
Cada dibujo es un SVG de 24 x 24 a trazo de 2, como los iconos del menú; «R» delante = relleno.
Al añadir un icono, copiar en iconos.js el rango que escribe al terminar.
"""
import os, pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import SVGPath

LAPIZ = '<path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19z"/><path d="M14 6.5l3.5 3.5"/>'
MIC = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3"/>'
ALTAVOZ = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>'
CAMPANA = '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 21h4"/>'
D = {
    '🎧': '<path d="M4 15v-2.5a8 8 0 0 1 16 0V15"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/>',
    '🎥': '<rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 11l6-3v8l-6-3"/>',
    '🎬': '<rect x="3.5" y="9.5" width="17" height="10.5" rx="1.5"/><path d="M3.5 9.5v-4.500h17v4.500"/><path d="M8 5l2.500 4.500"/><path d="M14 5l2.500 4.500"/>',
    '🎙': MIC, '🎤': MIC,
    '🗑': '<path d="M4.5 7h15"/><path d="M9.5 7V4h5v3"/><path d="M6.500 7l1 13h9l1-13"/><path d="M10.500 11v5"/><path d="M13.500 11v5"/>',
    '📂': '<path d="M3.5 19V5.500h6l2 2.500h7.500v3"/><path d="M3.500 19l3-8h14.500l-3 8z"/>',
    '📅': '<rect x="4" y="5.500" width="16" height="15" rx="2"/><path d="M4 10.500h16"/><path d="M8.500 3v4"/><path d="M15.500 3v4"/>',
    '🔔': CAMPANA, '🔕': CAMPANA + '<path d="M4 3.500l16.500 17"/>',
    '🎯': '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3.500"/>',
    '🎵': '<path d="M9 17.500V5l10-2v12.500"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>',
    '🎼': '<path d="M3 8h18"/><path d="M3 12h18"/><path d="M3 16h18"/><path d="M12.500 16.500V4.500"/><circle cx="10" cy="17" r="2.500"/>',
    '🔊': ALTAVOZ + '<path d="M15.500 9a4.500 4.500 0 0 1 0 6"/><path d="M18.500 6.500a8.500 8.500 0 0 1 0 11"/>',
    '🔇': ALTAVOZ + '<path d="M16 9.500l5 5"/><path d="M21 9.500l-5 5"/>',
    '🗣': '<path d="M4 5h16v11h-8.500L7 20v-4H4z"/><path d="M8.500 9v3"/><path d="M12 8v5"/><path d="M15.500 9v3"/>',
    '🤫': '<path d="M4 5h16v11h-8.500L7 20v-4H4z"/><path d="M9 10.500h6"/>',
    '🎭': '<path d="M5 4.500h14V12a7 7 0 0 1-14 0z"/><path d="M8.500 9h1.500"/><path d="M14 9h1.500"/><path d="M9 13a3.500 3.500 0 0 0 6 0"/>',
    '💾': '<path d="M12 4v10"/><path d="M8 10l4 4 4-4"/><path d="M4.500 15v4.500h15V15"/>',
    '⬇': '<path d="M12 4v15"/><path d="M6 13l6 6 6-6"/>', '⬆': '<path d="M12 20V5"/><path d="M6 11l6-6 6 6"/>',
    '✎': LAPIZ, '📝': LAPIZ,
    '🔗': '<path d="M10 14a4 4 0 0 0 5.700 0l3.200-3.200a4 4 0 0 0-5.700-5.700L12 6.300"/><path d="M14 10a4 4 0 0 0-5.700 0l-3.200 3.200a4 4 0 0 0 5.700 5.700L12 17.700"/>',
    '🖨': '<path d="M7 8.500V3.500h10v5"/><path d="M7 17H3.500V8.500h17V17H17"/><rect x="7" y="13.500" width="10" height="7"/>',
    '🪘': '<ellipse cx="12" cy="6" rx="6" ry="2.500"/><path d="M6 6c0 5 2.500 6 2.500 9L8 20h8l-.5-5c0-3 2.500-4 2.500-9"/>',
    '🥁': '<ellipse cx="12" cy="10" rx="8.500" ry="3.500"/><path d="M3.500 10v7c0 2 3.800 3.500 8.500 3.500s8.500-1.500 8.500-3.500v-7"/><path d="M12 9L4.500 3.500"/><path d="M14 9l6-5.500"/>',
    '🪇': '<circle cx="8" cy="8" r="4.500"/><path d="M11 11.500l8 9"/><path d="M15 5a4 4 0 0 1 5 5"/>',
    '🎸': '<path d="M13 8.500c-2-1.500-4-.5-4.500 1.500-.3 1.300-1 1.500-2.300 1.800-3 .7-3.700 4.200-1.500 6.500s5.800 1.500 6.500-1.500c.3-1.300.5-2 1.800-2.300 2-.5 3-2.500 1.500-4.500"/><path d="M10 14l9.500-9.500"/><path d="M17.500 3l3.500 3.500"/>',
    '🎚': '<path d="M6 4v16"/><path d="M12 4v16"/><path d="M18 4v16"/><path d="M3.500 15h5"/><path d="M9.500 8.500h5"/><path d="M15.500 13h5"/>',
    '🎛': '<circle cx="12" cy="12.500" r="7.500"/><path d="M12 12.500L16 8"/>',
    '📖': '<path d="M12 6.500C10 5 7 4.500 3.500 4.500v13.500c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500z"/><path d="M12 6.500V20"/>',
    '📓': '<path d="M6 3.500h12.500v17H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M8.500 3.500v17"/><path d="M12 8.500h3.500"/>',
    '📳': '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.500 8.500v7"/><path d="M19.500 8.500v7"/>',
    '✦': 'R<path d="M12 2.500l2.300 7.200 7.200 2.300-7.200 2.300L12 21.500l-2.300-7.200L2.500 12l7.200-2.300z"/>',
    '⚡': 'R<path d="M13.500 2.500L5 13.500h5.500L9.500 21.500 19 10h-6z"/>',
    '🔒': '<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>',
    '👂': '<path d="M7 10a5.500 5.500 0 1 1 11 0c0 4-4 4.500-4 8a3 3 0 0 1-5.500 1.500"/><path d="M10 10.500a2.500 2.500 0 1 1 4 2"/>',
    '✋': '<path d="M7.500 13V6.500a1.500 1.500 0 0 1 3 0V11"/><path d="M10.500 11V4.500a1.500 1.500 0 0 1 3 0V11"/><path d="M13.500 11V6a1.500 1.500 0 0 1 3 0v9a6 6 0 0 1-11 3.500L3.500 14.500a1.500 1.500 0 0 1 2.500-1.500l1.500 2"/>',
    '✂': '<circle cx="6" cy="7" r="2.500"/><circle cx="6" cy="17" r="2.500"/><path d="M8 8.500L20 17"/><path d="M8 15.500L20 7"/>',
    '⏱': '<circle cx="12" cy="13.500" r="7"/><path d="M12 13.500V9.500"/><path d="M9.500 3h5"/>',
    '⏺': 'R<circle cx="12" cy="12" r="7"/>', '⏹': 'R<rect x="5.500" y="5.500" width="13" height="13" rx="1.500"/>',
    '⏸': 'R<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
    '⏮': 'R<rect x="5" y="5.500" width="2.500" height="13" rx="1"/><path d="M19 5.500v13L9 12z"/>',
    '⏭': 'R<rect x="16.500" y="5.500" width="2.500" height="13" rx="1"/><path d="M5 5.500v13L15 12z"/>',
}
EM, LADO = 1000, 1180            # el dibujo ocupa algo más que una mayúscula, como un emoji
E = LADO / 24


def glifo(svg):
    lleno = svg.startswith('R')
    camino = pathops.Path()
    pluma = TransformPen(camino.getPen(glyphSet=None), (E, 0, 0, -E, 0, 970))
    SVGPath.fromstring(('<svg xmlns="http://www.w3.org/2000/svg">' + svg.lstrip('R') + '</svg>').encode()).draw(pluma)
    if not lleno:
        camino.stroke(1.9 * E, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    camino.convertConicsToQuads()
    camino.simplify(fix_winding=True, keep_starting_points=False)
    tt = TTGlyphPen(None)
    camino.draw(Cu2QuPen(tt, 1.0, reverse_direction=False))
    return tt.glyph()


nombres = {c: 'u%X' % ord(c) for c in D}
vacio = TTGlyphPen(None).glyph()
fb = FontBuilder(EM, isTTF=True)
fb.setupGlyphOrder(['.notdef', 'vs16'] + list(nombres.values()))
fb.setupCharacterMap({**{ord(c): n for c, n in nombres.items()}, 0xFE0F: 'vs16'})
fb.setupGlyf({'.notdef': vacio, 'vs16': vacio, **{nombres[c]: glifo(s) for c, s in D.items()}})
fb.setupHorizontalMetrics({'.notdef': (LADO, 0), 'vs16': (0, 0), **{n: (LADO, 0) for n in nombres.values()}})
fb.setupHorizontalHeader(ascent=900, descent=-200)
fb.setupNameTable({'familyName': 'Iconos Musica Comun', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=900, sTypoDescender=-200, usWinAscent=1000, usWinDescent=250)
fb.setupPost()
fb.font.flavor = 'woff2'
salida = os.path.join(os.path.dirname(__file__), '..', 'v1', 'fuentes', 'iconos', 'iconos.woff2')
fb.save(salida)
print(os.path.getsize(salida), 'bytes')
print(', '.join('U+%X' % o for o in sorted([ord(c) for c in D])))
