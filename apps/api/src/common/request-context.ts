/** Keys stored in the per-request CLS (AsyncLocalStorage) context. Populated
 * by JwtStrategy.validate() for authenticated tenant requests. The tenant-
 * isolation Prisma extension (see common/prisma/prisma.service.ts) reads
 * `tenantId` from here — if it's absent, tenant-scoped queries are refused
 * rather than run unfiltered. */
export interface RequestContext {
  tenantId: string;
  userId: string;
  role: string;
}

export const CLS_KEY_TENANT_ID = "tenantId";
export const CLS_KEY_USER_ID = "userId";
export const CLS_KEY_ROLE = "role";
