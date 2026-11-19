package com.nexus.catalog.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class CvDocumentTypeTest {

    private static final String VALID_CONTENT_TYPES = """
            <?xml version="1.0" encoding="UTF-8"?>
            <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
              <Default Extension="xml" ContentType="application/xml"/>
              <Override PartName="/word/document.xml"
                        ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
            </Types>
            """;

    private static final String VALID_DOCUMENT_XML = """
            <?xml version="1.0" encoding="UTF-8"?>
            <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
              <w:body><w:p><w:r><w:t>Candidate CV</w:t></w:r></w:p></w:body>
            </w:document>
            """;

    @Test
    @DisplayName("Valid PDF with magic header and %%EOF marker passes")
    void validPdfPasses() {
        byte[] pdf = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
        CvDocumentType type = CvDocumentType.validateAndDetect(pdf, "resume.pdf", "application/pdf");
        assertThat(type).isEqualTo(CvDocumentType.PDF);
    }

    @Test
    @DisplayName("Valid OOXML DOCX with safe Content_Types and word/document.xml passes")
    void validDocxPasses() throws IOException {
        Map<String, byte[]> entries = new LinkedHashMap<>();
        entries.put("[Content_Types].xml", VALID_CONTENT_TYPES.getBytes(StandardCharsets.UTF_8));
        entries.put("word/document.xml", VALID_DOCUMENT_XML.getBytes(StandardCharsets.UTF_8));
        byte[] docx = zipEntries(entries);

        CvDocumentType type = CvDocumentType.validateAndDetect(
                docx,
                "candidate-cv.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        );
        assertThat(type).isEqualTo(CvDocumentType.DOCX);
    }

    @Test
    @DisplayName("Empty or null file is rejected with CV_FILE_REQUIRED (400)")
    void emptyAndNullRejected() {
        assertErrorCode(() -> CvDocumentType.validateAndDetect(new byte[0], "cv.pdf", "application/pdf"),
                CatalogErrorCode.CV_FILE_REQUIRED);
        assertErrorCode(() -> CvDocumentType.validateAndDetect(null, "cv.pdf", "application/pdf"),
                CatalogErrorCode.CV_FILE_REQUIRED);
    }

    @Test
    @DisplayName("Exact 10MB PDF passes while 10MB + 1B is rejected with CV_FILE_TOO_LARGE (413)")
    void maxFileSizeBoundary() {
        int maxBytes = (int) CvDocumentType.MAX_FILE_SIZE_BYTES;
        byte[] exactPdf = new byte[maxBytes];
        byte[] header = "%PDF-1.7\n".getBytes(StandardCharsets.US_ASCII);
        byte[] footer = "\n%%EOF".getBytes(StandardCharsets.US_ASCII);
        System.arraycopy(header, 0, exactPdf, 0, header.length);
        System.arraycopy(footer, 0, exactPdf, exactPdf.length - footer.length, footer.length);

        assertThat(CvDocumentType.validateAndDetect(exactPdf, "limit.pdf", "application/pdf"))
                .isEqualTo(CvDocumentType.PDF);

        byte[] oversized = new byte[maxBytes + 1];
        System.arraycopy(header, 0, oversized, 0, header.length);
        assertErrorCode(() -> CvDocumentType.validateAndDetect(oversized, "too-big.pdf", "application/pdf"),
                CatalogErrorCode.CV_FILE_TOO_LARGE);
    }

    @Test
    @DisplayName("Fake PDF, truncated PDF, and PDF with /JavaScript, /JS, /Launch, /EmbeddedFiles are rejected (415)")
    void dangerousOrInvalidPdfsRejected() {
        byte[] plainText = "Not actually a PDF %%EOF".getBytes(StandardCharsets.US_ASCII);
        assertErrorCode(() -> CvDocumentType.validateAndDetect(plainText, "fake.pdf", "application/pdf"),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        byte[] truncatedPdf = "%PDF-1.5\n1 0 obj\n<< /Type /Catalog >>\nendobj\n".getBytes(StandardCharsets.US_ASCII);
        assertErrorCode(() -> CvDocumentType.validateAndDetect(truncatedPdf, "truncated.pdf", "application/pdf"),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        for (String payload : new String[]{
                "%PDF-1.4\n<< /S /JavaScript /JS (app.alert(1)) >>\n%%EOF",
                "%PDF-1.4\n<< /JS(app.alert(1)) >>\n%%EOF",
                "%PDF-1.4\n<< /S /Launch /F (cmd.exe) >>\n%%EOF",
                "%PDF-1.4\n<< /Names << /EmbeddedFiles 3 0 R >> >>\n%%EOF"
        }) {
            assertErrorCode(() -> CvDocumentType.validateAndDetect(
                            payload.getBytes(StandardCharsets.US_ASCII), "bad.pdf", "application/pdf"),
                    CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }
    }

    @Test
    @DisplayName("DOCX with VBA macros, macroEnabled ContentType, missing main override, or executables rejected (415)")
    void docxMacrosAndExecutablesRejected() throws IOException {
        Map<String, byte[]> vbaArchive = new LinkedHashMap<>();
        vbaArchive.put("[Content_Types].xml", VALID_CONTENT_TYPES.getBytes(StandardCharsets.UTF_8));
        vbaArchive.put("word/document.xml", VALID_DOCUMENT_XML.getBytes(StandardCharsets.UTF_8));
        vbaArchive.put("word/vbaProject.bin", new byte[]{1, 2, 3});
        assertErrorCode(() -> CvDocumentType.validateAndDetect(
                        zipEntriesUnchecked(vbaArchive), "macro.docx", null),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        String macroContentTypes = """
                <?xml version="1.0" encoding="UTF-8"?>
                <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                  <Override PartName="/word/document.xml"
                            ContentType="application/vnd.ms-word.document.macroEnabled.main+xml"/>
                </Types>
                """;
        Map<String, byte[]> macroCtArchive = new LinkedHashMap<>();
        macroCtArchive.put("[Content_Types].xml", macroContentTypes.getBytes(StandardCharsets.UTF_8));
        macroCtArchive.put("word/document.xml", VALID_DOCUMENT_XML.getBytes(StandardCharsets.UTF_8));
        assertErrorCode(() -> CvDocumentType.validateAndDetect(
                        zipEntriesUnchecked(macroCtArchive), "macroct.docx", null),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        String missingMainCt = """
                <?xml version="1.0" encoding="UTF-8"?>
                <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                  <Default Extension="xml" ContentType="application/xml"/>
                </Types>
                """;
        Map<String, byte[]> missingOverrideArchive = new LinkedHashMap<>();
        missingOverrideArchive.put("[Content_Types].xml", missingMainCt.getBytes(StandardCharsets.UTF_8));
        missingOverrideArchive.put("word/document.xml", VALID_DOCUMENT_XML.getBytes(StandardCharsets.UTF_8));
        assertErrorCode(() -> CvDocumentType.validateAndDetect(
                        zipEntriesUnchecked(missingOverrideArchive), "no-main.docx", null),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
    }

    @Test
    @DisplayName("DOCX defends against Zip-Slip, >250 entries, >25MB uncompressed Zip bomb, and XXE XML payloads")
    void docxSecurityLimits() throws IOException {
        // 1. Zip-Slip
        Map<String, byte[]> zipSlip = new LinkedHashMap<>();
        zipSlip.put("[Content_Types].xml", VALID_CONTENT_TYPES.getBytes(StandardCharsets.UTF_8));
        zipSlip.put("word/document.xml", VALID_DOCUMENT_XML.getBytes(StandardCharsets.UTF_8));
        zipSlip.put("../evil.txt", "pwn".getBytes(StandardCharsets.UTF_8));
        assertErrorCode(() -> CvDocumentType.validateAndDetect(
                        zipEntriesUnchecked(zipSlip), "slip.docx", null),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        // 2. Entry count > 250
        Map<String, byte[]> tooManyEntries = new LinkedHashMap<>();
        tooManyEntries.put("[Content_Types].xml", VALID_CONTENT_TYPES.getBytes(StandardCharsets.UTF_8));
        tooManyEntries.put("word/document.xml", VALID_DOCUMENT_XML.getBytes(StandardCharsets.UTF_8));
        for (int i = 0; i < 250; i++) {
            tooManyEntries.put("word/extra/item-" + i + ".xml", "<x/>".getBytes(StandardCharsets.UTF_8));
        }
        assertErrorCode(() -> CvDocumentType.validateAndDetect(
                        zipEntriesUnchecked(tooManyEntries), "many.docx", null),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        // 3. Zip bomb (>25MB uncompressed / >100:1 ratio) compressed cleanly below 10MB
        byte[] twoMbZeros = new byte[2 * 1024 * 1024];
        ByteArrayOutputStream bombOut = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(bombOut, StandardCharsets.UTF_8)) {
            writeZipEntry(zos, "[Content_Types].xml", VALID_CONTENT_TYPES.getBytes(StandardCharsets.UTF_8));
            writeZipEntry(zos, "word/document.xml", VALID_DOCUMENT_XML.getBytes(StandardCharsets.UTF_8));
            for (int i = 0; i < 14; i++) {
                writeZipEntry(zos, "word/padding-" + i + ".xml", twoMbZeros);
            }
        }
        byte[] bombBytes = bombOut.toByteArray();
        assertThat(bombBytes.length).isLessThan((int) CvDocumentType.MAX_FILE_SIZE_BYTES);
        assertErrorCode(() -> CvDocumentType.validateAndDetect(bombBytes, "bomb.docx", null),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        // 4. XXE DTD attack inside [Content_Types].xml
        String xxeXml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <!DOCTYPE Types [
                  <!ENTITY xxe SYSTEM "file:///etc/passwd">
                ]>
                <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                  <Override PartName="/word/document.xml"
                            ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
                </Types>
                """;
        Map<String, byte[]> xxeArchive = new LinkedHashMap<>();
        xxeArchive.put("[Content_Types].xml", xxeXml.getBytes(StandardCharsets.UTF_8));
        xxeArchive.put("word/document.xml", VALID_DOCUMENT_XML.getBytes(StandardCharsets.UTF_8));
        assertErrorCode(() -> CvDocumentType.validateAndDetect(
                        zipEntriesUnchecked(xxeArchive), "xxe.docx", null),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
    }

    @Test
    @DisplayName("Unsupported magic bytes and extension/MIME spoofing are rejected (415)")
    void unsupportedBinaryAndMimeMismatchRejected() {
        byte[] exeBytes = new byte[]{0x4D, 0x5A, (byte) 0x90, 0x00, 0x03, 0x00, 0x00, 0x00};
        assertErrorCode(() -> CvDocumentType.validateAndDetect(exeBytes, "cv.exe", "application/octet-stream"),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);

        byte[] pdf = "%PDF-1.4\n%%EOF".getBytes(StandardCharsets.US_ASCII);
        assertErrorCode(() -> CvDocumentType.validateAndDetect(pdf, "spoofed.docx", "application/pdf"),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        assertErrorCode(() -> CvDocumentType.validateAndDetect(pdf, "resume.pdf", "text/plain"),
                CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
    }

    @Test
    @DisplayName("sanitizeOriginalFilename strips path traversal and caps filename to 150 chars")
    void sanitizeOriginalFilename() {
        String longName = "../../evil\\path/" + "a".repeat(200) + " <script>.pdf";
        String sanitized = CvDocumentType.sanitizeOriginalFilename(longName, CvDocumentType.PDF);
        assertThat(sanitized).hasSizeLessThanOrEqualTo(150);
        assertThat(sanitized).endsWith(".pdf");
        assertThat(sanitized).doesNotContain("..").doesNotContain("/").doesNotContain("\\");
        assertThat(CvDocumentType.sanitizeOriginalFilename("   ", CvDocumentType.DOCX)).isEqualTo("cv.docx");
    }

    private static void assertErrorCode(
            org.assertj.core.api.ThrowableAssert.ThrowingCallable action,
            CatalogErrorCode expectedCode
    ) {
        assertThatThrownBy(action)
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode()).isEqualTo(expectedCode));
    }

    private static byte[] zipEntriesUnchecked(Map<String, byte[]> entries) {
        try {
            return zipEntries(entries);
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static byte[] zipEntries(Map<String, byte[]> entries) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            for (Map.Entry<String, byte[]> entry : entries.entrySet()) {
                writeZipEntry(zos, entry.getKey(), entry.getValue());
            }
        }
        return baos.toByteArray();
    }

    private static void writeZipEntry(ZipOutputStream zos, String name, byte[] data) throws IOException {
        ZipEntry entry = new ZipEntry(name);
        zos.putNextEntry(entry);
        zos.write(data);
        zos.closeEntry();
    }
}
