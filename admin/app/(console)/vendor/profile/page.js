'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { SimpleForm, fieldErrors } from '@/components/admin/simple-form';
import { StatusBadge } from '@/components/admin/status-badge';
import { UploadInput } from '@/components/admin/upload-input';

export default function VendorProfile() {
  const profile = useQuery({ queryKey: ['vendor-profile'], queryFn: () => api('/vendor/profile') });
  const kyc = useQuery({ queryKey: ['vendor-kyc'], queryFn: () => api('/vendor/kyc') });
  const [docs, setDocs] = useState([]);
  const save = useAction(
    (v) =>
      api('/vendor/profile', {
        method: 'PATCH',
        body: {
          contactName: v.contactName,
          address: {
            line1: v.line1,
            line2: v.line2,
            city: v.city,
            state: v.state,
            pincode: v.pincode,
          },
        },
      }),
    { invalidate: ['vendor-profile'], success: 'Profile saved' },
  );
  const submit = useAction(
    (v) =>
      api('/vendor/kyc', {
        method: 'PUT',
        body: { ...v, documentUploadIds: docs.map((d) => d.id) },
      }),
    {
      invalidate: ['vendor-kyc', 'vendor-profile'],
      success: 'KYC submitted for review',
      onSuccess: () => setDocs([]),
    },
  );
  const p = profile.data;
  const k = kyc.data;
  return (
    <>
      <PageHeader
        title="Business & KYC"
        description={p ? `${p.businessName} · ${p.vendorCode}` : ''}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="mb-3 font-medium">Pickup address & contact</h2>
          {p ? (
            <SimpleForm
              initial={{ contactName: p.contactName, ...p.address }}
              fields={[
                { name: 'contactName', label: 'Contact name', required: true, wide: true },
                { name: 'line1', label: 'Address', required: true, wide: true },
                { name: 'line2', label: 'Area' },
                { name: 'city', label: 'Town', required: true },
                { name: 'state', label: 'State', required: true },
                { name: 'pincode', label: 'Pincode', required: true },
              ]}
              onSubmit={(v) => save.mutate(v)}
              submitting={save.isPending}
              errors={fieldErrors(save)}
            />
          ) : null}
          <p className="mt-3 text-xs text-ink-muted">
            Business name, phone and email changes go through Sanwaar support.
          </p>
        </section>
        <section className="rounded-xl border border-line bg-surface p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 font-medium">
              <Lock className="size-4" aria-hidden /> KYC & bank details
            </h2>
            {k ? <StatusBadge status={k.status} /> : null}
          </div>
          <p className="mb-3 text-xs text-ink-muted">
            Encrypted and visible only to authorised Sanwaar staff. Used for verification and
            payouts.
          </p>
          {k?.status && k.status !== 'NOT_SUBMITTED' ? (
            <dl className="mb-4 grid grid-cols-2 gap-2 text-sm">
              {[
                ['PAN', k.pan],
                ['GSTIN', k.gstin],
                ['Account', k.bankAccountNumber],
                ['IFSC', k.bankIfsc],
                ['UPI', k.upiId],
              ].map(([l, v]) => (
                <div key={l}>
                  <dt className="text-ink-muted">{l}</dt>
                  <dd className="font-mono">{v ?? '—'}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {k?.reviewNotes ? (
            <p className="mb-3 rounded-lg bg-marigold-tint p-2 text-sm">
              Note from Sanwaar: {k.reviewNotes}
            </p>
          ) : null}
          {k?.status !== 'VERIFIED' ? (
            <>
              <SimpleForm
                fields={[
                  { name: 'pan', label: 'PAN', required: true },
                  { name: 'gstin', label: 'GSTIN (if registered)' },
                  {
                    name: 'bankAccountName',
                    label: 'Account holder name',
                    required: true,
                    wide: true,
                  },
                  { name: 'bankAccountNumber', label: 'Account number', required: true },
                  { name: 'bankIfsc', label: 'IFSC', required: true },
                  { name: 'upiId', label: 'UPI ID (optional)', wide: true },
                ]}
                onSubmit={(v) => submit.mutate(v)}
                submitting={submit.isPending}
                errors={fieldErrors(submit)}
                submitLabel={k?.status === 'NOT_SUBMITTED' ? 'Submit KYC' : 'Resubmit KYC'}
              />
              <div className="mt-3">
                <p className="mb-1 text-sm font-medium">
                  Documents (PAN card, cancelled cheque, GST certificate)
                </p>
                <UploadInput
                  purpose="KYC_DOCUMENT"
                  value={docs}
                  onChange={setDocs}
                  max={6}
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  label="Add file"
                />
                <p className="mt-1 text-xs text-ink-muted">
                  Upload before pressing Submit. Stored privately; never shown publicly.
                </p>
              </div>
            </>
          ) : (
            <p className="text-sm text-emerald-ink">
              Verified. Contact support to change bank details.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
