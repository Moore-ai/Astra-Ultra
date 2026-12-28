package com.astra.app.security;

import com.astra.common.api.ApiError;
import com.astra.common.error.ErrorCode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
  @Bean
  SecurityFilterChain apiSecurity(HttpSecurity http, ObjectMapper json) throws Exception {
    // Bearer-only API. No session, form login or browser-managed credentials.
    return http.csrf(AbstractHttpConfigurer::disable)
        .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.GET, "/actuator/health").permitAll()
            .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
            .requestMatchers("/api/admin/**").hasRole("ADMIN")
            .requestMatchers("/api/auth/**").authenticated()
            .requestMatchers("/api/**").hasAnyRole("FRONTLINE", "OPS", "MANAGER")
            .anyRequest().denyAll())
        .exceptionHandling(errors -> errors
            .authenticationEntryPoint((req, res, ex) ->
                reject(json, req, res, ErrorCode.UNAUTHORIZED, "请先登录"))
            .accessDeniedHandler((req, res, ex) ->
                reject(json, req, res, ErrorCode.FORBIDDEN, "无权限执行该操作")))
        .build();
  }

  private static void reject(ObjectMapper json, HttpServletRequest request, HttpServletResponse response,
                             ErrorCode code, String message) throws IOException {
    response.setStatus(code.httpStatus());
    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
    json.writeValue(response.getOutputStream(), new ApiError(code, message, (String) request.getAttribute("requestId")));
  }
}
