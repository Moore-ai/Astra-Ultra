package com.astra.app;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication(scanBasePackages = "com.astra")
public class AstraApplication {
  public static void main(String[] args) {
    SpringApplication.run(AstraApplication.class, args);
  }
}
