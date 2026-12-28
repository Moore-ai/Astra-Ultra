package com.astra.agent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.astra.agent.approval.ApprovalDecision;
import com.astra.agent.approval.ToolApproval;
import com.astra.agent.run.ToolCallStatus;
import com.astra.agent.session.AgentRunStatus;
import com.astra.agent.view.AgentViews;
import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditAction;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Approval state machine: owner-only, idempotent, conflicting directions, TTL and execution safety. */
class AgentApprovalTest {
  private static void assertAllTraceSchemas(AgentTestHarness h, long runId) {
    for (var event : h.events(runId)) {
      TraceSchemaAssert.assertValid(event, h.json);
    }
  }

  private static AgentViews.RunCreated startQuestionApproval(AgentTestHarness h,
                                                            AgentViews.Session session) {
    h.llm.enqueueToolCall("cq-1", "create_question",
        "{\"eventId\":2,\"title\":\"空调保修\",\"questionText\":\"压缩机是否在保修期内？\","
            + "\"assigneeId\":8,\"sourceMessageIds\":[803]}");
    return h.startRun(session.id(), "帮我创建问题单");
  }

  private static AgentViews.RunCreated startTaskApproval(AgentTestHarness h,
                                                          AgentViews.Session session) {
    h.llm.enqueueToolCall("ct-1", "create_task",
        "{\"eventId\":2,\"text\":\"联系厂家更换压缩机\",\"ownerId\":8,"
            + "\"dueText\":\"2026-12-30\",\"sourceMessageIds\":[803,804]}");
    return h.startRun(session.id(), "帮我创建任务");
  }

  @Test
  void confirmExecutesWriteToolOnceAndSameDirectionReplayIsIdempotent() {
    AgentTestHarness h = new AgentTestHarness();
    AgentViews.Session session = h.newSession();
    AgentViews.RunCreated created = startQuestionApproval(h, session);

    assertThat(h.run(created.runId()).status()).isEqualTo(AgentRunStatus.WAITING_APPROVAL);
    var call = h.toolCalls.findByRunId(created.runId()).get(0);
    assertThat(call.status()).isEqualTo(ToolCallStatus.PENDING_APPROVAL);
    assertThat(call.readOnly()).isFalse();
    ToolApproval approval = h.approvals.findByToolCallId(call.id()).orElseThrow();
    assertThat(approval.pending()).isTrue();
    assertThat(approval.userId()).isEqualTo(AgentTestHarness.USER_MAIN);
    assertThat(approval.expiresAt()).isEqualTo(h.clock.instant()
        .atZone(h.clock.getZone()).toOffsetDateTime().plusMinutes(10));
    assertThat(h.workbench.questionCreates).isEmpty();
    assertThat(h.traceTypes(created.runId())).containsExactly(
        "run_started", "status", "tool_call", "approval_required");

    h.llm.enqueueText("问题单已创建完成。");
    AgentViews.ApprovalResult confirmed = h.approvalService.confirm(h.core.requireCurrent(),
        approval.id(), "req_approve");

    assertThat(confirmed.decision()).isEqualTo(ApprovalDecision.APPROVED);
    assertThat(confirmed.toolStatus()).isEqualTo(ToolCallStatus.SUCCEEDED);
    assertThat(confirmed.message()).isEqualTo("执行成功");
    assertThat(confirmed.decidedAt()).isNotNull();
    assertThat(h.workbench.questionCreates).hasSize(1);
    assertThat(h.workbench.questionCreates.get(0).actorId())
        .isEqualTo(AgentTestHarness.USER_MAIN);
    assertThat(h.workbench.questionCreates.get(0).command().eventId())
        .isEqualTo(AgentTestHarness.EVENT_ID);
    assertThat(h.workbench.questionCreates.get(0).command().assigneeId())
        .isEqualTo(AgentTestHarness.USER_MAIN);
    assertThat(h.workbench.events.get(AgentTestHarness.EVENT_ID).questions())
        .extracting(q -> q.code()).contains("Q-101");
    assertThat(h.run(created.runId()).status()).isEqualTo(AgentRunStatus.SUCCEEDED);
    assertThat(h.traceTypes(created.runId())).containsExactly(
        "run_started", "status", "tool_call", "approval_required", "approval_decided",
        "tool_result", "text_delta", "text", "run_finished");
    assertAllTraceSchemas(h, created.runId());
    assertThat(h.audits(AuditAction.AGENT_TOOL_APPROVED)).hasSize(1);
    assertThat(h.audits(AuditAction.AGENT_TOOL_APPROVED).get(0).actorId())
        .isEqualTo(AgentTestHarness.USER_MAIN);
    assertThat(h.audits(AuditAction.AGENT_TOOL_EXECUTED)).hasSize(1);
    assertThat(h.audits(AuditAction.AGENT_TOOL_EXECUTED).get(0).entry().result())
        .isEqualTo(com.astra.core.api.AuditService.Result.SUCCESS);
    assertThat(h.audits(AuditAction.AGENT_RUN_FINISHED)).hasSize(1);

    // Same direction replay returns the original decision and never re-executes the tool.
    int traceCount = h.events(created.runId()).size();
    AgentViews.ApprovalResult replay = h.approvalService.confirm(h.core.requireCurrent(),
        approval.id(), "req_approve_again");
    assertThat(replay.decision()).isEqualTo(ApprovalDecision.APPROVED);
    assertThat(replay.toolStatus()).isEqualTo(ToolCallStatus.SUCCEEDED);
    assertThat(replay.decidedAt()).isEqualTo(confirmed.decidedAt());
    assertThat(h.workbench.questionCreates).hasSize(1);
    assertThat(h.events(created.runId())).hasSize(traceCount);
    assertThat(h.audits(AuditAction.AGENT_TOOL_APPROVED)).hasSize(1);

    // Conflicting direction after approval is rejected with the documented error.
    assertThatThrownBy(() -> h.approvalService.reject(h.core.requireCurrent(), approval.id(),
        "反悔", "req_reject_late"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.APPROVAL_ALREADY_DECIDED));
    assertThat(h.workbench.questionCreates).hasSize(1);

    AgentViews.RunDetail detail = h.runDetail(created.runId());
    assertThat(detail.toolCalls()).hasSize(1);
    assertThat(detail.toolCalls().get(0).status()).isEqualTo(ToolCallStatus.SUCCEEDED);
    assertThat(detail.toolCalls().get(0).approvalId()).isEqualTo(approval.id());
    assertThat(detail.toolCalls().get(0).expiresAt()).isEqualTo(approval.expiresAt());
    assertThat(detail.toolCalls().get(0).argumentsSummary()).contains("eventId=2")
        .contains("处理人=8");
  }

