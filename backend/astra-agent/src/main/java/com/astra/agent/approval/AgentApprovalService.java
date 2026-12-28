package com.astra.agent.approval;

import com.astra.agent.config.AgentProperties;
import com.astra.agent.run.AgentTraceService;
import com.astra.agent.run.AgentTraceType;
import com.astra.agent.run.ToolCall;
import com.astra.agent.run.ToolCallRepository;
import com.astra.agent.run.ToolCallStatus;
import com.astra.agent.runtime.RunResumeTrigger;
import com.astra.agent.session.AgentRun;
import com.astra.agent.session.AgentRunRepository;
import com.astra.agent.session.AgentRunStatus;
import com.astra.agent.support.AgentAccess;
import com.astra.agent.support.AgentLocks;
import com.astra.agent.tool.ToolReference;
import com.astra.agent.view.AgentViews;
import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditAction;
import com.astra.core.api.AuditService;
import com.astra.core.api.AuditTarget;
import com.astra.core.api.CurrentUserProvider;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/** Write-tool approval state machine: idempotent same-direction, TTL expiry, owner-only. */
@Service
public class AgentApprovalService {
  private static final String NOTE_EXPIRED = "审批已过期";
  private static final String NOTE_RUN_CANCELLED = "运行已取消";

  private final ToolApprovalRepository approvals;
  private final ToolCallRepository toolCalls;
  private final AgentRunRepository runs;
  private final AgentTraceService traces;
  private final AuditService audit;
  private final ApprovedToolExecutor executor;
  private final CurrentUserProvider currentUsers;
  private final RunResumeTrigger resumeTrigger;
  private final AgentLocks locks;
  private final Clock clock;

  public AgentApprovalService(ToolApprovalRepository approvals, ToolCallRepository toolCalls,
                              AgentRunRepository runs, AgentTraceService traces,
                              AuditService audit, ApprovedToolExecutor executor,
                              CurrentUserProvider currentUsers, RunResumeTrigger resumeTrigger,
                              AgentLocks locks, AgentProperties properties, Clock clock) {
    this.approvals = approvals;
    this.toolCalls = toolCalls;
    this.runs = runs;
    this.traces = traces;
    this.audit = audit;
    this.executor = executor;
    this.currentUsers = currentUsers;
    this.resumeTrigger = resumeTrigger;
    this.locks = locks;
    this.clock = clock;
  }

  public AgentViews.ApprovalResult confirm(CurrentUser actor, long approvalId, String requestId) {
    AgentAccess.requireBusiness(actor);
    return locks.withLock(AgentLocks.approvalKey(approvalId),
        () -> confirmLocked(actor, approvalId, requestId));
  }

  public AgentViews.ApprovalResult reject(CurrentUser actor, long approvalId, String note,
                                          String requestId) {
    AgentAccess.requireBusiness(actor);
    return locks.withLock(AgentLocks.approvalKey(approvalId),
        () -> rejectLocked(actor, approvalId, note, requestId));
  }

