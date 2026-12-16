package com.visualsearch.service;

import com.visualsearch.config.JwtProperties;
import com.visualsearch.exception.BadRequestException;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

@Service
public class ImageHistoryCursorService {
    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODER = Base64.getUrlDecoder();
    private final SecretKeySpec key;

    public ImageHistoryCursorService(JwtProperties properties) {
        key = new SecretKeySpec(properties.getSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    public String encode(UUID userId, Instant createdAt, UUID imageId, int size, String fromDate, String toDate) {
        String payload = ENCODER.encodeToString(String.join("|", "uploads-v1", userId.toString(),
                createdAt.toString(), imageId.toString(), Integer.toString(size), fromDate, toDate)
                .getBytes(StandardCharsets.UTF_8));
        return payload + "." + ENCODER.encodeToString(sign(payload));
    }

    public Position decode(String token, UUID userId, String fromDate, String toDate) {
        try {
            if (token == null || token.length() > 1024) throw new IllegalArgumentException();
            String[] parts = token.split("\\.", -1);
            if (parts.length != 2 || !MessageDigest.isEqual(sign(parts[0]), DECODER.decode(parts[1])))
                throw new IllegalArgumentException();
            String[] fields = new String(DECODER.decode(parts[0]), StandardCharsets.UTF_8).split("\\|", -1);
            if (fields.length != 7 || !"uploads-v1".equals(fields[0]) || !userId.toString().equals(fields[1])
                    || !fromDate.equals(fields[5]) || !toDate.equals(fields[6])) throw new IllegalArgumentException();
            int size = Integer.parseInt(fields[4]);
            if (size < 1 || size > 100) throw new IllegalArgumentException();
            return new Position(Instant.parse(fields[2]), UUID.fromString(fields[3]), size);
        } catch (RuntimeException exception) {
            throw new BadRequestException("Invalid upload history cursor");
        }
    }

    private byte[] sign(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            return mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        } catch (Exception exception) {
            throw new IllegalStateException("Could not sign upload history cursor", exception);
        }
    }

    public record Position(Instant createdAt, UUID imageId, int size) {}
}
