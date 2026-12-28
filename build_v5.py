"""한 뼘 쌓기 v5 — src/ 모듈과 art/ 그림, bgm/ 음원을 단일 HTML(배포본·개발본)로 조립한다.
입력: src/{styles.css, markup.html, core.js, stages.js, sim.js, guide.js, meta.js, shop.js, ads.js, platform.js, bg.js, audio.js, bgm.js, art.js, side.js, badge.js, card.js, hazfx.js, view.js, ui.js, main.js}, art/*, bgm/*.mp3
출력: dist/index.html (배포본: DEBUG 블록 제거), dist/index.dev.html (개발본: DEBUG 블록 유지)
표준 라이브러리만 필수 사용(크기 변환이 필요한 그림이 있을 때만 Pillow 선택 사용). 출력은 LF, UTF-8(BOM 없음).
"""
import base64
import hashlib
import io
from concurrent.futures import ThreadPoolExecutor
import json
import os
import re
import struct
import sys

try:
    from PIL import Image as PILImage
except ImportError:
    PILImage = None

HERE = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(HERE, "src")
ART_DIR = os.path.join(HERE, "art")
BGM_DIR = os.path.join(HERE, "bgm")
DIST_DIR = os.path.join(HERE, "dist")

SCRIPTS = [
    "core.js",
    "stages.js",
    "sim.js",
    "guide.js",
    "meta.js",
    "shop.js",
    "ads.js",
    "platform.js",
    "bg.js",
    "audio.js",
    "bgm.js",
    "art.js",
    "side.js",
    "badge.js",
    "card.js",
    "hazfx.js",
    "view.js",
    "howto.js",
    "ui.js",
    "main.js",
]

ART_EXCLUDED = set(["00_style_key.png", "ui_coin.png", "ui_star_off.png"])
ART_MIME = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
}
ART_SINGLE_WARN_BYTES = 300 * 1024
ART_TOTAL_WARN_BYTES = 6 * 1024 * 1024

