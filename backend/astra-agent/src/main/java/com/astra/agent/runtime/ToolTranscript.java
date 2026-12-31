package com.astra.agent.runtime;

import com.astra.agent.run.ToolCall;
import com.astra.agent.run.ToolCallStatus;
import com.astra.agent.support.AgentJson;
import com.astra.agent.tool.ToolName;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/** Budget the serialized model view, leaving the persisted tool result and SSE references intact. */
final class ToolTranscript {
  private static final int MAX_CHARS = 4000;

  private ToolTranscript() {}

  static String encode(ObjectMapper json, ToolCall call) {
    ObjectNode root = json.createObjectNode();
    root.put("status", call.status().name());
    String summary = switch (call.status()) {
      case SUCCEEDED -> call.resultSummary();
      case FAILED -> "工具执行失败：" + call.resultSummary();
      case REJECTED, CANCELLED -> "工具未执行：" + (call.resultSummary().isBlank()
          ? "用户取消或审批已失效" : call.resultSummary());
      default -> "工具尚未执行";
    };
    root.put("summary", summary);
    if (call.status() == ToolCallStatus.SUCCEEDED && call.resultData() != null) {
      root.set("data", json.valueToTree(call.resultData().get("data")));
      root.set("refs", json.valueToTree(call.resultData().get("refs")));
      if (call.toolName() == ToolName.SUMMARIZE_CONVERSATION
          && root.path("data").has("readMessageIds")) {
        return summary(json, root);
      }
    }
    String full = AgentJson.write(json, root);
    if (full.length() <= MAX_CHARS) {
      return full;
    }
    root.remove("data");
    root.remove("refs");
    root.put("coverage", "PARTIAL");
    String brief = AgentJson.write(json, root);
    if (brief.length() > MAX_CHARS) {
      root.put("summary", "工具结果超出预算，未提供详情");
      brief = AgentJson.write(json, root);
    }
    return brief;
  }

  private static String summary(ObjectMapper json, ObjectNode root) {
    ObjectNode data = (ObjectNode) root.get("data");
    ArrayNode messages = (ArrayNode) data.get("messages");
    ArrayNode refs = (ArrayNode) root.get("refs");
    data.put("shownCount", messages.size());
    String full = AgentJson.write(json, root);
    if (full.length() <= MAX_CHARS) {
      return full;
    }

    data.put("coverage", "PARTIAL");
    data.put("incomplete", true);
    ArrayNode shown = data.putArray("messages");
    ArrayNode citations = root.putArray("refs");
    citations.add(refs.get(0)); // conversation, then one citation per message in the same order
    data.put("shownCount", 0);
    // Drop display-only metadata before sacrificing content. Up to 100 long IDs fit intact.
    root.remove("summary");
    ((ObjectNode) data.get("conversation")).remove("name");
    String best = AgentJson.write(json, root);
    for (int i = messages.size() - 1; i >= 0; i--) {
      ObjectNode item = (ObjectNode) messages.get(i);
      shown.insert(0, item);
      citations.insert(1, refs.get(i + 1));
      data.put("shownCount", shown.size());
      String candidate = AgentJson.write(json, root);
      if (candidate.length() > MAX_CHARS && shown.size() == 1) {
        // Highly escaped text can overflow even for a single row. Shorten just its content.
        String content = item.path("content").asText();
        while (candidate.length() > MAX_CHARS && !content.isEmpty()) {
          int end = content.length() / 2;
          if (end > 0 && Character.isHighSurrogate(content.charAt(end - 1))) {
            end--;
          }
          content = content.substring(0, end);
          item.put("content", content);
          item.put("contentTruncated", true);
          candidate = AgentJson.write(json, root);
        }
      }
      if (candidate.length() > MAX_CHARS) {
        break;
      }
      best = candidate;
    }
    return best;
  }
}
