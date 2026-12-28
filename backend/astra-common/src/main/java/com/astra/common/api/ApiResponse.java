package com.astra.common.api;

public record ApiResponse<T>(String code, String message, String requestId, T data) {
  public static <T> ApiResponse<T> ok(String requestId, T data) {
    return new ApiResponse<>("OK", "成功", requestId, data);
  }
}
