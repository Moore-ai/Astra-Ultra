package com.astra.workbench.testsupport;

import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditService;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Recording AuditService test double; can simulate an audit write failure for rollback samples. */
public final class RecordingAuditService implements AuditService {
    public record Recorded(CurrentUser actor, Entry entry) {}

    private final List<Recorded> entries = new ArrayList<>();
    private RuntimeException failure;

    @Override
    public void append(CurrentUser actor, Entry entry) {
        if (failure != null) {
            throw failure;
        }
        entries.add(new Recorded(actor, entry));
    }

    public List<Recorded> entries() {
        return Collections.unmodifiableList(entries);
    }

    public void failWith(RuntimeException failure) {
        this.failure = failure;
    }

    public void clearFailure() {
        this.failure = null;
    }
}
