'use client'

import { privatePhotoUrl } from '@/lib/photo-url'
import { useState, useEffect, useRef, useCallback } from 'react'
import {
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Volume2,
  VolumeX,
  Camera,
  ArrowLeft,
  Keyboard,
  User,
} from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { Html5Qrcode, Html5QrcodeCameraScanConfig } from 'html5-qrcode'

type ScannedStudent = {
  id: number
  studentCode: string
  name: string
  fatherName: string
  rollNumber: number
  class: string
  section: string
  photoUrl: string | null
  status: string
  isLate: boolean
  lateMinutes: number | null
  time: string
  alreadyMarked?: boolean
}

type ClassItem = {
  id: number
  name: string
  sections: { id: number; name: string }[]
}

export default function AttendanceScannerPage() {
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<number | ''>('')
  const [selectedSectionId, setSelectedSectionId] = useState<number | ''>('')
  const [soundEnabled, setSoundEnabled] = useState(true)

  // Camera scanner states
  const [scanning, setScanning] = useState(false)
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([])
  const [selectedCameraId, setSelectedCameraId] = useState<string>('')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const scannerRef = useRef<Html5Qrcode | null>(null)

  // Last scan feedback state
  const [lastScanned, setLastScanned] = useState<ScannedStudent | null>(null)
  const [scanResultType, setScanResultType] = useState<'success' | 'warning' | 'error' | null>(null)
  const [scanMessage, setScanMessage] = useState<string>('')
  const [flashColor, setFlashColor] = useState<'green' | 'amber' | 'red' | null>(null)

  // Session activity history
  const [sessionLogs, setSessionLogs] = useState<ScannedStudent[]>([])
  const [processing, setProcessing] = useState(false)

  // Manual wedge input
  const [manualToken, setManualToken] = useState('')

  // Synthesized Web Audio Beeper
  const playBeep = useCallback((type: 'success' | 'warning' | 'error') => {
    if (!soundEnabled || typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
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

  // Load Classes & Sections
  useEffect(() => {
    async function loadAcademic() {
      try {
        const res = await fetch('/api/classes')
        if (res.ok) {
          const { classes: classList }: { classes: ClassItem[] } = await res.json()
          setClasses(classList)
          setSelectedClassId(classList[0]?.id ?? '')
          setSelectedSectionId(classList[0]?.sections[0]?.id ?? '')
        }
      } catch (err) {
        console.error(err)
      }
    }
    loadAcademic()
  }, [])

  // Process Scanned Token
  const processQrToken = useCallback(async (token: string) => {
    if (!token || processing) return
    setProcessing(true)

    try {
      const res = await fetch('/api/attendance/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token.trim(),
          sectionId: selectedSectionId || undefined,
        }),
      })

      const data = await res.json()

      if (res.ok) {
        const studentInfo: ScannedStudent = {
          id: data.student.id,
          studentCode: data.student.studentCode,
          name: data.student.name,
          fatherName: data.student.fatherName,
          rollNumber: data.student.rollNumber,
          class: data.student.class,
          section: data.student.section,
          photoUrl: data.student.photoUrl,
          status: data.record.status,
          isLate: data.isLate || data.record.isLate,
          lateMinutes: data.lateMinutes || data.record.lateMinutes,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          alreadyMarked: data.alreadyMarked,
        }

        setLastScanned(studentInfo)

        if (data.alreadyMarked) {
          setScanResultType('warning')
          setScanMessage(data.message || 'Already marked today')
          setFlashColor('amber')
          playBeep('warning')
        } else {
          setScanResultType('success')
          setScanMessage(data.message || 'Marked successfully')
          setFlashColor('green')
          playBeep('success')
          setSessionLogs((prev) => [studentInfo, ...prev])
        }
      } else {
        setScanResultType('error')
        setScanMessage(data.error || 'Invalid or unrecognized QR token')
        setFlashColor('red')
        playBeep('error')
      }
    } catch {
      setScanResultType('error')
      setScanMessage('Network error processing scan')
      setFlashColor('red')
      playBeep('error')
    } finally {
      setTimeout(() => {
        setFlashColor(null)
      }, 700)

      setTimeout(() => {
        setProcessing(false)
      }, 1200) // 1.2s debounce to prevent double reads
    }
  }, [processing, selectedSectionId, playBeep])

  // Initialize Cameras
  useEffect(() => {
    Html5Qrcode.getCameras()
      .then((devices) => {
        if (devices && devices.length > 0) {
          setCameras(devices)
          // Prefer back / environment camera on phones
          const backCam = devices.find((d) => d.label.toLowerCase().includes('back') || d.label.toLowerCase().includes('environment'))
          setSelectedCameraId(backCam ? backCam.id : devices[0].id)
        } else {
          setCameraError('No video camera detected on this device.')
        }
      })
      .catch((err) => {
        console.warn('Camera permission or detection error:', err)
        setCameraError('Please allow camera permissions to use the live QR scanner.')
      })

    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(console.error)
      }
    }
  }, [])

  // Start Camera Scanning
  const startScanning = useCallback(async () => {
    if (!selectedCameraId) return
    setCameraError(null)

    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('qr-reader-viewport')
      }

      if (scannerRef.current.isScanning) {
        await scannerRef.current.stop()
      }

      const config: Html5QrcodeCameraScanConfig = {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
      }

      await scannerRef.current.start(
        selectedCameraId,
        config,
        (decodedText) => {
          processQrToken(decodedText)
        },
        () => {
          // Frame scan error ignored
        }
      )

      setScanning(true)
    } catch (err) {
      console.error('Failed to start scanner:', err)
      setCameraError('Failed to start camera feed. Please verify camera permissions.')
      setScanning(false)
    }
  }, [selectedCameraId, processQrToken])

  // Stop Camera Scanning
  const stopScanning = async () => {
    if (scannerRef.current && scannerRef.current.isScanning) {
      try {
        await scannerRef.current.stop()
      } catch (err) {
        console.error(err)
      }
    }
    setScanning(false)
  }

  // Handle manual input
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualToken.trim()) return
    processQrToken(manualToken.trim())
    setManualToken('')
  }

  const selectedClass = classes.find((c) => c.id === selectedClassId)

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/attendance"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">QR Attendance Scanner</h1>
            <p className="text-sm text-slate-500">Scan student ID card tokens for real-time attendance marking</p>
          </div>
        </div>

        {/* Audio Toggle & Academic Selector */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2.5 rounded-xl border transition-all ${
              soundEnabled
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-slate-100 border-slate-200 text-slate-400'
            }`}
            title={soundEnabled ? 'Sound alerts enabled' : 'Muted'}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          {/* Class Select */}
          <select
            value={selectedClassId}
            onChange={(e) => {
              const cid = Number(e.target.value)
              setSelectedClassId(cid)
              const cls = classes.find((c) => c.id === cid)
              if (cls && cls.sections.length > 0) {
                setSelectedSectionId(cls.sections[0].id)
              } else {
                setSelectedSectionId('')
              }
            }}
            className="border border-slate-200 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 bg-white"
          >
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                Class: {cls.name}
              </option>
            ))}
          </select>

          {/* Section Select */}
          <select
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(Number(e.target.value))}
            className="border border-slate-200 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 bg-white"
          >
            <option value="">All Sections (Any)</option>
            {selectedClass?.sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                Section: {sec.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Camera Viewport & Controls (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div
            className={`relative bg-slate-950 rounded-3xl overflow-hidden border-2 transition-all duration-300 shadow-md ${
              flashColor === 'green'
                ? 'border-emerald-500 ring-4 ring-emerald-500/30'
                : flashColor === 'amber'
                ? 'border-amber-500 ring-4 ring-amber-500/30'
                : flashColor === 'red'
                ? 'border-rose-500 ring-4 ring-rose-500/30 animate-shake'
                : 'border-slate-800'
            }`}
          >
            {/* Camera Viewport target */}
            <div
              id="qr-reader-viewport"
              className="w-full aspect-square md:aspect-4/3 max-h-[460px] bg-slate-900 object-cover flex items-center justify-center text-slate-500"
            >
              {!scanning && (
                <div className="text-center p-6 space-y-3">
                  <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto text-indigo-400">
                    <Camera className="w-8 h-8" />
                  </div>
                  <p className="text-sm text-slate-400">Camera preview is paused.</p>
                  <button
                    onClick={startScanning}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-sm font-medium transition-all shadow-sm"
                  >
                    Start Camera
                  </button>
                </div>
              )}
            </div>

            {/* Target Reticle Overlay */}
            {scanning && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-56 h-56 border-2 border-indigo-400/80 rounded-2xl relative">
                  <div className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-indigo-400 -mt-1 -ml-1 rounded-tl" />
                  <div className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-indigo-400 -mt-1 -mr-1 rounded-tr" />
                  <div className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-indigo-400 -mb-1 -ml-1 rounded-bl" />
                  <div className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-indigo-400 -mb-1 -mr-1 rounded-br" />
                  {/* Scanning Laser Line */}
                  <div className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-pulse top-1/2" />
                </div>
              </div>
            )}

            {/* Camera Controls Bar */}
            <div className="p-4 bg-slate-900/90 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    scanning ? 'bg-emerald-500 animate-pulse' : 'bg-slate-500'
                  }`}
                />
                <span>{scanning ? 'Live Scanning Active' : 'Scanner Ready'}</span>
              </div>

              <div className="flex items-center gap-2">
                {cameras.length > 1 && (
                  <select
                    value={selectedCameraId}
                    onChange={(e) => setSelectedCameraId(e.target.value)}
                    className="bg-slate-800 border border-slate-700 text-slate-200 rounded-lg px-2 py-1 text-xs"
                  >
                    {cameras.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label || `Camera ${c.id.substring(0, 5)}`}
                      </option>
                    ))}
                  </select>
                )}

                {scanning ? (
                  <button
                    onClick={stopScanning}
                    className="bg-rose-600/80 hover:bg-rose-600 text-white px-3 py-1 rounded-lg font-medium transition-colors"
                  >
                    Pause
                  </button>
                ) : (
                  <button
                    onClick={startScanning}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1 rounded-lg font-medium transition-colors"
                  >
                    Resume
                  </button>
                )}
              </div>
            </div>
          </div>

          {cameraError && (
            <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-sm flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{cameraError}</span>
            </div>
          )}

          {/* Manual / USB Wedge Input Fallback */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <div className="p-2 text-slate-400">
                <Keyboard className="w-5 h-5" />
              </div>
              <input
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Barcode scanner wedge input / paste token..."
                className="flex-1 text-sm bg-transparent border-0 focus:ring-0 text-slate-800 placeholder-slate-400"
              />
              <button
                type="submit"
                disabled={!manualToken.trim() || processing}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all disabled:opacity-50"
              >
                Scan Token
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Instant Student Card & Activity Log (5 Cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Last Scanned Student Badge */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm min-h-[220px] flex flex-col justify-center">
            {lastScanned ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                      scanResultType === 'success'
                        ? 'bg-emerald-100 text-emerald-800'
                        : scanResultType === 'warning'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {scanResultType === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                    {scanResultType === 'warning' && <Clock className="w-4 h-4 text-amber-600" />}
                    {scanResultType === 'error' && <AlertTriangle className="w-4 h-4 text-rose-600" />}
                    {scanMessage}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">{lastScanned.time}</span>
                </div>

                <div className="flex items-center gap-4 pt-1">
                  <div className="w-16 h-16 rounded-2xl bg-indigo-50 border-2 border-indigo-100 flex items-center justify-center font-bold text-2xl text-indigo-700 overflow-hidden shrink-0 shadow-xs">
                    {lastScanned.photoUrl ? (
                      <Image
                        src={privatePhotoUrl(lastScanned.photoUrl)}
                        unoptimized
                        alt={lastScanned.name}
                        width={64}
                        height={64}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      lastScanned.name.charAt(0)
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-800">{lastScanned.name}</h3>
                      <span className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded-md text-slate-700 font-bold">
                        Roll #{lastScanned.rollNumber}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">S/O {lastScanned.fatherName}</div>
                    <div className="text-xs text-indigo-600 font-semibold mt-1">
                      {lastScanned.class} - {lastScanned.section}
                    </div>
                  </div>
                </div>

                {lastScanned.isLate && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-xs text-amber-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Arrived after cutoff. Marked <strong>Late ({lastScanned.lateMinutes} mins)</strong>.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-8 text-slate-400 space-y-2">
                <QrCode className="w-10 h-10 mx-auto text-slate-300 stroke-[1.5]" />
                <div className="font-medium text-slate-600">Waiting for QR Code...</div>
                <div className="text-xs text-slate-400 max-w-xs mx-auto">
                  Hold a student ID card in front of the camera to automatically mark attendance.
                </div>
              </div>
            )}
          </div>

          {/* Session Activity Feed */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-slate-400" />
                <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Live Session Activity ({sessionLogs.length})
                </h4>
              </div>
              {sessionLogs.length > 0 && (
                <button
                  onClick={() => setSessionLogs([])}
                  className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
                >
                  Clear Feed
                </button>
              )}
            </div>

            {sessionLogs.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400">
                No students scanned in this session yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {sessionLogs.map((log, index) => (
                  <div
                    key={`${log.id}-${index}`}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-full bg-primary-tint text-primary font-bold flex items-center justify-center text-xs">
                        {log.name.charAt(0)}
                      </div>
                      <div>
                        <span className="font-semibold text-foreground">{log.name}</span>{' '}
                        <span className="text-secondary font-mono">(#{log.rollNumber})</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold text-xs ${
                          log.isLate ? 'bg-warning-tint text-amber-800' : 'bg-success-tint text-emerald-800'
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
          </div>
        </div>
      </div>
    </div>
  )
}
