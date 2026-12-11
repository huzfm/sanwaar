'use client';

import { motion } from 'motion/react';
import { Check, House, IndianRupee, MapPin, Truck } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Small looping scenes for the "How Sanwaar works" timeline. Each one stays still until
 * `on` is true (its step has been reached), and stays still for reduced-motion visitors.
 */

const frame =
  'relative grid h-32 place-items-center overflow-hidden rounded-xs border border-line/70 bg-linear-to-br from-blush/70 to-ivory';

/** Step 1: a Buy / Rent switch that flips back and forth. */
export function BuyRentVignette({ on, still, className }) {
  const animate = on && !still;
  return (
    <div className={cn(frame, className)} aria-hidden>
      <div className="relative flex w-44 rounded-full border border-brand/15 bg-surface p-1 text-[0.72rem] font-[650] tracking-[0.12em] uppercase shadow-[0_10px_24px_-14px_rgb(67_44_37/0.5)]">
        <motion.span
          className="absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-brand-deep"
          animate={animate ? { x: ['0%', '0%', '100%', '100%', '0%'] } : { x: '0%' }}
          transition={{
            duration: 4,
            times: [0, 0.35, 0.5, 0.85, 1],
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
        <motion.span
          className="relative flex-1 py-2 text-center"
          animate={
            animate ? { color: ['#fcfaf6', '#fcfaf6', '#685e55', '#685e55', '#fcfaf6'] } : {}
          }
          style={{ color: '#fcfaf6' }}
          transition={{ duration: 4, times: [0, 0.35, 0.5, 0.85, 1], repeat: Infinity }}
        >
          Buy
        </motion.span>
        <motion.span
          className="relative flex-1 py-2 text-center"
          animate={
            animate ? { color: ['#685e55', '#685e55', '#fcfaf6', '#fcfaf6', '#685e55'] } : {}
          }
          style={{ color: '#685e55' }}
          transition={{ duration: 4, times: [0, 0.35, 0.5, 0.85, 1], repeat: Infinity }}
        >
          Rent
        </motion.span>
      </div>
      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 font-serif text-[0.8rem] text-ink-muted italic">
        keep it, or give it back
      </span>
    </div>
  );
}

const checks = ['Fabric & stitching', 'Embroidery intact', 'Cleaned & pressed'];

/** Step 2: a quality checklist that ticks off, then a Verified stamp. */
export function VerifiedVignette({ on, still, className }) {
  return (
    <div className={cn(frame, className)} aria-hidden>
      <ul className="w-[11.5rem] space-y-1.5">
        {checks.map((c, i) => (
          <li key={c} className="flex items-center gap-2 text-[0.78rem] text-ink">
            <motion.span
              className="grid size-4 shrink-0 place-items-center rounded-full border"
              initial={false}
              animate={
                on
                  ? { backgroundColor: '#0e9f6e', borderColor: '#0e9f6e', scale: [1, 1.25, 1] }
                  : { backgroundColor: '#ffffff', borderColor: '#ded6cc', scale: 1 }
              }
              transition={{ delay: still ? 0 : 0.35 + i * 0.35, duration: 0.4 }}
            >
              <Check className="size-2.5 stroke-[3] text-white" />
            </motion.span>
            {c}
          </li>
        ))}
      </ul>
      <motion.span
        className="absolute right-3 bottom-2.5 rounded-xs border-2 border-brand px-2 py-0.5 font-serif text-[0.8rem] font-semibold tracking-[0.08em] text-brand uppercase"
        initial={false}
        animate={
          on ? { opacity: 1, scale: 1, rotate: -12 } : { opacity: 0, scale: 1.8, rotate: -24 }
        }
        transition={{ delay: still ? 0 : 1.5, type: 'spring', stiffness: 380, damping: 18 }}
      >
        Verified
      </motion.span>
    </div>
  );
}

/** Step 3: a van driving down a road to the customer's door. */
export function DeliveryVignette({ on, still, className }) {
  const animate = on && !still;
  return (
    <div className={cn(frame, className)} aria-hidden>
      <div className="absolute inset-x-5 top-[62%] h-px bg-[repeating-linear-gradient(to_right,var(--gold)_0_10px,transparent_10px_18px)]" />
      <span className="absolute top-[34%] right-5 grid size-10 place-items-center rounded-full bg-surface text-brand-deep shadow-[0_8px_20px_-10px_rgb(67_44_37/0.5)]">
        <House className="size-5 stroke-[1.6]" />
        <MapPin className="absolute -top-3 size-4 fill-brand stroke-ivory text-brand" />
      </span>
      {/* Road the van travels along, ending just before the house */}
      <div className="absolute top-[38%] right-[4.25rem] left-5 h-7">
        <motion.span
          className="absolute top-0 text-brand"
          initial={false}
          animate={
            animate
              ? { left: ['0%', '80%', '80%', '0%'], scaleX: [1, 1, -1, -1] }
              : { left: on ? '80%' : '0%', scaleX: 1 }
          }
          transition={
            animate
              ? { duration: 5.5, times: [0, 0.45, 0.55, 1], repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0 }
          }
        >
          <Truck className="size-7 stroke-[1.6]" />
        </motion.span>
      </div>
      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 font-serif text-[0.8rem] text-ink-muted italic">
        there and back again
      </span>
    </div>
  );
}

/** Step 4: a ring that fills as the deposit comes back. */
export function DepositVignette({ on, still, className }) {
  return (
    <div className={cn(frame, 'grid-cols-[auto_auto] gap-4', className)} aria-hidden>
      <span className="relative grid size-20 place-items-center">
        <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90">
          <circle cx="40" cy="40" r="34" fill="none" stroke="var(--line)" strokeWidth="5" />
          <motion.circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            stroke="var(--emerald)"
            strokeWidth="5"
            strokeLinecap="round"
            initial={false}
            animate={{ pathLength: on ? 1 : 0 }}
            transition={{
              duration: still ? 0 : 1.8,
              delay: still ? 0 : 0.3,
              ease: [0.22, 1, 0.36, 1],
            }}
          />
        </svg>
        <IndianRupee className="size-6 stroke-[1.8] text-brand-deep" />
      </span>
      <div className="text-left">
        <p className="text-[0.66rem] font-[650] tracking-[0.16em] text-ink-muted uppercase">
          Deposit
        </p>
        <motion.p
          className="font-serif text-[1.15rem] text-emerald-ink"
          initial={false}
          animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
          transition={{ delay: still ? 0 : 1.9, duration: 0.5 }}
        >
          Returned
        </motion.p>
        <p className="text-[0.72rem] text-ink-muted">after a quick QC</p>
      </div>
    </div>
  );
}
