package com.astra.common.security;

/** Loaded by the server, never bound from a request body. */
public record CurrentUser(long userId, Role role, String account, String name,
                          long departmentId, AccountStatus status) {
  public enum Role { FRONTLINE, OPS, MANAGER, ADMIN }

  public enum AccountStatus { ACTIVE, DISABLED }
}
