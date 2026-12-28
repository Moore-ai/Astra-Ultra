package com.astra.core.api;

import com.astra.common.security.CurrentUser;
import java.util.Map;
import java.util.Set;

public interface UserDirectoryQuery {
  record User(long id, String name, long departmentId, String departmentName,
              CurrentUser.Role role, CurrentUser.AccountStatus status) {}

  Map<Long, User> findUsers(CurrentUser actor, Set<Long> userIds);

  User requireActiveBusinessUser(CurrentUser actor, long userId);
}
