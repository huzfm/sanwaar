export default function AuthLayout({ children }) {
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-rows-1 lg:grid-cols-[minmax(20rem,0.85fr)_1.15fr]">
      <header className="flex flex-col justify-between bg-brand-deep px-6 py-6 text-ivory lg:px-14 lg:py-12">
        <p className="font-serif text-3xl tracking-tight">Sanwaar</p>
        <div className="lg:pb-14">
          <p className="mt-2 font-serif text-xl text-ivory lg:max-w-sm lg:text-5xl">
            Staff &amp; partner workspace
          </p>
          <p className="mt-5 hidden max-w-xs leading-relaxed text-ivory/80 lg:block">
            Manage collections, bookings and fulfilment for Sanwaar.
          </p>
        </div>
      </header>
      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">{children}</div>
      </section>
    </main>
  );
}
