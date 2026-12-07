"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import jsQR from "jsqr";
import {
  RGBLuminanceSource,
  BinaryBitmap,
  HybridBinarizer,
  QRCodeReader,
  DecodeHintType,
} from "@zxing/library";
import { ModalShell } from "./ui/ModalShell";
import {
  IconAlert,
  IconCamera,
  IconCheckCircle,
  IconQr,
  IconRefresh,
  IconUpload,
} from "./ui/Icons";

const zxingReader = new QRCodeReader();
const zxingHints = new Map();
zxingHints.set(DecodeHintType.TRY_HARDER, true);

function decodeImageData(imageData: ImageData): string | null {
  const code = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: "attemptBoth",
  });
  if (code && code.data && code.data.trim()) {
    return code.data.trim();
  }

  try {
    const len = imageData.width * imageData.height;
    const luminances = new Uint8ClampedArray(len);
    const data = imageData.data;
    for (let i = 0; i < len; i++) {
      const idx = i * 4;
      luminances[i] = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
    }
    const source = new RGBLuminanceSource(luminances, imageData.width, imageData.height);
    const bitmap = new BinaryBitmap(new HybridBinarizer(source));
    const result = zxingReader.decode(bitmap, zxingHints);
    if (result && result.getText()) {
      return result.getText().trim();
    }
  } catch {
    // Expected when frame does not contain a readable QR code
  }

  return null;
}

function isRecognizedQrPayload(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (
    trimmed.includes("UMB-TKT-") ||
    trimmed.includes("UMB-TKT|") ||
    trimmed.includes("UMB-DYN|") ||
    trimmed.includes("UMB-CERT|")
  ) {
    return true;
  }
  if (/^TKT-[A-Z0-9-]+$/i.test(trimmed)) {
    return true;
  }
  if (/UMB-VER-[A-Z0-9-]+/i.test(trimmed)) {
    return true;
  }
  if (/\/verify\/[A-Za-z0-9_-]+/i.test(trimmed)) {
    return true;
  }
  return false;
}

interface CameraQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (code: string) => void;
  title?: string;
  subtitle?: string;
}

