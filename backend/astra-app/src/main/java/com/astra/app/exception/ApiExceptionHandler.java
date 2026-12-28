package com.astra.app.exception;

import com.astra.common.api.ApiError;
import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice
public class ApiExceptionHandler {
  @ExceptionHandler(BusinessException.class)
  ResponseEntity<ApiError> business(BusinessException ex, HttpServletRequest request) {
    return error(ex.code(), ex.getMessage(), request);
  }

  @ExceptionHandler({MethodArgumentNotValidException.class, MethodArgumentTypeMismatchException.class,
      HttpMessageNotReadableException.class})
  ResponseEntity<ApiError> validation(HttpServletRequest request) {
    return error(ErrorCode.VALIDATION_ERROR, "参数格式或取值有误", request);
  }

  @ExceptionHandler(AccessDeniedException.class)
  ResponseEntity<ApiError> forbidden(HttpServletRequest request) {
    return error(ErrorCode.FORBIDDEN, "无权限执行该操作", request);
  }

  @ExceptionHandler(Exception.class)
  ResponseEntity<ApiError> unexpected(Exception ex, HttpServletRequest request) {
    if (ex instanceof ErrorResponse web && web.getStatusCode().is4xxClientError()) {
      boolean missing = web.getStatusCode().value() == 404;
      return ResponseEntity.status(web.getStatusCode()).body(new ApiError(
          missing ? ErrorCode.NOT_FOUND : ErrorCode.BAD_REQUEST,
          missing ? "资源不存在" : "请求无效", (String) request.getAttribute("requestId")));
    }
    return error(ErrorCode.INTERNAL_ERROR, "服务内部错误", request);
  }

  private ResponseEntity<ApiError> error(ErrorCode code, String message, HttpServletRequest request) {
    return ResponseEntity.status(code.httpStatus()).body(new ApiError(code, message, (String) request.getAttribute("requestId")));
  }
}
