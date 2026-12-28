# 카카오톡 링크 미리보기 그림: 넘은 랜드마크마다 한 장(share/share_0~10.jpg, 1200×600)
#   python share_cards.py [글꼴파일]
# 바탕은 art-new/share_bg.png. 만든 그림은 외부에 공개된 자리에 올리고 그 주소를 src/platform.js의 SHARE_BASE에 넣는다.
import io, os, re, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = sys.argv[1] if len(sys.argv) > 1 else 'C:/Windows/Fonts/malgunbd.ttf'
src = open(os.path.join(HERE, 'src', 'core.js'), encoding='utf-8').read()
src = src[src.index('LANDMARKS = ['):]; src = src[:src.index('];')]
L = [None] + re.findall(r"id: '(\w+)', m: (\d+), name: '([^']+)'", src)
A = lambda n: os.path.join(HERE, 'art', n)
bg = Image.open(os.path.join(HERE, 'art-new', 'share_bg.png')).convert('RGB').resize((1200, 600), Image.LANCZOS)
logo = Image.open(A('title_logo.png')).convert('RGBA')


def text(im, xy, s, size, fill, maxw):
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, size)
    while d.textlength(s, font=f) > maxw:
        size -= 2
        f = ImageFont.truetype(FONT, size)
    d.text((xy[0], xy[1] + 6), s, font=f, fill='#2B1838', stroke_width=max(6, size // 9), stroke_fill='#2B1838', anchor='ls')
    d.text(xy, s, font=f, fill=fill, stroke_width=max(6, size // 9), stroke_fill='#2B1838', anchor='ls')


# 긴 이름은 짧게 부른다
SHORT = {'giza': '피라미드', 'empire': '엠파이어 스테이트', 'pisa': '피사의 사탑'}
for i, m in enumerate(L):
    im = bg.copy()
    lg = logo.copy(); lg.thumbnail((430, 330) if not m else (300, 200), Image.LANCZOS)
    im.paste(lg, (44, 26), lg)
    if m:
        b = Image.open(A('badge_%s.png' % m[0])).convert('RGBA'); b.thumbnail((230, 230), Image.LANCZOS)
        glow = Image.new('RGBA', im.size, (0, 0, 0, 0)); ImageDraw.Draw(glow).ellipse((26, 296, 286, 556), fill=(255, 226, 120, 150))
        im.paste(Image.new('RGB', im.size, '#FFE27A'), (0, 0), glow.split()[3].filter(ImageFilter.GaussianBlur(26)))
        im.paste(b, (44 + (230 - b.width) // 2, 312 + (230 - b.height) // 2), b)
        text(im, (300, 414), SHORT.get(m[0], m[2]) + '보다', 72, '#FFFFFF', 400)
        text(im, (300, 512), '높이 쌓았다!', 84, '#FFE169', 400)
    else:
        text(im, (56, 468), '이번엔', 72, '#FFFFFF', 600)
        text(im, (56, 556), '어디까지 쌓을까?', 82, '#FFE169', 600)
    im.save(os.path.join(HERE, 'share', 'share_%d.jpg' % i), quality=88, optimize=True)
bg.save(A('share_bg.jpg'), quality=84, optimize=True, progressive=True)
print('saved', len(L), os.path.getsize(A('share_bg.jpg')))
