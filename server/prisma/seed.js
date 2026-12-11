import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

/**
 * Idempotent development seed. Safe to re-run: every row is upserted on a natural key.
 *
 * Creates the super admin, one staff user per role, Srinagar and Jammu with pincodes,
 * categories, two approved vendors with approved products (rent, buy and both), inventory,
 * product photos from prisma/seed-images (generated placeholders when a photo is missing) and
 * one makeup artist with services and hours.
 *
 * Passwords come from SEED_PASSWORD (default below, dev only). Staff must change it on first
 * login, and senior staff must enrol TOTP, exactly as in production.
 */
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

if (process.env.NODE_ENV === 'production' && !process.env.SEED_PASSWORD) {
  console.error('Refusing to seed production without SEED_PASSWORD');
  process.exit(1);
}
const PASSWORD = process.env.SEED_PASSWORD || 'Sanwaar@Dev2026!';
const SEED_IMAGES_DIR = path.join(import.meta.dirname, 'seed-images');
const STORAGE_DIR = path.resolve(process.env.LOCAL_STORAGE_DIR || './storage');
const API_URL = process.env.API_PUBLIC_URL || 'http://localhost:4000';
const ARGON = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 }; // same as src/utils/password.js

const rupees = (r) => r * 100;

// Old Phase 0 keys were renamed to the typed settings in src/config/settings.js.
const LEGACY_SETTING_KEYS = [
  'commission.default_bps',
  'rental.buffer_days',
  'checkout.hold_minutes',
  'cod.limits',
  'returns.policy',
  'tax.config',
];

const CITIES = [
  {
    slug: 'srinagar',
    name: 'Srinagar',
    state: 'Jammu and Kashmir',
    stateCode: '01',
    active: true,
    hubAddress: { line1: 'Sanwaar Hub, Residency Road', city: 'Srinagar', pincode: '190001' },
    pincodes: [
      ['190001', 'Lal Chowk'],
      ['190008', 'Rajbagh'],
      ['190015', 'Hyderpora'],
      ['190018', 'Bemina'],
    ],
  },
  {
    slug: 'jammu',
    name: 'Jammu',
    state: 'Jammu and Kashmir',
    stateCode: '01',
    active: true,
    hubAddress: { line1: 'Sanwaar Hub, Gandhi Nagar', city: 'Jammu', pincode: '180004' },
    pincodes: [
      ['180001', 'Old City'],
      ['180004', 'Gandhi Nagar'],
      ['180012', 'Trikuta Nagar'],
    ],
  },
];

const CATEGORIES = [
  { slug: 'lehenga', name: 'Lehenga', hsnCode: '6204', sortOrder: 1 },
  { slug: 'sherwani', name: 'Sherwani', hsnCode: '6203', sortOrder: 2 },
  { slug: 'saree', name: 'Saree', hsnCode: '5407', sortOrder: 3 },
  { slug: 'anarkali', name: 'Anarkali', hsnCode: '6204', sortOrder: 4 },
  { slug: 'pheran', name: 'Kashmiri Pheran', hsnCode: '6211', sortOrder: 5 },
  { slug: 'jewellery', name: 'Bridal Jewellery', hsnCode: '7117', sortOrder: 6 },
];

const STAFF = [
  { email: 'superadmin@sanwaar.local', role: 'SUPER_ADMIN', firstName: 'Super', lastName: 'Admin' },
  { email: 'admin@sanwaar.local', role: 'ADMIN', firstName: 'Asma', lastName: 'Admin' },
  { email: 'manager@sanwaar.local', role: 'MANAGER', firstName: 'Mehak', lastName: 'Manager' },
  {
    email: 'delivery@sanwaar.local',
    role: 'DELIVERY_EXECUTIVE',
    firstName: 'Danish',
    lastName: 'Rider',
    phone: '+919000000101',
  },
];

