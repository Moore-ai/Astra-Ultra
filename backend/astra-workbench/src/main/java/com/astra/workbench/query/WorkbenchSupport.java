package com.astra.workbench.query;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import org.slf4j.MDC;

/** Shared workbench guards, Asia/Shanghai time conversion, request id and paging helpers. */
public final class WorkbenchSupport {
    public static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");
    private static final ZoneOffset SHANGHAI_OFFSET = ZoneOffset.ofHours(8);

    private WorkbenchSupport() {
    }

    public static void requireBusinessActor(CurrentUser actor) {
        if (actor == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "未登录");
        }
        if (actor.role() == CurrentUser.Role.ADMIN) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "管理员不能访问工作台业务");
        }
        if (actor.status() != CurrentUser.AccountStatus.ACTIVE) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "账号不可用");
        }
    }

    public static LocalDateTime now(Clock clock) {
        return LocalDateTime.ofInstant(clock.instant(), SHANGHAI);
    }

    public static OffsetDateTime toOffset(LocalDateTime time) {
        return time == null ? null : time.atOffset(SHANGHAI_OFFSET);
    }

    public static String requestId() {
        String id = MDC.get("requestId");
        return id == null ? "" : id;
    }

    public static void validatePage(int page, int pageSize) {
        if (page < 1) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "page 必须从 1 开始");
        }
        if (pageSize < 1 || pageSize > 100) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "pageSize 必须在 1 到 100 之间");
        }
    }

    public static String normalizeQuery(String q) {
        if (q == null || q.isBlank()) {
            return "";
        }
        String normalized = q.trim();
        if (normalized.length() > 100) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "q 不能超过 100 字");
        }
        return normalized.toLowerCase(Locale.ROOT);
    }

    public static String truncate(String value, int max) {
        if (value == null) {
            return "";
        }
        return value.length() <= max ? value : value.substring(0, max);
    }

    public static <T> List<T> slice(List<T> items, int page, int pageSize) {
        long from = (long) (page - 1) * pageSize;
        if (from >= items.size()) {
            return List.of();
        }
        int start = (int) from;
        int end = Math.min(items.size(), start + pageSize);
        return List.copyOf(items.subList(start, end));
    }
}
