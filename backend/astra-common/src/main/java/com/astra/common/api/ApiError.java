package com.astra.common.api;

import com.astra.common.error.ErrorCode;

public record ApiError(ErrorCode code, String message, String requestId) {}
