"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff, Flashlight } from "lucide-react";

export type ScanResult = { kind: "ok" | "warn" | "bad"; text: string } | void;

// Keeps the phone camera open and reads QR codes one after another, with no photos and no restarting.
// Move the camera from one code to the next: each new code is queued, handled in order, and the result is shown
// on top of the camera picture with a beep and a vibration. The same code is ignored for a few seconds so it is not counted twice.
export default function QrScanner({
  onScan,
  paused = false,
  cooldownMs = 6000,
}: {
  onScan: (text: string) => Promise<ScanResult> | ScanResult;
  paused?: boolean;
  cooldownMs?: number;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastTickRef = useRef(0);
  const seenRef = useRef<Map<string, number>>(new Map());
  const queueRef = useRef<string[]>([]);
  const workingRef = useRef(false);
  const detectorRef = useRef<any>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const wakeRef = useRef<any>(null);
  const pausedRef = useRef(paused);
  const onScanRef = useRef(onScan);
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState<{ kind: string; text: string } | null>(null);
  const [count, setCount] = useState(0);
  const [torch, setTorch] = useState<{ available: boolean; on: boolean }>({ available: false, on: false });
  const bannerTimer = useRef<any>(null);

  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { onScanRef.current = onScan; }, [onScan]);

  // short sounds: one high beep = done, two = check this, low buzz = problem
  const beep = useCallback((kind: string) => {
    try {
      const ctx = audioRef.current;
      if (ctx) {
        const tone = (freq: number, start: number, dur: number) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.frequency.value = freq;
          g.gain.value = 0.15;
          o.connect(g); g.connect(ctx.destination);
          o.start(ctx.currentTime + start);
          o.stop(ctx.currentTime + start + dur);
        };
        if (kind === "ok") tone(880, 0, 0.12);
        else if (kind === "warn") { tone(660, 0, 0.1); tone(660, 0.16, 0.1); }
        else tone(220, 0, 0.35);
      }
      if (navigator.vibrate) navigator.vibrate(kind === "ok" ? 60 : kind === "warn" ? [60, 60, 60] : 300);
    } catch {
      /* sound is optional */
    }
  }, []);

  const showBanner = useCallback((kind: string, text: string) => {
    setBanner({ kind, text });
    clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2200);
  }, []);

  // handles queued codes one by one, so a code is never lost while the previous one is still being saved
  const work = useCallback(async () => {
    if (workingRef.current) return;
    workingRef.current = true;
    while (queueRef.current.length > 0) {
      const text = queueRef.current.shift() as string;
      try {
        const res = await onScanRef.current(text);
        setCount((c) => c + 1);
        if (res) { showBanner(res.kind, res.text); beep(res.kind); }
      } catch {
        showBanner("bad", "Something went wrong. Scan again.");
        beep("bad");
      }
    }
    workingRef.current = false;
  }, [beep, showBanner]);

  const handleCode = useCallback((text: string) => {
    const now = Date.now();
    const last = seenRef.current.get(text) || 0;
    if (now - last < cooldownMs) return;
    seenRef.current.set(text, now);
    if (seenRef.current.size > 300) seenRef.current.clear();
    queueRef.current.push(text);
    void work();
  }, [cooldownMs, work]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { wakeRef.current?.release?.(); } catch { /* ignore */ }
    wakeRef.current = null;
    setTorch({ available: false, on: false });
    setOn(false);
  }, []);

  const tick = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const now = performance.now();
    if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && !pausedRef.current && now - lastTickRef.current > 70) {
      lastTickRef.current = now;
      try {
        if (detectorRef.current) {
          // the phone's own QR reader: fast and good at a distance
          const found = await detectorRef.current.detect(video);
          found.forEach((f: any) => f.rawValue && handleCode(f.rawValue));
        } else {
          const w = video.videoWidth, h = video.videoHeight;
          if (w && h) {
            const scale = Math.min(1, 720 / Math.max(w, h));
            canvas.width = Math.round(w * scale);
            canvas.height = Math.round(h * scale);
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
              if (code && code.data) handleCode(code.data);
            }
          }
        }
      } catch {
        /* a frame that cannot be read is skipped */
      }
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [handleCode]);

  async function requestWake() {
    try {
      const nav: any = navigator;
      if (nav.wakeLock) wakeRef.current = await nav.wakeLock.request("screen");
    } catch {
      /* keeping the screen awake is optional */
    }
  }

  async function start() {
    setError("");
    try {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AC && !audioRef.current) audioRef.current = new AC();
      audioRef.current?.resume?.();
      const BD = (window as any).BarcodeDetector;
      detectorRef.current = BD ? new BD({ formats: ["qr_code"] }) : null;

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      const track = stream.getVideoTracks()[0];
      const caps: any = track?.getCapabilities ? track.getCapabilities() : {};
      setTorch({ available: !!caps.torch, on: false });
      setOn(true);
      void requestWake();
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setError("The camera could not be opened. Allow camera access in the browser, or paste the code below instead.");
      stop();
    }
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch.on } as any] });
      setTorch((t) => ({ ...t, on: !t.on }));
    } catch {
      /* not supported */
    }
  }

  // the screen lock is released when the tab is hidden: ask again when it comes back
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible" && streamRef.current) void requestWake(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => () => { stop(); clearTimeout(bannerTimer.current); }, [stop]);

  const bannerColor = banner?.kind === "ok" ? "#1f7a4d" : banner?.kind === "warn" ? "#b8860b" : "#a13636";

  return (
    <div>
      <div style={{ position: "relative", maxWidth: 460, borderRadius: 12, overflow: "hidden", background: "#0f1f18", display: on ? "block" : "none" }}>
        <video ref={videoRef} playsInline muted style={{ width: "100%", display: "block" }} />
        <div style={{ position: "absolute", inset: "16%", border: "3px solid rgba(201,153,46,0.9)", borderRadius: 14, pointerEvents: "none" }} />
        <div style={{ position: "absolute", top: 8, left: 8, background: "rgba(0,0,0,0.55)", color: "#fff", borderRadius: 999, padding: "3px 10px", fontSize: "0.78rem", fontWeight: 700 }}>
          {count} scanned
        </div>
        {torch.available && (
          <button type="button" onClick={toggleTorch} aria-label="Torch" style={{ position: "absolute", top: 6, right: 8, background: torch.on ? "#c9992e" : "rgba(0,0,0,0.55)", color: "#fff", border: "none", borderRadius: 999, padding: "6px 9px", cursor: "pointer" }}>
            <Flashlight size={16} />
          </button>
        )}
        {banner && (
          <div role="status" style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "12px 14px", background: bannerColor, color: "#fff", fontWeight: 700, fontSize: "0.95rem", textAlign: "center" }}>
            {banner.text}
          </div>
        )}
      </div>
      <canvas ref={canvasRef} style={{ display: "none" }} />
      <div style={{ marginTop: on ? 10 : 0 }}>
        {on ? (
          <button type="button" className="btn btn-outline" onClick={stop}><CameraOff size={15} /> Stop camera</button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={start}><Camera size={15} /> Start camera</button>
        )}
        {on && <span className="form-note" style={{ marginLeft: 10 }}>Keep it open and move from one QR code to the next.</span>}
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  );
}
