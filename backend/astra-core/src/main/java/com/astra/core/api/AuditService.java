package com.astra.core.api;

import com.astra.common.security.CurrentUser;

public interface AuditService {
  enum Result { SUCCESS, FAILED, DENIED }

  record Entry(AuditAction actionType, AuditTarget targetType, Long targetId, String targetCode,
               String summary, Result result, String requestId) {}

  /** actor may be null for system events or failed authentication. */
  void append(CurrentUser actor, Entry entry);
}
