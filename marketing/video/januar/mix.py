# python3 mix.py reel1  → mischt Stimme + Geräusche und legt sie unter reel1_stumm.mp4 → out/<Name>.mp4
import subprocess, sys, os
A = 'audio/'
MIX = {
 'reel1': (15.5, 'Reel_05-01_Stadionsprecher1_Auswechslung', [
    ('sfx_pfiff.mp3', 0.0, 0.55, None), ('sp1_auswechslung.mp3', 0.8, 1.0, None),
    ('sfx_grill.mp3', 7.9, 0.75, 3.9), ('sfx_applaus.mp3', 11.5, 0.7, 4.0)]),
 'reel2': (19.0, 'Reel_10-01_Stadionsprecher2_Tor', [
    ('sfx_torjubel.mp3', 0.55, 0.55, None), ('sp2_tor.mp3', 0.6, 1.0, None), ('sfx_applaus.mp3', 4.5, 0.25, 5.5),
    ('sfx_whoosh.mp3', 10.15, 0.7, None), ('sp2_schluss.mp3', 10.4, 1.0, None), ('sfx_applaus.mp3', 15.2, 0.45, 3.8)]),
 'reel3': (25.0, 'Reel_12-01_Kreisliga-Wetterbericht', [
    ('sfx_jingle.mp3', 0.0, 0.8, None), ('sfx_regen.mp3', 3.6, 0.9, 10.0), ('sfx_regen.mp3', 13.4, 0.9, 6.2), ('wetter.mp3', 1.6, 1.0, None),
    ('sfx_stempel.mp3', 19.45, 1.0, None), ('sfx_whoosh.mp3', 20.15, 0.7, None), ('sfx_jingle.mp3', 21.9, 0.6, None)]),
}
name = sys.argv[1]; dur, out, items = MIX[name]
args = ['ffmpeg', '-v', 'error', '-y', '-i', f'{name}_stumm.mp4']
flt = []
for i, (f, t0, vol, cut) in enumerate(items):
    args += ['-i', A + f]
    chain = f'[{i+1}:a]aresample=48000,aformat=channel_layouts=stereo'
    if cut: chain += f',atrim=0:{cut},afade=t=out:st={max(0, cut-0.8)}:d=0.8'
    chain += f',volume={vol},adelay={int(t0*1000)}|{int(t0*1000)}[a{i}]'
    flt.append(chain)
flt.append(''.join(f'[a{i}]' for i in range(len(items))) + f'amix=inputs={len(items)}:normalize=0:duration=longest,apad,atrim=0:{dur},afade=t=out:st={dur-0.6}:d=0.6,loudnorm=I=-14:TP=-1.5:LRA=11[aout]')
os.makedirs('out', exist_ok=True)
args += ['-filter_complex', ';'.join(flt), '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', str(dur), '-movflags', '+faststart', f'out/{out}.mp4']
subprocess.run(args, check=True); print('out/' + out + '.mp4')
