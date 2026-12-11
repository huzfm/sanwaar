'use client';

import Image from 'next/image';
import { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export function Gallery({ images, title }) {
  const [active, setActive] = useState(0);
  const img = images[active];
  const [failed, setFailed] = useState(null);
  if (!img)
    return (
      <div className="grid aspect-4/5 place-items-center bg-blush text-sm text-ink-muted">
        Photo unavailable
      </div>
    );
  return (
    <div className="flex min-w-0 flex-col-reverse gap-3 sm:flex-row">
      {images.length > 1 ? (
        <ul className="flex max-w-full gap-2 overflow-x-auto sm:flex-col" aria-label="Photos">
          {images.map((im, i) => (
            <li key={im.id}>
              <button
                onClick={() => setActive(i)}
                className={cn(
                  'relative block size-16 overflow-hidden rounded-lg border-2 sm:size-20',
                  i === active ? 'border-brand' : 'border-transparent',
                )}
                aria-label={`Photo ${i + 1}`}
                aria-current={i === active}
              >
                <Image src={im.url} alt="" fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Dialog>
        <DialogTrigger asChild>
          <button
            className="group relative aspect-4/5 w-full sm:flex-1 cursor-zoom-in overflow-hidden rounded-sm border border-line bg-blush"
            disabled={failed === img.url}
            aria-label={failed === img.url ? 'Photo unavailable' : 'Zoom photo'}
          >
            {failed === img.url ? (
              <span className="text-sm text-ink-muted">Photo unavailable</span>
            ) : (
              <Image
                onError={() => setFailed(img.url)}
                src={img.url}
                alt={title}
                fill
                priority
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover"
              />
            )}
            {failed !== img.url && (
              <span className="absolute right-3 bottom-3 rounded-full bg-surface/90 p-2 text-ink shadow-soft">
                <ZoomIn className="size-4" aria-hidden />
              </span>
            )}
          </button>
        </DialogTrigger>
        <DialogContent title={title} className="max-w-3xl p-3 sm:p-4">
          <ZoomImage src={img.url} alt={title} width={img.width} height={img.height} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ZoomImage({ src, alt, width, height }) {
  const [pinned, setPinned] = useState(false);
  return (
    <button
      type="button"
      className="group/zoom block w-full cursor-zoom-in overflow-hidden"
      aria-label="Magnify photo"
      aria-pressed={pinned}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty(
          '--zoom-origin',
          `${(100 * (e.clientX - box.left)) / box.width}% ${(100 * (e.clientY - box.top)) / box.height}%`,
        );
      }}
      onClick={() => setPinned(!pinned)}
    >
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes="(min-width: 768px) 768px, 100vw"
        className="h-auto w-full origin-[var(--zoom-origin,center)] transition-transform duration-180 ease-[ease] group-hover/zoom:scale-200 group-aria-pressed/zoom:scale-200"
      />
    </button>
  );
}
