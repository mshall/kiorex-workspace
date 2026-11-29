import { defineConfig } from 'vitest/config';

// The eRx relay suite (58) runs alone on its private stack (scripts/rx-relay-stack.sh): no shared-stack global teardown, no Passport.
export default defineConfig({ test: { include: ['test/58-erx-relay.e2e.ts'], testTimeout: 240_000, hookTimeout: 120_000, fileParallelism: false, setupFiles: ['./src/http.ts'] } });
