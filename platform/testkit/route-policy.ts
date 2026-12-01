// E02 test kit: route-level default deny. Every HTTP handler is either explicitly public (own authentication), demands a permission, or is on a reviewed, pinned
// signed-in-only list, so a new route can never silently become "any logged-in user may call it". Framework-neutral: the product (or `collectNestRoutes`) supplies the inventory.
export interface RouteDecl { id: string; location: string; isPublic: boolean; permissions: readonly string[] }
export interface RoutePolicyReport { total: number; publicRoutes: number; permRoutes: number; signedInOnly: string[]; unreviewed: string[]; staleReviewed: string[] }

export function auditRoutePolicies(routes: readonly RouteDecl[], reviewedSignedInOnly: ReadonlySet<string>): RoutePolicyReport {
  const signedInOnly = routes.filter((r) => !r.isPublic && !r.permissions.length);
  const ids = new Set(routes.map((r) => r.id));
  return {
    total: routes.length, publicRoutes: routes.filter((r) => r.isPublic).length, permRoutes: routes.filter((r) => !r.isPublic && r.permissions.length).length,
    signedInOnly: signedInOnly.map((r) => r.location),
    unreviewed: signedInOnly.filter((r) => !reviewedSignedInOnly.has(r.id)).map((r) => r.location),
    staleReviewed: [...reviewedSignedInOnly].filter((id) => !ids.has(id)), // pinned handlers that no longer exist: prune the list
  };
}

/**
 * Framework adapter, dependency-injected so this kit imports no framework: the product passes the NestJS symbols it already depends on.
 *   collectNestRoutes({ DiscoveryService, MetadataScanner, Reflector, ModulesContainer, METHOD_METADATA, PATH_METADATA }, app, { IS_PUBLIC, REQUIRES_PERM })
 */
export interface NestSymbols { DiscoveryService: new (c: unknown) => { getControllers(): Array<{ instance: unknown; metatype: unknown }> }; MetadataScanner: new () => { getAllMethodNames(proto: object): string[] }; Reflector: unknown; ModulesContainer: unknown; METHOD_METADATA: string; PATH_METADATA: string }
export interface NestApp { get(token: unknown): unknown }
export function collectNestRoutes(n: NestSymbols, app: NestApp, keys: { IS_PUBLIC: unknown; REQUIRES_PERM: unknown }): RouteDecl[] {
  const reflector = app.get(n.Reflector) as { getAllAndOverride<T>(key: unknown, targets: unknown[]): T };
  const scanner = new n.MetadataScanner(); const out: RouteDecl[] = [];
  const R = Reflect as unknown as { getMetadata(k: string, t: unknown): unknown };
  for (const w of new n.DiscoveryService(app.get(n.ModulesContainer)).getControllers()) {
    const inst = w.instance as Record<string, unknown> | null; const cls = w.metatype as { name: string } | null; if (!inst || !cls) continue;
    const base = String(R.getMetadata(n.PATH_METADATA, cls) ?? "");
    for (const name of scanner.getAllMethodNames(Object.getPrototypeOf(inst))) {
      const fn = inst[name]; if (R.getMetadata(n.METHOD_METADATA, fn) === undefined) continue;
      out.push({ id: `${cls.name}.${name}`, location: `${cls.name}.${name} [${base}/${String(R.getMetadata(n.PATH_METADATA, fn))}]`,
        isPublic: !!reflector.getAllAndOverride<boolean>(keys.IS_PUBLIC, [fn, cls]), permissions: reflector.getAllAndOverride<string[] | undefined>(keys.REQUIRES_PERM, [fn, cls]) ?? [] });
    }
  }
  return out;
}
