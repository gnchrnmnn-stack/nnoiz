"use client";

import { useEffect, useRef, useState } from "react";

export default function SongPreview({ track, selected, onSelect }) {
  const audioRef = useRef(null);
  const timerRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [start, setStart] = useState(0);
  const [duration, setDuration] = useState(0);
  const [message, setMessage] = useState("");

  function stop() {
    clearTimeout(timerRef.current);
    audioRef.current?.pause();
    setPlaying(false);
    setLoading(false);
  }

  function scheduleStop() {
    clearTimeout(timerRef.current);
    const audio = audioRef.current;
    if (!audio || audio.paused) return;
    const remaining = start + 10 - audio.currentTime;
    if (remaining <= 0) {
      stop();
    } else {
      timerRef.current = setTimeout(scheduleStop, Math.max(50, remaining * 1000));
    }
  }

  async function play() {
    const audio = audioRef.current;
    if (!audio) return;
    stop();
    setMessage("");
    setLoading(true);
    try {
      if (audio.error) audio.load();
      audio.currentTime = start;
      await audio.play();
    } catch (error) {
      if (error.name === "AbortError") return;
      setLoading(false);
      setMessage(error.name === "NotAllowedError"
        ? "Сонсох товчийг дарж 10 секунд тоглуулна уу."
        : error.name === "NotSupportedError"
          ? "Энэ браузер preview аудиог тоглуулж чадсангүй. Chrome эсвэл Safari дээр нээж үзнэ үү."
          : "Аудиог ачаалж чадсангүй. Интернэт холболтоо шалгаад дахин дарна уу.");
    }
  }

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      clearTimeout(timerRef.current);
      audio?.pause();
    };
  }, []);

  useEffect(() => {
    if (!selected) {
      clearTimeout(timerRef.current);
      audioRef.current?.pause();
    }
  }, [selected]);

  return (
    <div className={`rounded-lg ${selected ? "bg-violet-500/15 ring-1 ring-violet-400/40" : "hover:bg-white/10"}`}>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => {
          onSelect(track);
          void play();
        }}
        className="w-full px-3 py-2 text-left text-xs"
      >
        <span className="block font-semibold">{track.title}</span>
        <span className="text-white/50">{track.artist}</span>
      </button>
      {track.previewUrl ? (
        <>
          <audio
            ref={audioRef}
            src={track.previewUrl}
            preload="none"
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
            onPlaying={() => {
              setPlaying(true);
              setLoading(false);
              scheduleStop();
            }}
            onWaiting={() => {
              clearTimeout(timerRef.current);
              setLoading(true);
            }}
            onPause={() => {
              clearTimeout(timerRef.current);
              setPlaying(false);
              setLoading(false);
            }}
            onEnded={stop}
            onTimeUpdate={(event) => {
              if (event.currentTarget.currentTime >= start + 10) stop();
            }}
            onError={(event) => {
              setLoading(false);
              setPlaying(false);
              clearTimeout(timerRef.current);
              const code = event.currentTarget.error?.code;
              setMessage(code === 2
                ? "Preview татах үед сүлжээний алдаа гарлаа. Дахин сонсох товчийг дарна уу."
                : code === 3 || code === 4
                  ? "Preview файл эсвэл аудио формат дэмжигдэхгүй байна. Өөр дуу сонгох эсвэл Chrome/Safari дээр үзнэ үү."
                  : "Энэ дууны preview-г ачаалж чадсангүй. Дахин сонсох товчийг дарна уу.");
            }}
          />
          {selected && <div className="px-3 pb-3">
          <button type="button" onClick={playing || loading ? stop : play} className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold hover:bg-violet-500">
            {loading ? "Ачаалж байна… · Зогсоох" : playing ? "Ⅱ Зогсоох · 10 сек" : "▶ Сонсох · 10 сек"}
          </button>
          {Number.isFinite(duration) && duration > 10 && (
            <label className="mt-3 block text-xs text-white/70">
              Preview дотор эхлэх: {start} сек
              <input
                type="range"
                min="0"
                max={Math.max(0, Math.floor(duration - 10))}
                value={start}
                onChange={(event) => {
                  stop();
                  setStart(Number(event.target.value));
                }}
                className="mt-2 w-full accent-violet-500"
              />
            </label>
          )}
          <p className="mt-2 text-xs leading-5 text-white/40">Preview хэсгээс тоглоно. Viral хэсгийн мэдээлэл байхгүй тул эхлэх секундыг өөрөө сонгож болно.</p>
          {message && <p role="status" className="mt-2 text-xs text-amber-300">{message}</p>}
          </div>}
        </>
      ) : (
        selected && <p className="px-3 pb-3 text-xs text-amber-300">Энэ дууны сонсох preview олдсонгүй.</p>
      )}
    </div>
  );
}
