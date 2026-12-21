"""Check VOD playlists, keyframe boundaries and demuxed timestamps."""
import json
import re
import struct
import subprocess
from pathlib import Path


def is_faststart(path):
    """Return True if an MP4's top-level moov atom appears before mdat."""
    with Path(path).open("rb") as fp:
        while True:
            header = fp.read(8)
            if len(header) < 8:
                return False
            size, box = struct.unpack(">I4s", header)
            skip = 8
            if size == 1:
                ext = fp.read(8)
                if len(ext) < 8:
                    return False
                size = struct.unpack(">Q", ext)[0]
                skip = 16
            elif size == 0:
                return box == b"moov"
            if size < skip:
                return False
            if box == b"moov":
                return True
            if box == b"mdat":
                return False
            fp.seek(size - skip, 1)


def probe(path, *args):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-protocol_whitelist", "file", *args, "-of", "json", str(path)]))


def eval_ratio(ratio):
    w, h = map(int, ratio.split(":"))
    return w / h


def check(folder, film):
    if not __debug__:
        raise RuntimeError("Enable assertions for media verification")
    name, fps, seconds, step = (film[k] for k in ("id", "fps", "duration", "step"))
    master = (folder / "index.m3u8").read_text().splitlines()
    assert [s for s in master if s and not s.startswith("#")] == [k+".m3u8" for k in film["levels"]]
    assert (folder / "preview.jpg").stat().st_size and seconds <= 64 * step
    for cover_name in ("cover.jpg", "cover_s.webp", "cover_hd.webp"):
        assert (folder / cover_name).stat().st_size, cover_name
    mp4_source = Path(film["source"])
    if mp4_source.is_file() and not is_faststart(mp4_source):
        print(f"WARN {name}: fallback MP4 has moov after mdat (run with --faststart for instant seek)", flush=True)
    period = film["gop"] / fps
    reference = None
    for level in film["levels"]:
        height = int(level)
        playlist = folder / f"{height}.m3u8"
        lines = playlist.read_text().splitlines()
        names = [s for s in lines if s and not s.startswith("#")]
        lengths = [float(s[8:].rstrip(",")) for s in lines if s.startswith("#EXTINF:")]
        assert lengths and len(names) == len(lengths) and all(t > 0 for t in lengths)
        assert all(abs(t-period) < .001 for t in lengths[:-1])
        assert abs(sum(lengths)-seconds) < 1/fps + .001, lengths[-1]
        if reference is None:
            reference = lengths
        assert reference == lengths, "Unaligned variants"
        assert "#EXT-X-INDEPENDENT-SEGMENTS" in lines and lines[-1] == "#EXT-X-ENDLIST"
        assert names == [f"{height}-{i:03}.ts" for i in range(len(names))]
        parts = [folder / s for s in names]
        sizes = [p.stat().st_size*8 for p in parts]
        tag = master[master.index(playlist.name)-1]
        assert tag.startswith("#EXT-X-STREAM-INF:") and int(re.search(r"BANDWIDTH=(\d+)", tag)[1]) > 0
        # Older muxers may provide only a configured peak bitrate.
        if match := re.search(r"AVERAGE-BANDWIDTH=(\d+)", tag):
            average = int(match[1])
            assert abs(average - sum(sizes)/sum(lengths)) < average * .01
            peak = int(re.search(r"BANDWIDTH=(\d+)", tag)[1])
            expected = [n/t for n,t in zip(sizes,lengths) if t >= period/2]
            if expected:
                assert abs(peak-max(expected)) < peak*.02, (name,height,peak,max(expected))
        streams = probe(parts[0], "-show_streams")["streams"]
        v = streams[0]
        assert v["pix_fmt"] == "yuv420p" and v["height"] == height <= film["height"]
        assert v["codec_name"] == "h264" and len(streams) == 1 + film["audio"]
        assert f"RESOLUTION={v['width']}x{height}" in tag
        assert abs(eval_ratio(v["display_aspect_ratio"]) / film["aspect"] - 1) < .01
        if film["audio"]:
            assert streams[1]["codec_name"] == "aac" and streams[1]["channels"] == 2
        packets = probe(playlist, "-show_entries",
                        "packet=stream_index,pts_time,duration_time,flags")["packets"]
        video, audio = [[p for p in packets if p["stream_index"] == i] for i in range(2)]
        keys = [float(p["pts_time"]) for p in video if "K" in p["flags"]]
        assert len(keys) == len(parts) and all(abs(k-keys[0]-period*i)<.001 for i,k in enumerate(keys))
        assert abs(len(video) - seconds*fps) <= 1.01
        for track, delta in [(video,1/fps),(audio,1024/48000)]:
            pts = sorted(float(p["pts_time"]) for p in track)
            assert all(abs(b-a-delta) < .001 for a,b in zip(pts,pts[1:]))
        assert bool(audio) == film["audio"]
        if audio:
            offset = float(audio[0]["pts_time"]) - keys[0]
            drift = float(audio[-1]["pts_time"])+float(audio[-1]["duration_time"])-keys[0]-seconds
            assert abs(offset) < .05 and abs(drift) < .1
        print(name, height, len(keys), "segments", len(video), "frames", sum(sizes)//8, "bytes", flush=True)


if __name__ == "__main__":
    from media_build import config
    data = config()
    for film in data["films"]:
        check(Path("dist/pages/media") / data["release"] / film["id"], film)
