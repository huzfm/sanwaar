'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useInView, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ArrowRight, BadgeCheck } from 'lucide-react';
import { cn, pageWidth } from '@/lib/utils';
import {
  BuyRentVignette,
  DeliveryVignette,
  DepositVignette,
  VerifiedVignette,
} from '@/components/site/promise-vignettes';

const steps = [
  {
    title: 'Buy or rent',
    vignette: BuyRentVignette,
    tag: 'Your choice',
    text: 'Own your outfit, or rent it for the day and give it back.',
  },
  {
    title: 'Sanwaar Verified',
    vignette: VerifiedVignette,
    tag: 'Hand-checked',
    text: 'Every piece is checked by our team before it reaches you.',
  },
  {
    title: 'Delivered & picked up',
    vignette: DeliveryVignette,
    tag: 'Door to door',
    text: 'We deliver to your door and collect rentals after the function.',
  },
  {
    title: 'Refundable deposit',
    vignette: DepositVignette,
    tag: 'Back after QC',
    text: 'Rental deposits come back after a quick quality check.',
  },
];

const ease = [0.22, 1, 0.36, 1];
const pad = (n) => String(n).padStart(2, '0');
const eyebrow = 'text-[0.69rem] font-[650] tracking-[0.2em] uppercase';
const SEAL_TEXT = 'The Sanwaar promise · Hand-checked · ';

