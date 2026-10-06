# services/
Maven multi-module. `nexus-common` = thư viện dùng chung (không chứa business). Mỗi service sở hữu DB riêng, không truy cập chéo DB.

| Service | Port | DB |
|---|---|---|
| user | 8081 | user_db |
| catalog | 8082 | catalog_db |
| commerce | 8083 | commerce_db |
| auction | 8084 | auction_db |
| fulfillment | 8085 | fulfillment_db |
| notification | 8086 | notification_db |

## Quy ước package (mỗi service)
`domain` (thuần Java) -> `application` (use case + ports) -> `infrastructure` (JPA, Redis, client, config) -> `interfaces` (REST). Chiều phụ thuộc chỉ hướng vào trong.

## Tạo service mới
1. Copy `auction-service` -> `<name>-service`, đổi artifactId, package `com.nexus.<name>`, port.
2. Xoá slice mẫu (Auction/Bid), giữ khung config/security/outbox.
3. Thêm `<module>` vào `services/pom.xml`; thêm Flyway `V1__init.sql` theo ERD.
4. Thêm OpenAPI vào `api-contracts/openapi/`.

## Chạy
```
docker compose -f infrastructure/docker/docker-compose.yml up -d
cd services && mvn -pl auction-service -am spring-boot:run
```
