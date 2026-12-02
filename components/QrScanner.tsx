"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff } from "lucide-react";

// Opens the phone camera and reads QR codes. Calls onScan(text) for each new code.
// The same code is ignored for a few seconds so one scan is not counted twice.
export default function QrScanner({ onScan, paused = false }: { onScan: (text: string) => void; paused?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const pausedRef = useRef(paused);
  const onScanRef = useRef(onScan);
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setOn(false);
  }, []);

  const tick = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && !pausedRef.current) {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (w && h) {
        // a smaller picture is much faster to read and still sharp enough
        const scale = Math.min(1, 640 / Math.max(w, h));
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
          if (code && code.data) {
            const now = Date.now();
            if (code.data !== lastRef.current.text || now - lastRef.current.at > 3000) {
              lastRef.current = { text: code.data, at: now };
              onScanRef.current(code.data);
            }
          }
        }
      }
    }
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  async function start() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      setOn(true);
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setError("The camera could not be opened. Allow camera access in the browser, or type the code below instead.");
      stop();
    }
  }

  useEffect(() => stop, [stop]);

  return (
    <div>
      <div style={{ position: "relative", maxWidth: 420, borderRadius: 12, overflow: "hidden", background: "#0f1f18", display: on ? "block" : "none" }}>
        <video ref={videoRef} playsInline muted style={{ width: "100%", display: "block" }} />
        <div style={{ position: "absolute", inset: "18%", border: "3px solid rgba(201,153,46,0.9)", borderRadius: 14, pointerEvents: "none" }} />
      </div>
      <canvas ref={canvasRef} style={{ display: "none" }} />
      <div style={{ marginTop: on ? 10 : 0 }}>
        {on ? (
          <button type="button" className="btn btn-outline" onClick={stop}><CameraOff size={15} /> Stop camera</button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={start}><Camera size={15} /> Start camera</button>
        )}
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  );
}
