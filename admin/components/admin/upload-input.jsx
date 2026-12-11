'use client';

import { useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { uploadFile } from '@/lib/upload';

/**
 * Uploads files as they are picked and reports the accepted upload ids.
 * @param {{ purpose: string, value: {id:string,name:string,url?:string|null}[], onChange: (v:any[]) => void, max?: number, accept?: string, label?: string }} props
 */
export function UploadInput({
  purpose,
  value,
  onChange,
  max = 5,
  accept = 'image/jpeg,image/png,image/webp',
  label = 'Add photos',
}) {
  const [busy, setBusy] = useState(0);
  async function pick(files) {
    const room = max - value.length;
    const chosen = [...files].slice(0, room);
    setBusy((b) => b + chosen.length);
    const added = [];
    for (const f of chosen) {
      try {
        const r = await uploadFile(f, purpose);
        added.push({
          id: r.id,
          name: f.name,
          url: r.url ?? (f.type.startsWith('image/') ? URL.createObjectURL(f) : null),
        });
      } catch (e) {
        toast.error(`${f.name}: ${e.message}`);
      } finally {
        setBusy((b) => b - 1);
      }
    }
    if (added.length) onChange([...value, ...added]);
  }
  return (
    <div>
      <ul aria-busy={busy > 0} className="flex flex-wrap gap-2">
        {value.map((f) => (
          <li
            key={f.id}
            className="relative size-16 overflow-hidden rounded-md border border-line bg-muted text-[10px]"
          >
            {f.url ? (
              // eslint-disable-next-line @next/next/no-img-element -- local blob/preview URL
              <img src={f.url} alt={f.name} className="size-full object-cover" />
            ) : (
              <span className="p-1">{f.name}</span>
            )}
            <button
              type="button"
              className="absolute top-0.5 right-0.5 grid size-6 place-items-center rounded-sm bg-surface"
              disabled={busy > 0}
              onClick={() => onChange(value.filter((x) => x.id !== f.id))}
              aria-label={`Remove ${f.name}`}
            >
              <X className="size-3" />
            </button>
          </li>
        ))}
        {value.length < max ? (
          <li>
            <label className="flex size-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-gold text-[10px] text-ink-muted hover:bg-accent focus-within:ring-3 focus-within:ring-ring/50">
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <ImagePlus className="size-4" aria-hidden />
              )}
              {busy ? 'Uploading' : label}
              <input
                type="file"
                disabled={busy > 0 || value.length >= max}
                accept={accept}
                multiple
                className="sr-only"
                onChange={(e) => {
                  pick(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </li>
        ) : null}
      </ul>
      <p className="mt-2 text-xs text-ink-muted" role="status">
        {busy ? `Uploading · ${busy} remaining` : `${value.length} of ${max} files added`}
      </p>
    </div>
  );
}