const VENDORS = [
  {
    email: 'vendor.zari@sanwaar.local',
    phone: '+919000000201',
    businessName: 'Zari House',
    contactName: 'Rafiq Ahmad',
    city: 'srinagar',
    products: [
      {
        slug: 'rani-pink-zardozi-lehenga',
        title: 'Rani pink zardozi lehenga',
        category: 'lehenga',
        description:
          'Hand-embroidered raw silk lehenga with zardozi borders, a net dupatta and a matching blouse. Fully lined and easy to alter by two sizes.',
        occasions: ['Wedding', 'Reception'],
        color: 'Pink',
        fabric: 'Raw silk',
        work: 'Zardozi',
        gender: 'WOMEN',
        condition: 'LIKE_NEW',
        mode: 'BOTH',
        sale: 85_000,
        rent: 12_000,
        deposit: 15_000,
        sizes: ['S', 'M', 'L'],
        palette: ['#D6246E', '#F9A826'],
      },
      {
        slug: 'maroon-velvet-bridal-lehenga',
        title: 'Maroon velvet bridal lehenga',
        category: 'lehenga',
        description:
          'Heavy velvet lehenga with gold dabka work and a double dupatta. A classic wedding-day look.',
        occasions: ['Wedding'],
        color: 'Maroon',
        fabric: 'Velvet',
        work: 'Dabka',
        gender: 'WOMEN',
        condition: 'LIKE_NEW',
        mode: 'RENT',
        rent: 15_000,
        deposit: 20_000,
        sizes: ['M', 'L'],
        palette: ['#7A1233', '#C99A2E'],
      },
      {
        slug: 'emerald-tilla-pheran',
        title: 'Emerald tilla pheran',
        category: 'pheran',
        description:
          'Kashmiri woollen pheran with fine tilla embroidery at the neck and sleeves. Made for mehndi and winter functions.',
        occasions: ['Mehndi', 'Engagement'],
        color: 'Green',
        fabric: 'Wool',
        work: 'Tilla',
        gender: 'WOMEN',
        condition: 'NEW',
        mode: 'BUY',
        sale: 18_500,
        sizes: ['Free'],
        palette: ['#0E9F6E', '#C99A2E'],
      },
      {
        slug: 'crimson-kashmiri-bridal-lehenga',
        title: 'Crimson Kashmiri bridal lehenga',
        category: 'lehenga',
        description:
          'Crimson silk lehenga with dense zari and sequin work, a scalloped net dupatta and a padded blouse. Made for the nikah and the baraat.',
        occasions: ['Wedding', 'Nikah'],
        color: 'Red',
        fabric: 'Silk',
        work: 'Zari',
        gender: 'WOMEN',
        condition: 'LIKE_NEW',
        mode: 'BOTH',
        sale: 1_10_000,
        rent: 18_000,
        deposit: 25_000,
        sizes: ['S', 'M', 'L'],
        palette: ['#9B1B30', '#C99A2E'],
      },
      {
        slug: 'silver-zari-red-bridal-lehenga',
        title: 'Silver zari red bridal lehenga',
        category: 'lehenga',
        description:
          'Deep red bridal lehenga worked in silver zari and kundan, paired with a sheer embroidered veil. Comes with can-can and latkans.',
        occasions: ['Wedding', 'Reception'],
        color: 'Red',
        fabric: 'Velvet',
        work: 'Zari',
        gender: 'WOMEN',
        condition: 'LIKE_NEW',
        mode: 'RENT',
        rent: 16_500,
        deposit: 22_000,
        sizes: ['S', 'M'],
        palette: ['#8A1C2B', '#D9D9D9'],
      },
    ],
  },
  {
    email: 'vendor.shahi@sanwaar.local',
    phone: '+919000000202',
    businessName: 'Shahi Libaas',
    contactName: 'Imran Khan',
    city: 'srinagar',
    products: [
      {
        slug: 'ivory-silk-sherwani',
        title: 'Ivory silk sherwani',
        category: 'sherwani',
        description:
          'Ivory raw-silk sherwani with tonal threadwork, churidar and stole. Structured shoulders and a tailored fit.',
        occasions: ['Wedding', 'Nikah'],
        color: 'Ivory',
        fabric: 'Raw silk',
        work: 'Threadwork',
        gender: 'MEN',
        condition: 'LIKE_NEW',
        mode: 'BOTH',
        sale: 45_000,
        rent: 7_000,
        deposit: 10_000,
        sizes: ['38', '40', '42'],
        palette: ['#FFF8F0', '#C99A2E'],
      },
      {
        slug: 'royal-blue-banarasi-saree',
        title: 'Royal blue Banarasi saree',
        category: 'saree',
        description:
          'Pure Banarasi silk saree with a gold zari border and an unstitched blouse piece.',
        occasions: ['Reception', 'Engagement'],
        color: 'Blue',
        fabric: 'Banarasi silk',
        work: 'Zari',
        gender: 'WOMEN',
        condition: 'NEW',
        mode: 'BUY',
        sale: 32_000,
        sizes: ['Free'],
        palette: ['#3B4FD8', '#C99A2E'],
      },
      {
        slug: 'marigold-anarkali-set',
        title: 'Marigold anarkali set',
        category: 'anarkali',
        description:
          'Floor-length georgette anarkali with gota patti and a contrast dupatta. Light enough to dance in.',
        occasions: ['Mehndi', 'Haldi'],
        color: 'Yellow',
        fabric: 'Georgette',
        work: 'Gota patti',
        gender: 'WOMEN',
        condition: 'LIKE_NEW',
        mode: 'RENT',
        rent: 4_500,
        deposit: 6_000,
        sizes: ['S', 'M'],
        palette: ['#F9A826', '#D6246E'],
      },
      {
        slug: 'navy-embroidered-sherwani',
        title: 'Navy embroidered sherwani',
        category: 'sherwani',
        description:
          'Midnight navy sherwani with tonal resham embroidery and a mandarin collar, worn with ivory churidar. Sharp for the reception.',
        occasions: ['Reception', 'Engagement'],
        color: 'Blue',
        fabric: 'Jacquard',
        work: 'Resham',
        gender: 'MEN',
        condition: 'NEW',
        mode: 'BOTH',
        sale: 38_000,
        rent: 6_000,
        deposit: 9_000,
        sizes: ['38', '40', '42', '44'],
        palette: ['#1D2B53', '#C99A2E'],
      },
      {
        slug: 'red-gold-banarasi-bridal-saree',
        title: 'Red and gold Banarasi bridal saree',
        category: 'saree',
        description:
          'Bridal red Katan silk Banarasi with a heavy gold zari pallu and border, and a stitched brocade blouse.',
        occasions: ['Wedding'],
        color: 'Red',
        fabric: 'Katan silk',
        work: 'Zari',
        gender: 'WOMEN',
        condition: 'NEW',
        mode: 'BOTH',
        sale: 54_000,
        rent: 8_500,
        deposit: 12_000,
        sizes: ['Free'],
        palette: ['#B3192B', '#C99A2E'],
      },
    ],
  },
];