  private AgentViews.ApprovalResult confirmLocked(CurrentUser actor, long approvalId,
                                                  String requestId) {
    Context ctx = loadContext(actor, approvalId);
    CurrentUser fresh = reloadFreshActor(actor);
    ToolApproval approval = ctx.approval();
    ToolCall call = ctx.call();
    AgentRun run = ctx.run();
    OffsetDateTime now = OffsetDateTime.now(clock);

    if (approval.decision() != null) {
      if (approval.decision() == ApprovalDecision.APPROVED) {
        return result(approval, call, "审批已处理");
      }
      // REJECTED: user rejection is a conflicting direction; expired/cancelled is not replayable.
      throw alreadyDecided();
    }
    if (run.status().terminal()) {
      closeOrphan(approval, call, run, now);
      throw new BusinessException(ErrorCode.APPROVAL_ALREADY_DECIDED, "审批已失效");
    }
    if (!now.isBefore(approval.expiresAt())) {
      expireOne(approval.id(), now);
      throw alreadyDecided();
    }
    boolean decided = approvals.decideIfPending(approvalId, ApprovalDecision.APPROVED, now, "");
    if (!decided) {
      ToolApproval latest = approvals.findById(approvalId).orElse(approval);
      ToolCall latestCall = toolCalls.findById(call.id()).orElse(call);
      if (latest.decision() == ApprovalDecision.APPROVED) {
        return result(latest, latestCall, "审批已处理");
      }
      throw alreadyDecided();
    }
    ToolCall latestCall = toolCalls.findById(call.id()).orElse(call);
    if (latestCall.status() != ToolCallStatus.PENDING_APPROVAL) {
      ToolApproval latestApproval = approvals.findById(approvalId).orElse(approval);
      return result(latestApproval, latestCall, "审批已处理");
    }
    ToolCall approved = latestCall.withStatus(ToolCallStatus.APPROVED, now, "", null, null);
    boolean claimed = toolCalls.updateIfStatus(approved, ToolCallStatus.PENDING_APPROVAL);
    if (!claimed) {
      ToolCall reloaded = toolCalls.findById(call.id()).orElse(approved);
      ToolApproval latestApproval = approvals.findById(approvalId).orElse(approval);
      return result(latestApproval, reloaded, "审批已处理");
    }
    audit.append(fresh, new AuditService.Entry(AuditAction.AGENT_TOOL_APPROVED,
        AuditTarget.AGENT_TOOL_CALL, call.id(), call.toolName().wireName(),
        "确认执行写入工具 " + call.toolName().wireName(), AuditService.Result.SUCCESS,
        requestId));

    ToolExecutionOutcome outcome;
    try {
      outcome = executor.execute(call.id(), approvalId, requestId);
    } catch (ToolExecutionFailure ex) {
      outcome = executor.markFailed(call.id(), ex.safeMessage(), requestId);
    } catch (BusinessException ex) {
      outcome = executor.markFailed(call.id(), ex.getMessage(), requestId);
    } catch (RuntimeException ex) {
      outcome = executor.markFailed(call.id(), "工具执行失败", requestId);
    }

    ToolApproval after = approvals.findById(approvalId)
        .orElse(new ToolApproval(approval.id(), approval.toolCallId(), approval.userId(),
            ApprovalDecision.APPROVED, now, approval.expiresAt(), "", approval.createdAt()));
    ToolCall callAfter = toolCalls.findById(call.id()).orElse(latestCall);
    appendApprovalDecided(run.id(), approvalId, ApprovalDecision.APPROVED,
        outcome.toolStatus());
    appendToolResult(run.id(), callAfter, outcome);
    resumeTrigger.resume(run.id(), requestId);
    String message = outcome.message() != null && !outcome.message().isBlank()
        ? outcome.message()
        : outcome.toolStatus() == ToolCallStatus.SUCCEEDED ? "执行成功" : outcome.resultSummary();
    return new AgentViews.ApprovalResult(after.id(), call.id(), ApprovalDecision.APPROVED,
        outcome.toolStatus(), after.decidedAt(), after.expiresAt(), message);
  }