  @Test
  void rejectMarksApprovalRejectedAndToolRejectedWithoutWriting() {
    AgentTestHarness h = new AgentTestHarness();
    AgentViews.Session session = h.newSession();
    AgentViews.RunCreated created = startTaskApproval(h, session);
    var call = h.toolCalls.findByRunId(created.runId()).get(0);
    ToolApproval approval = h.approvals.findByToolCallId(call.id()).orElseThrow();

    h.llm.enqueueText("已取消创建任务。");
    AgentViews.ApprovalResult rejected = h.approvalService.reject(h.core.requireCurrent(),
        approval.id(), "  不需要了  ", "req_reject");

    assertThat(rejected.decision()).isEqualTo(ApprovalDecision.REJECTED);
    assertThat(rejected.toolStatus()).isEqualTo(ToolCallStatus.REJECTED);
    assertThat(rejected.message()).isEqualTo("已取消执行");
    assertThat(rejected.decidedAt()).isNotNull();
    assertThat(h.workbench.taskCreates).isEmpty();
    assertThat(h.run(created.runId()).status()).isEqualTo(AgentRunStatus.SUCCEEDED);
    assertThat(h.traceTypes(created.runId())).containsExactly(
        "run_started", "status", "tool_call", "approval_required", "approval_decided",
        "tool_result", "text_delta", "text", "run_finished");
    assertAllTraceSchemas(h, created.runId());
    ToolApproval stored = h.approvals.findById(approval.id()).orElseThrow();
    assertThat(stored.decision()).isEqualTo(ApprovalDecision.REJECTED);
    assertThat(stored.note()).isEqualTo("不需要了");
    assertThat(h.toolCalls.findById(call.id()).orElseThrow().status())
        .isEqualTo(ToolCallStatus.REJECTED);
    assertThat(h.audits(AuditAction.AGENT_TOOL_REJECTED)).hasSize(1);
    assertThat(h.audits(AuditAction.AGENT_TOOL_EXECUTED)).isEmpty();

    // The resumed model sees the rejection result.
    var toolMessage = h.llm.requests.get(1).messages().stream()
        .filter(m -> m.role() == com.astra.agent.runtime.LlmMessage.Role.TOOL).findFirst()
        .orElseThrow();
    assertThat(toolMessage.content()).contains("工具未执行").contains("不需要了");

    // Replay same rejection is idempotent; opposite decision conflicts.
    int traceCount = h.events(created.runId()).size();
    AgentViews.ApprovalResult replay = h.approvalService.reject(h.core.requireCurrent(),
        approval.id(), "再次取消", "req_reject_again");
    assertThat(replay.decision()).isEqualTo(ApprovalDecision.REJECTED);
    assertThat(replay.toolStatus()).isEqualTo(ToolCallStatus.REJECTED);
    assertThat(replay.decidedAt()).isEqualTo(rejected.decidedAt());
    assertThat(h.events(created.runId())).hasSize(traceCount);
    assertThatThrownBy(() -> h.approvalService.confirm(h.core.requireCurrent(), approval.id(),
        "req_confirm_late"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.APPROVAL_ALREADY_DECIDED));
    assertThat(h.workbench.taskCreates).isEmpty();
  }

