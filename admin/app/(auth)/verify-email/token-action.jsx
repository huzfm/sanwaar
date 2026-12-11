'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';

export function TokenAction() {
  const sp = useSearchParams();
  const [token] = useState(() => sp.get('token'));
  const [state, setState] = useState(token ? 'working' : 'error');
  const [message, setMessage] = useState('');
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    // Remove the single-use token from the address bar and history straight away.
    window.history.replaceState(null, '', '/verify-email');
    if (!token) return;
    api('/staff-auth/email/verify', { method: 'POST', body: { token } })
      .then(() => setState('done'))
      .catch((e) => {
        setMessage(e.message);
        setState('error');
      });
  }, [token]);

  if (state === 'working')
    return (
      <p className="mt-4 text-ink-muted" role="status">
        Verifying…
      </p>
    );
  if (state === 'done')
    return (
      <div className="mt-4 space-y-4">
        <p className="text-ink">Your email is verified. You can sign in now.</p>
        <Button asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  return (
    <div className="mt-4 space-y-4">
      <p className="text-danger-ink" role="alert">
        {message || 'This link is invalid or has expired.'}
      </p>
      <Button asChild variant="outline">
        <Link href="/login">Back to sign in</Link>
      </Button>
    </div>
  );
}
