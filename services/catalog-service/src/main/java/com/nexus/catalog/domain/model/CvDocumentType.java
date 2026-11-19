package com.nexus.catalog.domain.model;

import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.xml.sax.SAXException;

/**
 * Hardened binary validation and format detection for uploaded CV files (PDF and DOCX).
 * Enforces file size bounds, magic bytes, PDF active-content blocking, DOCX zip-bomb limits,
 * Zip-Slip path safety, XXE-disabled XML parsing of {@code [Content_Types].xml}, and macro rejection.
 */
public enum CvDocumentType {
    PDF("application/pdf", ".pdf"),
    DOCX("application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx");

    public static final long MAX_FILE_SIZE_BYTES = 10L * 1024L * 1024L;
    public static final int MAX_DOCX_ENTRIES = 250;
    public static final long MAX_DOCX_TOTAL_UNCOMPRESSED_BYTES = 25L * 1024L * 1024L;
    public static final long MAX_DOCX_ENTRY_UNCOMPRESSED_BYTES = 10L * 1024L * 1024L;
    public static final int MAX_DOCX_CONTENT_TYPES_BYTES = 512 * 1024;
    public static final double MAX_DOCX_COMPRESSION_RATIO = 100.0d;
    public static final int MAX_FILENAME_LENGTH = 150;

    private static final String DOCX_MAIN_CONTENT_TYPE =
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
    private static final int PDF_EOF_TAIL_BYTES = 4096;
    private static final int STREAM_BUFFER_SIZE = 8192;

