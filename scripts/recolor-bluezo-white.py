"""Create consistent white-fur variants of the Bluezo mascot media.

The colour transform neutralizes warm low-saturation fur while retaining the
pink cheeks and dark face details. Source assets are left untouched.
"""

from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'src' / 'assets' / 'images' / 'bluezo-support'
LUT = ASSETS / 'bluezo-white-fur.cube'


def clamp(value, low=0.0, high=1.0):
    return max(low, min(high, value))


def recolor(r, g, b):
    # Smooth transitions avoid a hard edge around the pink cheek highlights.
    mask = clamp((45 - (r - g)) / 20) * clamp((70 - (g - b)) / 30) * clamp((b - 60) / 40)
    gray = min(255, (r + g + b) / 3 + 17)
    return tuple((channel * (1 - mask) + gray * mask) / 255 for channel in (r, g, b))


with LUT.open('w', encoding='ascii') as file:
    file.write('TITLE "Bluezo white fur"\nLUT_3D_SIZE 33\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n')
    for b in range(33):
        for g in range(33):
            for r in range(33):
                values = recolor(r * 255 / 32, g * 255 / 32, b * 255 / 32)
                file.write(' '.join(f'{value:.6f}' for value in values) + '\n')

imports = ''
for component in ('BluezoChat.tsx', 'BluezoCall.tsx'):
    imports += (ROOT / 'src' / 'components' / component).read_text(encoding='utf-8')
names = sorted(set(re.findall(r"bluezo-support/(v1-[^']+\.(?:mp4|webp))", imports)))
for name in names:
    source = ASSETS / name
    target = ASSETS / name.replace('v1-', 'v2-', 1)
    command = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(source), '-vf', f'lut3d=file={LUT.relative_to(ROOT).as_posix()}']
    if source.suffix == '.mp4':
        command += ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
    else:
        command += ['-frames:v', '1', '-c:v', 'libwebp', '-quality', '90']
    subprocess.run(command + [str(target)], cwd=ROOT, check=True)
    print(target.name, flush=True)
