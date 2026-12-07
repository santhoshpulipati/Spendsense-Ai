import { ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../config/firebase';
import type {
  DataMode,
  SmartSnapScanResult,
  Transaction,
  TransactionInput,
} from '../types/finance';

export type SupportedReceiptMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface PreparedReceiptImage {
  fileName: string;
  mimeType: SupportedReceiptMime;
  previewDataUrl: string;
  base64Data: string;
  byteSize: number;
  width: number;
  height: number;
  fingerprint: string;
  blob: Blob;
}

export interface DuplicateMatchResult {
  existing: Transaction;
  reason: string;
}

const ACCEPTED_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_RAW_FILE_BYTES = 12 * 1024 * 1024; // 12 MB raw before smart canvas compression
const MAX_ENCODED_EDGE_PX = 1600;

export function normalizeReceiptMime(file: File): SupportedReceiptMime | null {
  const type = (file.type || '').trim().toLowerCase();
  if (type === 'image/jpeg' || type === 'image/jpg') return 'image/jpeg';
  if (type === 'image/png') return 'image/png';
  if (type === 'image/webp') return 'image/webp';

  const lowerName = file.name.trim().toLowerCase();
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';

  return null;
}

export function validateReceiptFile(file: File): {
  valid: boolean;
  mimeType?: SupportedReceiptMime;
  error?: string;
} {
  if (!file) {
    return { valid: false, error: 'Please select or capture a receipt image.' };
  }

  const lowerName = file.name.trim().toLowerCase();
  const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasValidMime = ACCEPTED_MIME_TYPES.has((file.type || '').trim().toLowerCase());

  if (!hasValidMime && !hasValidExt) {
    return {
      valid: false,
      error:
        'Unsupported file format. SmartSnap AI accepts JPG, JPEG, PNG, and WEBP images only.',
    };
  }

  const mimeType = normalizeReceiptMime(file);
  if (!mimeType) {
    return {
      valid: false,
      error:
        'Unsupported file format. Please choose a valid JPG, JPEG, PNG, or WEBP receipt image.',
    };
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected image file is empty. Please choose another photo.' };
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    return {
      valid: false,
      error: 'Image file is larger than 12 MB. Please capture or upload a smaller receipt image.',
    };
  }

  return { valid: true, mimeType };
}

async function computeFingerprint(data: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(data.slice(0, 65536) + `:${data.length}`);
    const hashBuf = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuf))
      .slice(0, 12)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `fp_${data.length}_${data.slice(0, 24)}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Could not decode this image file. It may be corrupted or unsupported.'));
    img.src = src;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Decodes, optionally rotates, and smartly resizes receipt photos so text remains crisp
 * while keeping upload payloads compact and reliable on mobile networks.
 */
export async function prepareReceiptImage(
  source: File | Blob,
  options?: { fileName?: string; mimeType?: SupportedReceiptMime; rotationDeg?: number }
): Promise<PreparedReceiptImage> {
  let mimeType: SupportedReceiptMime = options?.mimeType ?? 'image/jpeg';
  let fileName = options?.fileName ?? 'receipt-capture.jpg';

  if (source instanceof File) {
    const check = validateReceiptFile(source);
    if (!check.valid || !check.mimeType) {
      throw new Error(check.error || 'Unsupported receipt image.');
    }
    mimeType = check.mimeType;
    fileName = source.name || fileName;
  }

  const objectUrl = URL.createObjectURL(source);
  try {
    const img = await loadImageElement(objectUrl);
    const rot = (((options?.rotationDeg ?? 0) % 360) + 360) % 360;
    const swapped = rot === 90 || rot === 270;

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (srcW < 24 || srcH < 24) {
      throw new Error(
        'This image is too small to read receipt text. Please capture or upload a clearer photo.'
      );
    }

    const scale = Math.min(1, MAX_ENCODED_EDGE_PX / Math.max(srcW, srcH));
    const drawW = Math.max(1, Math.round(srcW * scale));
    const drawH = Math.max(1, Math.round(srcH * scale));

    const canvasW = swapped ? drawH : drawW;
    const canvasH = swapped ? drawW : drawH;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image preview.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.translate(canvasW / 2, canvasH / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

    // Output JPEG for photos (best compression for receipts) or preserve PNG/WEBP if small
    const outputMime: SupportedReceiptMime =
      mimeType === 'image/png' && source.size < 900_000
        ? 'image/png'
        : mimeType === 'image/webp'
        ? 'image/webp'
        : 'image/jpeg';

    const quality = outputMime === 'image/png' ? undefined : 0.86;
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Could not process receipt image for scanning.'));
        },
        outputMime,
        quality
      );
    });

    if (outBlob.size > 5_200_000) {
      throw new Error('Processed receipt image is still over 5 MB. Please crop or use a smaller photo.');
    }

    const previewDataUrl = await blobToDataUrl(outBlob);
    const commaIdx = previewDataUrl.indexOf(',');
    const base64Data = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;
    const fingerprint = await computeFingerprint(base64Data);

    return {
      fileName,
      mimeType: outputMime,
      previewDataUrl,
      base64Data,
      byteSize: outBlob.size,
      width: canvasW,
      height: canvasH,
      fingerprint,
      blob: outBlob,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function isValidScanResponse(payload: unknown): payload is SmartSnapScanResult {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const p = payload as Record<string, unknown>;
  return (
    typeof p.scannedAt === 'string' &&
    typeof p.isReadable === 'boolean' &&
    typeof p.amountReadable === 'boolean' &&
    (p.transactionType === 'income' || p.transactionType === 'expense') &&
    typeof p.category === 'string' &&
    Array.isArray(p.warnings)
  );
}

/**
 * Calls the secure Express backend (/api/smartsnap/scan) which runs Gemini Vision
 * strictly on the server.
 */
export async function scanReceiptWithSmartSnap(params: {
  image: PreparedReceiptImage;
  dataMode: DataMode;
}): Promise<SmartSnapScanResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (auth.currentUser && !auth.currentUser.isAnonymous) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      if (params.dataMode === 'live') {
        throw new Error('Your session could not be verified. Please sign in again to scan receipts.');
      }
    }
  } else if (params.dataMode === 'live') {
    throw new Error('Please sign in with your SpendSense AI account to scan receipts.');
  }

  const response = await fetch('/api/smartsnap/scan', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      imageBase64: params.image.base64Data,
      mimeType: params.image.mimeType,
      dataMode: params.dataMode,
      fileName: params.image.fileName,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error || `Receipt scan failed with status ${response.status}. Please retry.`
    );
  }

  if (!isValidScanResponse(payload)) {
    throw new Error('SmartSnap AI returned an incomplete scan result. Please retry scanning.');
  }

  return payload;
}

/**
 * Optional receipt image archiving to Firebase Storage under owner-isolated path:
 * users/{uid}/receipts/receipt_{timestamp}_{random}.{ext}
 */
export async function uploadOptionalReceiptToStorage(
  userId: string,
  image: PreparedReceiptImage
): Promise<{ uploaded: boolean; storagePath?: string; warning?: string }> {
  const current = auth.currentUser;
  if (!current || current.isAnonymous || current.uid !== userId) {
    return {
      uploaded: false,
      warning: 'Sign in with an authenticated account to archive receipt copies in Firebase Storage.',
    };
  }

  const ext =
    image.mimeType === 'image/png'
      ? 'png'
      : image.mimeType === 'image/webp'
      ? 'webp'
      : 'jpg';
  const safeId = `receipt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const storagePath = `users/${userId}/receipts/${safeId}.${ext}`;

  try {
    const fileRef = ref(storage, storagePath);
    await uploadBytes(fileRef, image.blob, {
      contentType: image.mimeType,
      customMetadata: {
        source: 'smartsnap-ai',
      },
    });
    return { uploaded: true, storagePath };
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
        ? err.code
        : '';
    if (code === 'storage/unauthorized' || code === 'storage/bucket-not-found') {
      return {
        uploaded: false,
        warning:
          'Transaction was saved to Firestore, but optional receipt archiving in Firebase Storage is not enabled yet in Firebase Console.',
      };
    }
    return {
      uploaded: false,
      warning:
        'Transaction was saved to Firestore, though the optional receipt photo upload to Firebase Storage could not complete.',
    };
  }
}

