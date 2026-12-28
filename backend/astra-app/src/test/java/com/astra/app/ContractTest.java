package com.astra.app;

import com.astra.common.api.ApiResponse;
import com.astra.common.api.PageResult;
import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.MessageCommand;
import com.astra.core.api.MessageQuery;
import com.astra.workbench.api.TaskCommandService;
import com.astra.workbench.api.WorkbenchQueryService;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.*;

class ContractTest {
  private final CurrentUser actor = new CurrentUser(8, CurrentUser.Role.OPS, "U008", "测试", 1,
      CurrentUser.AccountStatus.ACTIVE);

  @Test
  void commonTypes() {
    assertThat(ApiResponse.ok("req_test", null).code()).isEqualTo("OK");
    assertThatThrownBy(() -> new PageResult<>(List.of(), 0, 20, 0))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new PageResult<>(List.of(), 1, 101, 0))
        .isInstanceOf(IllegalArgumentException.class);
    assertThat(new BusinessException(ErrorCode.CONFLICT, "冲突").code().httpStatus()).isEqualTo(409);
  }

  @Test
  void downstreamCanStubBothProvidersWithoutSpring() {
    MessageCommand chat = (user, cmd) -> new MessageCommand.Result(new MessageQuery.Message(
        42, "M42", cmd.conversationId(), user.userId(), user.name(), cmd.content(),
        OffsetDateTime.parse("2026-12-28T10:00:00+08:00"), null, Set.of()), true);
    var replay = chat.send(actor, new MessageCommand.Send(1, "回复", null, Set.of(), "retry", "chat"));
    assertThat(replay.deduplicated()).isTrue();

    TaskCommandService tasks = (user, cmd) -> new WorkbenchQueryService.Task(
        1, "T1", cmd.text(), cmd.ownerId(), "ASSIGNED", cmd.dueText(), cmd.sourceMessageIds());
    var task = tasks.create(actor, new TaskCommandService.Create(
        7, "复查", actor.userId(), "", List.of(replay.message().id())));
    assertThat(task.sourceMessageIds()).containsExactly(42L);
  }
}
