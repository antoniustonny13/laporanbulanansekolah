export interface LogoFitBox {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Normalizes a user-supplied school logo URL:
 * - Preserves valid data:image/*;base64,... URLs
 * - Converts common Google Drive sharing links into direct thumbnail/image URLs
 * - Rejects unsafe protocols (javascript:, file:, vbscript:, etc.)
 */
export function normalizeLogoUrl(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return '';
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return '';
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'drive.google.com') {
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get('id');
    const fileId = fileMatch?.[1] || idParam || '';
    if (fileId && /^[a-zA-Z0-9_-]{10,}$/.test(fileId)) {
      return `https://drive.google.com/thumbnail?id=${fileId}&sz=w512`;
    }
  }

  return parsed.toString();
}

/**
 * Validates that an external URL is safe for server-side fetching (prevents SSRF
 * against loopback, private LAN, and cloud metadata IP ranges).
 */
export function isSafeExternalLogoUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;

  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return false;
  }

  // Block private / loopback / link-local IPv4 ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10) return false;
    if (a === 127) return false;
    if (a === 0) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }

  // Block private / link-local IPv6 prefixes
  if (host.includes(':')) {
    if (
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Computes aspect-ratio-preserving dimensions and centering offsets (in mm)
 * inside a target bounding box on a PDF header.
 */
export function computeLogoFitBox(
  naturalWidth: number,
  naturalHeight: number,
  maxWidthMm: number,
  maxHeightMm: number
): LogoFitBox {
  const safeW = naturalWidth > 0 ? naturalWidth : 1;
  const safeH = naturalHeight > 0 ? naturalHeight : 1;
  const scale = Math.min(maxWidthMm / safeW, maxHeightMm / safeH);
  const width = Number((safeW * scale).toFixed(2));
  const height = Number((safeH * scale).toFixed(2));
  const offsetX = Number(((maxWidthMm - width) / 2).toFixed(2));
  const offsetY = Number(((maxHeightMm - height) / 2).toFixed(2));
  return { width, height, offsetX, offsetY };
}