  @Test
  void scheduledExpiryRejectsApprovalCancelsToolAndResumesRun() {
    AgentTestHarness h = new AgentTestHarness();
    AgentViews.Session session = h.newSession();
    AgentViews.RunCreated created = startQuestionApproval(h, session);
    var call = h.toolCalls.findByRunId(created.runId()).get(0);
    ToolApproval approval = h.approvals.findByToolCallId(call.id()).orElseThrow();

    h.clock.advanceMinutes(9);
    assertThat(h.approvalService.expirePending()).isZero();
    h.clock.advance(Duration.ofMinutes(1));
    h.llm.enqueueText("审批已过期，未执行创建。");

    assertThat(h.approvalService.expirePending()).isEqualTo(1);

    assertThat(h.workbench.questionCreates).isEmpty();
    ToolApproval stored = h.approvals.findById(approval.id()).orElseThrow();
    assertThat(stored.decision()).isEqualTo(ApprovalDecision.REJECTED);
    assertThat(stored.note()).contains("过期");
    assertThat(h.toolCalls.findById(call.id()).orElseThrow().status())
        .isEqualTo(ToolCallStatus.CANCELLED);
    assertThat(h.run(created.runId()).status()).isEqualTo(AgentRunStatus.SUCCEEDED);
    assertThat(h.traceTypes(created.runId())).containsExactly(
        "run_started", "status", "tool_call", "approval_required", "approval_decided",
        "tool_result", "text_delta", "text", "run_finished");
    assertAllTraceSchemas(h, created.runId());
    var decided = h.events(created.runId()).stream()
        .filter(e -> e.type() == com.astra.agent.run.AgentTraceType.APPROVAL_DECIDED).findFirst()
        .orElseThrow();
    assertThat(decided.payload().get("decision")).isEqualTo("REJECTED");
    assertThat(decided.payload().get("toolStatus")).isEqualTo("CANCELLED");
    assertThat(h.audits(AuditAction.AGENT_TOOL_REJECTED)).hasSize(1);
    assertThat(h.audits(AuditAction.AGENT_TOOL_EXECUTED)).isEmpty();

    // Confirm/reject after expiry returns 409.
    assertThatThrownBy(() -> h.approvalService.confirm(h.core.requireCurrent(), approval.id(),
        "req_late_confirm"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.APPROVAL_ALREADY_DECIDED));
    assertThatThrownBy(() -> h.approvalService.reject(h.core.requireCurrent(), approval.id(),
        null, "req_late_reject"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.APPROVAL_ALREADY_DECIDED));
    assertThat(h.approvalService.expirePending()).isZero();
  }

