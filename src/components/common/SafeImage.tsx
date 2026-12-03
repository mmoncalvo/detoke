import { ImageOff } from 'lucide-react';
import { useRef, useState } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { imageUrl } from '@/lib/images';
import { cn } from '@/lib/utils';

type SafeImageProps = {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  /** Called once the image has loaded or failed. */
  onSettled?: () => void;
  /**
   * Shows a centered spinner in place of the image and keeps the image hidden until it has fully loaded,
   * then fades it in. `className` then sizes and places the frame instead of the bare image.
   */
  withSpinner?: boolean;
};

/** Image with a neutral placeholder when it is missing or fails to load. */
export function SafeImage({ src, alt, className, loading = 'lazy', fetchPriority, onSettled, withSpinner }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const settled = useRef(false);
  const url = imageUrl(src);
  if (!url || failed) {
    return (
      <div className={cn('flex items-center justify-center bg-secondary text-muted-foreground/60', className)} role="img" aria-label={alt}>
        <ImageOff className="size-1/4 max-h-8 max-w-8" />
      </div>
    );
  }

  const settle = () => {
    if (settled.current) return;
    settled.current = true;
    setLoaded(true);
    onSettled?.();
  };
  const fail = () => {
    setFailed(true);
    onSettled?.();
  };

  if (!withSpinner) {
    return <img src={url} alt={alt} loading={loading} fetchPriority={fetchPriority} decoding="async" onLoad={onSettled} onError={fail} className={cn('object-cover', className)} />;
  }

  return (
    <div className={cn('relative overflow-hidden bg-secondary', className)}>
      <img
        // An image already in the cache can finish before React attaches onLoad, so check on mount too.
        ref={(img) => {
          if (img?.complete && img.naturalWidth > 0) settle();
        }}
        src={url}
        alt={alt}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
        onLoad={settle}
        onError={fail}
        className={cn('size-full object-cover transition-opacity duration-300 ease-out', loaded ? 'opacity-100' : 'opacity-0')}
      />
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner className="size-6 text-muted-foreground/70" />
        </div>
      )}
    </div>
  );
}
