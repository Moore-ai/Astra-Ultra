package com.astra.core.api;

import com.astra.common.security.CurrentUser;

public interface CurrentUserProvider {
  CurrentUser requireCurrent();

  /** Re-load account and permissions for a verified JWT or a persisted run owner. */
  CurrentUser requireActive(long userId);
}