HEAD = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#F1E1C4">
<meta name="format-detection" content="telephone=no">
<title>무한성 쌓기</title>
<style>
"""

MID = """</style>
</head>
<body>
"""

BODY_END = """<script>
"""

BETWEEN = """</script>
<script>
"""

TAIL = """</script>
</body>
</html>
"""

DEBUG_TOKEN_RE = re.compile(r"/\*\s*(DEBUG-BEGIN|DEBUG-END)\s*\*/")
ART_MAP_RE = re.compile(r"/\*\s*ART-MAP-BEGIN\s*\*/[\s\S]*?/\*\s*ART-MAP-END\s*\*/")
BGM_MAP_RE = re.compile(r"/\*\s*__HB_BGM__\s*\*/\s*\{\s*\}")
BGM_NAME_RE = re.compile(r"^[A-Za-z0-9_-]+$")
EXTERNAL_REQ_RE = re.compile(
    r'(?:src|href)\s*=\s*["\']https?:|url\(\s*["\']?https?:|@import|fetch\(|XMLHttpRequest'
)
FORBIDDEN_RELEASE_TOKENS = ("__HB", "DEBUG-BEGIN", "DEBUG-END")


def read_src(name):
    path = os.path.join(SRC_DIR, name)
    with open(path, "r", encoding="utf-8-sig") as f:
        text = f.read()
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    return text.rstrip() + "\n"


def art_max_dims(filename):
    low = filename.lower()
    if low.startswith("bg_"):
        return (780, 1688)
    if low == "title_tower.png":
        return (720, 1080)
    if low.startswith("title_"):
        return (780, 1688)
    if low.startswith("item_"):
        return (256, 256)
    if low in ("hz_asteroid.png", "hz_lightning.png") or low.startswith("fx_"):
        return (256, 256)
    if low.startswith("ui_"):     # 가장 크게 쓰는 곳이 64px 안팎
        return (192, 192)
    if low.startswith(("gust_", "storm_")) or low in ("hz_ice.png", "hz_goblin.png"):
        return (240, 240)
    if low.startswith("rank_"):   # 고양이 등급: 가장 크게 쓰는 곳이 70px
        return (140, 140)
    if low.startswith("badge_"):
        return (288, 288)
    if low.startswith("sb_"):
        return (128, 128)
    return (512, 512)


def read_image_size(data, ext):
    if ext == ".svg":
        return None
    if len(data) >= 24 and data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR":
        return struct.unpack(">II", data[16:24])
    if len(data) >= 10 and data[:6] in (b"GIF87a", b"GIF89a"):
        return struct.unpack("<HH", data[6:10])
    if len(data) >= 4 and data[:2] == b"\xff\xd8":
        i = 2
        n = len(data)
        while i + 1 < n:
            while i < n and data[i] != 0xFF:
                i += 1
            while i < n and data[i] == 0xFF:
                i += 1
            if i >= n:
                break
            marker = data[i]
            i += 1
            if marker == 0xD9 or marker == 0xDA:
                break
            if marker == 0x01 or (0xD0 <= marker <= 0xD8):
                continue
            if i + 2 > n:
                break
            seg_len = struct.unpack(">H", data[i:i + 2])[0]
            if seg_len < 2 or i + seg_len > n:
                break
            if (0xC0 <= marker <= 0xCF) and marker not in (0xC4, 0xC8, 0xCC):
                if i + 7 <= n:
                    h, w = struct.unpack(">HH", data[i + 3:i + 7])
                    return (w, h)
                break
            i += seg_len
    if len(data) >= 25 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        chunk = data[12:16]
        if chunk == b"VP8X" and len(data) >= 30:
            w = 1 + (data[24] | (data[25] << 8) | (data[26] << 16))
            h = 1 + (data[27] | (data[28] << 8) | (data[29] << 16))
            return (w, h)
        if chunk == b"VP8 " and len(data) >= 30 and data[23:26] == b"\x9d\x01\x2a":
            w_raw, h_raw = struct.unpack("<HH", data[26:30])
            return (w_raw & 0x3FFF, h_raw & 0x3FFF)
        if chunk == b"VP8L" and data[20] == 0x2F:
            bits = data[21] | (data[22] << 8) | (data[23] << 16) | (data[24] << 24)
            return ((bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1)
    return None


# 줄인 그림을 .cache/art에 남겨 다음 빌드에서 다시 쓴다(원본·크기·방식이 같을 때만)
CACHE_DIR = os.path.join(HERE, ".cache", "art")
CACHE_VER = "webp85m6-1"


def cached_resize(raw_bytes, ext, max_w, max_h):
    key = hashlib.sha256(("%s|%s|%d|%d|" % (CACHE_VER, ext, max_w, max_h)).encode("ascii") + raw_bytes).hexdigest()
    path = os.path.join(CACHE_DIR, key)
    try:
        with open(path, "rb") as f:
            mime, _, body = f.read().partition(b"\n")
        if mime.startswith(b"image/") and body:
            return body, mime.decode("ascii")
    except OSError:
        pass
    body, mime = resize_with_pillow(raw_bytes, ext, max_w, max_h)
    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        tmp = "%s.%d.tmp" % (path, os.getpid())
        with open(tmp, "wb") as f:
            f.write(mime.encode("ascii") + b"\n" + body)
        os.replace(tmp, path)
    except OSError:
        pass
    return body, mime


def resize_with_pillow(raw_bytes, ext, max_w, max_h):
    with PILImage.open(io.BytesIO(raw_bytes)) as im:
        w, h = im.size
        if w > max_w or h > max_h:
            if im.mode == "P" and "transparency" in im.info:
                im = im.convert("RGBA")
            ratio = min(max_w / float(w), max_h / float(h))
            new_w = max(1, int(round(w * ratio)))
            new_h = max(1, int(round(h * ratio)))
            resample = getattr(getattr(PILImage, "Resampling", PILImage), "LANCZOS", PILImage.BICUBIC)
            im = im.resize((new_w, new_h), resample)

        buf = io.BytesIO()
        mime = ART_MIME[ext]
        if ext == ".png":
            im.save(buf, format="PNG")
        elif ext in (".jpg", ".jpeg"):
            if im.mode not in ("RGB", "L"):
                im = im.convert("RGB")
            im.save(buf, format="JPEG", quality=85, optimize=True)
        elif ext == ".webp":
            im.save(buf, format="WEBP", quality=85)
        elif ext == ".gif":
            im.save(buf, format="GIF", optimize=True)
        else:
            im.save(buf, format="PNG", optimize=True)
            mime = "image/png"
        out_bytes = buf.getvalue()

        if ext == ".png":
            try:
                wbuf = io.BytesIO()
                im.save(wbuf, format="WEBP", quality=85, method=6)
                webp_bytes = wbuf.getvalue()
                if len(webp_bytes) < len(out_bytes):
                    out_bytes = webp_bytes
                    mime = "image/webp"
            except Exception:
                pass

        return out_bytes, mime


def warm_cache(art_dir):
    """처음 만들 때만 오래 걸리는 그림 줄이기를 여러 스레드로 나눠 미리 해 둔다"""
    if PILImage is None:
        return

    def one(name):
        ext = os.path.splitext(name.lower())[1]
        if ext not in ART_MIME or ext == ".svg" or name.lower() in ART_EXCLUDED or name.lower().startswith("store_"):
            return
        with open(os.path.join(art_dir, name), "rb") as f:
            raw = f.read()
        try:
            cached_resize(raw, ext, *art_max_dims(name))
        except Exception:
            pass

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(one, sorted(os.listdir(art_dir))))


def collect_art(art_dir):
    art_map = {}
    total_bytes = 0
    if not os.path.isdir(art_dir):
        return art_map, total_bytes
    warm_cache(art_dir)

    for name in sorted(os.listdir(art_dir)):
        full = os.path.join(art_dir, name)
        if not os.path.isfile(full):
            continue
        low = name.lower()
        if low in ART_EXCLUDED or low.startswith("store_"):
            continue
        _, ext = os.path.splitext(low)
        if ext not in ART_MIME:
            continue

        with open(full, "rb") as f:
            raw_bytes = f.read()

        mime = ART_MIME[ext]
        out_bytes = raw_bytes

        if ext != ".svg":
            max_w, max_h = art_max_dims(name)
            dims = read_image_size(raw_bytes, ext)
            if dims is None and PILImage is not None:
                try:
                    with PILImage.open(io.BytesIO(raw_bytes)) as im_probe:
                        dims = im_probe.size
                except Exception:
                    dims = None

            if dims is None and PILImage is None:
                if len(raw_bytes) > ART_SINGLE_WARN_BYTES:
                    sys.stderr.write(
                        "build_v5 warning: art/%s size unknown (%.1f KB) and Pillow is not installed; skipped\n"
                        % (name, len(raw_bytes) / 1024.0)
                    )
                    continue
            elif dims is not None and (dims[0] > max_w or dims[1] > max_h):
                if PILImage is None:
                    sys.stderr.write(
                        "build_v5 warning: art/%s (%dx%d) needs resize to fit %dx%d, but Pillow is not installed; skipped\n"
                        % (name, dims[0], dims[1], max_w, max_h)
                    )
                    continue
                try:
                    out_bytes, mime = cached_resize(raw_bytes, ext, max_w, max_h)
                except Exception as exc:
                    sys.stderr.write("build_v5 warning: art/%s resize failed (%s); skipped\n" % (name, exc))
                    continue
            elif PILImage is not None:
                try:
                    opt_bytes, opt_mime = cached_resize(raw_bytes, ext, max_w, max_h)
                    if len(opt_bytes) < len(raw_bytes):
                        out_bytes, mime = opt_bytes, opt_mime
                except Exception:
                    pass

        if len(out_bytes) > ART_SINGLE_WARN_BYTES:
            sys.stderr.write(
                "build_v5 warning: art/%s is %.1f KB (> 300 KB)\n" % (name, len(out_bytes) / 1024.0)
            )

        total_bytes += len(out_bytes)
        b64 = base64.b64encode(out_bytes).decode("ascii")
        art_map[name] = "data:%s;base64,%s" % (mime, b64)

    if total_bytes > ART_TOTAL_WARN_BYTES:
        sys.stderr.write(
            "build_v5 warning: total art size is %.2f MB (> 6 MB)\n" % (total_bytes / (1024.0 * 1024.0))
        )

    return art_map, total_bytes


def inject_art(text, art_map):
    if not ART_MAP_RE.search(text):
        raise ValueError("src/art.js: missing ART-MAP-BEGIN/END marker")
    payload = json.dumps(art_map, ensure_ascii=True, separators=(",", ":"), sort_keys=True)
    payload = payload.replace("</", "<\\/")
    return ART_MAP_RE.sub(lambda _m: payload, text, count=1)


def collect_bgm(bgm_dir):
    bgm_map = {}
    total_bytes = 0
    if not os.path.isdir(bgm_dir):
        return bgm_map, total_bytes

    for name in sorted(os.listdir(bgm_dir)):
        full = os.path.join(bgm_dir, name)
        if not os.path.isfile(full):
            continue
        stem, ext = os.path.splitext(name)
        if ext.lower() != ".mp3":
            continue
        if not BGM_NAME_RE.match(stem):
            raise ValueError("bgm/%s: invalid mp3 name %r" % (name, stem))
        with open(full, "rb") as f:
            raw_bytes = f.read()
        total_bytes += len(raw_bytes)
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        bgm_map[stem] = "data:audio/mpeg;base64,%s" % b64

    return bgm_map, total_bytes


def inject_bgm(text, bgm_map):
    matches = list(BGM_MAP_RE.finditer(text))
    if len(matches) != 1:
        raise ValueError(
            "src/bgm.js: expected exactly one /*__HB_BGM__*/{} marker, found %d" % len(matches)
        )
    for key in bgm_map:
        if not isinstance(key, str) or not BGM_NAME_RE.match(key):
            raise ValueError("bgm map: invalid mp3 name %r" % (key,))
    payload = json.dumps(bgm_map, ensure_ascii=True, separators=(",", ":"), sort_keys=True)
    payload = payload.replace("</", "<\\/")
    out = BGM_MAP_RE.sub(lambda _m: payload, text, count=1)
    if "__HB_BGM__" in out:
        raise ValueError("src/bgm.js: stray __HB_BGM__ marker")
    return out


def strip_debug(text, label):
    out = []
    pos = 0
    depth = 0
    begin_offset = -1

    for match in DEBUG_TOKEN_RE.finditer(text):
        kind = match.group(1)
        if kind == "DEBUG-BEGIN":
            if depth != 0:
                raise ValueError("%s: nested DEBUG-BEGIN at offset %d" % (label, match.start()))
            out.append(text[pos:match.start()])
            depth = 1
            begin_offset = match.start()
        else:
            if depth != 1:
                raise ValueError("%s: unmatched DEBUG-END at offset %d" % (label, match.start()))
            depth = 0
            pos = match.end()

    if depth != 0:
        raise ValueError("%s: unclosed DEBUG-BEGIN at offset %d" % (label, begin_offset))

    out.append(text[pos:])
    stripped = "".join(out)

    if "DEBUG-BEGIN" in stripped or "DEBUG-END" in stripped:
        raise ValueError("%s: stray DEBUG marker outside block comment" % label)

    return stripped


def assemble(css, markup, scripts):
    return HEAD + css + MID + markup + BODY_END + BETWEEN.join(scripts) + TAIL


def write_lf_utf8(path, content):
    content = content.replace("\r\n", "\n").replace("\r", "\n")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)


def main():
    try:
        art_map, art_bytes = collect_art(ART_DIR)
        bgm_map, bgm_bytes = collect_bgm(BGM_DIR)
        css_dev = read_src("styles.css")
        markup_dev = read_src("markup.html")
        css_rel = strip_debug(css_dev, "src/styles.css")
        markup_rel = strip_debug(markup_dev, "src/markup.html")

        scripts_dev = []
        scripts_rel = []
        for name in SCRIPTS:
            raw = read_src(name)
            if name == "bgm.js":
                raw = inject_bgm(raw, bgm_map)
            elif name == "art.js":
                raw = inject_art(raw, art_map)
            stripped = strip_debug(raw, "src/" + name)
            scripts_dev.append(raw)
            scripts_rel.append(stripped)
    except (OSError, ValueError) as exc:
        sys.stderr.write("build_v5 error: %s\n" % exc)
        return 1

    rel_html = assemble(css_rel, markup_rel, scripts_rel)
    dev_html = assemble(css_dev, markup_dev, scripts_dev)

    for token in FORBIDDEN_RELEASE_TOKENS:
        if token in rel_html:
            sys.stderr.write("build_v5 error: forbidden token %r found in release output\n" % token)
            return 1

    ext = EXTERNAL_REQ_RE.search(rel_html)
    if ext:
        sys.stderr.write("build_v5 error: external request pattern %r found in release output\n" % ext.group(0))
        return 1

    if "\r" in rel_html or "\r" in dev_html:
        sys.stderr.write("build_v5 error: CR character detected in output\n")
        return 1

    os.makedirs(DIST_DIR, exist_ok=True)
    rel_path = os.path.join(DIST_DIR, "index.html")
    dev_path = os.path.join(DIST_DIR, "index.dev.html")

    write_lf_utf8(rel_path, rel_html)
    write_lf_utf8(dev_path, dev_html)

    rel_size = len(rel_html.encode("utf-8"))
    dev_size = len(dev_html.encode("utf-8"))
    print("embedded %d art file(s) (%.1f KB)" % (len(art_map), art_bytes / 1024.0))
    print("embedded %d bgm file(s) (%.1f KB)" % (len(bgm_map), bgm_bytes / 1024.0))
    print("built %s  %d bytes (%.1f KB)" % (os.path.normpath(rel_path), rel_size, rel_size / 1024.0))
    print("built %s  %d bytes (%.1f KB)" % (os.path.normpath(dev_path), dev_size, dev_size / 1024.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())
