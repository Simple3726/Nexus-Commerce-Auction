package com.nexus.catalog.domain.model;

import java.nio.charset.StandardCharsets;

/**
 * Image formats accepted for upload. The type is detected from the file's leading "magic bytes",
 * never from the client-supplied file name or Content-Type, so a renamed .exe/.php is rejected.
 */
public enum ImageType {
    JPEG("image/jpeg", "jpg"),
    PNG("image/png", "png"),
    WEBP("image/webp", "webp"),
    GIF("image/gif", "gif"),
    BMP("image/bmp", "bmp"),
    AVIF("image/avif", "avif"),
    HEIC("image/heic", "heic"),
    HEIF("image/heif", "heif"),
    TIFF("image/tiff", "tiff");

    /** Enough leading bytes to recognise every supported signature (including ISO BMFF compatible brands). */
    public static final int HEADER_LENGTH = 32;

    private final String contentType;
    private final String extension;

    ImageType(String contentType, String extension) {
        this.contentType = contentType;
        this.extension = extension;
    }

    public String contentType() {
        return contentType;
    }

    public String extension() {
        return extension;
    }

    /** Returns the detected type, or {@code null} when the bytes are not a supported image. */
    public static ImageType detect(byte[] head, int length) {
        if (head == null) {
            return null;
        }
        int safeLen = Math.min(length, head.length);
        if (safeLen >= 3 && (head[0] & 0xFF) == 0xFF && (head[1] & 0xFF) == 0xD8 && (head[2] & 0xFF) == 0xFF) {
            return JPEG;
        }
        if (safeLen >= 8
                && (head[0] & 0xFF) == 0x89 && head[1] == 'P' && head[2] == 'N' && head[3] == 'G'
                && head[4] == 0x0D && head[5] == 0x0A && head[6] == 0x1A && head[7] == 0x0A) {
            return PNG;
        }
        if (safeLen >= 12
                && head[0] == 'R' && head[1] == 'I' && head[2] == 'F' && head[3] == 'F'
                && head[8] == 'W' && head[9] == 'E' && head[10] == 'B' && head[11] == 'P') {
            return WEBP;
        }
        if (safeLen >= 6
                && head[0] == 'G' && head[1] == 'I' && head[2] == 'F' && head[3] == '8'
                && (head[4] == '7' || head[4] == '9') && head[5] == 'a') {
            return GIF;
        }
        if (safeLen >= 10
                && head[0] == 'B' && head[1] == 'M'
                && head[6] == 0 && head[7] == 0 && head[8] == 0 && head[9] == 0) {
            return BMP;
        }
        if (safeLen >= 4
                && ((head[0] == 'I' && head[1] == 'I' && head[2] == 0x2A && head[3] == 0x00)
                || (head[0] == 'M' && head[1] == 'M' && head[2] == 0x00 && head[3] == 0x2A))) {
            return TIFF;
        }
        if (safeLen >= 12
                && head[4] == 'f' && head[5] == 't' && head[6] == 'y' && head[7] == 'p') {
            return detectIsoBmff(head, safeLen);
        }
        return null;
    }

    private static ImageType detectIsoBmff(byte[] head, int length) {
        String majorBrand = ascii4(head, 8);
        ImageType direct = mapIsoBrand(majorBrand);
        if (direct != null && direct != HEIF) {
            return direct;
        }
        // mif1/msf1 are generic ISO BMFF image brands; check compatible brands to distinguish AVIF vs HEIC
        if ("mif1".equals(majorBrand) || "msf1".equals(majorBrand)) {
            for (int offset = 16; offset + 4 <= length; offset += 4) {
                ImageType compat = mapIsoBrand(ascii4(head, offset));
                if (compat == AVIF || compat == HEIC) {
                    return compat;
                }
            }
        }
        return direct;
    }

    private static ImageType mapIsoBrand(String brand) {
        return switch (brand) {
            case "avif", "avis" -> AVIF;
            case "heic", "heix", "hevc", "hevx" -> HEIC;
            case "heif", "mif1", "msf1" -> HEIF;
            default -> null;
        };
    }

    private static String ascii4(byte[] head, int offset) {
        return new String(head, offset, 4, StandardCharsets.US_ASCII);
    }
}

