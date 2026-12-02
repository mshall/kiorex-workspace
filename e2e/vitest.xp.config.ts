import { defineConfig } from 'vitest/config';
import { BaseSequencer } from 'vitest/node';

/**
 * Cross-product harness (scripts/xp-stack.sh, scripts/xp-run.sh): one private stack, files strictly in a fixed order, never the shared-stack global teardown.
 * Order: xp-00 bootstrap, the xp flow and failure-injection suites, then the existing cross-product suites that already cover a master flow (XP_LEGACY, run unchanged on
 * this stack), and last the invariant sweep (xp-99) over everything the run wrote.
 */
export const XP_LEGACY = ['test/01-passport.e2e.ts', 'test/03-booking-golden.e2e.ts', 'test/07-cancellation-refund.e2e.ts', 'test/40-edge-money.e2e.ts', 'test/41-lab-orders-cross-product.e2e.ts', 'test/58-erx-relay.e2e.ts', 'test/11-nurse-lab.e2e.ts'];
// the xp flow suites run BEFORE the legacy ones: suite 41's last test revokes the lab facility (one-shot per database), which would block every later lab booking
const rank = (id: string) => (id.includes('/xp/xp-00') ? 0 : XP_LEGACY.some((f) => id.endsWith(f.slice(4))) ? 2 : id.includes('/xp/xp-99') ? 3 : 1);
class XpSequencer extends BaseSequencer {
  async sort(files: Parameters<BaseSequencer['sort']>[0]) { return [...files].sort((a, b) => rank(a.moduleId) - rank(b.moduleId) || a.moduleId.localeCompare(b.moduleId)); }
}
const only = process.env.XP_FILES?.split(',').filter(Boolean);
export default defineConfig({
  test: {
    include: only?.length ? only : ['test/xp/**/*.xp.ts', ...XP_LEGACY], testTimeout: 240_000, hookTimeout: 180_000, fileParallelism: false,
    setupFiles: ['./src/http.ts'], sequence: { sequencer: XpSequencer },
  },
});
