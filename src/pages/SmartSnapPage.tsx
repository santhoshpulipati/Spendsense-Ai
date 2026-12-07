import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  CloudUpload,
  FileImage,
  Loader2,
  Receipt,
  RefreshCw,
  RotateCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { Modal } from '../components/common/Modal';
import { ErrorBanner } from '../components/common/StateFeedback';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { FormField, SelectInput, TextAreaInput, TextInput } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import {
  findPotentialDuplicateTransaction,
  formatFileSize,
  prepareReceiptImage,
  scanReceiptWithSmartSnap,
  uploadOptionalReceiptToStorage,
  type PreparedReceiptImage,
} from '../services/smartSnapService';
import type {
  AppRoute,
  DataMode,
  SmartSnapScanResult,
  Transaction,
  TransactionCategory,
  TransactionInput,
  TransactionType,
} from '../types/finance';
import { validateTransactionInput } from '../utils/financeAnalytics';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  SCHEMA_LIMITS,
  formatCurrency,
  formatDisplayDate,
  getTodayIsoDate,
} from '../utils/formatters';

interface SmartSnapPageProps {
  dataMode: DataMode;
  transactions: Transaction[];
  mutating: boolean;
  onSaveTransaction: (input: TransactionInput) => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

interface SavedSessionItem {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: TransactionCategory;
  date: string;
  storageArchived: boolean;
}

const IMAGE_CATEGORY_LABELS: Record<SmartSnapScanResult['imageCategory'], string> = {
  receipt: 'Store / Merchant Receipt',
  upi_screenshot: 'UPI / Payment Screenshot',
  invoice: 'Invoice / GST Bill',
  bank_slip: 'Transaction Slip',
  not_a_receipt: 'Unrecognized Document',
};

export function SmartSnapPage({
  dataMode,
  transactions,
  mutating,
  onSaveTransaction,
  onNavigate,
}: SmartSnapPageProps) {
  const { user } = useAuth();
  const isAuthenticatedLive = Boolean(dataMode === 'live' && user && !user.isAnonymous);

  // Hidden file inputs for desktop upload and mobile native camera capture
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  // Live webcam / camera capture modal refs & state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Raw file & prepared preview state
  const [rawSourceFile, setRawSourceFile] = useState<File | Blob | null>(null);
  const [rawFileName, setRawFileName] = useState<string>('receipt.jpg');
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [preparedImage, setPreparedImage] = useState<PreparedReceiptImage | null>(null);
  const [preparingImage, setPreparingImage] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Scanning state
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<SmartSnapScanResult | null>(null);
  const scanLockRef = useRef(false);

  // Editable confirmation form state (never auto-saved)
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [merchantTitle, setMerchantTitle] = useState('');
  const [category, setCategory] = useState<TransactionCategory>('Dining & Groceries');
  const [note, setNote] = useState('');
  const [archiveToStorage, setArchiveToStorage] = useState(false);
  const [duplicateAcknowledged, setDuplicateAcknowledged] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveLockRef = useRef(false);

  // Track already-saved receipt fingerprints in this session to prevent accidental double-saves
  const [savedFingerprints, setSavedFingerprints] = useState<Set<string>>(new Set());
  const [savedNotice, setSavedNotice] = useState<{
    title: string;
    amount: number;
    type: TransactionType;
    category: TransactionCategory;
    storageWarning?: string;
    storageArchived?: boolean;
  } | null>(null);
  const [sessionHistory, setSessionHistory] = useState<SavedSessionItem[]>([]);

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  // Stop active camera tracks cleanly
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => stopCameraStream();
  }, [stopCameraStream]);

  // Load and prepare image preview whenever source file or rotation changes
  const loadPreparedImage = useCallback(
    async (source: File | Blob, fileName: string, nextRotation: number) => {
      setPreparingImage(true);
      setScanError(null);
      setSaveError(null);
      setSavedNotice(null);
      try {
        const prepared = await prepareReceiptImage(source, {
          fileName,
          rotationDeg: nextRotation,
        });
        setPreparedImage(prepared);
        setScanResult(null);
        setFieldErrors({});
        setDuplicateAcknowledged(false);
      } catch (err) {
        setPreparedImage(null);
        setScanResult(null);
        setScanError(
          err instanceof Error
            ? err.message
            : 'Unsupported or unreadable image file. Please select a JPG, JPEG, PNG, or WEBP image.'
        );
      } finally {
        setPreparingImage(false);
      }
    },
    []
  );

  const handleSelectedFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      setRawSourceFile(file);
      setRawFileName(file.name || 'receipt-image.jpg');
      setRotationDeg(0);
      await loadPreparedImage(file, file.name || 'receipt-image.jpg', 0);
    },
    [loadPreparedImage]
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void handleSelectedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    void handleSelectedFile(file);
  };

  const handleRotateImage = () => {
    if (!rawSourceFile || scanning || preparingImage) return;
    const nextRot = (rotationDeg + 90) % 360;
    setRotationDeg(nextRot);
    void loadPreparedImage(rawSourceFile, rawFileName, nextRot);
  };

  const handleClearImage = () => {
    setRawSourceFile(null);
    setPreparedImage(null);
    setRotationDeg(0);
    setScanResult(null);
    setScanError(null);
    setSaveError(null);
    setFieldErrors({});
    setDuplicateAcknowledged(false);
  };

  // Start live camera viewfinder; fallback to native camera file picker on unsupported browsers
  const handleTakePhotoClick = async () => {
    setScanError(null);
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: coarse)').matches;

    const hasMediaDevices =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

    // On mobile touch devices, native camera capture is instant and supports autofocus/HDR
    if (isCoarsePointer || !hasMediaDevices) {
      mobileCameraInputRef.current?.click();
      return;
    }

    setCameraModalOpen(true);
    setCameraStarting(true);
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setCameraError(
        'Camera permission was denied or no camera was detected. You can still use your device camera picker or upload a receipt image.'
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const handleCloseCameraModal = () => {
    stopCameraStream();
    setCameraModalOpen(false);
    setCameraError(null);
  };

  const handleCaptureFrameFromCamera = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera preview is not ready yet. Please wait a second and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
    );
    stopCameraStream();
    setCameraModalOpen(false);

    if (!blob) {
      setScanError('Could not capture photo from camera. Please retry or upload an image.');
      return;
    }

    const captureName = `smartsnap-camera-${Date.now()}.jpg`;
    setRawSourceFile(blob);
    setRawFileName(captureName);
    setRotationDeg(0);
    await loadPreparedImage(blob, captureName, 0);
  };

  // Populate editable confirmation form strictly from validated Gemini output (never inventing missing amounts)
  const applyScanResultToForm = useCallback((result: SmartSnapScanResult) => {
    const nextType: TransactionType = result.transactionType === 'income' ? 'income' : 'expense';
    const allowedList = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const matchedCat = allowedList.includes(result.category as never)
      ? result.category
      : allowedList[allowedList.length - 1];

    setType(nextType);
    setCategory(matchedCat);
    setAmount(result.amountReadable && result.amount !== null ? String(result.amount) : '');
    setDate(result.dateReadable && result.date ? result.date : getTodayIsoDate());

    const cleanTitle = (result.description || result.merchantOrSender || '')
      .trim()
      .slice(0, SCHEMA_LIMITS.titleMax);
    setMerchantTitle(cleanTitle);

    const parts: string[] = [];
    if (
      result.merchantOrSender &&
      cleanTitle.toLowerCase() !== result.merchantOrSender.toLowerCase()
    ) {
      parts.push(`Merchant: ${result.merchantOrSender}`);
    }
    if (result.noteSuggestion) {
      parts.push(result.noteSuggestion);
    }
    parts.push('Scanned via SmartSnap AI');
    setNote(parts.join(' · ').slice(0, SCHEMA_LIMITS.noteMax));

    setDuplicateAcknowledged(false);
    setSaveError(null);

    const nextFieldErrors: Record<string, string> = {};
    if (!result.amountReadable) {
      nextFieldErrors.amount =
        'Amount was missing or unreadable on the image. Please enter the INR (₹) amount before saving.';
    }
    if (!cleanTitle) {
      nextFieldErrors.title = 'Please enter a merchant or short transaction description.';
    }
    setFieldErrors(nextFieldErrors);
  }, []);

  // Run server-side Gemini Vision receipt scan
  const handleRunScan = async () => {
    if (!preparedImage || scanning || scanLockRef.current) return;
    scanLockRef.current = true;
    setScanning(true);
    setScanError(null);
    setSaveError(null);
    setSavedNotice(null);

    try {
      const result = await scanReceiptWithSmartSnap({
        image: preparedImage,
        dataMode,
      });
      setScanResult(result);
      applyScanResultToForm(result);
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : 'SmartSnap AI could not scan this image right now. Please retry.'
      );
    } finally {
      scanLockRef.current = false;
      setScanning(false);
    }
  };

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.includes(category as never)) {
      setCategory(nextList[0]);
    }
    setDuplicateAcknowledged(false);
  };

  // Live duplicate check against existing recorded transactions
  const parsedAmount = useMemo(() => {
    const trimmed = amount.trim();
    if (!trimmed) return NaN;
    return Number(trimmed);
  }, [amount]);

  const duplicateMatch = useMemo(() => {
    if (!scanResult || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return null;
    return findPotentialDuplicateTransaction(
      {
        type,
        amount: parsedAmount,
        date,
        title: merchantTitle.trim(),
        category,
      },
      transactions
    );
  }, [scanResult, type, parsedAmount, date, merchantTitle, category, transactions]);

  const alreadySavedThisImage = Boolean(
    preparedImage && savedFingerprints.has(preparedImage.fingerprint)
  );

  const needsDuplicateAck = Boolean(duplicateMatch || alreadySavedThisImage);

  // Confirm & save validated transaction to Cloud Firestore (or preview state)
  const handleConfirmSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || mutating || saveLockRef.current) return;
    setSaveError(null);

    const payload: TransactionInput = {
      type,
      title: merchantTitle.trim(),
      category,
      amount: parsedAmount,
      date,
      note: note.trim(),
    };

    const validation = validateTransactionInput(payload);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    if (needsDuplicateAck && !duplicateAcknowledged) {
      setSaveError(
        'Please confirm the duplicate check box before saving this transaction.'
      );
      return;
    }

    setFieldErrors({});
    saveLockRef.current = true;
    setSaving(true);

    try {
      await onSaveTransaction(payload);

      let storageArchived = false;
      let storageWarning: string | undefined;

      if (archiveToStorage && isAuthenticatedLive && user && preparedImage) {
        const storageRes = await uploadOptionalReceiptToStorage(user.uid, preparedImage);
        storageArchived = storageRes.uploaded;
        storageWarning = storageRes.warning;
      }

      if (preparedImage) {
        setSavedFingerprints((prev) => {
          const next = new Set(prev);
          next.add(preparedImage.fingerprint);
          return next;
        });
      }

      setSessionHistory((prev) => [
        {
          id: `snap-${Date.now()}`,
          title: payload.title,
          amount: payload.amount,
          type: payload.type,
          category: payload.category,
          date: payload.date,
          storageArchived,
        },
        ...prev.slice(0, 5),
      ]);

      setSavedNotice({
        title: payload.title,
        amount: payload.amount,
        type: payload.type,
        category: payload.category,
        storageArchived,
        storageWarning,
      });

      // Reset current scanner workspace so user cannot accidentally resubmit the same receipt
      setRawSourceFile(null);
      setPreparedImage(null);
      setScanResult(null);
      setRotationDeg(0);
      setDuplicateAcknowledged(false);
      setArchiveToStorage(false);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Could not save the confirmed transaction. Please verify the fields and retry.'
      );
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
            <span>SmartSnap AI</span>
            <span aria-hidden="true">·</span>
            <span>Receipt &amp; UPI Scanner</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">INR (₹)</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            SmartSnap – AI Receipt &amp; Transaction Scanner
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] max-w-2xl leading-relaxed">
            Snap a photo or upload a bill, GST invoice, or UPI payment screenshot. Review and edit
            every extracted detail before saving to your SpendSense AI ledger.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('transactions')}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            View Ledger
          </Button>
        </div>
      </div>

      {/* Mode Notice in Sample Preview */}
      {dataMode === 'sample' && (
        <div className="rounded-xl border border-violet-200 dark:border-[#8B5CF6]/25 bg-violet-50/70 dark:bg-[#8B5CF6]/[0.08] px-4 py-3 text-xs text-violet-900 dark:text-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <span>
            You are testing SmartSnap AI in demo preview mode. Confirmed scans update the preview
            workspace locally—sign in to save directly to your private Cloud Firestore account.
          </span>
        </div>
      )}

      {/* Post-Save Success Confirmation Banner */}
      {savedNotice && (
        <Card
          padding="sm"
          className="border-emerald-300 dark:border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-500/[0.08]"
          role="status"
          aria-live="polite"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <CheckCircle2
                className="w-5 h-5 text-emerald-600 dark:text-[#22C55E] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-semibold text-emerald-950 dark:text-white">
                  Transaction confirmed and saved
                </p>
                <p className="text-xs text-emerald-800 dark:text-emerald-200/90 leading-relaxed">
                  Recorded{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {formatCurrency(savedNotice.amount, 'INR')}
                  </span>{' '}
                  ({savedNotice.type}) for <span className="font-medium">{savedNotice.title}</span>{' '}
                  under {savedNotice.category}. Your balance, budgets, and charts are updated.
                </p>
                {savedNotice.storageArchived && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    Receipt image copy archived privately in Firebase Storage.
                  </p>
                )}
                {savedNotice.storageWarning && (
                  <p className="text-[11px] text-amber-800 dark:text-amber-200">
                    {savedNotice.storageWarning}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('overview')}
              >
                Dashboard
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onNavigate('transactions')}
              >
                Open Transactions
              </Button>
              <button
                type="button"
                onClick={() => setSavedNotice(null)}
                aria-label="Dismiss saved notice"
                className="p-2 rounded-lg text-emerald-700 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-white/[0.08] min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Global Scan Error Banner */}
      {scanError && (
        <ErrorBanner message={scanError} onDismiss={() => setScanError(null)} />
      )}

      {/* Hidden File Inputs */}
      <input
        ref={uploadInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Upload receipt image"
      />
      <input
        ref={mobileCameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Take receipt photo with camera"
      />

      {/* Main 2-Column Responsive Scanner & Confirmation Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Capture Controls & Image Preview */}
        <div className="xl:col-span-5 space-y-5">
          <Card>
            <CardHeader
              title="1. Capture or Upload Receipt"
              description="Supports JPG, JPEG, PNG, and WEBP receipts, GST invoices, or UPI screenshots."
            />

            {/* Primary Capture Actions */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={scanning || preparingImage}
                onClick={() => void handleTakePhotoClick()}
                leftIcon={<Camera className="w-4 h-4" aria-hidden="true" />}
              >
                Take Photo
              </Button>
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                disabled={scanning || preparingImage}
                onClick={() => uploadInputRef.current?.click()}
                leftIcon={<Upload className="w-4 h-4" aria-hidden="true" />}
              >
                Upload Image
              </Button>
            </div>

            {/* Image Preview or Dropzone */}
            <div className="mt-5">
              {!preparedImage ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => uploadInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      uploadInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  aria-label="Drop receipt image here or click to upload"
                  className={`rounded-xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors cursor-pointer ${
                    dragActive
                      ? 'border-[#8B5CF6] bg-violet-50/70 dark:bg-[#8B5CF6]/10'
                      : 'border-slate-300 dark:border-white/[0.12] bg-slate-50/70 dark:bg-[#0B1020]/80 hover:border-[#8B5CF6]/60'
                  }`}
                >
                  {preparingImage ? (
                    <div className="py-6 flex flex-col items-center gap-3">
                      <Loader2
                        className="w-7 h-7 text-[#8B5CF6] animate-spin"
                        aria-hidden="true"
                      />
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        Preparing receipt preview...
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 py-3">
                      <div className="w-12 h-12 rounded-xl bg-violet-100 dark:bg-[#8B5CF6]/15 text-violet-700 dark:text-[#A78BFA] mx-auto flex items-center justify-center">
                        <FileImage className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Drop a receipt photo here, or tap to browse
                        </p>
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                          JPG, JPEG, PNG, or WEBP · Up to 12 MB · Crisp lighting improves accuracy
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Preview Container */}
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-white/[0.1] bg-slate-100 dark:bg-[#0B1020]">
                    <img
                      src={preparedImage.previewDataUrl}
                      alt={`Receipt preview: ${preparedImage.fileName}`}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[420px] object-contain mx-auto block"
                    />

                    {/* Scanning Overlay */}
                    {scanning && (
                      <div
                        className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center gap-3"
                        role="status"
                        aria-live="polite"
                      >
                        <div className="w-12 h-12 rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/50 flex items-center justify-center">
                          <Loader2
                            className="w-6 h-6 text-[#A78BFA] animate-spin"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-white">
                            Analyzing receipt with SmartSnap AI...
                          </p>
                          <p className="text-xs text-slate-300">
                            Extracting amount in INR (₹), merchant, date, and category
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Clean Metadata Row (No Pills) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                    <span className="truncate max-w-[200px] sm:max-w-[240px]" title={preparedImage.fileName}>
                      {preparedImage.fileName}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {preparedImage.width}×{preparedImage.height} · {formatFileSize(preparedImage.byteSize)}
                    </span>
                  </div>

                  {/* Image Utility Actions + Scan CTA */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={scanning || preparingImage}
                      onClick={handleRotateImage}
                      leftIcon={<RotateCw className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Rotate 90°
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={scanning || preparingImage}
                      onClick={handleClearImage}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Remove
                    </Button>
                  </div>

                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    disabled={scanning || preparingImage}
                    onClick={() => void handleRunScan()}
                    leftIcon={
                      scanning ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : scanResult ? (
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ScanLine className="w-4 h-4" aria-hidden="true" />
                      )
                    }
                  >
                    {scanning
                      ? 'Scanning Receipt...'
                      : scanResult
                      ? 'Retry AI Scan'
                      : 'Scan with SmartSnap AI'}
                  </Button>
                </div>
              )}
            </div>

            {/* Privacy & Security Assurance */}
            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-white/[0.07] flex items-start gap-2.5 text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
              <ShieldCheck
                className="w-4 h-4 text-emerald-600 dark:text-[#22C55E] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p>
                Images are analyzed securely on the SpendSense server. SmartSnap AI never requests
                or stores bank passwords, OTPs, UPI PINs, or card numbers.
              </p>
            </div>
          </Card>

          {/* Session Saved Scans Summary */}
          {sessionHistory.length > 0 && (
            <Card padding="sm">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/[0.07]">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Saved This Session ({sessionHistory.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('transactions')}
                  className="text-xs font-medium text-violet-700 dark:text-[#A78BFA] hover:underline"
                >
                  View all
                </button>
              </div>
              <ul className="divide-y divide-slate-200 dark:divide-white/[0.06] mt-1">
                {sessionHistory.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        {item.category} · {formatDisplayDate(item.date)}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums shrink-0 ${
                        item.type === 'income'
                          ? 'text-emerald-600 dark:text-[#22C55E]'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {item.type === 'income' ? '+' : '-'}
                      {formatCurrency(item.amount, 'INR')}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {/* Right Column: Review & Confirm Extracted Transaction */}
        <div className="xl:col-span-7">
          {!scanResult ? (
            <Card className="min-h-[380px] flex flex-col justify-between">
              <div className="space-y-6">
                <CardHeader
                  title="2. Review & Confirm Details"
                  description="SmartSnap never saves transactions automatically. You always review and confirm before saving."
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.07] space-y-2">
                    <p className="text-xs font-mono text-violet-700 dark:text-[#A78BFA]">01</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Capture Receipt
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                      Take a clear photo of any paper receipt, GST invoice, or upload a UPI payment
                      screenshot.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.07] space-y-2">
                    <p className="text-xs font-mono text-violet-700 dark:text-[#A78BFA]">02</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Verify INR Details
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                      Gemini extracts type, amount in INR (₹), date, merchant, and category into an
                      editable form.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.07] space-y-2">
                    <p className="text-xs font-mono text-violet-700 dark:text-[#A78BFA]">03</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Confirm &amp; Sync
                    </p>
                    <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                      Duplicate checks protect your ledger, and saving updates your dashboard and
                      budgets instantly.
                    </p>
                  </div>
                </div>

                {preparedImage && !scanning && (
                  <div className="rounded-xl border border-violet-200 dark:border-[#8B5CF6]/30 bg-violet-50/70 dark:bg-[#8B5CF6]/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Receipt
                        className="w-5 h-5 text-violet-700 dark:text-[#A78BFA] shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Receipt image ready to scan
                        </p>
                        <p className="text-xs text-slate-600 dark:text-[#CBD5E1]">
                          Click &ldquo;Scan with SmartSnap AI&rdquo; to extract transaction details.
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleRunScan()}
                      leftIcon={<ScanLine className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Scan Now
                    </Button>
                  </div>
                )}
              </div>

              <div className="mt-8 pt-4 border-t border-slate-200 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                <span>Works with Indian ₹ bills, GPay, PhonePe, Paytm, Swiggy, Zomato, and invoices.</span>
              </div>
            </Card>
          ) : (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/[0.08]">
                <div className="space-y-1 min-w-0">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    2. Review &amp; Confirm Extracted Transaction
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                    <span>{IMAGE_CATEGORY_LABELS[scanResult.imageCategory]}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Confidence:{' '}
                      <strong className="font-medium text-slate-800 dark:text-[#E2E8F0] capitalize">
                        {scanResult.confidence}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">INR (₹)</span>
                  </div>
                </div>
                <Badge
                  tone={
                    !scanResult.isReadable || !scanResult.amountReadable
                      ? 'rose'
                      : scanResult.confidence === 'high'
                      ? 'green'
                      : 'amber'
                  }
                >
                  {!scanResult.isReadable
                    ? 'Needs Rescan'
                    : !scanResult.amountReadable
                    ? 'Verify Amount'
                    : scanResult.confidence === 'high'
                    ? 'Ready to Confirm'
                    : 'Review Carefully'}
                </Badge>
              </div>

              {/* Blurry / Unreadable Receipt Alert */}
              {(!scanResult.isReadable || scanResult.isBlurry) && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle
                      className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-rose-900 dark:text-rose-100">
                        {scanResult.isBlurry
                          ? 'Image appears blurry or hard to read'
                          : 'Could not reliably read this receipt'}
                      </p>
                      <p className="text-xs text-rose-800 dark:text-rose-200/90 leading-relaxed">
                        {scanResult.qualityIssue ||
                          'Please retake a sharper, well-lit photo with the full receipt visible, or enter the transaction details manually below.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={scanning}
                      onClick={() => void handleRunScan()}
                      leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Retry Scan
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={scanning}
                      onClick={() => uploadInputRef.current?.click()}
                      leftIcon={<Upload className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Upload Clearer Photo
                    </Button>
                  </div>
                </div>
              )}

              {/* Extraction Review Warnings (e.g., unreadable amount, missing date, foreign currency) */}
              {scanResult.warnings.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-500/[0.08] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Please check before confirming</span>
                  </div>
                  <ul className="space-y-1 text-xs text-amber-800 dark:text-amber-100/90 list-disc pl-5 leading-relaxed">
                    {scanResult.warnings.map((warning, idx) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Duplicate Protection Alert */}
              {needsDuplicateAck && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-amber-400 dark:border-amber-500/45 bg-amber-50 dark:bg-amber-500/12 p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                        Possible duplicate transaction detected
                      </p>
                      <p className="text-xs text-amber-900 dark:text-amber-200/90 leading-relaxed">
                        {alreadySavedThisImage
                          ? 'This exact receipt image was already saved during this session.'
                          : duplicateMatch?.reason}
                      </p>
                      {duplicateMatch && (
                        <p className="text-xs font-mono text-amber-900 dark:text-amber-100 pt-1 tabular-nums">
                          Existing record: {duplicateMatch.existing.title} ·{' '}
                          {formatCurrency(duplicateMatch.existing.amount, 'INR')} ·{' '}
                          {formatDisplayDate(duplicateMatch.existing.date)}
                        </p>
                      )}
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-100 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={duplicateAcknowledged}
                      onChange={(e) => {
                        setDuplicateAcknowledged(e.target.checked);
                        if (saveError) setSaveError(null);
                      }}
                      className="mt-0.5 rounded border-amber-400 text-[#8B5CF6] focus:ring-[#8B5CF6]"
                    />
                    <span>
                      I have verified this is a separate transaction and not a duplicate entry.
                    </span>
                  </label>
                </div>
              )}

              {/* Editable Confirmation Form */}
              <form onSubmit={handleConfirmSave} className="mt-5 space-y-4" noValidate>
                {saveError && (
                  <ErrorBanner message={saveError} onDismiss={() => setSaveError(null)} />
                )}

                {/* Transaction Type Toggle */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-[#CBD5E1]">
                      Transaction Type
                    </span>
                    {scanResult.typeUncertain && (
                      <span className="text-[11px] text-amber-700 dark:text-amber-300">
                        Direction uncertain — please verify
                      </span>
                    )}
                  </div>
                  <div
                    role="group"
                    aria-label="Transaction type"
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1020] border border-slate-200 dark:border-white/[0.08]"
                  >
                    <button
                      type="button"
                      aria-pressed={type === 'expense'}
                      onClick={() => handleTypeChange('expense')}
                      className={`py-2.5 px-3 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 min-h-[42px] ${
                        type === 'expense'
                          ? 'bg-white dark:bg-[#3B82F6]/20 text-blue-700 dark:text-white border border-blue-300 dark:border-[#3B82F6]/40 shadow-xs dark:shadow-none'
                          : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white border border-transparent'
                      }`}
                    >
                      <ArrowUpRight
                        className="w-3.5 h-3.5 text-blue-600 dark:text-[#3B82F6]"
                        aria-hidden="true"
                      />
                      Expense
                    </button>
                    <button
                      type="button"
                      aria-pressed={type === 'income'}
                      onClick={() => handleTypeChange('income')}
                      className={`py-2.5 px-3 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 min-h-[42px] ${
                        type === 'income'
                          ? 'bg-white dark:bg-[#22C55E]/20 text-emerald-700 dark:text-white border border-emerald-300 dark:border-[#22C55E]/40 shadow-xs dark:shadow-none'
                          : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white border border-transparent'
                      }`}
                    >
                      <ArrowDownLeft
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-[#22C55E]"
                        aria-hidden="true"
                      />
                      Income
                    </button>
                  </div>
                </div>

                {/* Amount (INR ₹) & Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    label="Amount (INR ₹)"
                    htmlFor="smartsnap-amount"
                    error={fieldErrors.amount}
                    required
                  >
                    <div className="relative">
                      <span
                        className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-mono font-semibold text-slate-500 dark:text-[#94A3B8]"
                        aria-hidden="true"
                      >
                        ₹
                      </span>
                      <TextInput
                        id="smartsnap-amount"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0.01"
                        max={SCHEMA_LIMITS.maxAmount}
                        value={amount}
                        hasError={Boolean(fieldErrors.amount)}
                        aria-describedby={
                          fieldErrors.amount ? 'smartsnap-amount-error' : undefined
                        }
                        onChange={(e) => {
                          setAmount(e.target.value);
                          setDuplicateAcknowledged(false);
                          if (fieldErrors.amount) {
                            setFieldErrors((prev) => ({ ...prev, amount: '' }));
                          }
                        }}
                        placeholder="0.00"
                        className="pl-8 font-mono tabular-nums"
                      />
                    </div>
                  </FormField>

                  <FormField
                    label="Transaction Date"
                    htmlFor="smartsnap-date"
                    error={fieldErrors.date}
                    hint={
                      !scanResult.dateReadable
                        ? 'Date not printed on receipt — defaulted to today for review.'
                        : undefined
                    }
                    required
                  >
                    <TextInput
                      id="smartsnap-date"
                      type="date"
                      min="1970-01-01"
                      value={date}
                      hasError={Boolean(fieldErrors.date)}
                      aria-describedby={fieldErrors.date ? 'smartsnap-date-error' : undefined}
                      onChange={(e) => {
                        setDate(e.target.value);
                        setDuplicateAcknowledged(false);
                        if (fieldErrors.date) {
                          setFieldErrors((prev) => ({ ...prev, date: '' }));
                        }
                      }}
                      className="font-mono"
                    />
                  </FormField>
                </div>

                {/* Merchant / Short Description & Category */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    label="Merchant / Description"
                    htmlFor="smartsnap-title"
                    error={fieldErrors.title}
                    required
                  >
                    <TextInput
                      id="smartsnap-title"
                      type="text"
                      maxLength={SCHEMA_LIMITS.titleMax}
                      value={merchantTitle}
                      hasError={Boolean(fieldErrors.title)}
                      aria-describedby={
                        fieldErrors.title ? 'smartsnap-title-error' : undefined
                      }
                      onChange={(e) => {
                        setMerchantTitle(e.target.value);
                        setDuplicateAcknowledged(false);
                        if (fieldErrors.title) {
                          setFieldErrors((prev) => ({ ...prev, title: '' }));
                        }
                      }}
                      placeholder={
                        type === 'income'
                          ? 'e.g., Client Payout, Salary Credit'
                          : 'e.g., Swiggy Instamart, Apollo Pharmacy'
                      }
                    />
                  </FormField>

                  <FormField
                    label="Category"
                    htmlFor="smartsnap-category"
                    error={fieldErrors.category}
                    required
                  >
                    <SelectInput
                      id="smartsnap-category"
                      value={category}
                      hasError={Boolean(fieldErrors.category)}
                      aria-describedby={
                        fieldErrors.category ? 'smartsnap-category-error' : undefined
                      }
                      onChange={(e) => {
                        setCategory(e.target.value as TransactionCategory);
                        setDuplicateAcknowledged(false);
                      }}
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>
                </div>

                {/* Editable Short Note */}
                <FormField
                  label={`Transaction Notes (${note.length}/${SCHEMA_LIMITS.noteMax})`}
                  htmlFor="smartsnap-note"
                  error={fieldErrors.note}
                >
                  <TextAreaInput
                    id="smartsnap-note"
                    rows={2}
                    maxLength={SCHEMA_LIMITS.noteMax}
                    value={note}
                    hasError={Boolean(fieldErrors.note)}
                    aria-describedby={fieldErrors.note ? 'smartsnap-note-error' : undefined}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Short receipt summary or payment mode (never include OTPs or card numbers)"
                  />
                </FormField>

                {/* Optional Firebase Storage Archiving Toggle */}
                {isAuthenticatedLive && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#0B1020]/80 p-3.5">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={archiveToStorage}
                        onChange={(e) => setArchiveToStorage(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 dark:border-white/20 text-[#8B5CF6] focus:ring-[#8B5CF6]"
                      />
                      <span className="space-y-0.5">
                        <span className="text-xs font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                          <CloudUpload className="w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8]" aria-hidden="true" />
                          Optionally save receipt image copy to Firebase Storage
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                          Stored privately under your user ID. Requires Firebase Storage rules to be
                          deployed in Firebase Console; your transaction always saves to Firestore
                          even if Storage is off.
                        </span>
                      </span>
                    </label>
                  </div>
                )}

                {/* Confirmation Action Bar */}
                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="md"
                      disabled={saving || mutating}
                      onClick={handleClearImage}
                    >
                      Discard
                    </Button>
                    <Button
                      variant="outline"
                      size="md"
                      disabled={saving || mutating || scanning}
                      onClick={() => void handleRunScan()}
                      leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Retry Scan
                    </Button>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={
                      saving ||
                      mutating ||
                      scanning ||
                      (needsDuplicateAck && !duplicateAcknowledged)
                    }
                    leftIcon={
                      saving || mutating ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      )
                    }
                  >
                    {saving || mutating
                      ? 'Saving to Ledger...'
                      : Number.isFinite(parsedAmount) && parsedAmount > 0
                      ? `Confirm & Save ${formatCurrency(parsedAmount, 'INR')}`
                      : 'Confirm & Save Transaction'}
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>
      </div>

      {/* Live Camera Capture Modal (Desktop / Supported Browsers) */}
      <Modal
        open={cameraModalOpen}
        onClose={handleCloseCameraModal}
        title="Take Receipt Photo"
        subtitle="Center the receipt clearly in good lighting, then capture."
      >
        <div className="space-y-4">
          {cameraError ? (
            <div className="space-y-4">
              <ErrorBanner message={cameraError} />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button variant="ghost" onClick={handleCloseCameraModal}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  leftIcon={<Upload className="w-4 h-4" aria-hidden="true" />}
                  onClick={() => {
                    handleCloseCameraModal();
                    uploadInputRef.current?.click();
                  }}
                >
                  Upload Image Instead
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-[4/3] border border-slate-200 dark:border-white/[0.1] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
                {cameraStarting && (
                  <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 text-white text-xs">
                    <Loader2 className="w-5 h-5 animate-spin text-[#A78BFA]" aria-hidden="true" />
                    <span>Starting camera...</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    handleCloseCameraModal();
                    mobileCameraInputRef.current?.click();
                  }}
                >
                  Use File Camera Picker
                </Button>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={handleCloseCameraModal}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    disabled={cameraStarting}
                    onClick={() => void handleCaptureFrameFromCamera()}
                    leftIcon={<Camera className="w-4 h-4" aria-hidden="true" />}
                  >
                    Capture Photo
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
