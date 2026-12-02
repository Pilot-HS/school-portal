"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

// Draws a QR code as a picture (prints sharply). Pass the text/address to encode.
export default function QrCode({ value, size = 96, className }: { value: string; size?: number; className?: string }) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setSrc("");
      return;
    }
    QRCode.toDataURL(value, { margin: 1, width: Math.max(160, size * 3), errorCorrectionLevel: "M" })
      .then((url: string) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setSrc("");
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!src) return <div className={className} style={{ width: size, height: size, background: "#f1f3ef" }} aria-hidden="true" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="QR code" width={size} height={size} className={className} style={{ width: size, height: size, imageRendering: "pixelated" }} />;
}