export function PromiseSection() {
  const reduce = useReducedMotion();
  const listRef = useRef(null);
  const [active, setActive] = useState(0);
  // Furthest step reached: vignettes play once and then stay finished.
  const [reached, setReached] = useState(-1);

  const { scrollYProgress } = useScroll({ target: listRef, offset: ['start 60%', 'end 60%'] });
  const progress = useSpring(scrollYProgress, { stiffness: 110, damping: 26, mass: 0.4 });

  const onEnter = useCallback((i) => {
    setActive(i);
    setReached((r) => Math.max(r, i));
  }, []);

  return (
    <section
      aria-labelledby="promise-h"
      className="relative isolate overflow-hidden bg-brand-deep text-ivory"
    >
      {/* Atmosphere: warm glows and a gold hairline at the seam */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-marigold/60 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-60 -left-40 -z-10 size-[44rem] rounded-full bg-brand/45 blur-[140px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-48 bottom-[-12rem] -z-10 size-[40rem] rounded-full bg-marigold/15 blur-[140px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(rgb(252_250_246/0.05)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
      />

      <div
        className={cn(
          pageWidth,
          'grid gap-x-[clamp(3rem,7vw,8rem)] gap-y-14 py-[clamp(4.5rem,9vw,9rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]',
        )}
      >
        {/* Left: pinned narrative */}
        <div className="lg:self-start lg:[@media(min-height:44rem)]:sticky lg:[@media(min-height:44rem)]:top-[9.5rem]">
          <p className={cn(eyebrow, 'flex items-center gap-3 text-marigold')}>
            <span aria-hidden className="h-px w-[2.3rem] bg-current" />
            How Sanwaar works
          </p>
          <h2
            id="promise-h"
            className="mt-5 text-[clamp(2.5rem,4.6vw,4.6rem)] leading-[1.02] tracking-[-0.045em] text-ivory"
          >
            <RevealLine reduce={reduce}>From our wardrobe</RevealLine>
            <RevealLine reduce={reduce} delay={0.1}>
              to{' '}
              <em className="font-[family-name:Georgia,serif] font-normal text-marigold">
                your big day.
              </em>
            </RevealLine>
          </h2>
          <motion.p
            initial={reduce ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, delay: 0.25, ease }}
            className="mt-6 max-w-sm text-[1.02rem] leading-[1.75] text-ivory/70"
          >
            Four simple steps, and we look after every one of them for you.
          </motion.p>

          {/* Step index, desktop only */}
          <div className="relative mt-10 hidden pl-6 lg:block">
            <div aria-hidden className="absolute inset-y-1 left-0 w-px bg-ivory/15">
              <motion.div
                className="absolute inset-0 origin-top bg-linear-to-b from-marigold to-gold"
                style={{ scaleY: reduce ? 1 : progress }}
              />
            </div>
            <ol className="space-y-1">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <a
                    href={`#promise-step-${i + 1}`}
                    aria-current={active === i ? 'step' : undefined}
                    className="group flex items-baseline gap-4 py-2 text-ivory/50 transition-colors duration-500 hover:text-ivory aria-[current=step]:text-ivory"
                  >
                    <span className="w-6 font-serif text-[0.85rem] text-marigold/60 italic tabular-nums transition-colors group-aria-[current=step]:text-marigold">
                      {pad(i + 1)}
                    </span>
                    <span className="font-serif text-[1.15rem] transition-transform duration-500 group-aria-[current=step]:translate-x-1">
                      {s.title}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-6">
            <Link
              href="/shop"
              className="group inline-flex items-center gap-4 rounded-full bg-marigold py-2 pr-2 pl-6 text-[0.85rem] font-[650] tracking-wide text-brand-deep transition-colors duration-500 hover:bg-ivory focus-visible:outline-marigold"
            >
              Start exploring
              <span className="grid size-10 place-items-center rounded-full bg-brand-deep text-marigold transition-transform duration-500 group-hover:-rotate-45">
                <ArrowRight className="size-4 stroke-[1.8]" aria-hidden />
              </span>
            </Link>
            <Seal reduce={reduce} />
          </div>
        </div>

        {/* Right: chapters */}
        <ol ref={listRef} className="relative">
          {steps.map((step, i) => (
            <Chapter
              key={step.title}
              step={step}
              index={i}
              active={active === i}
              on={reduce || i <= reached}
              reduce={reduce}
              onEnter={onEnter}
            />
          ))}
        </ol>
      </div>
    </section>
  );
}

function RevealLine({ children, reduce, delay = 0 }) {
  return (
    <span className="block overflow-hidden pb-[0.08em]">
      <motion.span
        className="block"
        initial={reduce ? false : { y: '105%' }}
        whileInView={{ y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 1.1, delay, ease }}
      >
        {children}
      </motion.span>
    </span>
  );
}

function Chapter({ step, index, active, on, reduce, onEnter }) {
  const ref = useRef(null);
  // "Active" while the chapter crosses the middle band of the screen.
  const inBand = useInView(ref, { margin: '-45% 0px -45% 0px' });
  useEffect(() => {
    if (inBand) onEnter(index);
  }, [inBand, index, onEnter]);
  const Vignette = step.vignette;

  return (
    <li
      ref={ref}
      id={`promise-step-${index + 1}`}
      className={cn(
        'scroll-mt-40 border-t border-ivory/12 py-[clamp(2.5rem,5vw,4.5rem)] transition-opacity duration-700 first:border-t-0 first:pt-0 last:pb-0',
        !reduce && !active && 'lg:opacity-45',
      )}
    >
      {/* Stage */}
      <motion.div
        initial={reduce ? false : { clipPath: 'inset(10% 8% 10% 8% round 4px)', opacity: 0 }}
        whileInView={{ clipPath: 'inset(0% 0% 0% 0% round 4px)', opacity: 1 }}
        viewport={{ once: true, amount: 0.35 }}
        transition={{ duration: 1.2, ease }}
        className="relative overflow-hidden rounded-xs bg-ivory shadow-[0_40px_80px_-40px_rgb(0_0_0/0.65)]"
      >
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,var(--marigold-tint),transparent_60%),radial-gradient(ellipse_at_80%_90%,var(--blush),transparent_55%)]"
        />
        {/* Inset gold frame with corner marks */}
        <span aria-hidden className="absolute inset-3 border border-gold/25" />
        {['top-2 left-2', 'top-2 right-2', 'bottom-2 left-2', 'right-2 bottom-2'].map((pos) => (
          <span
            key={pos}
            aria-hidden
            className={cn('absolute size-2 rotate-45 border border-gold/60 bg-ivory', pos)}
          />
        ))}
        <span
          aria-hidden
          className="absolute top-6 left-7 font-serif text-[0.8rem] text-gold-ink italic"
        >
          No. {pad(index + 1)}
        </span>
        <span
          aria-hidden
          className={cn(eyebrow, 'absolute top-6 right-7 text-[0.62rem] text-gold-ink')}
        >
          {step.tag}
        </span>
        <div className="relative px-6 pt-10 pb-6 [zoom:1.15] sm:[zoom:1.3]">
          <Vignette on={on} still={!!reduce} className="border-0 bg-none" />
        </div>
      </motion.div>

      {/* Copy */}
      <div className="mt-8 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-6 sm:gap-x-10">
        <span
          aria-hidden
          className={cn(
            'font-serif text-[clamp(3.5rem,7vw,6rem)] leading-[0.8] tracking-[-0.04em] text-transparent transition-colors duration-700 [-webkit-text-stroke:1px_var(--marigold)]',
            active && 'lg:text-marigold/15',
          )}
        >
          {pad(index + 1)}
        </span>
        <div>
          <p className={cn(eyebrow, 'text-marigold/80')}>
            <span className="sr-only">Step {index + 1} · </span>
            {step.tag}
          </p>
          <h3 className="mt-2.5 text-[clamp(1.7rem,2.6vw,2.4rem)] leading-[1.1] text-ivory">
            {step.title}
          </h3>
          <p className="mt-3 max-w-md text-[0.98rem] leading-[1.75] text-ivory/70">{step.text}</p>
        </div>
      </div>
    </li>
  );
}

/** Slowly turning circular seal of the promise. */
function Seal({ reduce }) {
  return (
    <span aria-hidden className="relative grid size-24 place-items-center">
      <motion.svg
        viewBox="0 0 100 100"
        className="absolute inset-0 size-full text-marigold/80"
        animate={reduce ? undefined : { rotate: 360 }}
        transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
      >
        <defs>
          <path id="seal-path" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
        </defs>
        <text className="fill-current text-[7px] font-[650] uppercase">
          <textPath href="#seal-path" textLength="236" lengthAdjust="spacing">
            {SEAL_TEXT}
          </textPath>
        </text>
      </motion.svg>
      <span className="grid size-11 place-items-center rounded-full border border-marigold/40 text-marigold">
        <BadgeCheck className="size-5 stroke-[1.5]" />
      </span>
    </span>
  );
}
