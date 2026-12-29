package com.astra.workbench.testsupport;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.UserDirectoryQuery;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** Test double for UserDirectoryQuery; only active non-admin users can be assigned. */
public final class InMemoryUserDirectoryQuery implements UserDirectoryQuery {
    private final SeedFixture fixture;

    public InMemoryUserDirectoryQuery(SeedFixture fixture) {
        this.fixture = fixture;
    }

    @Override
    public Map<Long, User> findUsers(CurrentUser actor, Set<Long> userIds) {
        Map<Long, User> result = new LinkedHashMap<>();
        if (userIds == null) {
            return Collections.emptyMap();
        }
        for (Long id : userIds) {
            CurrentUser user = fixture.user(id);
            if (user != null) {
                result.put(id, toUser(user));
            }
        }
        return Collections.unmodifiableMap(result);
    }

    @Override
    public User requireActiveBusinessUser(CurrentUser actor, long userId) {
        if (actor == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "未登录");
        }
        if (actor.role() == CurrentUser.Role.ADMIN) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "管理员不能作为业务经办人");
        }
        CurrentUser user = fixture.user(userId);
        if (user == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "用户不存在");
        }
        if (user.status() != CurrentUser.AccountStatus.ACTIVE) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "用户已停用");
        }
        if (user.role() == CurrentUser.Role.ADMIN) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "管理员不能作为业务负责人");
        }
        return toUser(user);
    }

    private User toUser(CurrentUser user) {
        return new User(user.userId(), user.name(), user.departmentId(),
            fixture.departmentName(user.departmentId()), user.role(), user.status());
    }
}
