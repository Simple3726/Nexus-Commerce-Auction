package com.nexus.common.api;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.io.IOException;
import java.net.SocketException;

import static org.assertj.core.api.Assertions.assertThat;

class GlobalExceptionHandlerTest {

    private GlobalExceptionHandler exceptionHandler;

    @BeforeEach
    void setUp() {
        exceptionHandler = new GlobalExceptionHandler();
    }

    @Test
    @DisplayName("isClientAbort: returns true for SocketException regardless of message or OS locale")
    void testIsClientAbort_SocketException() {
        assertThat(exceptionHandler.isClientAbort(new SocketException("Connection reset"))).isTrue();
        assertThat(exceptionHandler.isClientAbort(new SocketException("Broken pipe"))).isTrue();
        // Foreign OS language locale should still be recognized because matching is class-based
        assertThat(exceptionHandler.isClientAbort(new SocketException("Une connexion existante a dû être fermée"))).isTrue();
    }

    @Test
    @DisplayName("isClientAbort: returns true when cause chain contains SocketException")
    void testIsClientAbort_WrappedSocketException() {
        SocketException rootCause = new SocketException("Connection reset by peer");
        IOException ioException = new IOException("Servlet write failure", rootCause);
        RuntimeException runtimeException = new RuntimeException("Async handler failed", ioException);

        assertThat(exceptionHandler.isClientAbort(runtimeException)).isTrue();
    }

    @Test
    @DisplayName("isClientAbort: returns true for ClientAbortException or AsyncRequestNotUsableException")
    void testIsClientAbort_TomcatOrSpringAsyncException() {
        class MockClientAbortException extends IOException {}
        class MockAsyncRequestNotUsableException extends RuntimeException {}

        assertThat(exceptionHandler.isClientAbort(new MockClientAbortException())).isTrue();
        assertThat(exceptionHandler.isClientAbort(new MockAsyncRequestNotUsableException())).isTrue();
    }

    @Test
    @DisplayName("isClientAbort: returns false for generic application exceptions")
    void testIsClientAbort_GenericExceptions() {
        assertThat(exceptionHandler.isClientAbort(new NullPointerException("Order not found"))).isFalse();
        assertThat(exceptionHandler.isClientAbort(new IllegalStateException("Invalid state"))).isFalse();
        assertThat(exceptionHandler.isClientAbort(new RuntimeException("Something unexpected"))).isFalse();
    }

    @Test
    @DisplayName("unexpected: returns null for client abort to prevent log spam and broken pipe response writes")
    void testUnexpected_ClientAbort_ReturnsNull() {
        SocketException clientAbort = new SocketException("Connection reset by peer");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.unexpected(clientAbort);

        assertThat(response).isNull();
    }

    @Test
    @DisplayName("unexpected: returns HTTP 500 for normal unexpected errors")
    void testUnexpected_GenericError_Returns500() {
        Exception genericError = new RuntimeException("Database timeout");
        ResponseEntity<ApiResponse<Void>> response = exceptionHandler.unexpected(genericError);

        assertThat(response).isNotNull();
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isFalse();
        assertThat(response.getBody().error().code()).isEqualTo("COMMON_INTERNAL");
    }
}