  @Test
  void confirmAtExpiryExpiresInPlaceAndReturnsConflict() {
    AgentTestHarness h = new AgentTestHarness();
    AgentViews.Session session = h.newSession();
    AgentViews.RunCreated created = startTaskApproval(h, session);
    var call = h.toolCalls.findByRunId(created.runId()).get(0);
    ToolApproval approval = h.approvals.findByToolCallId(call.id()).orElseThrow();
    h.clock.advanceMinutes(10);

    assertThatThrownBy(() -> h.approvalService.confirm(h.core.requireCurrent(), approval.id(),
        "req_confirm_at_expiry"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.APPROVAL_ALREADY_DECIDED));
    assertThat(h.workbench.taskCreates).isEmpty();
    assertThat(h.approvals.findById(approval.id()).orElseThrow().decision())
        .isEqualTo(ApprovalDecision.REJECTED);
    assertThat(h.toolCalls.findById(call.id()).orElseThrow().status())
        .isEqualTo(ToolCallStatus.CANCELLED);
    assertThat(h.run(created.runId()).status()).isEqualTo(AgentRunStatus.SUCCEEDED);
    assertAllTraceSchemas(h, created.runId());
  }

  @Test
  void onlyRunOwnerCanDecideAndNonBusinessActorsAreForbidden() {
    AgentTestHarness h = new AgentTestHarness();
    AgentViews.Session session = h.newSession();
    AgentViews.RunCreated created = startQuestionApproval(h, session);
    ToolApproval approval = h.approvals.findByToolCallId(
        h.toolCalls.findByRunId(created.runId()).get(0).id()).orElseThrow();

    CurrentUser outsider = h.core.users.get(AgentTestHarness.USER_OUTSIDER);
    assertThatThrownBy(() -> h.approvalService.confirm(outsider, approval.id(), "req_out"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.FORBIDDEN));
    assertThatThrownBy(() -> h.approvalService.reject(outsider, approval.id(), null, "req_out2"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.FORBIDDEN));
    assertThatThrownBy(() -> h.approvalService.confirm(h.admin(), approval.id(), "req_admin"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.FORBIDDEN));

    assertThat(h.approvals.findById(approval.id()).orElseThrow().pending()).isTrue();
    assertThat(h.workbench.questionCreates).isEmpty();
    assertThat(h.run(created.runId()).status()).isEqualTo(AgentRunStatus.WAITING_APPROVAL);

    assertThatThrownBy(() -> h.approvalService.confirm(h.core.requireCurrent(), 999L, "req_404"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.NOT_FOUND));
  }

  @Test
  void accountDisabledOrChangedToAdminBeforeConfirmBlocksWrite() {
    AgentTestHarness h = new AgentTestHarness();
    AgentViews.Session session = h.newSession();
    AgentViews.RunCreated created = startQuestionApproval(h, session);
    ToolApproval approval = h.approvals.findByToolCallId(
        h.toolCalls.findByRunId(created.runId()).get(0).id()).orElseThrow();

    h.core.setStatus(AgentTestHarness.USER_MAIN, CurrentUser.AccountStatus.DISABLED);
    assertThatThrownBy(() -> h.approvalService.confirm(h.core.requireCurrent(), approval.id(),
        "req_disabled"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.FORBIDDEN));
    assertThat(h.workbench.questionCreates).isEmpty();
    assertThat(h.approvals.findById(approval.id()).orElseThrow().pending()).isTrue();

    h.core.setStatus(AgentTestHarness.USER_MAIN, CurrentUser.AccountStatus.ACTIVE);
    h.core.setRole(AgentTestHarness.USER_MAIN, CurrentUser.Role.ADMIN);
    assertThatThrownBy(() -> h.approvalService.confirm(h.core.requireCurrent(), approval.id(),
        "req_admin"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.FORBIDDEN));
    assertThat(h.workbench.questionCreates).isEmpty();
    assertThat(h.approvals.findById(approval.id()).orElseThrow().pending()).isTrue();

    // Restoring business access still allows a legitimate one-time confirmation.
    h.core.setRole(AgentTestHarness.USER_MAIN, CurrentUser.Role.OPS);
    h.llm.enqueueText("恢复后可执行。");
    AgentViews.ApprovalResult result = h.approvalService.confirm(h.core.requireCurrent(),
        approval.id(), "req_restored");
    assertThat(result.toolStatus()).isEqualTo(ToolCallStatus.SUCCEEDED);
    assertThat(h.workbench.questionCreates).hasSize(1);
  }

