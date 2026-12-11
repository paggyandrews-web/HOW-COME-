"""Shree-Lipi (SHREE-MAL-0501) ASCII-encoded Malayalam -> Unicode Malayalam.

Shree-Lipi stores text in *visual* order: the vowel signs െ / േ / ൈ and the
ra-sign ്ര are typed BEFORE the consonant they belong to. We map each code to a
Unicode fragment, then move those prefixes behind their consonant cluster.
"""

VIRAMA = "്"

MAP = {
    # independent vowels
    "A": "അ", "B": "ആ", "C": "ഇ", "D": "ഉ", "I": "എ", "J": "ഏ", "K": "ഒ",
    # vowel signs / marks
    "L": "ാ", "]": "ി", "}": "ീ", "O": "ു", "P": "ൂ", "Q": "ൃ", "T": "ൗ",
    "U": "ം", "V": VIRAMA,
    # prefixes (visual order) -- handled by reorder()
    "R": "െ", "S": "േ", "N": VIRAMA + "ര",
    # consonants
    "W": "ക", "X": "ഖ", "Y": "ഗ", "Z": "ഘ", "\\": "ച", "^": "ജ",
    "a": "ട", "b": "ഠ", "c": "ഡ", "e": "ണ", "f": "ത", "g": "ഥ", "h": "ദ",
    "i": "ധ", "j": "ന", "k": "പ", "l": "ഫ", "m": "ബ", "n": "ഭ", "o": "മ",
    "p": "യ", "q": "ര", "r": "റ", "s": "ല", "t": "ള", "u": "ഴ", "v": "വ",
    "w": "ശ", "x": "ഷ", "y": "സ", "z": "ഹ",
    # post-base signs
    "|": VIRAMA + "യ", "~": VIRAMA + "വ",
    "E": "ഋ", "M": "ഛ", "d": "ഢ", "_": "ഝ",
    # punctuation that is literal in this font
    '"': "‘", "'": "’", "&": "-", "@": "ഃ", "`": "ഞ",
}

HI = {
    175: "ഗ്മ", 219: "മ്ല", 223: "യ്ക", 226: "ര",   # read from page images (മാഗ്മ, അമ്ലമോ, പൊയ്കയിൽ, ആര്?)
    161: "ർ", 162: "ൻ", 163: "ന്റ", 164: "ൽ", 165: "ൾ", 166: "ൺ",
    168: "ക്ക", 169: "ക്ത", 176: "ങ്ങ", 178: "ജ്ജ", 179: "ജ്ഞ", 180: "ഞ്ഞ",
    181: "ഞ്ച", 185: "ണ്ണ", 186: "ണ്ട", 188: "ണ്ഡ", 190: "ത്ത", 192: "ത്ഥ",
    195: "ത്സ", 196: "ത്മ", 197: VIRAMA + "ത", 198: "ഞ്ജ", 199: "ദ്ദ",
    200: "ദ്ധ", 201: VIRAMA + "ദ", 203: "ങ്ക", 204: "ന്ധ", 205: "ന്ത",
    206: "ന്ദ", 207: "ന്ഥ", 208: "ന്ന", 210: "മ്പ", 211: "ന്മ",
    212: VIRAMA + "ന", 213: "പ്പ", 215: VIRAMA + "പ", 216: "സ്ക", 218: "മ്മ",
    220: VIRAMA + "മ", 224: "യ്ക്ക", 225: "യ്യ", 227: "റ്റ", 230: VIRAMA + "ല",
    231: "ള്ള", 232: "ശ്ര", 233: "ശ്ച", 234: "ശ്ശ", 235: "ഷ്ക", 236: "ഷ്ട",
    240: "സ്റ്റ", 241: "സ്ത", 242: "സ്ഥ", 243: "സ്ഫ", 244: "സ്സ",
    245: VIRAMA + "സ", 352: "ല്ല", 376: "ട്ട", 402: "ക്ഷ",
    710: "ച്ച", 8249: "വ്വ", 8211: "–", 8218: "ങ", 8250: VIRAMA + "ട",
    131: "ക്ഷ", 155: VIRAMA + "ട", 159: "ട്ട", 171: "ഗ്ഗ", 174: "ഗ്ന", 177: "ച്ഛ",
    184: "ഡ്ഡ", 189: "ണ്മ", 193: "ത്ന", 194: "ത്ഭ", 221: "ഞ", 222: "ച", 229: "ല്ക്ക",
    237: "ഝ", 238: "ഞ്ഞ", 239: "സ്ര", 248: "ഹ്ന", 249: "ഹ്മ", 250: "ഹ്ല", 251: "ക്ട",
    253: "ബ്ദ", 254: "സ്ല", 339: VIRAMA + "ധ", 732: "ശ്ല", 8222: "ക്ല", 8224: "പ്ല",
    8225: "ബ്ല", 8230: "ഗ്ല", 8240: "ബ്ബ", 956: "ഞ്ച", 228: "ല്ക",
    # punctuation / spacing
    145: "\u2018", 146: "\u2019", 147: "\u201c", 148: "\u201d", 150: "–", 8212: "—",
    8216: "\u2018", 8217: "\u2019", 8220: "\u201c", 8221: "\u201d", 160: " ", 173: "", 8202: " ",
}

