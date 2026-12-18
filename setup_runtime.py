"""Fetch pinned Windows runtime dependencies for a source build."""
import hashlib, pathlib, shutil, subprocess, tempfile, urllib.request, json, zipfile
root = pathlib.Path(__file__).resolve().parent / "runtime"
root.mkdir(exist_ok=True)
def install(source, name, expected):
    with source:
        data = source.read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("Unexpected digest for " + name)
    (root / name).write_bytes(data)

with urllib.request.urlopen("https://pypi.org/pypi/imageio-ffmpeg/0.8.2/json", timeout=30) as res:
    url = next(x["url"] for x in json.load(res)["urls"] if x["filename"].endswith("win_amd64.whl"))
with tempfile.TemporaryDirectory() as tmp:
    wheel = pathlib.Path(tmp) / "ffmpeg.whl"
    urllib.request.urlretrieve(url, wheel)
    with zipfile.ZipFile(wheel) as archive:
        install(archive.open("imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe"), "ffmpeg.exe", "3256173f3f8bffd7df12227c68adf68025edb1832273a9530688a7bb1ed8edec")
install(urllib.request.urlopen("https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe", timeout=120), "yt-dlp.exe", "4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6")
subprocess.run([r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe", "/out:"+str(root/"release.exe"), str(root.parent/"release.cs")],check=True)
