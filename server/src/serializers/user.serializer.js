/** Self view of the signed-in account (no hashes, secrets or internal counters). */
export const serializeMe = (u) => ({
  id: u.id,
  role: u.role,
  status: u.status,
  firstName: u.firstName ?? null,
  lastName: u.lastName ?? null,
  phone: u.phone ?? null,
  email: u.email ?? null,
  emailVerified: Boolean(u.emailVerifiedAt),
  phoneVerified: Boolean(u.phoneVerifiedAt),
  hasPassword: Boolean(u.passwordHash),
  totpEnabled: Boolean(u.totpEnabledAt),
  mustChangePassword: Boolean(u.mustChangePassword),
  createdAt: u.createdAt,
});

/** Staff list/detail for admins. */
export const serializeStaff = (u) => ({
  id: u.id,
  role: u.role,
  status: u.status,
  firstName: u.firstName,
  lastName: u.lastName,
  email: u.email,
  phone: u.phone,
  totpEnabled: Boolean(u.totpEnabledAt),
  mustChangePassword: u.mustChangePassword,
  lockedUntil: u.lockedUntil,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
});

/** Customer record for admins. */
export const serializeCustomerAdmin = (u) => ({
  id: u.id,
  status: u.status,
  firstName: u.firstName,
  lastName: u.lastName,
  email: u.email,
  phone: u.phone,
  codBlocked: u.codBlocked,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
});
