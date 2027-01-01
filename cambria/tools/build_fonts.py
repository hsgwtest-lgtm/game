#!/usr/bin/env python3
# 画面で使う文字だけを入れたドット文字フォントを作る
#   python3 tools/build_fonts.py <PixelMplus のフォルダ>
#   （元: https://github.com/itouhiro/PixelMplus  M+ FONTS の派生、自由に利用可）
import sys, pathlib, subprocess
root = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1])
chars = set()
for p in [root / 'index.html', *root.glob('js/**/*.js'), *root.glob('css/*.css')]:
    chars |= set(p.read_text('utf-8'))
chars |= set(chr(c) for c in range(0x20, 0x7f))
chars |= set(chr(c) for c in range(0x3041, 0x3097)) | set(chr(c) for c in range(0x30a1, 0x30ff))
chars |= set('、。・「」『』（）！？ー〜…：→←↑↓％＋−×÷＝●○◎◆◇■□▲△▼▽★☆♪一二三四五六七八九十百千万億年月日時分秒匹体世代種類')
chars = {c for c in chars if ord(c) >= 0x20}
txt = root / 'fonts' / '_chars.txt'
txt.write_text(''.join(sorted(chars)), 'utf-8')
for name, out in [('PixelMplus12-Regular.ttf', 'pm12.woff2'), ('PixelMplus12-Bold.ttf', 'pm12b.woff2'), ('PixelMplus10-Regular.ttf', 'pm10.woff2')]:
    subprocess.check_call([sys.executable, '-m', 'fontTools.subset', str(src / name), f'--text-file={txt}', '--flavor=woff2', '--layout-features=', '--no-hinting', f'--output-file={root / "fonts" / out}'])
    print(out, (root / 'fonts' / out).stat().st_size)
txt.unlink()
