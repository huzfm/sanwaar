'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDateTime, humanize } from '@/lib/format';
import { useHasSession } from '@/hooks/use-session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/field';
import { Badge } from '@/components/ui/badge';

export function SupportForm() {
  const orderId = useSearchParams().get('order') ?? undefined;
  const signedIn = useHasSession();
  const [sent, setSent] = useState(false);
  const mine = useQuery({
    queryKey: ['tickets'],
    queryFn: () => api('/support/mine'),
    enabled: signedIn,
  });
  const m = useMutation({
    mutationFn: (body) => api('/support', { method: 'POST', body }),
    onSuccess: () => {
      setSent(true);
      mine.refetch();
    },
  });
  const errors = Object.fromEntries((m.error?.details ?? []).map((d) => [d.path, d.message]));

  return (
    <>
      {sent ? (
        <p className="mt-6 rounded-lg bg-emerald-tint p-4 text-emerald-ink" role="status">
          Thanks! We’ve received your message and will reply soon.
        </p>
      ) : (
        <form
          className="mt-6 space-y-4 border-t border-line pt-6"
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            m.mutate({
              subject: f.subject,
              message: f.message,
              ...(orderId ? { orderId } : {}),
              ...(signedIn ? {} : { name: f.name || undefined, contact: f.contact || undefined }),
            });
          }}
        >
          {!signedIn ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="s-name" label="Your name" error={errors.name}>
                <Input
                  id="s-name"
                  name="name"
                  autoComplete="name"
                  required
                  className="bg-surface"
                />
              </Field>
              <Field id="s-contact" label="Email or mobile" error={errors.contact}>
                <Input id="s-contact" name="contact" required className="bg-surface" />
              </Field>
            </div>
          ) : null}
          <Field id="s-subject" label="Subject" error={errors.subject}>
            <Input
              id="s-subject"
              name="subject"
              required
              minLength={3}
              maxLength={120}
              defaultValue={orderId ? 'Help with my order' : ''}
              className="bg-surface"
            />
          </Field>
          <Field id="s-msg" label="Message" error={errors.message}>
            <Textarea id="s-msg" name="message" required minLength={10} maxLength={3000} />
          </Field>
          {m.isError && !m.error.details ? (
            <p className="text-sm text-danger-ink" role="alert">
              {m.error.message}
            </p>
          ) : null}
          <Button type="submit" disabled={m.isPending}>
            {m.isPending ? 'Sending…' : 'Send message'}
          </Button>
        </form>
      )}
      {mine.data?.length ? (
        <section className="mt-8" aria-labelledby="tk-h">
          <h2 id="tk-h" className="font-serif text-xl text-brand-deep">
            Your requests
          </h2>
          <ul className="mt-3 space-y-2">
            {mine.data.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3 text-sm"
              >
                <span>
                  {t.subject}
                  <span className="block text-xs text-ink-muted">
                    {formatDateTime(t.createdAt)}
                  </span>
                </span>
                <Badge
                  variant={
                    t.status === 'RESOLVED' || t.status === 'CLOSED' ? 'approved' : 'pending'
                  }
                >
                  {humanize(t.status)}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
