"use client";

import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { Download, RotateCcw, Music2, SlidersHorizontal } from "lucide-react";
import SongPreview from "./song-preview";

const styles = ["abstract", "brutalist", "retro", "futuristic"];
const presets = {
  abstract: { bg: "#22112f", accent: "#b46cff", text: "#ffffff" },
  brutalist: { bg: "#111111", accent: "#faff00", text: "#ffffff" },
  retro: { bg: "#442319", accent: "#ffb36a", text: "#fff0d4" },
  futuristic: { bg: "#071b32", accent: "#48e5ff", text: "#f2faff" },
};

function generateStyle(track) {
  const genre = (track.genre || "").toLowerCase();
  if (/electronic|dance|techno|edm/.test(genre)) return "futuristic";
  if (/hip.?hop|rap|rock|metal|punk/.test(genre)) return "brutalist";
  if (/jazz|classical|blues|folk|country/.test(genre)) return "retro";
  return "abstract";
}

function colorFromRgb(red, green, blue) {
  return `#${[red, green, blue]
    .map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0"))
    .join("")}`;
}

export default function Home() {
  const posterRef = useRef(null);
  const [songQuery, setSongQuery] = useState("");
  const [matches, setMatches] = useState([]);
  const [selectedTrack, setSelectedTrack] = useState(null);
  const selectionRef = useRef(0);
  const [title, setTitle] = useState("AFTER HOURS");
  const [artist, setArtist] = useState("THE WEEKND");
  const [topLine, setTopLine] = useState("VISUAL SOUND / 001");
  const [bottomLine, setBottomLine] = useState("MAKE SOME VISUAL NOISE");
  const [brandLine, setBrandLine] = useState("© NNOIZ");
  const [style, setStyle] = useState("abstract");
  const [colors, setColors] = useState(presets.abstract);
  const [fontSize, setFontSize] = useState(56);
  const [busy, setBusy] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  function chooseStyle(next) {
    setStyle(next);
    setColors(presets[next]);
  }

  function reset() {
    selectionRef.current += 1;
    setSelectedTrack(null);
    setSongQuery("");
    setMatches([]);
    setTitle("AFTER HOURS");
    setArtist("THE WEEKND");
    setTopLine("VISUAL SOUND / 001");
    setBottomLine("MAKE SOME VISUAL NOISE");
    setBrandLine("© NNOIZ");
    setFontSize(56);
    chooseStyle("abstract");
    setStatus("");
    setError("");
  }

  async function applyTrack(track) {
    const selection = ++selectionRef.current;
    setSelectedTrack({ ...track, selectionId: selection });
    setTitle(track.title);
    setArtist(track.artist || "UNKNOWN ARTIST");
    setTopLine(track.album ? track.album.toUpperCase() : "TRACK FOUND");
    setBottomLine(track.genre ? track.genre.toUpperCase() : "MUSIC INSPIRED");
    const generatedStyle = generateStyle(track);
    setStyle(generatedStyle);
    if (track.artwork) {
      const colorsFromArtwork = await getArtworkColors(track.artwork);
      if (selection !== selectionRef.current) return;
      setColors(colorsFromArtwork || presets[generatedStyle]);
    } else {
      setColors(presets[generatedStyle]);
    }
    setStatus(track.artist
      ? `Poster загвар үүслээ: ${track.title} — ${track.artist} / ${generatedStyle}`
      : `“${track.title}” олдлоо. Артистыг засаж болно.`);
  }

  async function findSong(event) {
    event.preventDefault();
    const query = songQuery.trim();
    if (!query || lookupBusy) return;

    setLookupBusy(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch(`/api/song?query=${encodeURIComponent(query)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Дууны мэдээлэл олдсонгүй.");

      if (result.tracks) {
        setMatches(result.tracks);
        setSelectedTrack(null);
      } else {
        setMatches([]);
        await applyTrack(result);
      }
    } catch (lookupError) {
      setError(lookupError.message || "Дууны мэдээлэл хайхад алдаа гарлаа.");
    } finally {
      setLookupBusy(false);
    }
  }

  async function getArtworkColors(artworkUrl) {
    try {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.src = artworkUrl;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 24;
      canvas.height = 24;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return null;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;
      let accent = [0, 0, 0];
      let strongestSaturation = -1;

      for (let index = 0; index < pixels.length; index += 4) {
        const r = pixels[index];
        const g = pixels[index + 1];
        const b = pixels[index + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        red += r;
        green += g;
        blue += b;
        count += 1;
        if (max > 45 && max < 245 && max - min > strongestSaturation) {
          strongestSaturation = max - min;
          accent = [r, g, b];
        }
      }

      red /= count;
      green /= count;
      blue /= count;
      const background = [red, green, blue].map((value) => value * 0.2);
      const brightness = (red * 299 + green * 587 + blue * 114) / 1000;
      return {
        bg: colorFromRgb(...background),
        accent: colorFromRgb(...accent),
        text: brightness > 145 ? "#111111" : "#ffffff",
      };
    } catch {
      return null;
    }
  }

  async function analyzeAudio(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setStatus("");
    if (file.size > 25 * 1024 * 1024) {
      setError("Аудио файл 25 MB-аас бага байх ёстой.");
      return;
    }
    if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name)) {
      setError("MP3, WAV, M4A, AAC, OGG эсвэл FLAC аудио файл сонгоно уу.");
      return;
    }

    setAnalysisBusy(true);
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Энэ браузер аудио шинжилгээг дэмжихгүй байна.");
      const audioContext = new AudioContextClass();
      try {
        const buffer = await audioContext.decodeAudioData(await file.arrayBuffer());
        const duration = buffer.duration;
        if (duration > 300) throw new Error("5 минутаас урт аудиог одоогоор шинжлэх боломжгүй.");

        let squareSum = 0;
        let crossings = 0;
        let sampleCount = 0;
        const stride = Math.max(1, Math.floor((buffer.length * buffer.numberOfChannels) / 120000));
        for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
          const samples = buffer.getChannelData(channel);
          let previous = samples[0] || 0;
          for (let index = 0; index < samples.length; index += stride) {
            const sample = samples[index];
            squareSum += sample * sample;
            if ((sample >= 0) !== (previous >= 0)) crossings += 1;
            sampleCount += 1;
            previous = sample;
          }
        }

        const energy = Math.sqrt(squareSum / Math.max(1, sampleCount));
        const brightness = Math.min(1, crossings / Math.max(1, sampleCount) * 2.2);
        const nextStyle = energy > 0.16
          ? (brightness > 0.16 ? "futuristic" : "brutalist")
          : energy < 0.055
            ? "retro"
            : "abstract";
        const mood = energy > 0.16
          ? "HIGH ENERGY"
          : energy < 0.055
            ? "CALM MOOD"
            : "MID ENERGY";
        const tone = brightness > 0.16 ? "BRIGHT TONE" : "DEEP TONE";
        const fileLabel = file.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();
        const parts = fileLabel.split(/\s+-\s+/);
        const accent = brightness > 0.16
          ? colorFromRgb(70, 180 + energy * 250, 255)
          : colorFromRgb(170 + energy * 250, 85, 235);
        const background = brightness > 0.16
          ? colorFromRgb(5, 15 + energy * 25, 35 + energy * 35)
          : colorFromRgb(25 + energy * 45, 10, 38 + energy * 30);

        setTitle(parts.length > 1 ? parts.slice(1).join(" - ") : fileLabel || "UNTITLED");
        if (parts.length > 1) setArtist(parts[0]);
        setTopLine(`${mood} / ${tone}`);
        setBottomLine(`ENERGY ${Math.round(energy * 100)}% / TONE ${Math.round(brightness * 100)}%`);
        setStyle(nextStyle);
        setColors({ bg: background, accent, text: "#ffffff" });
        setStatus(`Аудионоос poster загвар үүслээ (${Math.round(duration)} сек): ${mood.toLowerCase()}, ${tone.toLowerCase()}.`);
      } finally {
        await audioContext.close();
      }
    } catch (analysisError) {
      setError(analysisError.message || "Аудио шинжилж чадсангүй. Өөр файл сонгоно уу.");
    } finally {
      setAnalysisBusy(false);
      event.target.value = "";
    }
  }

  async function exportPng() {
    if (!posterRef.current || busy) return;

    setBusy(true);
    setError("");

    try {
      const url = await toPng(posterRef.current, { pixelRatio: 2, cacheBust: true });
      const a = document.createElement("a");
      a.download = `nnoiz-${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "poster"}.png`;
      a.href = url;
      a.click();
    } catch {
      setError("PNG export амжилтгүй боллоо. Дахин оролдоорой.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0b0b0f] text-white">
      <header className="flex h-[72px] items-center justify-between border-b border-white/10 px-5 md:px-8">
        <div className="flex items-center gap-3">
          <Music2 className="text-violet-400" size={22} />
          <span className="text-2xl font-black tracking-tighter">
            NNOIZ<span className="text-violet-400">.</span>
          </span>
          <span className="hidden text-xs text-white/40 sm:block">MAKE SOME VISUAL NOISE</span>
        </div>
        <button
          onClick={exportPng}
          disabled={busy}
          className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50"
        >
          <Download size={16} />
          {busy ? "Exporting..." : "Export PNG"}
        </button>
      </header>

      <div className="grid min-h-[calc(100vh-72px)] grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)_320px]">
        <aside className="order-2 border-t border-white/10 bg-[#17171f] p-5 lg:order-1 lg:border-r lg:border-t-0 lg:p-6">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-lg font-bold">Edit poster</h2>
            <button onClick={reset} title="Reset" className="rounded-lg p-2 text-white/60 hover:bg-white/10">
              <RotateCcw size={18} />
            </button>
          </div>

          <form onSubmit={findSong} className="mb-6 rounded-xl border border-white/10 bg-white/5 p-3">
            <label htmlFor="songQuery" className="mb-2 block text-xs font-semibold uppercase tracking-widest text-white/50">
              Find a song
            </label>
            <input
              id="songQuery"
              type="search"
              value={songQuery}
              onChange={(event) => {
                setSongQuery(event.target.value);
                setMatches([]);
                setSelectedTrack(null);
                selectionRef.current += 1;
              }}
              placeholder="Song name or Spotify/YouTube link"
              maxLength={250}
              className="mb-2 w-full rounded-lg border border-white/10 bg-[#242430] p-3 text-sm outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              disabled={lookupBusy || !songQuery.trim()}
              className="w-full rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50"
            >
              {lookupBusy ? "Searching..." : "Find track"}
            </button>
            {(matches.length > 0 || selectedTrack) && (
              <div className="mt-3 max-h-72 space-y-1 overflow-y-auto" aria-label="Matching tracks">
                {(matches.length ? matches : [selectedTrack]).map((track, index) => {
                  const selected = selectedTrack?.title === track.title
                    && selectedTrack?.artist === track.artist
                    && selectedTrack?.previewUrl === track.previewUrl;
                  return (
                    <SongPreview
                      key={`${track.title}-${track.artist}-${index}`}
                      track={track}
                      selected={selected}
                      onSelect={applyTrack}
                    />
                  );
                })}
              </div>
            )}
          </form>

          <label htmlFor="audioFile" className="mb-2 block text-xs font-semibold uppercase tracking-widest text-white/50">
            Analyze audio file
          </label>
          <input
            id="audioFile"
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
            onChange={analyzeAudio}
            disabled={analysisBusy}
            className="mb-2 block w-full cursor-pointer rounded-xl border border-white/10 bg-[#242430] p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-violet-600 file:px-3 file:py-2 file:text-white disabled:opacity-50"
          />
          <p className="mb-6 text-xs leading-5 text-white/40">
            {analysisBusy ? "Analyzing audio..." : "Up to 25 MB / 5 minutes. Analyzed locally in your browser."}
          </p>

          <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-white/50" htmlFor="song">
            Song title
          </label>
          <input
            id="song"
            maxLength={55}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mb-5 w-full rounded-xl border border-white/10 bg-[#242430] p-3 outline-none focus:border-violet-500"
          />

          <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-white/50" htmlFor="artist">
            Artist
          </label>
          <input
            id="artist"
            maxLength={45}
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            className="mb-5 w-full rounded-xl border border-white/10 bg-[#242430] p-3 outline-none focus:border-violet-500"
          />

          <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-white/50" htmlFor="topLine">
            Top label
          </label>
          <input
            id="topLine"
            maxLength={40}
            value={topLine}
            onChange={(e) => setTopLine(e.target.value)}
            className="mb-5 w-full rounded-xl border border-white/10 bg-[#242430] p-3 outline-none focus:border-violet-500"
          />

          <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-white/50" htmlFor="bottomLine">
            Bottom label
          </label>
          <input
            id="bottomLine"
            maxLength={40}
            value={bottomLine}
            onChange={(e) => setBottomLine(e.target.value)}
            className="mb-5 w-full rounded-xl border border-white/10 bg-[#242430] p-3 outline-none focus:border-violet-500"
          />

          <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-white/50" htmlFor="brandLine">
            Footer text
          </label>
          <input
            id="brandLine"
            maxLength={30}
            value={brandLine}
            onChange={(e) => setBrandLine(e.target.value)}
            className="mb-7 w-full rounded-xl border border-white/10 bg-[#242430] p-3 outline-none focus:border-violet-500"
          />

          <h3 className="mb-3 text-sm font-semibold">Poster template</h3>
          <div className="grid grid-cols-2 gap-2">
            {styles.map((s) => (
              <button
                key={s}
                onClick={() => chooseStyle(s)}
                aria-pressed={style === s}
                className={`rounded-xl border p-3 text-left text-sm capitalize transition ${
                  style === s
                    ? "border-violet-400 bg-violet-500/20"
                    : "border-white/10 bg-white/5 hover:border-white/30"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </aside>

        <section className="order-1 flex flex-col items-center justify-center gap-5 overflow-hidden bg-[#101016] px-4 py-8 lg:order-2 lg:py-10">
          <div className="flex w-full max-w-[400px] justify-between text-sm text-white/50">
            <span>Live preview</span>
            <span>800 × 1000</span>
          </div>

          <div className="w-full max-w-[400px] shadow-[0_30px_90px_rgba(0,0,0,.55)]">
            <div
              ref={posterRef}
              className={`poster poster--${style}`}
              style={{ backgroundColor: colors.bg, color: colors.text, aspectRatio: "4 / 5" }}
            >
              <div className="poster-top">
                <span>{brandLine || "NNOIZ®"}</span>
                <span>{topLine || "VISUAL SOUND / 001"}</span>
              </div>
              <div className="poster-art" style={{ "--accent": colors.accent }}>
                <div className="poster-orb" />
                <div className="poster-rings" />
              </div>
              <div className="poster-bottom">
                <h1 style={{ fontSize: `clamp(18px, ${fontSize / 8}cqw, ${fontSize}px)` }}>
                  {title || "UNTITLED"}
                </h1>
                <p>{artist || "UNKNOWN ARTIST"}</p>
              </div>
              <div className="poster-footer">
                <span>{bottomLine || "MAKE SOME VISUAL NOISE"}</span>
                <span>{brandLine || "© NNOIZ"}</span>
              </div>
            </div>
          </div>

          {(status || error) && (
            <p
              role={error ? "alert" : "status"}
              className={`max-w-[400px] text-sm ${error ? "text-rose-400" : "text-emerald-300"}`}
            >
              {error || status}
            </p>
          )}
        </section>

        <aside className="order-3 border-t border-white/10 bg-[#17171f] p-5 lg:border-l lg:border-t-0 lg:p-6">
          <div className="mb-7 flex items-center gap-2">
            <SlidersHorizontal size={19} className="text-violet-400" />
            <h2 className="text-lg font-bold">Customize</h2>
          </div>

          {[
            ["bg", "Background"],
            ["accent", "Accent"],
            ["text", "Text"],
          ].map(([key, label]) => (
            <label key={key} className="mb-5 flex items-center justify-between gap-3 text-sm">
              <span>{label} color</span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-white/50">{colors[key].toUpperCase()}</span>
                <input
                  type="color"
                  aria-label={`${label} color`}
                  value={colors[key]}
                  onChange={(e) => setColors((c) => ({ ...c, [key]: e.target.value }))}
                  className="h-9 w-11 cursor-pointer rounded border-0 bg-transparent"
                />
              </span>
            </label>
          ))}

          <div className="mt-8">
            <label htmlFor="fontSize" className="mb-3 flex justify-between text-sm">
              <span>Title size</span>
              <span className="text-white/50">{fontSize}px</span>
            </label>
            <input
              id="fontSize"
              type="range"
              min="30"
              max="80"
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-full accent-violet-500"
            />
          </div>

          <p className="mt-8 text-xs leading-6 text-white/40">
            Customize the sound. Design the feeling. Export your own music-inspired poster.
          </p>
        </aside>
      </div>
    </main>
  );
}
