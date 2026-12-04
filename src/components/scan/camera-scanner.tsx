"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Flashlight, Keyboard } from "lucide-react";
import { cn } from "@/lib/utils";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;
const FORMATS = ["code_128", "qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_39", "itf", "data_matrix"];

let audio: AudioContext | null = null;
/** Short beep: high for success, low buzz for a problem. Also vibrates on phones. */
export function feedback(kind: "ok" | "error" | "done") {
  try {
    navigator.vibrate?.(kind === "error" ? [120, 60, 120] : kind === "done" ? [60, 40, 60] : 50);
    audio ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const tones = kind === "error" ? [[220, 0.25]] : kind === "done" ? [[880, 0.08], [1320, 0.12]] : [[1200, 0.08]];
    let t = audio.currentTime;
    for (const [f, d] of tones) {
      const o = audio.createOscillator(); const g = audio.createGain();
      o.type = kind === "error" ? "square" : "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d); t += d + 0.03;
    }
  } catch { /* sound is optional */ }
}

/**
 * Phone camera barcode/QR scanner. Uses the built-in BarcodeDetector where the
 * browser has one (Chrome on Android) and falls back to ZXing (iPhone Safari).
 * A text box below also accepts USB/Bluetooth scanners or typed codes.
 */
export function CameraScanner({ onScan, paused = false, hint = "Point the camera at a barcode or QR code", compact = false }: {
  onScan: (code: string) => void; paused?: boolean; hint?: string; compact?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const last = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const pausedRef = useRef(paused);
  const onScanRef = useRef(onScan);
  const [state, setState] = useState<"idle" | "starting" | "on" | "denied" | "unsupported">("idle");
  const [torch, setTorch] = useState<boolean | null>(null);
  const [manual, setManual] = useState("");
  const [flash, setFlash] = useState(false);

  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { onScanRef.current = onScan; }, [onScan]);

  const emit = useCallback((raw: string) => {
    const code = raw.trim();
    if (!code || pausedRef.current) return;
    const now = Date.now();
    if (code === last.current.code && now - last.current.at < 2000) return; // same code held in view
    last.current = { code, at: now };
    setFlash(true); setTimeout(() => setFlash(false), 180);
    onScanRef.current(code);
  }, []);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setState("idle"); setTorch(null);
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setState("unsupported"); return; }
    setState("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      stream.current = s;
      const v = video.current!;
      v.srcObject = s; v.setAttribute("playsinline", "true"); await v.play();
      const track = s.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorch(caps.torch ? false : null);
      setState("on");
      try { localStorage.setItem("inkot-scan-camera", "1"); } catch {}

      const Native = (window as unknown as { BarcodeDetector?: DetectorCtor & { getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
      const supported = Native?.getSupportedFormats ? await Native.getSupportedFormats().catch(() => []) : [];
      if (Native && supported.includes("code_128") && supported.includes("qr_code")) {
        const det = new Native({ formats: FORMATS.filter((f) => supported.includes(f)) });
        const loop = async () => {
          if (!stream.current) return;
          if (!pausedRef.current && v.readyState >= 2) {
            try { const r = await det.detect(v); if (r[0]?.rawValue) emit(r[0].rawValue); } catch {}
          }
          setTimeout(loop, 120);
        };
        loop();
      } else {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const { DecodeHintType, BarcodeFormat } = await import("@zxing/library");
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE, BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.DATA_MATRIX]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        const controls = await reader.decodeFromVideoElement(v, (res) => { if (res) emit(res.getText()); });
        const prevStop = s.getTracks()[0].stop.bind(s.getTracks()[0]);
        s.getTracks()[0].stop = () => { controls.stop(); prevStop(); };
      }
    } catch (e) {
      const name = (e as { name?: string }).name;
      setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unsupported");
    }
  }, [emit]);

  // Re-open the camera automatically if it was used before on this phone.
  useEffect(() => {
    let auto = false;
    try { auto = localStorage.getItem("inkot-scan-camera") === "1"; } catch {}
    if (auto) start();
    return () => stop();
  }, [start, stop]);

  async function toggleTorch() {
    const track = stream.current?.getVideoTracks()[0];
    if (!track) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch {}
  }

  return (
    <div className="space-y-2">
      <div className={cn("relative overflow-hidden rounded-2xl bg-ink", compact ? "aspect-[16/9]" : "aspect-[4/3]")}>
        <video ref={video} muted playsInline className={cn("size-full object-cover", state !== "on" && "hidden")} />
        {state === "on" && (
          <>
            <div className={cn("pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-flame/80 shadow-[0_0_12px_2px_rgba(255,106,0,.6)]", paused && "opacity-30")} />
            <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-white/40" />
            {flash && <div className="pointer-events-none absolute inset-0 bg-white/30" />}
            {paused && <div className="absolute inset-0 flex items-center justify-center bg-ink/50 text-sm font-semibold text-white">Paused</div>}
            <div className="absolute bottom-2 right-2 flex gap-2">
              {torch !== null && (
                <button type="button" onClick={toggleTorch} aria-label="Torch" className={cn("rounded-full p-2.5", torch ? "bg-white text-ink" : "bg-ink/60 text-white")}><Flashlight className="size-5" /></button>
              )}
              <button type="button" onClick={() => { stop(); try { localStorage.removeItem("inkot-scan-camera"); } catch {} }} aria-label="Turn camera off" className="rounded-full bg-ink/60 p-2.5 text-white"><CameraOff className="size-5" /></button>
            </div>
          </>
        )}
        {state !== "on" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
            {state === "denied" ? (
              <p className="text-sm text-white/80">Camera access was blocked. Allow the camera for this site in your browser settings, then tap below.</p>
            ) : state === "unsupported" ? (
              <p className="text-sm text-white/80">This browser can&apos;t open the camera here. Use Chrome or Safari, or type the code below.</p>
            ) : <p className="text-sm text-white/70">{hint}</p>}
            <button type="button" onClick={start} disabled={state === "starting"} className="btn-accent">
              <Camera className="size-4" />{state === "starting" ? "Opening camera…" : "Start camera"}
            </button>
          </div>
        )}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (manual.trim()) { last.current = { code: "", at: 0 }; emit(manual); setManual(""); } }} className="flex gap-2">
        <div className="relative flex-1">
          <Keyboard className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Type or use a USB scanner"
            autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="go"
            className="w-full rounded-xl border border-line bg-white py-3 pl-9 pr-3 text-base focus:border-ink focus:outline-none" />
        </div>
        <button className="btn-primary px-5">Go</button>
      </form>
    </div>
  );
}
