// V5 Autopilot: reusable execution-adapter factories. An adapter performs the REAL domain operation through a port the product supplies
// (its own service, or the MessagingHub via signed API); this file holds no I/O. Each operation is idempotent on the key and compensable.
import type { ExecutionAdapter, ExecutionContext, ExecutionResult } from "./autopilot.ts";

/** Port to the product's task system: creating the same key twice returns the same task. */
export interface OwnedTaskPort {
  createTask(input: { idempotencyKey: string; ownerRole: string; title: string; targetRef: { sourceType: string; sourceId: string }; dueInHours: number }): Promise<{ taskId: string }>;
  cancelTask(taskId: string, reason: string): Promise<void>;
}

/** Creates an owned, dated task for a named role about the finding's first evidence source. It never contacts a patient or changes clinical or financial records,
 *  so it is the safe A3 action behind "follow up / chase / escalate" playbooks (expiring quotation, unconfirmed hotel, overdue follow-up, delayed sample ...). */
export function ownedTaskAdapter(id: string, port: OwnedTaskPort, opts: { ownerRole: string; dueInHours: number }): ExecutionAdapter {
  return {
    id,
    async execute(ctx: ExecutionContext): Promise<ExecutionResult> {
      const target = ctx.item.evidence[0];
      if (!target) throw new Error("NO_TARGET_EVIDENCE");
      const { taskId } = await port.createTask({ idempotencyKey: ctx.idempotencyKey, ownerRole: opts.ownerRole, title: ctx.playbook.recommendedAction, targetRef: target, dueInHours: opts.dueInHours });
      return { effectRef: { sourceType: "task", sourceId: taskId }, summary: `task ${taskId} for ${opts.ownerRole}` };
    },
    async compensate(_ctx: ExecutionContext, effect: ExecutionResult): Promise<void> {
      await port.cancelTask(effect.effectRef.sourceId, "autopilot compensation");
    },
  };
}
