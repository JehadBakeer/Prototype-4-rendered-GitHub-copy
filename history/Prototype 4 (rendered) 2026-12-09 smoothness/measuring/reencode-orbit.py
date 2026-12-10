# Re-encodes orbit.mp4 with a shorter key frame interval (same size, frame rate, frames), nothing rendered anew.
#   blender.exe -b --factory-startup --python reencode-orbit.py -- <in.mp4> <out.mp4> <gop> [crf]
import os
import sys

import bpy

args = sys.argv[sys.argv.index('--') + 1:]
src, out_file, gop = os.path.abspath(args[0]), os.path.abspath(args[1]), int(args[2])
crf = args[3] if len(args) > 3 else 'HIGH'

scene = bpy.context.scene
render = scene.render
render.fps = 120
render.fps_base = 1
editor = scene.sequence_editor_create()
strips = editor.strips if hasattr(editor, 'strips') else editor.sequences
strip = strips.new_movie(name='orbit', filepath=src, channel=1, frame_start=1)
n = strip.frame_final_duration
print('strip frames', n, 'size', strip.elements[0].orig_width if strip.elements else '?')
if hasattr(strip, 'colorspace_settings'):
    strip.colorspace_settings.name = 'sRGB'
scene.frame_start = 1
scene.frame_end = n
render.resolution_x = 854
render.resolution_y = 480
render.resolution_percentage = 100
render.use_sequencer = True
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.view_settings.exposure = 0
scene.view_settings.gamma = 1
settings = render.image_settings
if hasattr(settings, 'media_type'):
    settings.media_type = 'VIDEO'
settings.file_format = 'FFMPEG'
render.ffmpeg.format = 'MPEG4'
render.ffmpeg.codec = 'H264'
render.ffmpeg.constant_rate_factor = crf
render.ffmpeg.ffmpeg_preset = 'GOOD'
render.ffmpeg.gopsize = gop
if hasattr(render.ffmpeg, 'max_b_frames'):
    render.ffmpeg.use_max_b_frames = True
    render.ffmpeg.max_b_frames = 0
render.ffmpeg.audio_codec = 'NONE'
render.filepath = out_file
bpy.ops.render.render(animation=True)
print('Wrote', out_file, n, 'frames, gop', gop, crf)