export function CameraQrScannerModal({
  isOpen,
  onClose,
  onScanSuccess,
  title = "Pindai Kode QR Kamera",
  subtitle = "Arahkan kamera ke kode QR E-Tiket, Sertifikat, atau Layar Proyektor",
}: CameraQrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scanSuccessTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onScanSuccessRef = useRef(onScanSuccess);
  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess;
  }, [onScanSuccess]);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const isHandlingScanRef = useRef(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [cameraRetryCount, setCameraRetryCount] = useState(0);
  const [manualText, setManualText] = useState("");

  useEffect(() => {
    return () => {
      if (scanSuccessTimeoutRef.current) {
        clearTimeout(scanSuccessTimeoutRef.current);
        scanSuccessTimeoutRef.current = null;
      }
    };
  }, []);

  const playBeep = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch {
      // Non-critical audio feedback
    }
  }, []);

  const handleDetectedCode = useCallback(
    (code: string) => {
      if (isHandlingScanRef.current) return;
      isHandlingScanRef.current = true;
      playBeep();
      setInlineNotice(null);
      setScannedResult(code);
      if (scanSuccessTimeoutRef.current) {
        clearTimeout(scanSuccessTimeoutRef.current);
      }
      scanSuccessTimeoutRef.current = setTimeout(() => {
        onScanSuccessRef.current(code);
        onCloseRef.current();
      }, 650);
    },
    [playBeep]
  );

  useEffect(() => {
    if (!isOpen) {
      setCameraActive(false);
      setScannedResult(null);
      setCameraError(null);
      setInlineNotice(null);
      setManualText("");
      isHandlingScanRef.current = false;
      if (scanSuccessTimeoutRef.current) {
        clearTimeout(scanSuccessTimeoutRef.current);
        scanSuccessTimeoutRef.current = null;
      }
      return;
    }

    isHandlingScanRef.current = false;
    setScannedResult(null);

    let stream: MediaStream | null = null;
    let animFrameId: number | null = null;
    let isMounted = true;
    let lastFrameTime = 0;

    async function startCamera() {
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "Browser tidak mengizinkan akses kamera (pastikan berjalan di HTTPS atau localhost)."
        );
        return;
      }

      try {
        try {
          if (selectedDeviceId) {
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                deviceId: { exact: selectedDeviceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            });
          } else {
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: { ideal: facingMode },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            });
          }
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const vDevices = allDevices.filter((d) => d.kind === "videoinput");
          if (isMounted) setVideoDevices(vDevices);
        } catch {
          // Non-critical device enumeration
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute("playsinline", "true");
          await videoRef.current.play();
          if (isMounted) setCameraActive(true);
        }

        const BarcodeDetectorAPI = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<{ rawValue: string }[]>;
            };
          }
        ).BarcodeDetector;
        const detector = BarcodeDetectorAPI
          ? new BarcodeDetectorAPI({ formats: ["qr_code"] })
          : null;

        const scanLoop = async (timestamp: number) => {
          if (!isMounted || isHandlingScanRef.current) return;

          if (timestamp - lastFrameTime < 85) {
            animFrameId = requestAnimationFrame(scanLoop);
            return;
          }
          lastFrameTime = timestamp;

          const video = videoRef.current;
          const canvas = canvasRef.current;

          if (video && video.readyState >= video.HAVE_ENOUGH_DATA) {
            if (detector) {
              try {
                const barcodes = await detector.detect(video);
                if (barcodes.length > 0 && barcodes[0].rawValue) {
                  handleDetectedCode(barcodes[0].rawValue.trim());
                  return;
                }
              } catch {
                // Fall back to canvas decoding
              }
            }

            if (canvas) {
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                const vw = video.videoWidth;
                const vh = video.videoHeight;

                if (vw > 0 && vh > 0) {
                  const scale = vw > 640 ? 640 / vw : 1;
                  const sw = Math.floor(vw * scale);
                  const sh = Math.floor(vh * scale);
                  canvas.width = sw;
                  canvas.height = sh;
                  ctx.drawImage(video, 0, 0, sw, sh);

                  const fullImageData = ctx.getImageData(0, 0, sw, sh);
                  const fullResult = decodeImageData(fullImageData);
                  if (fullResult) {
                    handleDetectedCode(fullResult);
                    return;
                  }

                  const cropSize = Math.floor(Math.min(sw, sh) * 0.65);
                  const cx = Math.floor((sw - cropSize) / 2);
                  const cy = Math.floor((sh - cropSize) / 2);
                  if (cropSize > 80) {
                    const centerImageData = ctx.getImageData(cx, cy, cropSize, cropSize);
                    const centerResult = decodeImageData(centerImageData);
                    if (centerResult) {
                      handleDetectedCode(centerResult);
                      return;
                    }
                  }
                }
              }
            }
          }

          if (isMounted && !isHandlingScanRef.current) {
            animFrameId = requestAnimationFrame(scanLoop);
          }
        };

        animFrameId = requestAnimationFrame(scanLoop);
      } catch {
        if (isMounted) {
          setCameraError(
            "Izin kamera ditolak atau kamera sedang digunakan aplikasi lain. Anda tetap dapat mengunggah foto QR atau menempelkan kode di bawah."
          );
        }
      }
    }

    startCamera();

    return () => {
      isMounted = false;
      if (animFrameId) cancelAnimationFrame(animFrameId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isOpen, facingMode, selectedDeviceId, cameraRetryCount, handleDetectedCode]);

  const processImageFile = useCallback(
    (file: File) => {
      setInlineNotice(null);
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          if (!ctx) return;

          const scales = [1, 800 / Math.max(img.width, img.height), 400 / Math.max(img.width, img.height)];
          for (const s of scales) {
            const w = Math.max(100, Math.floor(img.width * s));
            const h = Math.floor(img.height * s);
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(img, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const decoded = decodeImageData(imageData);
            if (decoded) {
              handleDetectedCode(decoded);
              return;
            }
          }

          setInlineNotice(
            "Tidak ditemukan kode QR yang terbaca pada gambar tersebut. Pastikan gambar QR terlihat jelas dan tidak terpotong."
          );
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    },
    [handleDetectedCode]
  );

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processImageFile(file);
    e.target.value = "";
  };

  useEffect(() => {
    if (!isOpen) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf("image") !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            processImageFile(blob);
            return;
          }
        }
      }
      const pastedText = e.clipboardData?.getData("text");
      if (pastedText && isRecognizedQrPayload(pastedText)) {
        handleDetectedCode(pastedText.trim());
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [isOpen, processImageFile, handleDetectedCode]);

  if (!isOpen) return null;

  return (
    <ModalShell
      onClose={onClose}
      maxWidthClass="max-w-xl"
      titleId="camera-qr-modal-title"
      badge={
        <span className="pill pill-brand">
          <IconCamera size={13} /> Pemindai Optik QR
        </span>
      }
      title={title}
      subtitle={subtitle}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 well p-2.5">
          {videoDevices.length > 1 ? (
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              aria-label="Pilih perangkat kamera"
              className="field !min-h-[38px] !text-xs flex-1"
            >
              <option value="">Kamera Otomatis ({facingMode === "environment" ? "Belakang" : "Depan"})</option>
              {videoDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Kamera #${idx + 1}`}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs font-semibold text-[#3F4A5A] px-2">
              Mode Kamera: {facingMode === "environment" ? "Kamera Belakang" : "Kamera Depan"}
            </span>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedDeviceId("");
                setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
              }}
              className="btn-glass !min-h-[38px] !px-3 text-xs"
            >
              <IconRefresh size={14} />
              <span>Balik Kamera</span>
            </button>
            <button
              type="button"
              onClick={() => setCameraRetryCount((c) => c + 1)}
              className="btn-glass !min-h-[38px] !px-3 text-xs"
            >
              Muat Ulang
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border-2 border-[#003366]/25 bg-[#071324] aspect-[4/3] flex items-center justify-center">
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            muted
            playsInline
          />
          <canvas ref={canvasRef} className="hidden" />

          {cameraActive && !scannedResult && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <div className="relative h-48 w-48 sm:h-56 sm:w-56 rounded-2xl border-2 border-[#38BDF8] shadow-[0_0_0_9999px_rgba(7,19,36,0.48)]" />
              <div className="mt-3 rounded-full bg-[#071324]/85 px-3.5 py-1 text-[11px] font-semibold text-white border border-white/20">
                Posisikan kode QR di dalam kotak bidik
              </div>
            </div>
          )}

          {scannedResult && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#04250E]/90 p-6 text-center text-white">
              <IconCheckCircle size={36} className="text-[#6EE7B7] mb-2" />
              <div className="text-sm font-bold">Kode QR Berhasil Terbaca</div>
              <div className="mt-1 font-mono-num text-xs text-[#DCFAE5] break-all max-w-md">
                {scannedResult}
              </div>
            </div>
          )}

          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B192C]/95 p-6 text-center text-white">
              <IconAlert size={28} className="text-[#FCD34D] mb-2" />
              <p className="text-xs leading-relaxed max-w-sm text-slate-200">{cameraError}</p>
              <button
                type="button"
                onClick={() => setCameraRetryCount((c) => c + 1)}
                className="btn-primary mt-3 text-xs"
              >
                Coba Aktifkan Kamera Lagi
              </button>
            </div>
          )}
        </div>

        {inlineNotice && (
          <div
            role="alert"
            className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-3.5 py-2.5 text-xs font-semibold text-[#831C1E]"
          >
            {inlineNotice}
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) processImageFile(file);
          }}
          className={`well p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 transition-colors ${
            isDragOver ? "border-[#0056A3] bg-[#DCEBFA]" : ""
          }`}
        >
          <div className="text-xs text-[#3F4A5A]">
            <div className="font-bold text-[#131822]">Pindai dari Gambar / Tangkapan Layar QR</div>
            <div>Unggah file gambar QR atau tekan Ctrl+V untuk menempel gambar.</div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadQrImage}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-glass text-xs shrink-0"
          >
            <IconUpload size={15} />
            <span>Pilih Gambar QR</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = manualText.trim();
            if (!trimmed) {
              setInlineNotice("Masukkan atau tempel teks payload QR terlebih dahulu.");
              return;
            }
            handleDetectedCode(trimmed);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="Atau tempel kode QR / token verifikasi di sini..."
            aria-label="Input manual payload kode QR"
            className="field font-mono-num text-xs flex-1"
          />
          <button type="submit" className="btn-primary text-xs shrink-0">
            <IconQr size={15} />
            <span>Proses Kode</span>
          </button>
        </form>
      </div>
    </ModalShell>
  );
}
