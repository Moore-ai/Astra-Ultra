package com.astra.workbench.testsupport;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.CurrentUserProvider;

/** Test double for CurrentUserProvider. Errors are stub choices; core owns real identity semantics. */
public final class InMemoryCurrentUserProvider implements CurrentUserProvider {
    private final SeedFixture fixture;
    private final CurrentUser current;

    public InMemoryCurrentUserProvider(SeedFixture fixture, CurrentUser current) {
        this.fixture = fixture;
        this.current = current;
    }

    @Override
    public CurrentUser requireCurrent() {
        if (current == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "未登录");
        }
        return current;
    }

    @Override
    public CurrentUser requireActive(long userId) {
        CurrentUser user = fixture.user(userId);
        if (user == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "用户不存在");
        }
        if (user.status() != CurrentUser.AccountStatus.ACTIVE) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "账号已停用");
        }
        return user;
    }
}
