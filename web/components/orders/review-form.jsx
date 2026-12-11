'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

/** Review for a delivered order item or a completed booking (`target`). */
export function ReviewForm({ target, onDone }) {
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const m = useMutation({
    mutationFn: () =>
      api('/reviews', {
        method: 'POST',
        body: { ...target, rating, title: title || undefined, body: body || undefined },
      }),
    onSuccess: () => {
      toast.success('Thank you! Your review will appear after a quick check.');
      onDone?.();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        m.mutate();
      }}
    >
      <fieldset>
        <legend className="text-sm font-medium">Your rating</legend>
        <div className="mt-1 flex gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
              onClick={() => setRating(n)}
              className="rounded p-0.5"
            >
              <Star
                className={`size-7 ${n <= rating ? 'fill-marigold text-marigold' : 'text-line'}`}
              />
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="rv-title" className="text-sm font-medium">
          Headline (optional)
        </label>
        <Input
          id="rv-title"
          className="mt-1 bg-surface"
          maxLength={100}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="rv-body" className="text-sm font-medium">
          Tell others about it (optional)
        </label>
        <Textarea
          id="rv-body"
          className="mt-1"
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <Button type="submit" className="w-full" disabled={!rating || m.isPending}>
        {m.isPending ? 'Sending…' : 'Submit review'}
      </Button>
    </form>
  );
}
