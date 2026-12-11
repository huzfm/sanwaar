'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play, Star } from 'lucide-react';
import { formatPaise, MODE_LABEL } from '@/lib/format';
import { cn, textLink } from '@/lib/utils';

/** Drift speed of the auto-moving track, in pixels per second. */
const SPEED = 42;

/** Left inset that lines the first slide up with the page column, while the track bleeds right. */
const inset = 'pl-[max(clamp(1.25rem,4vw,4.5rem),calc((100%_-_86rem)/2))]';

const arrowBtn =
  'grid size-12 place-items-center rounded-full border border-brand-deep/20 bg-ivory/70 text-brand-deep backdrop-blur transition-all duration-300 hover:border-brand hover:bg-brand hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-[1.1rem] [&_svg]:stroke-[1.6]';

const wrap = (x, loop) => (loop > 0 ? ((x % loop) + loop) % loop : 0);

export function NewArrivalsCarousel({ products }) {
  const n = products.length;
  const trackRef = useRef(null);
  const sectionRef = useRef(null);
  const barRef = useRef(null);
  const dotRef = useRef(null);
  const inView = useInView(sectionRef, { amount: 0.15 });
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  // null = follow the visitor's motion preference until they press play/pause.
  const [playChoice, setPlayChoice] = useState(null);
  const playing = playChoice ?? !reduceMotion;

  // Enough copies of the list that the track can always wrap seamlessly.
  const copies = n < 2 ? 1 : Math.max(2, Math.ceil(10 / n));
  const moving = n > 1;

  // Mutable animation state, read by the rAF loop without re-rendering.
  const st = useRef({
    pos: 0,
    vel: 0,
    written: 0,
    hold: 0,
    hovered: false,
    focused: false,
    glide: null,
    drag: { active: false, moved: false, x: 0, start: 0 },
    loop: 0,
    stride: 0,
    inView: false,
    playing: true,
  });

  useEffect(() => {
    st.current.inView = inView;
  }, [inView]);
  useEffect(() => {
    st.current.playing = playing;
  }, [playing]);

  const measure = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const list = el.querySelectorAll('[data-slide]');
    if (list.length < 2) return;
    st.current.stride = list[1].offsetLeft - list[0].offsetLeft;
    st.current.loop = list[n]?.offsetLeft - list[0].offsetLeft || 0;
  }, [n]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || !moving) return;
    const s = st.current;
    measure();
    let raf;
    let last = performance.now();
    let lastIdx = -1;

    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { loop, stride } = s;
      const drifting =
        s.playing && s.inView && !s.hovered && !s.focused && !s.drag.active && now > s.hold;
      // Ease velocity so hovering glides to a stop instead of freezing.
      s.vel += ((drifting ? SPEED : 0) - s.vel) * Math.min(1, dt * 2.5);

      if (s.glide) {
        const g = s.glide;
        const t = Math.min(1, (now - g.t0) / g.dur);
        s.pos = g.from + (g.to - g.from) * (1 - Math.pow(1 - t, 3));
        if (t >= 1) s.glide = null;
      } else if (!s.drag.active) {
        s.pos += s.vel * dt;
      }
      if (!s.glide) s.pos = wrap(s.pos, loop);

      const x = wrap(s.pos, loop);
      el.scrollLeft = x;
      s.written = el.scrollLeft;

      if (loop > 0) {
        const pct = `${Math.max(4, (x / loop) * 100)}%`;
        if (barRef.current) barRef.current.style.width = pct;
        if (dotRef.current) dotRef.current.style.left = pct;
      }
      if (stride > 0) {
        const idx = Math.round(x / stride) % n;
        if (idx !== lastIdx) {
          lastIdx = idx;
          setActive(idx);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    // Native swipes / trackpad scrolls take over; drift resumes shortly after.
    const onScroll = () => {
      if (Math.abs(el.scrollLeft - s.written) > 1.5 && !s.drag.active) {
        s.pos = el.scrollLeft;
        s.vel = 0;
        s.glide = null;
        s.hold = performance.now() + 1800;
      }
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
    };
  }, [measure, moving, n]);

  const step = (dir) => {
    const s = st.current;
    if (!s.stride) return;
    const now = performance.now();
    const from = s.glide ? s.glide.to : s.pos;
    const to = (Math.round(from / s.stride) + dir) * s.stride;
    s.glide = { from: s.pos, to, t0: now, dur: 750 };
    s.vel = 0;
    s.hold = now + 2600;
  };

  // Mouse drag-to-scroll; touch uses native scrolling.
  const onPointerDown = (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const s = st.current;
    s.glide = null;
    s.drag = { active: true, moved: false, x: e.clientX, start: s.pos };
  };
  const onPointerMove = (e) => {
    const d = st.current.drag;
    if (!d.active) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      trackRef.current.setPointerCapture?.(e.pointerId);
    }
    if (d.moved) st.current.pos = d.start - dx;
  };
  const endDrag = () => {
    const s = st.current;
    if (!s.drag.active) return;
    s.drag.active = false;
    s.vel = 0;
    s.hold = performance.now() + 1200;
  };
  const onClickCapture = (e) => {
    if (st.current.drag.moved) {
      e.preventDefault();
      e.stopPropagation();
      st.current.drag.moved = false;
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(-1);
    }
  };

  const pad = (v) => String(v).padStart(2, '0');
  const items = Array.from({ length: copies }, (_, c) =>
    products.map((p, i) => ({ p, i, c })),
  ).flat();

  return (
    <section
      ref={sectionRef}
      aria-labelledby="new-h"
      aria-roledescription="carousel"
      className="relative overflow-hidden border-t border-line bg-linear-to-b from-ivory via-blush/55 to-ivory py-[clamp(3rem,6vw,6.5rem)]"
      onFocusCapture={(e) => {
        if (e.target.matches(':focus-visible')) st.current.focused = true;
      }}
      onBlurCapture={() => {
        st.current.focused = false;
      }}
    >
      {/* Soft decorative glows */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 -left-32 size-[34rem] rounded-full bg-marigold/30 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 bottom-0 size-[30rem] rounded-full bg-brand/10 blur-3xl"
      />

      <div className="relative mx-auto flex w-[min(100%_-_clamp(2.5rem,8vw,9rem),86rem)] flex-wrap items-end justify-between gap-x-8 gap-y-6">
        <div>
          <p className="flex items-center gap-3 text-[0.69rem] font-[650] tracking-[0.17em] text-brand uppercase">
            <span aria-hidden className="h-px w-[2.3rem] bg-current" />
            Fresh from the atelier
          </p>
          <h2
            id="new-h"
            className="mt-3 text-[clamp(2.2rem,4.2vw,3.9rem)] leading-[1.05] tracking-[-0.045em]"
          >
            New this{' '}
            <em className="font-[family-name:Georgia,serif] font-normal text-brand">season.</em>
          </h2>
          <p className="mt-3 max-w-md text-[0.95rem] leading-[1.65] text-ink-muted">
            Just-arrived lehengas, sherwanis and sarees, each one checked by hand before it reaches
            you.
          </p>
        </div>

        <div className="flex items-center gap-5">
          <p className="font-serif text-ink tabular-nums" aria-live="polite">
            <span className="text-[1.9rem] leading-none">{pad(active + 1)}</span>
            <span className="mx-1.5 text-ink-muted">/</span>
            <span className="text-ink-muted">{pad(n)}</span>
          </p>
          <div className="flex gap-2.5">
            {moving ? (
              <button
                type="button"
                className={cn(arrowBtn, 'size-10 border-transparent bg-transparent')}
                onClick={() => setPlayChoice(!playing)}
                aria-label={playing ? 'Pause auto-scroll' : 'Play auto-scroll'}
                aria-pressed={!playing}
              >
                {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
              </button>
            ) : null}
            <button
              type="button"
              className={arrowBtn}
              onClick={() => step(-1)}
              disabled={!moving}
              aria-label="Previous pieces"
            >
              <ArrowLeft aria-hidden />
            </button>
            <button
              type="button"
              className={arrowBtn}
              onClick={() => step(1)}
              disabled={!moving}
              aria-label="Next pieces"
            >
              <ArrowRight aria-hidden />
            </button>
          </div>
        </div>
      </div>

      <ul
        ref={trackRef}
        tabIndex={0}
        aria-label="New arrivals"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onMouseEnter={() => {
          st.current.hovered = true;
        }}
        onMouseLeave={() => {
          st.current.hovered = false;
        }}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        className={cn(
          'relative mt-[clamp(2rem,3.5vw,3.25rem)] flex items-start gap-[clamp(1rem,1.8vw,1.75rem)] overflow-x-auto overscroll-x-contain pb-14 select-none [scrollbar-width:none] focus-visible:outline-none md:cursor-grab md:active:cursor-grabbing [&::-webkit-scrollbar]:hidden',
          inset,
        )}
      >
        {items.map(({ p, i, c }) => (
          <motion.li
            key={`${c}-${p.id}`}
            data-slide
            aria-hidden={c > 0 || undefined}
            aria-roledescription={c === 0 ? 'slide' : undefined}
            aria-label={c === 0 ? `${i + 1} of ${n}` : undefined}
            initial={reduceMotion ? false : { opacity: 0, y: 36 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{
              duration: 0.8,
              delay: c === 0 ? Math.min(i, 5) * 0.08 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={cn(
              'w-[min(74vw,20rem)] shrink-0 sm:w-[clamp(15rem,36vw,21rem)] lg:w-[clamp(16rem,23vw,22rem)]',
              i % 2 === 1 && 'md:mt-12',
            )}
          >
            <Slide
              product={p}
              index={i}
              priority={c === 0 && i < 2}
              isActive={i === active}
              duplicate={c > 0}
            />
          </motion.li>
        ))}
      </ul>

      {/* Scroll-linked progress rail */}
      <div className="relative mx-auto -mt-6 w-[min(100%_-_clamp(2.5rem,8vw,9rem),86rem)]">
        <div className="flex items-center justify-between gap-6">
          <div className="relative h-px flex-1 bg-brand-deep/15">
            <div ref={barRef} className="absolute inset-y-0 left-0 w-[4%] bg-brand" />
            <div
              ref={dotRef}
              aria-hidden
              className="absolute top-1/2 left-[4%] size-2 -translate-1/2 rounded-full bg-brand shadow-[0_0_0_4px_rgb(144_62_50/0.15)]"
            />
          </div>
          <Link className={textLink} href="/shop?sort=newest">
            View all new arrivals <ArrowRight aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

function Slide({ product, index, priority, isActive, duplicate }) {
  const img = product.images?.[0];
  const alt = product.images?.[1];
  return (
    <Link
      href={`/p/${product.slug}`}
      draggable={false}
      tabIndex={duplicate ? -1 : undefined}
      className="group block rounded-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div
        className={cn(
          'relative aspect-3/4 overflow-hidden rounded-xs bg-blush shadow-[0_24px_50px_-30px_rgb(55_39_28/0.55)] transition-shadow duration-500 group-hover:shadow-[0_34px_70px_-30px_rgb(55_39_28/0.7)]',
        )}
      >
        {img ? (
          <>
            <Image
              src={img.url}
              alt=""
              fill
              draggable={false}
              sizes="(min-width: 1024px) 23vw, (min-width: 640px) 36vw, 74vw"
              className={cn(
                'object-cover transition-all duration-[1.2s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]',
                alt && 'group-hover:opacity-0',
              )}
              priority={priority}
            />
            {alt ? (
              <Image
                src={alt.url}
                alt=""
                fill
                draggable={false}
                sizes="(min-width: 1024px) 23vw, (min-width: 640px) 36vw, 74vw"
                className="scale-[1.06] object-cover opacity-0 transition-all duration-[1.2s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-100 group-hover:opacity-100"
              />
            ) : null}
          </>
        ) : (
          <span className="absolute inset-0 grid place-items-center text-xs text-ink-muted">
            Photo unavailable
          </span>
        )}

        {/* Top: edition number and mode */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between bg-linear-to-b from-black/30 to-transparent p-4 pb-10">
          <span className="font-serif text-[0.95rem] text-white/95 italic">
            No. {String(index + 1).padStart(2, '0')}
          </span>
          <span className="rounded-full bg-ivory/90 px-2.5 py-1 text-[0.66rem] font-[650] tracking-[0.12em] text-brand-deep uppercase backdrop-blur">
            {MODE_LABEL[product.mode]}
          </span>
        </div>

        {/* Bottom: reveal on hover */}
        <div className="absolute inset-x-0 bottom-0 flex translate-y-full items-center justify-between bg-linear-to-t from-brand-deep/85 via-brand-deep/50 to-transparent p-4 pt-14 text-white transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-focus-visible:translate-y-0">
          <span className="text-[0.72rem] font-[650] tracking-[0.16em] uppercase">
            Discover the piece
          </span>
          <span className="grid size-9 place-items-center rounded-full bg-white text-brand-deep transition-transform duration-500 group-hover:rotate-45">
            <ArrowUpRight className="size-4" aria-hidden />
          </span>
        </div>

        {/* Active slide accent */}
        <span
          aria-hidden
          className={cn(
            'absolute bottom-0 left-0 h-[3px] bg-marigold transition-all duration-700 ease-out',
            isActive ? 'w-full' : 'w-0',
          )}
        />
      </div>

      <div className="mt-4 px-0.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 font-serif text-[1.2rem] leading-snug text-ink transition-colors group-hover:text-brand">
            {product.title}
          </h3>
          {product.rating?.count ? (
            <span className="mt-1 inline-flex shrink-0 items-center gap-1 text-xs text-ink-muted">
              <Star className="size-3.5 fill-marigold text-marigold" aria-hidden />
              {product.rating.average}
            </span>
          ) : null}
        </div>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-ink-muted">
          {product.rentPricePaise != null ? (
            <span>
              <span className="font-semibold text-ink">{formatPaise(product.rentPricePaise)}</span>{' '}
              rent · {product.rentPeriodDays}d
            </span>
          ) : null}
          {product.salePricePaise != null ? (
            <span>
              <span className="font-semibold text-ink">{formatPaise(product.salePricePaise)}</span>{' '}
              to buy
            </span>
          ) : null}
        </p>
      </div>
    </Link>
  );
}