PRE_E, PRE_EE, PRE_RA = "R", "S", "N"


def is_cons(frag):
    return bool(frag) and "ക" <= frag[0] <= "ഹ"


def is_sub(frag):
    return bool(frag) and frag[0] == VIRAMA and len(frag) > 1


class Unknown(Exception):
    pass


def tokens(s):
    out = []
    for ch in s:
        o = ord(ch)
        if ch in MAP:
            out.append((ch, MAP[ch]))
        elif o == 255:  # doubling mark: repeats the consonant before it (ച്ച, വ്വ)
            prev = out[-1][1] if out else ""
            if prev == VIRAMA and len(out) > 1 and is_cons(out[-2][1][-1]):
                # after a chandrakkala it doubles the letter and keeps the sign: ച് + ÿ = ച്ച്
                out.append((ch, out[-2][1][-1] + VIRAMA)); continue
            if not prev or not is_cons(prev[-1]):
                raise Unknown("doubling mark without consonant")
            out.append((ch, VIRAMA + prev[-1]))
        elif o in HI:
            out.append((ch, HI[o]))
        elif o < 128:
            out.append((ch, ch))          # digits, spaces, ( ) . , ? etc.
        else:
            raise Unknown(f"unmapped code {o}")
    return out


def convert(s):
    t = tokens(s)
    out, i, n = [], 0, len(t)
    while i < n:
        raw, frag = t[i]
        if raw in (PRE_E, PRE_EE, PRE_RA):
            pres = []
            while i < n and t[i][0] in (PRE_E, PRE_EE, PRE_RA):
                pres.append(t[i][0]); i += 1
            if i < n and is_cons(t[i][1]):
                cl = t[i][1]; i += 1
                while i < n and is_sub(t[i][1]) and t[i][0] != PRE_RA:
                    cl += t[i][1]; i += 1
                if PRE_RA in pres:
                    cl += VIRAMA + "ര"
                vowels = [p for p in pres if p != PRE_RA]
                if vowels == ["R", "R"]:
                    v = "ൈ"
                elif vowels == ["R"]:
                    v = "െ"
                elif vowels == ["S"]:
                    v = "േ"
                elif not vowels:
                    v = ""
                else:
                    raise Unknown(f"odd prefix run {pres}")
                if v in ("െ", "േ") and i < n and t[i][0] == "L":
                    v = "ൊ" if v == "െ" else "ോ"; i += 1
                elif v == "െ" and i < n and t[i][0] == "T":
                    v = "ൌ"; i += 1
                out.append(cl + v)
            else:
                # stray prefix (no consonant follows) -> keep the sign as is
                out.append("".join(MAP[p] for p in pres))
            continue
        out.append(frag); i += 1
    return "".join(out)


# ---- Shree-Mal-001 / Shree-Mal7-001: same alphabet, different low-ASCII positions ----
_S0501_TO_001 = {}
for _c501, _c001 in [(65, 63), (66, 64), (67, 65), (68, 66)]:
    _S0501_TO_001[chr(_c501)] = chr(_c001)
for _c501 in range(73, 91):            # I..Z  -> 68..85
    _S0501_TO_001[chr(_c501)] = chr(_c501 - 5)
for _c501 in range(92, 123):           # \..z  -> 86..116
    _S0501_TO_001[chr(_c501)] = chr(_c501 - 6)
for _c501 in (124, 125, 126):          # | } ~ -> 117..119
    _S0501_TO_001[chr(_c501)] = chr(_c501 - 7)
MAP001 = {}
for k, v in MAP.items():
    if k in _S0501_TO_001:
        MAP001[_S0501_TO_001[k]] = v
    elif not k.isalnum() and k not in "\\]^_`|}~[{":
        MAP001[k] = v
MAP001.update({"y": "ങ", "z": "ക്ഷ", "}": "ീ"})
_PREFIX = {"0501": ("R", "S", "N"), "001": ("M", "N", "I")}


