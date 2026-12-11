/**
 * RBAC permission map. Deny by default: a role has only what is listed here.
 * Ownership checks (vendor -> own products, executive -> assigned tasks) live in services.
 */
export const ROLES = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  VENDOR: 'VENDOR',
  ARTIST: 'ARTIST',
  DELIVERY_EXECUTIVE: 'DELIVERY_EXECUTIVE',
  MANAGER: 'MANAGER',
  ADMIN: 'ADMIN',
  SUPER_ADMIN: 'SUPER_ADMIN',
});

export const P = Object.freeze({
  // customer
  CATALOG_BROWSE: 'catalog:browse',
  CART_MANAGE_OWN: 'cart:manage_own',
  ORDER_CREATE: 'order:create',
  ORDER_READ_OWN: 'order:read_own',
  ADDRESS_MANAGE_OWN: 'address:manage_own',
  REVIEW_WRITE_OWN: 'review:write_own',
  ARTIST_BOOKING_CREATE: 'artist_booking:create',
  // vendor
  PRODUCT_MANAGE_OWN: 'product:manage_own',
  INVENTORY_MANAGE_OWN: 'inventory:manage_own',
  VENDOR_ORDER_READ_OWN: 'vendor_order:read_own',
  PAYOUT_READ_OWN: 'payout:read_own',
  // artist
  ARTIST_PROFILE_MANAGE_OWN: 'artist_profile:manage_own',
  ARTIST_BOOKING_READ_OWN: 'artist_booking:read_own',
  // delivery
  DELIVERY_TASK_READ_ASSIGNED: 'delivery_task:read_assigned',
  DELIVERY_TASK_UPDATE_ASSIGNED: 'delivery_task:update_assigned',
  COD_COLLECT: 'cod:collect',
  // manager+
  PRODUCT_REVIEW: 'product:review',
  DELIVERY_TASK_ASSIGN: 'delivery_task:assign',
  DISPUTE_RESOLVE: 'dispute:resolve',
  COD_RECONCILE: 'cod:reconcile',
  ORDER_READ_ALL: 'order:read_all',
  STAFF_MANAGE_DELIVERY: 'staff:manage_delivery',
  REPORT_READ: 'report:read',
  CUSTOMER_MANAGE: 'customer:manage',
  SUPPORT_MANAGE: 'support:manage',
  // admin+
  VENDOR_MANAGE: 'vendor:manage',
  VENDOR_KYC_READ: 'vendor_kyc:read',
  ARTIST_MANAGE: 'artist:manage',
  STAFF_MANAGE: 'staff:manage',
  DEPOSIT_OVERRIDE: 'deposit:override',
  PAYOUT_MANAGE: 'payout:manage',
  CITY_MANAGE: 'city:manage',
  SETTINGS_MANAGE: 'settings:manage',
  AUDIT_READ: 'audit:read',
  DATA_EXPORT: 'data:export',
  // super admin only
  ADMIN_MANAGE: 'admin:manage',
  SYSTEM_SETTINGS_MANAGE: 'system_settings:manage',
});

const customer = [
  P.CATALOG_BROWSE,
  P.CART_MANAGE_OWN,
  P.ORDER_CREATE,
  P.ORDER_READ_OWN,
  P.ADDRESS_MANAGE_OWN,
  P.REVIEW_WRITE_OWN,
  P.ARTIST_BOOKING_CREATE,
];
const vendor = [
  P.PRODUCT_MANAGE_OWN,
  P.INVENTORY_MANAGE_OWN,
  P.VENDOR_ORDER_READ_OWN,
  P.PAYOUT_READ_OWN,
];
const artist = [P.ARTIST_PROFILE_MANAGE_OWN, P.ARTIST_BOOKING_READ_OWN];
const delivery = [P.DELIVERY_TASK_READ_ASSIGNED, P.DELIVERY_TASK_UPDATE_ASSIGNED, P.COD_COLLECT];
const manager = [
  P.PRODUCT_REVIEW,
  P.DELIVERY_TASK_ASSIGN,
  P.DISPUTE_RESOLVE,
  P.COD_RECONCILE,
  P.ORDER_READ_ALL,
  P.STAFF_MANAGE_DELIVERY,
  P.REPORT_READ,
  P.CUSTOMER_MANAGE,
  P.SUPPORT_MANAGE,
];
const admin = [
  ...manager,
  P.VENDOR_MANAGE,
  P.VENDOR_KYC_READ,
  P.ARTIST_MANAGE,
  P.STAFF_MANAGE,
  P.DEPOSIT_OVERRIDE,
  P.PAYOUT_MANAGE,
  P.CITY_MANAGE,
  P.SETTINGS_MANAGE,
  P.AUDIT_READ,
  P.DATA_EXPORT,
];
const superAdmin = [...admin, P.ADMIN_MANAGE, P.SYSTEM_SETTINGS_MANAGE];

/** @type {Readonly<Record<string, ReadonlySet<string>>>} */
export const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.CUSTOMER]: new Set(customer),
  [ROLES.VENDOR]: new Set(vendor),
  [ROLES.ARTIST]: new Set(artist),
  [ROLES.DELIVERY_EXECUTIVE]: new Set(delivery),
  [ROLES.MANAGER]: new Set(manager),
  [ROLES.ADMIN]: new Set(admin),
  [ROLES.SUPER_ADMIN]: new Set(superAdmin),
});

/** Roles that sign in through the admin app (and its cookie/audience). */
export const ADMIN_APP_ROLES = new Set([
  ROLES.VENDOR,
  ROLES.ARTIST,
  ROLES.DELIVERY_EXECUTIVE,
  ROLES.MANAGER,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
]);

/** Roles that must have TOTP 2FA enabled. */
export const TOTP_REQUIRED_ROLES = new Set([ROLES.MANAGER, ROLES.ADMIN, ROLES.SUPER_ADMIN]);

/**
 * @param {string | undefined} role
 * @param {string} permission
 */
export function hasPermission(role, permission) {
  return Boolean(role && ROLE_PERMISSIONS[role]?.has(permission));
}