function normalizeMerchantTokens(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks existing recorded transactions for likely duplicates before saving
 * (same type, date, and INR amount with matching merchant/title or category).
 */
export function findPotentialDuplicateTransaction(
  draft: Pick<TransactionInput, 'type' | 'amount' | 'date' | 'title' | 'category'>,
  existingTransactions: Transaction[]
): DuplicateMatchResult | null {
  if (!Number.isFinite(draft.amount) || draft.amount <= 0 || !draft.date) {
    return null;
  }

  const draftNormTitle = normalizeMerchantTokens(draft.title);

  for (const tx of existingTransactions) {
    if (tx.type !== draft.type) continue;
    if (tx.date !== draft.date) continue;
    if (Math.abs(tx.amount - draft.amount) > 0.01) continue;

    const txNormTitle = normalizeMerchantTokens(tx.title);
    const sameTitle =
      draftNormTitle.length >= 3 &&
      txNormTitle.length >= 3 &&
      (txNormTitle === draftNormTitle ||
        txNormTitle.includes(draftNormTitle) ||
        draftNormTitle.includes(txNormTitle));

    if (sameTitle) {
      return {
        existing: tx,
        reason: `An identical ${tx.type} ("${tx.title}") for the same amount and date is already recorded.`,
      };
    }

    if (tx.category === draft.category) {
      return {
        existing: tx,
        reason: `A ${tx.category} ${tx.type} ("${tx.title}") for the exact same amount on ${tx.date} already exists.`,
      };
    }
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
