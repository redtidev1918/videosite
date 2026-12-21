"""Probe a local film and encode one cached output at a time."""
from fractions import Fraction
import math
import subprocess

from check_media import probe


def metadata(path):
    report = probe(path, "-show_streams", "-show_format")
    streams = report["streams"]
    video = next((s for s in streams if s["codec_type"] == "video"
                  and not s.get("disposition", {}).get("attached_pic")), None)
    if not video:
        raise ValueError(f"No video stream in {path}")
    audio = next((s for s in streams if s["codec_type"] == "audio"), None)
    width, height = video["width"], video["height"]
    sar = video.get("sample_aspect_ratio", "1:1")
    aspect = width / height * float(Fraction(sar.replace(":", "/")) if sar not in ("N/A", "0:1") else 1)
    rotation = next((s["rotation"] for s in video.get("side_data_list", []) if "rotation" in s), 0)
    if round(rotation) % 180 == 90:
        width, height, aspect = height, width, 1 / aspect
    duration = float(video.get("duration") or report["format"]["duration"])
    rate = video.get("avg_frame_rate")
    if not rate or rate == "0/0":
        rate = video["r_frame_rate"]
    fps = float(Fraction(rate))
    if not (0 < duration < math.inf and 0 < fps <= 1000 and min(width, height) >= 2):
        raise ValueError(f"Invalid source dimensions, frame rate or duration: {path}")
    levels = {str(h): kbps for h, kbps in ((720, 3200), (540, 1550), (480, 960)) if h <= height}
    if not levels:
        levels[str(height // 2 * 2)] = 900
    return dict(width=width, height=height, aspect=aspect, duration=duration, rate=rate,
                fps=fps, gop=max(1, round(fps * 2)), audio=bool(audio),
                video_index=video["index"], video_codec=video["codec_name"],
                audio_codec=audio and audio["codec_name"], levels=levels,
                step=max(1, math.ceil(duration / 64)), preview="preview.jpg")


def encode(out, source, film, part):
    out.mkdir()
    base = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-threads", "4",
            "-filter_threads", "2", "-i", source, "-map", f"0:{film['video_index']}"]
    if part == "cover":
        subprocess.run(base + ["-ss", str(film["cover_at"]), "-frames:v", "1", "-q:v", "3",
                               str(out/"cover.jpg")], check=True)
        for name, max_w, qual in (("cover_s.webp", 400, "74"), ("cover_hd.webp", 1080, "84")):
            subprocess.run(base + ["-ss", str(film["cover_at"]), "-frames:v", "1",
                                   "-vf", f"scale='min({max_w},iw)':-2:flags=lanczos",
                                   "-c:v", "libwebp", "-quality", qual,
                                   str(out/name)], check=True)
        return
    if part == "preview":
        step = film["step"]
        filters = (f"fps=1/{step}:round=up,scale=160:90:force_original_aspect_ratio=decrease,"
                   "pad=160:90:(ow-iw)/2:(oh-ih)/2,setsar=1,tile=8x8")
        subprocess.run(base + ["-vf", filters, "-frames:v", "1", "-q:v", "5",
                               str(out/"preview.jpg")], check=True)
        return
    peak = film["levels"][part]
    crf = {"720": "18", "540": "21"}.get(part, "24")
    args = ["-vf", f"fps={film['rate']},scale=-2:{part}:flags=lanczos",
            "-g", str(film["gop"]), "-crf", crf, "-maxrate", f"{peak}k", "-bufsize", f"{peak}k"]
    if film["audio"]:
        args += ["-map", "0:a:0", "-c:a", "aac", "-b:a", "96k", "-ar", "48000",
                 "-ac", "2", "-af", "aresample=async=1:first_pts=0,apad"]
    subprocess.run(base + args + [
        "-t", str(film["duration"]), "-c:v", "libx264", "-preset", "veryfast", "-threads:v", "3",
        "-pix_fmt", "yuv420p", "-sc_threshold", "0", "-f", "hls",
        "-hls_time", f"{film['gop']/film['fps']:.6f}",
        "-hls_playlist_type", "vod", "-hls_flags", "independent_segments",
        "-master_pl_name", "index.m3u8", "-hls_segment_filename", str(out/f"{part}-%03d.ts"),
        str(out/f"{part}.m3u8")], check=True)
    master = out / "index.m3u8"
    master.write_bytes(master.read_bytes().rstrip() + b"\n")
