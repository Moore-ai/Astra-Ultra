package com.astra.common.error;

/** Only pass a client-safe message. Never include SQL, tokens or upstream responses. */
public final class BusinessException extends RuntimeException {
  private final ErrorCode code;

  public BusinessException(ErrorCode code, String message) {
    super(message);
    this.code = code;
  }

  public ErrorCode code() {
    return code;
  }
}
