import { useEffect, useState } from 'react';
import { normalizeLogoUrl } from '../utils/logoUrl';
import { fetchLogoDataUrl } from '../services/apiClient';

export type LogoLoadStatus = 'empty' | 'loading' | 'loaded' | 'error';

interface SchoolLogoImageProps {
  logoUrl?: string;
  alt?: string;
  className?: string;
  testId?: string;
  onStatusChange?: (status: LogoLoadStatus) => void;
}

export function SchoolLogoImage({
  logoUrl,
  alt = 'Logo Sekolah',
  className = 'w-12 h-12 object-contain',
  testId,
  onStatusChange,
}: SchoolLogoImageProps) {
  const normalized = normalizeLogoUrl(logoUrl);
  const [src, setSrc] = useState<string>(normalized);
  const [triedProxy, setTriedProxy] = useState(false);
  const [status, setStatus] = useState<LogoLoadStatus>(normalized ? 'loading' : 'empty');

  useEffect(() => {
    const next = normalizeLogoUrl(logoUrl);
    setSrc(next);
    setTriedProxy(false);
    const nextStatus: LogoLoadStatus = next ? 'loading' : 'empty';
    setStatus(nextStatus);
    onStatusChange?.(nextStatus);
  }, [logoUrl]);

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  if (!src || status === 'error') {
    return null;
  }

  const handleError = async () => {
    if (!triedProxy && normalized && !normalized.startsWith('data:image/')) {
      setTriedProxy(true);
      const proxied = await fetchLogoDataUrl(normalized);
      if (proxied) {
        setSrc(proxied);
        return;
      }
    }
    setStatus('error');
  };

  return (
    <img
      src={src}
      alt={alt}
      data-testid={testId}
      className={className}
      referrerPolicy="no-referrer"
      onLoad={() => setStatus('loaded')}
      onError={() => {
        void handleError();
      }}
    />
  );
}
