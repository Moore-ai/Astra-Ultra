-- Existing rows without an intent cannot safely authorize a replay.
ALTER TABLE chat_message_dedupe
  ADD COLUMN intent_hash CHAR(64) NULL COMMENT '完整请求指纹，含调用场景、引用、提及、证据等',
  ADD COLUMN client_key_hash CHAR(64) NULL COMMENT '客户端幂等键摘要',
  ADD UNIQUE KEY uk_chat_dedupe_client (sender_id, conversation_id, client_key_hash);