  private AgentViews.ApprovalResult rejectLocked(CurrentUser actor, long approvalId, String note,
                                                 String requestId) {
    Context ctx = loadContext(actor, approvalId);
    CurrentUser fresh = reloadFreshActor(actor);
    ToolApproval approval = ctx.approval();
    ToolCall call = ctx.call();
    AgentRun run = ctx.run();
    OffsetDateTime now = OffsetDateTime.now(clock);

    if (approval.decision() != null) {
      if (approval.decision() == ApprovalDecision.REJECTED
          && call.status() != ToolCallStatus.CANCELLED) {
        return result(approval, call, "审批已处理");
      }
      throw alreadyDecided();
    }
    if (run.status().terminal()) {
      closeOrphan(approval, call, run, now);
      throw new BusinessException(ErrorCode.APPROVAL_ALREADY_DECIDED, "审批已失效");
    }
    if (!now.isBefore(approval.expiresAt())) {
      expireOne(approval.id(), now);
      throw alreadyDecided();
    }
    String cleanNote = note == null ? "" : truncate(note.trim(), 500);
    boolean decided = approvals.decideIfPending(approvalId, ApprovalDecision.REJECTED, now,
        cleanNote);
    if (!decided) {
      ToolApproval latest = approvals.findById(approvalId).orElse(approval);
      ToolCall latestCall = toolCalls.findById(call.id()).orElse(call);
      if (latest.decision() == ApprovalDecision.REJECTED
          && latestCall.status() != ToolCallStatus.CANCELLED) {
        return result(latest, latestCall, "审批已处理");
      }
      throw alreadyDecided();
    }
    ToolCall latestCall = toolCalls.findById(call.id()).orElse(call);
    String summary = cleanNote.isEmpty() ? "用户取消执行" : "用户取消执行：" + cleanNote;
    ToolCall rejected = latestCall.withStatus(ToolCallStatus.REJECTED, now,
        truncate(summary, 1000), null, null);
    boolean updated = latestCall.status() == ToolCallStatus.PENDING_APPROVAL
        && toolCalls.updateIfStatus(rejected, ToolCallStatus.PENDING_APPROVAL);
    ToolCall callAfter = updated ? rejected : toolCalls.findById(call.id()).orElse(latestCall);
    ToolApproval after = approvals.findById(approvalId)
        .orElse(new ToolApproval(approval.id(), approval.toolCallId(), approval.userId(),
            ApprovalDecision.REJECTED, now, approval.expiresAt(), cleanNote,
            approval.createdAt()));
    audit.append(fresh, new AuditService.Entry(AuditAction.AGENT_TOOL_REJECTED,
        AuditTarget.AGENT_TOOL_CALL, call.id(), call.toolName().wireName(),
        "取消写入工具 " + call.toolName().wireName(), AuditService.Result.SUCCESS, requestId));
    appendApprovalDecided(run.id(), approvalId, ApprovalDecision.REJECTED, callAfter.status());
    appendToolResult(run.id(), callAfter, new ToolExecutionOutcome(callAfter.id(), run.id(),
        callAfter.toolName(), callAfter.status(), false, callAfter.resultSummary(), "已取消执行",
        List.of()));
    resumeTrigger.resume(run.id(), requestId);
    return new AgentViews.ApprovalResult(after.id(), call.id(), ApprovalDecision.REJECTED,
        callAfter.status(), after.decidedAt(), after.expiresAt(), "已取消执行");
  }

  /** Scheduled expiry scan; also called explicitly by tests. Returns the number expired. */
  @Scheduled(fixedDelayString = "${astra.agent.approval-scan-ms:5000}")
  public int expirePending() {
    int count = 0;
    OffsetDateTime now = OffsetDateTime.now(clock);
    for (ToolApproval approval : approvals.findPendingExpired(now)) {
      boolean expired = locks.withLock(AgentLocks.approvalKey(approval.id()), () -> {
        ToolApproval latest = approvals.findById(approval.id()).orElse(null);
        if (latest == null || !latest.pending()) {
          return false;
        }
        if (now.isBefore(latest.expiresAt())) {
          return false;
        }
        return expireOne(latest.id(), now);
      });
      if (expired) {
        count++;
      }
    }
    return count;
  }

  private boolean expireOne(long approvalId, OffsetDateTime now) {
    ToolApproval approval = approvals.findById(approvalId).orElse(null);
    if (approval == null || !approval.pending()) {
      return false;
    }
    ToolCall call = toolCalls.findById(approval.toolCallId()).orElse(null);
    if (call == null) {
      return false;
    }
    AgentRun run = runs.findById(call.runId()).orElse(null);
    if (run == null) {
      return false;
    }
    if (!approvals.decideIfPending(approvalId, ApprovalDecision.REJECTED, now, NOTE_EXPIRED)) {
      return false;
    }
    ToolCall cancelled = call.withStatus(ToolCallStatus.CANCELLED, now, "审批已过期，未执行",
        null, null);
    boolean updated = call.status() == ToolCallStatus.PENDING_APPROVAL
        && toolCalls.updateIfStatus(cancelled, ToolCallStatus.PENDING_APPROVAL);
    ToolCall callAfter = updated ? cancelled : toolCalls.findById(call.id()).orElse(call);
    audit.append(null, new AuditService.Entry(AuditAction.AGENT_TOOL_REJECTED,
        AuditTarget.AGENT_TOOL_CALL, call.id(), call.toolName().wireName(),
        "写入工具审批超时自动取消", AuditService.Result.SUCCESS, null));
    appendApprovalDecided(run.id(), approvalId, ApprovalDecision.REJECTED, callAfter.status());
    appendToolResult(run.id(), callAfter, new ToolExecutionOutcome(callAfter.id(), run.id(),
        callAfter.toolName(), callAfter.status(), false, callAfter.resultSummary(), null,
        List.of()));
    if (!run.status().terminal()) {
      resumeTrigger.resume(run.id(), null);
    }
    return true;
  }