  @Test
  void validationFailureAtExecutionMarksToolFailedWithNoPartialData() {
    AgentTestHarness h = new AgentTestHarness();
    AgentViews.Session session = h.newSession();
    AgentViews.RunCreated created = startQuestionApproval(h, session);
    var call = h.toolCalls.findByRunId(created.runId()).get(0);
    ToolApproval approval = h.approvals.findByToolCallId(call.id()).orElseThrow();

    // Source message becomes inaccessible between proposal and confirmation.
    h.core.messages.remove(803L);
    h.llm.enqueueText("工具执行失败，未创建问题单。");

    AgentViews.ApprovalResult result = h.approvalService.confirm(h.core.requireCurrent(),
        approval.id(), "req_fail_exec");

    assertThat(result.decision()).isEqualTo(ApprovalDecision.APPROVED);
    assertThat(result.toolStatus()).isEqualTo(ToolCallStatus.FAILED);
    assertThat(result.message()).contains("来源消息");
    assertThat(h.workbench.questionCreates).isEmpty();
    assertThat(h.toolCalls.findById(call.id()).orElseThrow().status())
        .isEqualTo(ToolCallStatus.FAILED);
    assertThat(h.run(created.runId()).status()).isEqualTo(AgentRunStatus.SUCCEEDED);
    assertThat(h.audits(AuditAction.AGENT_TOOL_APPROVED)).hasSize(1);
    assertThat(h.audits(AuditAction.AGENT_TOOL_EXECUTED)).hasSize(1);
    assertThat(h.audits(AuditAction.AGENT_TOOL_EXECUTED).get(0).entry().result())
        .isEqualTo(com.astra.core.api.AuditService.Result.FAILED);
    assertAllTraceSchemas(h, created.runId());
    // Same-direction replay after a failed execution returns existing FAILED result, no retry.
    AgentViews.ApprovalResult replay = h.approvalService.confirm(h.core.requireCurrent(),
        approval.id(), "req_replay_fail");
    assertThat(replay.toolStatus()).isEqualTo(ToolCallStatus.FAILED);
    assertThat(h.workbench.questionCreates).isEmpty();
    assertThat(h.audits(AuditAction.AGENT_TOOL_EXECUTED)).hasSize(1);
  }

  @Test
  void pendingApprovalForTerminalRunIsClosedWithoutExecution() {
    AgentTestHarness h = new AgentTestHarness();
    AgentViews.Session session = h.newSession();
    AgentViews.RunCreated created = startQuestionApproval(h, session);
    var call = h.toolCalls.findByRunId(created.runId()).get(0);
    ToolApproval approval = h.approvals.findByToolCallId(call.id()).orElseThrow();

    // Simulate an externally terminal run (e.g. crashed/closed worker) while approval is pending.
    var run = h.run(created.runId());
    h.runs.updateIfStatus(run.withStatus(AgentRunStatus.FAILED, h.clock.instant()
        .atZone(h.clock.getZone()).toOffsetDateTime(), "INTERNAL_ERROR", "中断"),
        AgentRunStatus.WAITING_APPROVAL);

    assertThatThrownBy(() -> h.approvalService.confirm(h.core.requireCurrent(), approval.id(),
        "req_orphan"))
        .isInstanceOfSatisfying(BusinessException.class,
            ex -> assertThat(ex.code()).isEqualTo(ErrorCode.APPROVAL_ALREADY_DECIDED));
    assertThat(h.approvals.findById(approval.id()).orElseThrow().decision())
        .isEqualTo(ApprovalDecision.REJECTED);
    assertThat(h.toolCalls.findById(call.id()).orElseThrow().status())
        .isEqualTo(ToolCallStatus.CANCELLED);
    assertThat(h.workbench.questionCreates).isEmpty();
    assertThat(h.approvals.findPendingExpired(h.clock.instant()
        .atZone(h.clock.getZone()).toOffsetDateTime().plusYears(1))).isEmpty();
  }
}
