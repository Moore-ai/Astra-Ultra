package com.astra.workbench.config;

import com.astra.workbench.store.mapper.WbEventEvidenceMapper;
import com.astra.workbench.store.mapper.WbEventMapper;
import com.astra.workbench.store.mapper.WbPersonalTodoMapper;
import com.astra.workbench.store.mapper.WbQuestionReplyMapper;
import com.astra.workbench.store.mapper.WbQuestionSourceMessageMapper;
import com.astra.workbench.store.mapper.WbQuestionThreadMapper;
import com.astra.workbench.store.mapper.WbTaskMapper;
import com.astra.workbench.store.mapper.WbTaskSourceMessageMapper;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.context.annotation.Configuration;

/** Registers workbench-owned mappers; service/controller beans use normal component scanning. */
@Configuration
@ConditionalOnClass(WbEventMapper.class)
@MapperScan(basePackageClasses = {
    WbEventMapper.class,
    WbEventEvidenceMapper.class,
    WbQuestionThreadMapper.class,
    WbQuestionSourceMessageMapper.class,
    WbQuestionReplyMapper.class,
    WbTaskMapper.class,
    WbTaskSourceMessageMapper.class,
    WbPersonalTodoMapper.class
})
public class WorkbenchConfiguration {
}