    private static final Pattern PDF_HEADER_PATTERN = Pattern.compile("^%PDF-[12]\\.[0-9]");
    private static final List<Pattern> FORBIDDEN_PDF_NAME_PATTERNS = List.of(
            Pattern.compile("/JavaScript(?=[\\s/<(\\[\\]>)]|$)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("/JS(?=[\\s/<(\\[\\]>)]|$)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("/Launch(?=[\\s/<(\\[\\]>)]|$)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("/EmbeddedFiles(?=[\\s/<(\\[\\]>)]|$)", Pattern.CASE_INSENSITIVE)
    );
    private static final Set<String> DANGEROUS_EMBEDDED_EXTENSIONS = Set.of(
            ".bin", ".exe", ".dll", ".bat", ".cmd", ".ps1", ".vbs", ".vbe",
            ".js", ".jse", ".wsf", ".scr", ".msi", ".jar", ".com", ".pif"
    );

    private final String mediaType;
    private final String fileExtension;

    CvDocumentType(String mediaType, String fileExtension) {
        this.mediaType = mediaType;
        this.fileExtension = fileExtension;
    }

    public String mediaType() {
        return mediaType;
    }

    public String fileExtension() {
        return fileExtension;
    }

    /**
     * Validates binary content, optional original filename extension, and optional declared MIME type.
     */
    public static CvDocumentType validateAndDetect(
            byte[] content,
            String originalFilename,
            String declaredContentType
    ) {
        if (content == null || content.length == 0) {
            throw new BusinessException(CatalogErrorCode.CV_FILE_REQUIRED);
        }
        if (content.length > MAX_FILE_SIZE_BYTES) {
            throw new BusinessException(CatalogErrorCode.CV_FILE_TOO_LARGE);
        }

        CvDocumentType detected = detectByMagic(content);
        validateDeclaredMetadata(detected, originalFilename, declaredContentType);

        if (detected == PDF) {
            validatePdfStructure(content);
        } else {
            validateDocxArchive(content);
        }
        return detected;
    }

    /**
     * Sanitizes a client-supplied filename for safe persistence inside {@code VARCHAR(150)}.
     */
    public static String sanitizeOriginalFilename(String originalFilename, CvDocumentType type) {
        String ext = type != null ? type.fileExtension() : "";
        String fallback = "cv" + ext;
        if (originalFilename == null || originalFilename.isBlank()) {
            return fallback;
        }
        String leaf = originalFilename.replace('\\', '/');
        int lastSlash = leaf.lastIndexOf('/');
        if (lastSlash >= 0) {
            leaf = leaf.substring(lastSlash + 1);
        }
        leaf = leaf.replaceAll("[\\p{Cntrl}\\s]+", " ").trim();
        if (leaf.isBlank()) {
            return fallback;
        }

        String baseName = leaf;
        int dotIdx = leaf.lastIndexOf('.');
        if (dotIdx > 0 && !ext.isBlank()) {
            baseName = leaf.substring(0, dotIdx);
        } else if (!ext.isBlank() && leaf.toLowerCase(Locale.ROOT).endsWith(ext)) {
            baseName = leaf.substring(0, leaf.length() - ext.length());
        }

        String safeBase = baseName.replaceAll("[^a-zA-Z0-9._-]", "_");
        while (safeBase.startsWith(".")) {
            safeBase = safeBase.substring(1);
        }
        if (safeBase.isBlank()) {
            safeBase = "cv";
        }
        int maxBaseLen = Math.max(1, MAX_FILENAME_LENGTH - ext.length());
        if (safeBase.length() > maxBaseLen) {
            safeBase = safeBase.substring(0, maxBaseLen);
        }
        return safeBase + ext;
    }

    private static CvDocumentType detectByMagic(byte[] content) {
        if (isPdfMagic(content)) {
            return PDF;
        }
        if (isZipMagic(content)) {
            return DOCX;
        }
        throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
    }

    private static boolean isPdfMagic(byte[] content) {
        if (content.length < 8) {
            return false;
        }
        String prefix = new String(content, 0, Math.min(16, content.length), StandardCharsets.US_ASCII);
        return PDF_HEADER_PATTERN.matcher(prefix).find();
    }

    private static boolean isZipMagic(byte[] content) {
        return content.length >= 4
                && content[0] == 0x50
                && content[1] == 0x4B
                && content[2] == 0x03
                && content[3] == 0x04;
    }

    private static void validateDeclaredMetadata(
            CvDocumentType detected,
            String originalFilename,
            String declaredContentType
    ) {
        if (declaredContentType != null && !declaredContentType.isBlank()) {
            String baseMime = declaredContentType.split(";")[0].trim().toLowerCase(Locale.ROOT);
            if (!baseMime.equals(detected.mediaType())) {
                throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
            }
        }
        if (originalFilename != null && !originalFilename.isBlank()) {
            String normalizedName = originalFilename.trim().toLowerCase(Locale.ROOT);
            int dotIdx = normalizedName.lastIndexOf('.');
            if (dotIdx >= 0) {
                String ext = normalizedName.substring(dotIdx);
                if (!ext.equals(detected.fileExtension())) {
                    throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
                }
            }
        }
    }

    private static void validatePdfStructure(byte[] content) {
        int tailStart = Math.max(0, content.length - PDF_EOF_TAIL_BYTES);
        String tail = new String(content, tailStart, content.length - tailStart, StandardCharsets.ISO_8859_1);
        if (!tail.contains("%%EOF")) {
            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }
        String fullText = new String(content, StandardCharsets.ISO_8859_1);
        for (Pattern pattern : FORBIDDEN_PDF_NAME_PATTERNS) {
            Matcher matcher = pattern.matcher(fullText);
            if (matcher.find()) {
                throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
            }
        }
    }

    private static void validateDocxArchive(byte[] content) {
        int entryCount = 0;
        long totalUncompressed = 0L;
        byte[] contentTypesBytes = null;
        boolean hasWordDocumentXml = false;
        byte[] buffer = new byte[STREAM_BUFFER_SIZE];

        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(content), StandardCharsets.UTF_8)) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                entryCount++;
                if (entryCount > MAX_DOCX_ENTRIES) {
                    throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
                }

                String entryName = entry.getName();
                validateSafeEntryName(entryName);
                rejectDangerousDocxEntry(entryName);

                if (entry.isDirectory()) {
                    zis.closeEntry();
                    continue;
                }

                boolean isContentTypes = "[content_types].xml".equals(entryName.toLowerCase(Locale.ROOT));
                if ("word/document.xml".equals(entryName.toLowerCase(Locale.ROOT))) {
                    hasWordDocumentXml = true;
                }

                ByteArrayOutputStream contentTypesOut = isContentTypes ? new ByteArrayOutputStream() : null;
                long entryUncompressed = 0L;
                int read;
                while ((read = zis.read(buffer)) != -1) {
                    entryUncompressed += read;
                    totalUncompressed += read;
                    if (entryUncompressed > MAX_DOCX_ENTRY_UNCOMPRESSED_BYTES
                            || totalUncompressed > MAX_DOCX_TOTAL_UNCOMPRESSED_BYTES) {
                        throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
                    }
                    if (contentTypesOut != null) {
                        if (entryUncompressed > MAX_DOCX_CONTENT_TYPES_BYTES) {
                            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
                        }
                        contentTypesOut.write(buffer, 0, read);
                    }
                }

                long compressedSize = entry.getCompressedSize();
                if (compressedSize > 0
                        && entryUncompressed > 4096
                        && ((double) entryUncompressed / (double) compressedSize) > MAX_DOCX_COMPRESSION_RATIO) {
                    throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
                }

                if (contentTypesOut != null) {
                    contentTypesBytes = contentTypesOut.toByteArray();
                }
                zis.closeEntry();
            }
        } catch (BusinessException ex) {
            throw ex;
        } catch (IOException | IllegalArgumentException ex) {
            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }

        if (entryCount == 0 || contentTypesBytes == null || !hasWordDocumentXml) {
            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }

        validateDocxContentTypesXml(contentTypesBytes);
    }

    private static void validateSafeEntryName(String entryName) {
        if (entryName == null || entryName.isBlank()) {
            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }
        if (entryName.startsWith("/")
                || entryName.startsWith("\\")
                || entryName.contains("\\")
                || entryName.indexOf('\0') >= 0
                || entryName.contains(":")) {
            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }
        String[] segments = entryName.split("/");
        for (String segment : segments) {
            if ("..".equals(segment)) {
                throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
            }
        }
    }

    private static void rejectDangerousDocxEntry(String entryName) {
        String lower = entryName.toLowerCase(Locale.ROOT);
        if (lower.equals("word/vbaproject.bin")
                || lower.endsWith("/vbaproject.bin")
                || lower.endsWith("vbadata.xml")
                || lower.startsWith("word/activex/")
                || lower.contains("/activex/")) {
            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }
        if (lower.startsWith("word/embeddings/")) {
            if (hasDangerousExtension(lower)) {
                throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
            }
        } else if (hasDangerousExtension(lower)) {
            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }
    }

    private static boolean hasDangerousExtension(String lowerName) {
        for (String ext : DANGEROUS_EMBEDDED_EXTENSIONS) {
            if (lowerName.endsWith(ext)) {
                return true;
            }
        }
        return false;
    }

    private static void validateDocxContentTypesXml(byte[] contentTypesBytes) {
        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setNamespaceAware(true);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
            factory.setXIncludeAware(false);
            factory.setExpandEntityReferences(false);

            DocumentBuilder builder = factory.newDocumentBuilder();
            Document doc = builder.parse(new ByteArrayInputStream(contentTypesBytes));
            Element root = doc.getDocumentElement();
            if (root == null || !"Types".equals(root.getLocalName() != null ? root.getLocalName() : root.getTagName())) {
                throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
            }

            boolean foundMainWordDocumentOverride = false;
            foundMainWordDocumentOverride |= inspectContentTypeNodes(root.getElementsByTagNameNS("*", "Override"), true);
            inspectContentTypeNodes(root.getElementsByTagNameNS("*", "Default"), false);

            if (!foundMainWordDocumentOverride) {
                throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
            }
        } catch (BusinessException ex) {
            throw ex;
        } catch (ParserConfigurationException | SAXException | IOException ex) {
            throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
        }
    }

    private static boolean inspectContentTypeNodes(NodeList nodes, boolean checkMainWordOverride) {
        boolean foundMainOverride = false;
        for (int i = 0; i < nodes.getLength(); i++) {
            if (!(nodes.item(i) instanceof Element el)) {
                continue;
            }
            String contentType = el.getAttribute("ContentType");
            if (contentType != null) {
                String lowerCt = contentType.toLowerCase(Locale.ROOT);
                if (lowerCt.contains("macroenabled") || lowerCt.contains("vbaproject")) {
                    throw new BusinessException(CatalogErrorCode.CV_UNSUPPORTED_FORMAT);
                }
            }
            if (checkMainWordOverride) {
                String partName = el.getAttribute("PartName");
                if ("/word/document.xml".equalsIgnoreCase(partName)
                        && DOCX_MAIN_CONTENT_TYPE.equalsIgnoreCase(contentType)) {
                    foundMainOverride = true;
                }
            }
        }
        return foundMainOverride;
    }
}
