"""Create the Toss Vite entry and classic game script from the release sources."""
import importlib.util
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = importlib.util.spec_from_file_location('hb_build_v5', os.path.join(HERE, '..', 'build_v5.py'))
build = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(build)


def main():
    try:
        css = build.strip_debug(build.read_src('styles.css'), 'src/styles.css')
        markup = build.strip_debug(build.read_src('markup.html'), 'src/markup.html')
        art_map, _ = build.collect_art(build.ART_DIR)
        bgm_dir = os.path.join(HERE, '..', 'bgm')
        tracks = sorted(f for f in os.listdir(bgm_dir) if f.lower().endswith('.mp3'))
        bgm_map = dict((f[:-4], './bgm/' + f) for f in tracks)
        scripts = []
        for name in build.SCRIPTS:
            raw = build.read_src(name)
            if name == 'art.js':
                raw = build.inject_art(raw, art_map)
            if name == 'bgm.js':
                raw = build.inject_bgm(raw, bgm_map)
            scripts.append(build.strip_debug(raw, 'src/' + name))
        game = '\n;\n'.join(scripts)
        html = (build.HEAD + css + build.MID + markup
                + '\n<script type="module" src="./bootstrap.js"></script>\n</body>\n</html>\n')
        for token in build.FORBIDDEN_RELEASE_TOKENS:
            if token in html or token in game:
                raise ValueError('forbidden release token: ' + token)
        if build.EXTERNAL_REQ_RE.search(html) or build.EXTERNAL_REQ_RE.search(game):
            raise ValueError('external request pattern found in release game')
        public = os.path.join(HERE, 'public')
        os.makedirs(public, exist_ok=True)
        os.makedirs(os.path.join(public, 'bgm'), exist_ok=True)
        for f in tracks:
            shutil.copyfile(os.path.join(bgm_dir, f), os.path.join(public, 'bgm', f))
        # 링크 미리보기 그림은 묶음에 넣지 않는다(토스 밖에서 열리지 않는다). 예전에 복사해 둔 것은 지운다
        for f in os.listdir(public):
            if f.startswith('share_') and f.endswith('.jpg'):
                os.remove(os.path.join(public, f))
        build.write_lf_utf8(os.path.join(HERE, 'index.html'), html)
        build.write_lf_utf8(os.path.join(public, 'hb-game.js'), game)
    except (OSError, ValueError) as exc:
        print('Toss prepare error: %s' % exc, file=sys.stderr)
        return 1
    print('Prepared Toss entry and release game script.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
