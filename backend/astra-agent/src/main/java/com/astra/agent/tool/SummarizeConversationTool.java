package com.astra.agent.tool;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.ConversationQuery;
import com.astra.core.api.MessageQuery;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

@Component
public class SummarizeConversationTool implements ToolHandler {
  private final ConversationQuery conversations;
  private final MessageQuery messages;
  private final Clock clock;

  public SummarizeConversationTool(ConversationQuery conversations, MessageQuery messages, Clock clock) {
    this.conversations = conversations;
    this.messages = messages;
    this.clock = clock;
  }

  @Override
  public ToolName name() {
    return ToolName.SUMMARIZE_CONVERSATION;
  }

  @Override
  public String description() {
    return "读取当前用户所在会话的可见消息，用于总结要点、进展与待办；可按 messageIds 解读单条消息或按 timeRange 取近 N 天。";
  }

  @Override
  public Map<String, Object> inputSchema() {
    Map<String, Object> properties = new LinkedHashMap<>();
    properties.put("conversationId", ToolSchemas.integer(1, null, false));
    properties.put("messageIds", ToolSchemas.arrayOf(ToolSchemas.integer(1, null, false), 1, 50));
    properties.put("timeRange", ToolSchemas.integer(1, 365, true));
    properties.put("limit", ToolSchemas.integer(1, 100, true));
    return ToolSchemas.object(properties, List.of("conversationId"));
  }

  @Override
  public void validate(CurrentUser actor, Map<String, Object> arguments) {
    Long conversationId = ToolArgs.optLong(arguments, "conversationId");
    if (conversationId == null) {
      throw new ToolValidationException("缺少 conversationId");
    }
  }

  @Override
  public ToolExecutionResult execute(ToolContext context, Map<String, Object> arguments) {
    CurrentUser actor = context.actor();
    long conversationId = ToolArgs.optLong(arguments, "conversationId");
    List<Long> messageIds = ToolArgs.optLongList(arguments, "messageIds");
    Integer timeRange = ToolArgs.optInt(arguments, "timeRange");
    Integer requestedLimit = ToolArgs.optInt(arguments, "limit");
    int limit = requestedLimit == null ? 60 : requestedLimit;
    ConversationQuery.Conversation conversation = conversations.requireReadable(actor, conversationId);

    List<MessageQuery.Message> selected;
    List<ToolReference> refs = new ArrayList<>();
    refs.add(ToolReference.of(ToolRefType.CONVERSATION, conversation.id(), conversation.code()));
    if (!messageIds.isEmpty()) {
      Set<Long> idSet = new LinkedHashSet<>(messageIds);
      Map<Long, MessageQuery.Message> visible = messages.findVisible(actor, idSet);
      if (visible.size() != idSet.size()) {
        throw new BusinessException(ErrorCode.FORBIDDEN, "部分消息不存在或不可访问");
      }
      for (MessageQuery.Message message : visible.values()) {
        if (message.conversationId() != conversationId) {
          throw new BusinessException(ErrorCode.FORBIDDEN, "消息不属于指定会话");
        }
      }
      selected = visible.values().stream()
          .sorted(Comparator.comparingLong(MessageQuery.Message::id)).toList();
    } else {
      OffsetDateTime from = timeRange == null
          ? null : OffsetDateTime.now(clock).minusDays(timeRange);
      selected = messages.visibleMessages(actor, conversationId, Set.of(), from, null, limit);
    }

    List<Map<String, Object>> items = new ArrayList<>();
    for (MessageQuery.Message message : selected) {
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("id", message.id());
      item.put("code", message.code());
      item.put("senderId", message.senderId());
      item.put("senderName", message.senderName());
      item.put("sentAt", message.sentAt());
      item.put("content", ToolArgs.truncate(message.content(), 500));
      items.add(item);
      refs.add(ToolReference.of(ToolRefType.MESSAGE, message.id(), message.code()));
    }
    Map<String, Object> data = new LinkedHashMap<>();
    Map<String, Object> conversationData = new LinkedHashMap<>();
    conversationData.put("id", conversation.id());
    conversationData.put("code", conversation.code());
    conversationData.put("name", conversation.name());
    data.put("conversation", conversationData);
    data.put("messages", items);
    data.put("timeRange", timeRange);
    data.put("incomplete", selected.isEmpty());
    String summary = "已读取会话 " + conversation.code() + " 的 " + items.size() + " 条可见消息";
    if (items.isEmpty()) {
      summary += "（范围内无可见消息）";
    }
    return ToolExecutionResult.ok(summary, data, refs);
  }

  @Override
  public String summarizeArguments(Map<String, Object> arguments) {
    Long conversationId = ToolArgs.optLong(arguments, "conversationId");
    List<Long> ids = ToolArgs.optLongList(arguments, "messageIds");
    Integer timeRange = ToolArgs.optInt(arguments, "timeRange");
    StringBuilder text = new StringBuilder("conversationId=").append(conversationId);
    if (!ids.isEmpty()) {
      text.append("，messageIds=").append(ids);
    }
    if (timeRange != null) {
      text.append("，timeRange=近").append(timeRange).append("天");
    }
    return text.toString();
  }
}
