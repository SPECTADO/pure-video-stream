import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ClsService } from "nestjs-cls";
import { createPrismaClient, type PrismaClient, TENANT_SCOPED_MODELS } from "@spectado/db";
import { CLS_KEY_TENANT_ID } from "../request-context";

function toCamelModelName(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

function isTenantScoped(model: string | undefined): boolean {
  if (!model) return false;
  return (TENANT_SCOPED_MODELS as readonly string[]).includes(toCamelModelName(model));
}

const READ_OR_DELETE_FILTER_OPS = new Set([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "findUnique",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "delete",
  "updateMany",
  "deleteMany",
]);

/** Builds a Prisma Client wrapped in a tenant-isolation extension: every
 * query against a TENANT_SCOPED_MODELS model is ANDed with the tenantId held
 * in the current request's CLS (AsyncLocalStorage) context, and every create
 * has tenantId injected. Fails closed — throws rather than running an
 * unscoped query — if no tenant context is present. This is the single
 * mechanism that guarantees cross-tenant data isolation; guards only check
 * that a tenant context *exists*, not that every query respects it. */
function buildExtendedClient(cls: ClsService) {
  const base = createPrismaClient();
  return base.$extends({
    name: "tenant-isolation",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }: any) {
          if (!isTenantScoped(model)) {
            return query(args);
          }

          const tenantId = cls.get(CLS_KEY_TENANT_ID);
          if (!tenantId) {
            throw new Error(
              `Refusing to run ${model}.${operation}: no tenant context in CLS. ` +
                "Tenant-scoped queries must run inside an authenticated request.",
            );
          }

          if (READ_OR_DELETE_FILTER_OPS.has(operation)) {
            args.where = { ...(args.where ?? {}), tenantId };
          } else if (operation === "create") {
            if (args.data?.tenantId && args.data.tenantId !== tenantId) {
              throw new Error(`Refusing to create ${model} with a tenantId that doesn't match the request context`);
            }
            args.data = { ...args.data, tenantId };
          } else if (operation === "createMany") {
            const rows = Array.isArray(args.data) ? args.data : [args.data];
            args.data = rows.map((row: any) => {
              if (row.tenantId && row.tenantId !== tenantId) {
                throw new Error(`Refusing to create ${model} with a tenantId that doesn't match the request context`);
              }
              return { ...row, tenantId };
            });
          } else if (operation === "upsert") {
            args.where = { ...(args.where ?? {}), tenantId };
            args.create = { ...(args.create ?? {}), tenantId };
          }

          return query(args);
        },
      },
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof buildExtendedClient>;

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  /** Tenant-scoped client — use this for all normal request-handling code. */
  readonly db: ExtendedPrismaClient;
  /** Unscoped client — use ONLY where tenant isn't known yet (e.g. embed
   * token lookup by id before its tenant claim is verified) or for
   * platform-level (non-tenant) models. Never use this for request handling
   * that touches TENANT_SCOPED_MODELS without manually filtering tenantId. */
  readonly raw: PrismaClient;

  constructor(private readonly cls: ClsService) {
    this.raw = createPrismaClient();
    this.db = buildExtendedClient(cls);
  }

  async onModuleInit() {
    await this.raw.$connect();
  }

  async onModuleDestroy() {
    await this.raw.$disconnect();
    await this.db.$disconnect();
  }
}