  private void closeOrphan(ToolApproval approval, ToolCall call, AgentRun run,
                           OffsetDateTime now) {
    if (!approvals.decideIfPending(approval.id(), ApprovalDecision.REJECTED, now, NOTE_EXPIRED)) {
      return;
    }
    if (call.status() == ToolCallStatus.PENDING_APPROVAL) {
      toolCalls.updateIfStatus(call.withStatus(ToolCallStatus.CANCELLED, now,
          "审批已过期，未执行", null, null), ToolCallStatus.PENDING_APPROVAL);
    }
    appendApprovalDecided(run.id(), approval.id(), ApprovalDecision.REJECTED,
        ToolCallStatus.CANCELLED);
  }

  private Context loadContext(CurrentUser actor, long approvalId) {
    ToolApproval approval = approvals.findById(approvalId)
        .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "审批不存在"));
    ToolCall call = toolCalls.findById(approval.toolCallId())
        .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "工具调用不存在"));
    AgentRun run = runs.findById(call.runId())
        .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "运行不存在"));
    if (approval.userId() != actor.userId() || run.userId() != actor.userId()) {
      throw new BusinessException(ErrorCode.FORBIDDEN, "仅运行所属用户可审批");
    }
    return new Context(approval, call, run);
  }

  private CurrentUser reloadFreshActor(CurrentUser actor) {
    CurrentUser fresh = currentUsers.requireActive(actor.userId());
    if (fresh == null || fresh.userId() != actor.userId()) {
      throw new BusinessException(ErrorCode.FORBIDDEN, "账号状态已变化");
    }
    return AgentAccess.requireBusiness(fresh);
  }

  private void appendApprovalDecided(long runId, long approvalId, ApprovalDecision decision,
                                     ToolCallStatus toolStatus) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("approvalId", approvalId);
    payload.put("decision", decision.name());
    payload.put("toolStatus", toolStatus.name());
    traces.append(runId, AgentTraceType.APPROVAL_DECIDED, payload);
  }

  private void appendToolResult(long runId, ToolCall call, ToolExecutionOutcome outcome) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("toolCallId", call.id());
    payload.put("toolName", call.toolName().wireName());
    payload.put("status", outcome.toolStatus().name());
    payload.put("resultSummary", truncate(outcome.resultSummary(), 1000));
    List<Map<String, Object>> refs = refsToMaps(outcome.refs());
    if (!refs.isEmpty()) {
      payload.put("refs", refs);
    }
    traces.append(runId, AgentTraceType.TOOL_RESULT, payload);
  }

  private static List<Map<String, Object>> refsToMaps(List<ToolReference> refs) {
    List<Map<String, Object>> result = new ArrayList<>();
    if (refs == null) {
      return result;
    }
    for (ToolReference ref : refs) {
      Map<String, Object> map = new LinkedHashMap<>();
      if (ref.eventId() != null) {
        map.put("eventId", ref.eventId());
      }
      map.put("type", ref.type().name());
      map.put("id", ref.id());
      map.put("code", ref.code());
      result.add(map);
    }
    return result;
  }

  private AgentViews.ApprovalResult result(ToolApproval approval, ToolCall call,
                                           String message) {
    return new AgentViews.ApprovalResult(approval.id(), call.id(), approval.decision(),
        call.status(), approval.decidedAt(), approval.expiresAt(), message);
  }

  private static BusinessException alreadyDecided() {
    return new BusinessException(ErrorCode.APPROVAL_ALREADY_DECIDED, "审批已处理或已失效");
  }

  private static String truncate(String value, int max) {
    if (value == null) {
      return "";
    }
    return value.length() <= max ? value : value.substring(0, max);
  }

  private record Context(ToolApproval approval, ToolCall call, AgentRun run) {}
}
