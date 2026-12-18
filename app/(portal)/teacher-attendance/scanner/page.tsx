'use client'

import { privatePhotoUrl } from '@/lib/photo-url'
import { useState, useEffect, useRef, useCallback } from 'react'
import {
  QrCode,
  AlertTriangle,
  Clock,
  Volume2,
  VolumeX,
  Camera,
  ArrowLeft,
  Keyboard,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { Html5Qrcode } from 'html5-qrcode'
import { Button, Card, Badge } from '@/components/ui'

type ScannedStaff = {
  id: number
  staffCode: string
  name: string
  designation: string | null
  photoUrl: string | null
  status: string
  isLate: boolean
  time: string
  alreadyMarked?: boolean
}

export default function TeacherAttendanceScannerPage() {
  const [soundEnabled, setSoundEnabled] = useState(true)

  // Camera scanner states
  const [scanning, setScanning] = useState(false)
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([])
  const [selectedCameraId, setSelectedCameraId] = useState<string>('')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const scannerRef = useRef<Html5Qrcode | null>(null)

  // Last scan feedback state
  const [lastScanned, setLastScanned] = useState<ScannedStaff | null>(null)
  const [scanResultType, setScanResultType] = useState<'success' | 'warning' | 'error' | null>(null)
  const [scanMessage, setScanMessage] = useState<string>('')
  const [flashColor, setFlashColor] = useState<'green' | 'amber' | 'red' | null>(null)

  // Session activity history
  const [sessionLogs, setSessionLogs] = useState<ScannedStaff[]>([])
  const [processing, setProcessing] = useState(false)

  // Manual wedge / barcode input
  const [manualToken, setManualToken] = useState('')

  // Synthesized Web Audio Beeper
  const playBeep = useCallback((type: 'success' | 'warning' | 'error') => {
    if (!soundEnabled || typeof window === 'undefined') return
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)

      if (type === 'success') {
        osc.frequency.setValueAtTime(880, ctx.currentTime) // High A5
        gain.gain.setValueAtTime(0.15, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15)
        osc.start()
        osc.stop(ctx.currentTime + 0.15)
      } else if (type === 'warning') {
        osc.frequency.setValueAtTime(440, ctx.currentTime)
        gain.gain.setValueAtTime(0.2, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25)
        osc.start()
        osc.stop(ctx.currentTime + 0.25)
      } else {
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(180, ctx.currentTime)
        gain.gain.setValueAtTime(0.25, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35)
        osc.start()
        osc.stop(ctx.currentTime + 0.35)
      }
    } catch {
      // Audio autoplay policy ignored
    }
  }, [soundEnabled])

  // Discover available video inputs
  useEffect(() => {
    async function getCameras() {
      try {
        const devices = await Html5Qrcode.getCameras()
        if (devices && devices.length > 0) {
          setCameras(devices)
          // Default to back/environment camera if available
          const backCam = devices.find((d) => d.label.toLowerCase().includes('back'))
          setSelectedCameraId(backCam ? backCam.id : devices[0].id)
        } else {
          setCameraError('No camera found on this device. You may use manual barcode entry.')
        }
      } catch (err) {
        console.error('Camera enumeration error:', err)
        setCameraError('Camera permission denied or camera not supported.')
      }
    }
    getCameras()

    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {})
      }
    }
  }, [])

  // Process a scanned QR token
  const handleTokenScanned = useCallback(
    async (token: string) => {
      if (processing || !token.trim()) return
      setProcessing(true)

      try {
        const res = await fetch('/api/teacher-attendance/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: token.trim() }),
        })

        const data = await res.json()

        if (res.ok) {
          if (data.isDuplicate) {
            playBeep('warning')
            setScanResultType('warning')
            setFlashColor('amber')
            setScanMessage(data.message)
            setLastScanned({
              id: data.staff.id,
              staffCode: data.staff.staffCode,
              name: data.staff.name,
              designation: data.staff.designation,
              photoUrl: data.staff.photoUrl,
              status: data.status,
              isLate: data.status === 'Late',
              time: data.time,
              alreadyMarked: true,
            })
          } else {
            playBeep('success')
            setScanResultType('success')
            setFlashColor('green')
            setScanMessage(data.message)
            const staffInfo: ScannedStaff = {
              id: data.staff.id,
              staffCode: data.staff.staffCode,
              name: data.staff.name,
              designation: data.staff.designation,
              photoUrl: data.staff.photoUrl,
              status: data.status,
              isLate: data.isLate,
              time: data.time,
            }
            setLastScanned(staffInfo)
            setSessionLogs((prev) => [staffInfo, ...prev])
          }
        } else {
          playBeep('error')
          setScanResultType('error')
          setFlashColor('red')
          setScanMessage(data.error || 'Failed to record attendance')
          if (data.staff) {
            setLastScanned({
              id: data.staff.id,
              staffCode: data.staff.staffCode,
              name: data.staff.name,
              designation: data.staff.designation,
              photoUrl: null,
              status: data.staff.status || 'Leave',
              isLate: false,
              time: new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit', hour12: true }),
            })
          }
        }
      } catch (err) {
        console.error('Scan API error:', err)
        playBeep('error')
        setScanResultType('error')
        setFlashColor('red')
        setScanMessage('Server communication error')
      } finally {
        setTimeout(() => {
          setFlashColor(null)
          setProcessing(false)
        }, 1200)
      }
    },
    [processing, playBeep]
  )

  // Start Camera Scanning
  const startCamera = async () => {
    if (!selectedCameraId) return
    setCameraError(null)

    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('teacher-reader')
      }

      const config = {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
      }

      await scannerRef.current.start(
        selectedCameraId,
        config,
        (decodedText) => {
          handleTokenScanned(decodedText)
        },
        () => {
          // Frame rejected (no QR in frame)
        }
      )
      setScanning(true)
    } catch (err) {
      console.error('Failed to start camera:', err)
      setCameraError('Could not start video stream. Check camera permissions.')
      setScanning(false)
    }
  }

  // Stop Camera Scanning
  const stopCamera = async () => {
    if (scannerRef.current && scanning) {
      try {
        await scannerRef.current.stop()
      } catch (err) {
        console.error('Error stopping camera:', err)
      }
      setScanning(false)
    }
  }

  // Manual token submit (for USB Barcode Scanner Wedge or typing)
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualToken.trim()) return
    handleTokenScanned(manualToken.trim())
    setManualToken('')
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card p-5 rounded-card border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/teacher-attendance"
            className="p-2 rounded-[8px] bg-slate-100 hover:bg-slate-200 text-secondary transition-colors"
            aria-label="Back to Staff Register"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-xl font-bold text-foreground">Teacher Gate Scanner</h1>
              <Badge variant="info" className="text-xs">
                Faculty Check-In
              </Badge>
            </div>
            <p className="text-xs text-secondary mt-0.5">
              Live QR badge scanner for teachers, faculty, and administrative staff
            </p>
          </div>
        </div>

        {/* Audio Toggle */}
        <button
          type="button"
          onClick={() => setSoundEnabled((v) => !v)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-[8px] text-xs font-semibold border transition-colors cursor-pointer ${
            soundEnabled
              ? 'bg-success-tint border-emerald-200 text-success'
              : 'bg-slate-100 border-border text-secondary'
          }`}
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          <span>{soundEnabled ? 'Audio Beeper On' : 'Muted'}</span>
        </button>
      </div>

      {/* Main Grid: Viewfinder on Left, Live Card & History on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Camera Viewfinder & Hardware Options */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="p-5 overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <span className="font-heading text-sm font-bold text-foreground flex items-center gap-2">
                <Camera className="w-4 h-4 text-primary" />
                Camera Viewfinder
              </span>
              {scanning && (
                <span className="flex items-center gap-1.5 text-xs text-success font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Live Stream Active
                </span>
              )}
            </div>

            {/* Video Viewport Container */}
            <div
              className={`relative bg-slate-900 rounded-card overflow-hidden min-h-[300px] flex items-center justify-center transition-all ${
                flashColor === 'green'
                  ? 'ring-4 ring-emerald-500 shadow-float'
                  : flashColor === 'amber'
                  ? 'ring-4 ring-amber-500 shadow-float'
                  : flashColor === 'red'
                  ? 'ring-4 ring-rose-500 shadow-float'
                  : ''
              }`}
            >
              <div id="teacher-reader" className="w-full h-full" />

              {!scanning && (
                <div className="text-center p-6 text-white space-y-3 z-10">
                  <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center mx-auto">
                    <QrCode className="w-8 h-8 text-white/80" />
                  </div>
                  <div>
                    <h3 className="font-heading font-semibold text-sm">Camera Offline</h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                      Click Start Camera below to begin scanning faculty and staff identity cards.
                    </p>
                  </div>
                </div>
              )}

              {/* Viewfinder Target Reticle */}
              {scanning && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-56 h-56 border-2 border-indigo-400/80 rounded-2xl relative shadow-float">
                    <div className="absolute top-0 left-0 w-4 h-4 border-t-3 border-l-3 border-white rounded-tl" />
                    <div className="absolute top-0 right-0 w-4 h-4 border-t-3 border-r-3 border-white rounded-tr" />
                    <div className="absolute bottom-0 left-0 w-4 h-4 border-b-3 border-l-3 border-white rounded-bl" />
                    <div className="absolute bottom-0 right-0 w-4 h-4 border-b-3 border-r-3 border-white rounded-br" />
                    <div className="absolute left-0 right-0 top-1/2 h-0.5 bg-rose-500/80 shadow-xs animate-pulse" />
                  </div>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="mt-3 p-3 rounded-[8px] bg-danger-tint border border-rose-200 text-danger text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* Controls Bar */}
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-border">
              {cameras.length > 1 && (
                <select
                  value={selectedCameraId}
                  onChange={(e) => setSelectedCameraId(e.target.value)}
                  disabled={scanning}
                  className="w-full sm:w-auto px-3 py-1.5 text-xs rounded-[8px] border border-border bg-card text-foreground"
                >
                  {cameras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label || `Camera ${c.id.substring(0, 5)}`}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
                {!scanning ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={startCamera}
                    disabled={!selectedCameraId}
                    className="w-full sm:w-auto"
                  >
                    <Camera className="w-4 h-4 mr-1.5" />
                    Start Camera
                  </Button>
                ) : (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={stopCamera}
                    className="w-full sm:w-auto"
                  >
                    Stop Camera
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {/* USB / Barcode Wedge Fallback Input */}
          <Card className="p-4">
            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-muted shrink-0" />
              <input
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Scan with USB barcode reader or enter token..."
                disabled={processing}
                className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted focus:outline-none"
              />
              <Button type="submit" variant="secondary" size="sm" disabled={processing || !manualToken.trim()}>
                Submit
              </Button>
            </form>
          </Card>
        </div>

        {/* Right Column: Live Scan Card & Session History */}
        <div className="lg:col-span-5 space-y-4">
          {/* Active Result Card */}
          <Card className="p-5">
            <h2 className="font-heading text-sm font-bold text-foreground mb-3 flex items-center justify-between">
              <span>Scan Verification Result</span>
              {processing && <RefreshCw className="w-4 h-4 animate-spin text-primary" />}
            </h2>

            {lastScanned ? (
              <div
                className={`p-4 rounded-card border transition-all ${
                  scanResultType === 'success'
                    ? 'bg-success-tint border-emerald-200'
                    : scanResultType === 'warning'
                    ? 'bg-warning-tint border-amber-200'
                    : 'bg-danger-tint border-rose-200'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-14 h-14 rounded-full bg-card border-2 border-border overflow-hidden shrink-0 flex items-center justify-center font-heading font-bold text-lg text-primary shadow-xs">
                    {lastScanned.photoUrl ? (
                      <Image
                        src={privatePhotoUrl(lastScanned.photoUrl)}
                        unoptimized
                        alt={lastScanned.name}
                        width={56}
                        height={56}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      lastScanned.name.charAt(0)
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-heading font-bold text-base text-foreground truncate">
                        {lastScanned.name}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-bold border ${
                          lastScanned.status === 'Present'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : lastScanned.status === 'Late'
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-rose-100 text-rose-800 border-rose-300'
                        }`}
                      >
                        {lastScanned.status}
                      </span>
                    </div>

                    <p className="text-xs text-secondary mt-0.5">
                      {lastScanned.designation || 'Faculty Member'} • Code: {lastScanned.staffCode}
                    </p>

                    <div className="flex items-center gap-2 mt-2 text-xs font-mono text-secondary">
                      <Clock className="w-3.5 h-3.5 text-muted" />
                      <span>Recorded at {lastScanned.time}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-border/60 text-xs font-medium">
                  {scanMessage}
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-muted border border-dashed border-border rounded-card">
                <ShieldCheck className="w-8 h-8 text-muted/60 mx-auto mb-2" />
                <p>Waiting for faculty badge scan...</p>
                <p className="text-[11px] text-muted/80 mt-1">
                  Point camera at the QR code on the back of any faculty ID card.
                </p>
              </div>
            )}
          </Card>

          {/* Session History Log */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-sm font-bold text-foreground">
                Session Check-Ins ({sessionLogs.length})
              </h3>
              {sessionLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSessionLogs([])}
                  className="text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Clear Log
                </button>
              )}
            </div>

            {sessionLogs.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted">
                No faculty members scanned in this session yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {sessionLogs.map((log, index) => (
                  <div
                    key={`${log.id}-${index}`}
                    className="flex items-center justify-between p-2.5 rounded-[8px] bg-slate-50 border border-border text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-primary-tint text-primary font-bold flex items-center justify-center text-xs">
                        {log.name.charAt(0)}
                      </div>
                      <div>
                        <span className="font-semibold text-foreground">{log.name}</span>{' '}
                        <span className="text-secondary font-mono">({log.staffCode})</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold text-xs border ${
                          log.isLate
                            ? 'bg-warning-tint text-amber-800 border-amber-200'
                            : 'bg-success-tint text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {log.status}
                      </span>
                      <span className="text-muted font-mono text-xs">{log.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
