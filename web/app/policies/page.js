import { getPolicies } from '@/lib/server-api';
import { formatPaise } from '@/lib/format';

export const metadata = {
  title: 'Rentals, returns, payments & privacy',
  description:
    'How renting, buying, deposits, cash on delivery, artist cancellations and your data work at Sanwaar.',
  alternates: { canonical: '/policies' },
};

export default async function PoliciesPage() {
  const p = await getPolicies();
  const pct = (bps) => `${bps / 100}%`;
  return (
    <article className="mx-auto max-w-3xl space-y-8 px-4 py-10 leading-relaxed">
      <h1 className="font-serif text-4xl text-brand-deep">How Sanwaar works</h1>

      <nav
        aria-label="Policy sections"
        className="flex flex-wrap gap-x-5 gap-y-2 border-y border-line py-4 text-sm text-brand"
      >
        {[
          ['rent-h', 'Rentals'],
          ['buy-h', 'Purchases'],
          ['pay-h', 'Payments'],
          ['artist-h', 'Artists'],
          ['priv-h', 'Privacy'],
        ].map(([id, label]) => (
          <a key={id} className="underline-offset-4 hover:underline" href={`#${id}`}>
            {label}
          </a>
        ))}
      </nav>
      <section aria-labelledby="rent-h">
        <h2 id="rent-h" className="font-serif text-2xl text-brand-deep">
          Renting
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Book at least {p?.rental.minLeadDays ?? 3} days ahead, up to{' '}
            {p?.rental.maxAdvanceDays ?? 180} days in advance.
          </li>
          <li>
            We deliver before your start date and collect after your rental ends. Each piece is
            cleaned and checked between rentals.
          </li>
          <li>
            A refundable security deposit is held and returned after a quality check. Deductions
            only apply for damage or late returns, and we always tell you why.
          </li>
          <li>
            Late returns are charged at {pct(p?.rental.lateFeePerDayBps ?? 2000)} of the daily rent
            per day.
          </li>
        </ul>
      </section>

      <section aria-labelledby="buy-h">
        <h2 id="buy-h" className="font-serif text-2xl text-brand-deep">
          Buying and returns
        </h2>
        <p className="mt-2">
          {p?.returns.allowBuyReturns
            ? `Purchases can be returned within ${p.returns.windowDays} days of delivery if unused and in original condition.`
            : 'Purchases are final sale.'}{' '}
          Refunds go back to your original payment method.
        </p>
      </section>

      <section aria-labelledby="pay-h">
        <h2 id="pay-h" className="font-serif text-2xl text-brand-deep">
          Payments and cash on delivery
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Pay securely online by UPI, card or net banking. Prices and totals are always calculated
            by Sanwaar at checkout.
          </li>
          {p?.cod.enabled ? (
            <>
              <li>
                Cash on delivery is available on orders up to{' '}
                {formatPaise(p.cod.maxOrderValuePaise)} (
                {formatPaise(p.cod.newCustomerMaxOrderValuePaise)} for your first orders). A
                delivery code confirms the handover.
              </li>
              {p.cod.depositOnlineOnly ? (
                <li>Rental deposits are collected online, even for cash orders.</li>
              ) : null}
            </>
          ) : null}
        </ul>
      </section>

      <section aria-labelledby="artist-h">
        <h2 id="artist-h" className="font-serif text-2xl text-brand-deep">
          Artist bookings
        </h2>
        <p className="mt-2">
          Cancel from your bookings page. Refunds depend on how early you cancel:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {(p?.artist.cancellationTiers ?? []).map((t) => (
            <li key={t.hoursBefore}>
              {t.hoursBefore > 0 ? `${t.hoursBefore}+ hours before` : 'Less than that'}:{' '}
              {pct(t.refundBps)} refund
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="priv-h">
        <h2 id="priv-h" className="font-serif text-2xl text-brand-deep">
          Your privacy
        </h2>
        <p className="mt-2">
          We collect only what we need to deliver your orders and bookings, with your consent, in
          line with India’s Digital Personal Data Protection Act, 2023. You can download your data
          or request deletion from your account at any time. Records we must keep by law, such as
          tax invoices, are retained for the legally required period and then deleted.
        </p>
      </section>
    </article>
  );
}
