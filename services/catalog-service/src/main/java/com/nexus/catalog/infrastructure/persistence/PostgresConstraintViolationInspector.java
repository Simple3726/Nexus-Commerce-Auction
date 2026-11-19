package com.nexus.catalog.infrastructure.persistence;

import java.lang.reflect.Method;
import java.sql.SQLException;
import java.util.Locale;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.stereotype.Component;

/**
 * Inspects nested JDBC / Hibernate / PostgreSQL exceptions to identify exact SQLState codes
 * and schema constraint / partial-unique-index names for reliable HTTP error translation.
 */
@Component
public class PostgresConstraintViolationInspector {

    public static final String SQL_STATE_UNIQUE_VIOLATION = "23505";
    public static final String UQ_JOB_APPLICATIONS_ACTIVE_PRODUCT_APPLICANT =
            "uq_job_applications_active_product_applicant";
    public static final String UQ_JOB_APPLICATIONS_CV_FILE_ID =
            "uq_job_applications_cv_file_id";
    public static final String UQ_CONCIERGE_REQUESTS_INQUIRY_CODE =
            "uq_concierge_requests_inquiry_code";
    public static final String UQ_JOB_APPLICATION_CV_FILES_OBJECT_KEY =
            "uq_job_application_cv_files_object_key";

    public boolean isUniqueViolation(Throwable throwable) {
        return SQL_STATE_UNIQUE_VIOLATION.equals(extractSqlState(throwable));
    }

    public boolean isConstraintViolation(Throwable throwable, String constraintName) {
        if (constraintName == null || constraintName.isBlank()) {
            return false;
        }
        String target = constraintName.trim().toLowerCase(Locale.ROOT);
        String actual = extractConstraintName(throwable);
        if (actual == null || actual.isBlank()) {
            return false;
        }
        String normalizedActual = actual.trim().toLowerCase(Locale.ROOT);
        return normalizedActual.equals(target) || normalizedActual.endsWith("." + target);
    }

    public String extractSqlState(Throwable throwable) {
        Throwable current = throwable;
        int guard = 0;
        while (current != null && guard++ < 32) {
            if (current instanceof ConstraintViolationException cve && cve.getSQLState() != null) {
                return cve.getSQLState();
            }
            if (current instanceof SQLException sqlEx && sqlEx.getSQLState() != null) {
                return sqlEx.getSQLState();
            }
            current = current.getCause();
        }
        return null;
    }

    public String extractConstraintName(Throwable throwable) {
        Throwable current = throwable;
        int guard = 0;
        while (current != null && guard++ < 32) {
            String psqlConstraint = extractPostgresServerErrorConstraint(current);
            if (psqlConstraint != null && !psqlConstraint.isBlank()) {
                return psqlConstraint;
            }
            if (current instanceof ConstraintViolationException cve && cve.getConstraintName() != null) {
                return cve.getConstraintName();
            }
            current = current.getCause();
        }
        return null;
    }

    private String extractPostgresServerErrorConstraint(Throwable throwable) {
        if (!(throwable instanceof SQLException)) {
            return null;
        }
        try {
            Method getServerErrorMessage = throwable.getClass().getMethod("getServerErrorMessage");
            Object serverError = getServerErrorMessage.invoke(throwable);
            if (serverError == null) {
                return null;
            }
            Method getConstraint = serverError.getClass().getMethod("getConstraint");
            Object constraint = getConstraint.invoke(serverError);
            return constraint != null ? constraint.toString() : null;
        } catch (ReflectiveOperationException ignored) {
            return null;
        }
    }
}