def convert_variant(s, variant):
    if variant == "0501":
        return convert(s)
    if variant == "X":
        # PUA codes go through the 0501 decoder; real Unicode symbols (º ² ³ ₹ …) are kept as they are
        res, run = [], []
        for ch in s:
            o = ord(ch)
            if o in MAPX:
                run.append(chr(MAPX[o]))
            elif o >= 0xF000:
                raise Unknown(f"unmapped X code {o:X}")
            elif o < 128 and ch not in MAP:
                run.append(ch)       # space, digits, punctuation
            elif o < 128:            # Latin letters and _ are real text here, not 0501 letters
                if run: res.append(convert("".join(run))); run = []
                res.append(ch)
            else:
                if run: res.append(convert("".join(run))); run = []
                res.append({0xBA: "°", 0xA0: " ", 0xAD: ""}.get(o, ch))
        if run: res.append(convert("".join(run)))
        return "".join(res)
    # translate 001 codes onto the 0501 code space, then reuse convert()
    back = {v: k for k, v in _S0501_TO_001.items()}
    back.update({"y": "\u201a", "z": "\u0192", "}": "}"})
    out = []
    for ch in s:
        if ch in back:
            out.append(back[ch])
        elif ord(ch) < 128 and (ch.isalpha() or ch in "\\]^_`|~[{"):
            raise Unknown(f"unmapped 001 code {ord(ch)}")
        else:
            out.append(ch)
    return convert("".join(out))


# ---- SHREE-MALX-0501 (Unicode private-use codes U+F104..): same glyphs as 0501, other positions.
# Table built by matching glyph outlines against 0501 fonts (exact shape match, majority vote);
# ക ഖ ഘ ദ ന (no 0501 outline in the corpus to match) read from rendered glyphs; F17E മ്ല and F19E ഗ്മ
# from page images (അമ്ലപരീക്ഷണം, എനിഗ്മചന്ന). Maps to 0501 codes.
MAPX = {
    0xF104: 85, 0xF105: 64, 0xF106: 65, 0xF107: 66, 0xF108: 67, 0xF10A: 68, 0xF10C: 69, 0xF10E: 73,
    0xF10F: 74, 0xF111: 75, 0xF114: 87, 0xF115: 88, 0xF116: 89, 0xF117: 90, 0xF118: 8218, 0xF119: 92,
    0xF11A: 77, 0xF11B: 94, 0xF11C: 95, 0xF11D: 96, 0xF11E: 97, 0xF11F: 98, 0xF120: 99, 0xF121: 100,
    0xF122: 101, 0xF123: 102, 0xF124: 103, 0xF125: 104, 0xF126: 105, 0xF127: 106, 0xF128: 107, 0xF129: 108,
    0xF12A: 109, 0xF12B: 110, 0xF12C: 111, 0xF12D: 112, 0xF12E: 113, 0xF12F: 114, 0xF130: 115, 0xF131: 116,
    0xF132: 117, 0xF133: 118, 0xF134: 119, 0xF135: 120, 0xF136: 121, 0xF137: 122, 0xF138: 76, 0xF139: 93,
    0xF13A: 125, 0xF13B: 79, 0xF13C: 80, 0xF13D: 81, 0xF13E: 82, 0xF13F: 83, 0xF144: 86, 0xF145: 84,
    0xF164: 402, 0xF165: 124, 0xF166: 78, 0xF167: 126, 0xF168: 168, 0xF169: 203, 0xF16A: 176, 0xF16B: 710,
    0xF16C: 181, 0xF16D: 180, 0xF16E: 376, 0xF16F: 186, 0xF170: 185, 0xF171: 190, 0xF172: 205, 0xF173: 208,
    0xF174: 213, 0xF175: 210, 0xF176: 218, 0xF177: 225, 0xF178: 8249, 0xF179: 352, 0xF17A: 8222, 0xF17B: 8230,
    0xF17C: 8224, 0xF17D: 8225, 0xF17E: 219, 0xF17F: 732, 0xF180: 254, 0xF182: 227, 0xF183: 199, 0xF184: 244,
    0xF185: 171, 0xF186: 177, 0xF187: 178, 0xF188: 169, 0xF189: 193, 0xF18A: 236, 0xF18B: 206, 0xF18C: 8240,
    0xF18D: 234, 0xF18E: 204, 0xF18F: 242, 0xF190: 192, 0xF191: 207, 0xF192: 233, 0xF193: 248, 0xF194: 200,
    0xF195: 231, 0xF196: 249, 0xF197: 232, 0xF198: 195, 0xF199: 211, 0xF19A: 196, 0xF19C: 179, 0xF19D: 194,
    0xF19E: 175, 0xF19F: 216, 0xF1A0: 174, 0xF1A1: 188, 0xF1A2: 198, 0xF1A4: 163, 0xF1A5: 240, 0xF1A6: 184,
    0xF1A8: 253, 0xF1A9: 251, 0xF1AD: 224, 0xF1AE: 229, 0xF1AF: 235, 0xF1B0: 228, 0xF1B1: 241, 0xF1B2: 243,
    0xF1B4: 8250, 0xF1B5: 197, 0xF1B7: 212, 0xF1B8: 215, 0xF1B9: 220, 0xF1BA: 230, 0xF1BB: 245, 0xF1BD: 166,
    0xF1BE: 162, 0xF1BF: 161, 0xF1C0: 164, 0xF1C1: 165,
}
