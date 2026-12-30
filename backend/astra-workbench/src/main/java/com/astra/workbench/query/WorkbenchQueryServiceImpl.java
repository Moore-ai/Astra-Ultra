package com.astra.workbench.query;

import com.astra.common.security.CurrentUser;
import com.astra.workbench.api.WorkbenchQueryService;
import org.springframework.stereotype.Service;

/** Production WorkbenchQueryService backed by wb_* read model and core visibility APIs. */
@Service
public class WorkbenchQueryServiceImpl implements WorkbenchQueryService {
    private final WorkbenchReadModel readModel;

    public WorkbenchQueryServiceImpl(WorkbenchReadModel readModel) {
        this.readModel = readModel;
    }

    @Override
    public Event analyzeEvent(CurrentUser actor, long eventId) {
        return readModel.analyzeEvent(actor, eventId);
    }

    @Override
    public Question requireQuestion(CurrentUser actor, long questionId) {
        return readModel.requireQuestion(actor, questionId);
    }
}