const ARTIST = {
  email: 'artist.noor@sanwaar.local',
  phone: '+919000000301',
  slug: 'noor-bridal-studio',
  displayName: 'Noor Bridal Studio',
  firstName: 'Noor',
  lastName: 'Jahan',
  type: 'BOTH',
  bio: 'Bridal makeup and hair for ten years, specialising in soft glam and traditional Kashmiri looks.',
  city: 'srinagar',
  servicePincodes: ['190001', '190008', '190015'],
  travelFeePaise: rupees(500),
  services: [
    {
      name: 'Bridal makeup (HD)',
      type: 'MAKEUP',
      durationMinutes: 180,
      price: 25_000,
      description: 'HD bridal makeup with lashes, draping and touch-up kit.',
    },
    {
      name: 'Party makeup',
      type: 'MAKEUP',
      durationMinutes: 90,
      price: 6_000,
      description: 'For mehndi, engagement or reception guests.',
    },
    {
      name: 'Bridal hairstyling',
      type: 'HAIR',
      durationMinutes: 90,
      price: 8_000,
      description: 'Bun or open styling with accessory setting.',
    },
  ],
};

/** A simple ornamental placeholder (gradient + motif), re-encoded to WebP like real uploads. */
async function placeholderImage(seed, [a, b], label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500" viewBox="0 0 1200 1500">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="1200" height="1500" fill="url(#g)"/>
  <rect x="60" y="60" width="1080" height="1380" rx="40" fill="none" stroke="#FFF8F0" stroke-opacity=".7" stroke-width="6"/>
  <g transform="translate(600 700)" fill="none" stroke="#FFF8F0" stroke-opacity=".85" stroke-width="5">
    ${Array.from({ length: 12 }, (_, i) => `<ellipse rx="70" ry="220" transform="rotate(${i * 15})"/>`).join('')}
    <circle r="60" fill="#FFF8F0" fill-opacity=".9"/>
  </g>
  <text x="600" y="1260" text-anchor="middle" font-family="Georgia, serif" font-size="64" fill="#FFF8F0">${label}</text>
</svg>`;
  const key = `products/seed-${seed}.webp`;
  const out = path.join(STORAGE_DIR, 'public', key);
  await fs.mkdir(path.dirname(out), { recursive: true });
  const info = await sharp(Buffer.from(svg)).webp({ quality: 82 }).toFile(out);
  return { key, url: `${API_URL}/static/${key}`, width: info.width, height: info.height };
}

/** Real photos for a seed slug from prisma/seed-images (`<slug>-0.webp`, `<slug>-1.webp`, …). */
async function seedPhotos(slug) {
  const photos = [];
  for (let i = 0; ; i++) {
    const src = path.join(SEED_IMAGES_DIR, `${slug}-${i}.webp`);
    const buf = await fs.readFile(src).catch(() => null);
    if (!buf) break;
    const key = `products/seed-photo-${slug}-${i}.webp`;
    const out = path.join(STORAGE_DIR, 'public', key);
    await fs.mkdir(path.dirname(out), { recursive: true });
    await fs.writeFile(out, buf);
    const { width, height } = await sharp(buf).metadata();
    photos.push({ key, url: `${API_URL}/static/${key}`, width, height, sortOrder: i });
  }
  return photos;
}

/** Product images: real seed photos when present, otherwise generated placeholders. */
async function productImages(p) {
  const photos = await seedPhotos(p.slug);
  if (photos.length) return photos;
  const images = [];
  for (let i = 0; i < 2; i++) {
    const palette = i === 0 ? p.palette : [...p.palette].reverse();
    images.push({
      ...(await placeholderImage(`${p.slug}-${i}`, palette, p.title)),
      sortOrder: i,
    });
  }
  return images;
}

const isPlaceholder = (key) =>
  key.startsWith('products/seed-') && !key.startsWith('products/seed-photo-');

async function nextSeq(name) {
  const rows = await db.$queryRaw`
    INSERT INTO sequences (name, value) VALUES (${name}, 1)
    ON CONFLICT (name) DO UPDATE SET value = sequences.value + 1
    RETURNING value`;
  return Number(rows[0].value);
}

async function upsertUser(
  { email, phone, role, firstName, lastName, status = 'ACTIVE', staff = false },
  passwordHash,
) {
  const now = new Date();
  return db.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      phone: phone ?? null,
      role,
      status,
      firstName,
      lastName,
      passwordHash,
      emailVerifiedAt: now,
      phoneVerifiedAt: phone ? now : null,
      mustChangePassword: staff,
    },
  });
}

async function main() {
  const passwordHash = await hash(PASSWORD, ARGON);

  await db.setting.deleteMany({ where: { key: { in: LEGACY_SETTING_KEYS } } });

  // Cities and service areas
  const cities = {};
  for (const c of CITIES) {
    const { pincodes, ...data } = c;
    cities[c.slug] = await db.city.upsert({ where: { slug: c.slug }, update: {}, create: data });
    for (const [pincode, name] of pincodes) {
      await db.serviceArea.upsert({
        where: { pincode },
        update: {},
        create: { pincode, name, cityId: cities[c.slug].id },
      });
    }
  }

  // Categories
  const categories = {};
  for (const cat of CATEGORIES) {
    categories[cat.slug] = await db.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat,
    });
  }

  // Staff
  const staff = {};
  for (const s of STAFF) staff[s.role] = await upsertUser({ ...s, staff: true }, passwordHash);
  const reviewer = staff.ADMIN;

  // Vendors and products
  let productCount = 0;
  for (const v of VENDORS) {
    const user = await upsertUser(
      {
        email: v.email,
        phone: v.phone,
        role: 'VENDOR',
        firstName: v.contactName.split(' ')[0],
        lastName: v.contactName.split(' ')[1],
      },
      passwordHash,
    );
    let vendor = await db.vendor.findUnique({ where: { userId: user.id } });
    if (!vendor) {
      const n = await nextSeq('vendor_code');
      vendor = await db.vendor.create({
        data: {
          userId: user.id,
          vendorCode: `VND-${String(n).padStart(5, '0')}`,
          businessName: v.businessName,
          contactName: v.contactName,
          phone: v.phone,
          email: v.email,
          address: { line1: 'Shop 4, Polo View Market', city: 'Srinagar', pincode: '190001' },
          cityId: cities[v.city].id,
          status: 'APPROVED',
          approvedAt: new Date(),
          approvedById: reviewer.id,
          kyc: { create: { status: 'NOT_SUBMITTED' } },
        },
      });
    }

    for (const p of v.products) {
      productCount++;
      const existing = await db.product.findUnique({
        where: { slug: p.slug },
        include: { images: true },
      });
      if (existing) {
        // Swap generated placeholders from older seeds for real photos, once they exist.
        if (existing.images.every((img) => isPlaceholder(img.key))) {
          const photos = await seedPhotos(p.slug);
          if (photos.length) {
            await db.$transaction([
              db.productImage.deleteMany({ where: { productId: existing.id } }),
              db.productImage.createMany({
                data: photos.map((img) => ({ ...img, productId: existing.id })),
              }),
            ]);
          }
        }
        continue;
      }
      const images = await productImages(p);
      const rentable = p.mode !== 'BUY';
      const sellable = p.mode !== 'RENT';
      await db.product.create({
        data: {
          vendorId: vendor.id,
          categoryId: categories[p.category].id,
          cityId: cities[v.city].id,
          slug: p.slug,
          title: p.title,
          description: p.description,
          occasions: p.occasions,
          color: p.color,
          fabric: p.fabric,
          work: p.work,
          gender: p.gender,
          condition: p.condition,
          mode: p.mode,
          salePricePaise: sellable ? rupees(p.sale) : null,
          rentPricePaise: rentable ? rupees(p.rent) : null,
          rentPeriodDays: rentable ? 3 : null,
          rentalDurations: rentable ? [3, 5, 7] : [],
          securityDepositPaise: rentable ? rupees(p.deposit) : null,
          cleaningBufferDays: 2,
          hsnCode: categories[p.category].hsnCode,
          sizeChart: { unit: 'in', rows: p.sizes.map((s) => ({ size: s })) },
          status: 'APPROVED',
          submittedAt: new Date(),
          approvedAt: new Date(),
          reviewedById: reviewer.id,
          images: { create: images },
          inventory: {
            create: p.sizes.flatMap((size) =>
              // Two units of each size so rentals and purchases can be tried side by side.
              [1, 2].map((n) => ({
                sku: `${p.slug.slice(0, 12).toUpperCase()}-${size}-${n}-${randomBytes(2).toString('hex')}`,
                size,
                label: `Unit ${n}`,
              })),
            ),
          },
        },
      });
    }
  }

  // Artist
  const artistUser = await upsertUser(
    {
      email: ARTIST.email,
      phone: ARTIST.phone,
      role: 'ARTIST',
      firstName: ARTIST.firstName,
      lastName: ARTIST.lastName,
      staff: true,
    },
    passwordHash,
  );
  const existingArtist = await db.artist.findUnique({ where: { userId: artistUser.id } });
  const artistPhotos = await seedPhotos('artist-noor');
  if (
    existingArtist &&
    artistPhotos.length &&
    (existingArtist.portfolio ?? []).every((img) => isPlaceholder(img.key ?? ''))
  ) {
    await db.artist.update({
      where: { id: existingArtist.id },
      data: { portfolio: artistPhotos.map(({ sortOrder: _s, ...img }) => img) },
    });
  }
  if (!existingArtist) {
    await db.artist.create({
      data: {
        userId: artistUser.id,
        slug: ARTIST.slug,
        displayName: ARTIST.displayName,
        type: ARTIST.type,
        bio: ARTIST.bio,
        cityId: cities[ARTIST.city].id,
        servicePincodes: ARTIST.servicePincodes,
        travelFeePaise: ARTIST.travelFeePaise,
        portfolio: artistPhotos.length
          ? artistPhotos.map(({ sortOrder: _s, ...img }) => img)
          : [await placeholderImage('artist-noor', ['#0F9D9A', '#D6246E'], ARTIST.displayName)],
        services: {
          create: ARTIST.services.map(({ price, ...s }) => ({ ...s, pricePaise: rupees(price) })),
        },
        // Monday to Saturday, 8:00 to 20:00 IST.
        availability: {
          create: [1, 2, 3, 4, 5, 6].map((weekday) => ({
            weekday,
            startMinute: 8 * 60,
            endMinute: 20 * 60,
          })),
        },
      },
    });
  }

  // A verified demo customer (logs in by OTP; the dev SMS driver prints codes to the server log).
  await db.user.upsert({
    where: { phone: '+919000000401' },
    update: {},
    create: {
      phone: '+919000000401',
      role: 'CUSTOMER',
      firstName: 'Sana',
      lastName: 'Customer',
      phoneVerifiedAt: new Date(),
    },
  });

  console.error(
    [
      `Seeded ${CITIES.length} cities, ${CATEGORIES.length} categories, ${VENDORS.length} vendors, ${productCount} products, 1 artist, ${STAFF.length} staff.`,
      `Staff/vendor/artist password: ${process.env.SEED_PASSWORD ? '(from SEED_PASSWORD)' : PASSWORD}`,
      'Logins: ' +
        [...STAFF.map((s) => s.email), ...VENDORS.map((v) => v.email), ARTIST.email].join(', '),
      'Demo customer phone: 9000000401 (OTP printed in the server log in development)',
    ].join('\n'),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
