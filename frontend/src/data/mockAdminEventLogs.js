/**
 * REAL EVENT LOGS SYNCHRONIZED DIRECTLY FROM SUPABASE DATABASE
 * Project: Nexus Ecommerce Auction (zxxapddrmwygyqthokzy)
 * Sources:
 *   - notification_svc.event_log (53 records)
 *   - catalog_svc.outbox_event (71 records)
 * Total Synchronized Events: 124
 * Generated: 2026-10-28 01:14:12 UTC
 */

export const MOCK_ADMIN_EVENT_LOGS = [
  {
    "id": "a9b1c188-eb9b-4276-bec6-5414f29c22ae",
    "eventId": "d7fb0f17-ab2c-466b-9321-53b177b0c5dc",
    "timestamp": "2026-10-27 09:56:15 UTC",
    "isoTime": "2026-10-27T09:56:15.606944+00:00",
    "relativeTime": "15h ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Phone\" (Status: ACTIVE)",
    "operator": {
      "id": "07c88e52-02b6-4bcc-8fd4-97d097a699fe",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "level": 2,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "151dd1f5-ed4c-4043-9aac-95ca45084276",
      "createdAt": "2026-10-27T09:56:14.914672500Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "07c88e52-02b6-4bcc-8fd4-97d097a699fe"
    }
  },
  {
    "id": "403f5f15-b32e-44a9-b582-7e721ad1330d",
    "eventId": "5f461b09-13d2-4809-8557-dd9a177f4f6c",
    "timestamp": "2026-10-27 09:00:42 UTC",
    "isoTime": "2026-10-27T09:00:42.394664+00:00",
    "relativeTime": "16h ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Iphone 15\" (Status: ACTIVE)",
    "operator": {
      "id": "e9e71bff-f90d-4ea5-a24b-d3240cfa8433",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "e9e71bff-f90d-4ea5-a24b-d3240cfa8433",
      "name": "Iphone 15",
      "status": "ACTIVE",
      "version": 0,
      "currency": "VND",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "condition": "NEW",
      "createdAt": "2026-10-27T09:00:40.960519Z",
      "createdBy": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "deletedAt": null,
      "updatedAt": "2026-10-27T09:00:40.960519Z",
      "updatedBy": null,
      "categoryId": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "403f5f15-b32e-44a9-b582-7e721ad1330d-cat",
    "eventId": "a53bbc16-e153-45e7-9697-97b58357b07e",
    "timestamp": "2026-10-27 09:00:42 UTC",
    "isoTime": "2026-10-27T09:00:42.394664+00:00",
    "relativeTime": "16h ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "e9e71bff-f90d-4ea5-a24b-d3240cfa8433",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "newStatus": "ACTIVE",
      "oldStatus": "DRAFT",
      "productId": "e9e71bff-f90d-4ea5-a24b-d3240cfa8433"
    }
  },
  {
    "id": "b41184bb-6e70-4555-ab0b-167399257873",
    "eventId": "ec786efa-826d-40fe-819a-063405de4251",
    "timestamp": "2026-10-27 09:00:41 UTC",
    "isoTime": "2026-10-27T09:00:41.600046+00:00",
    "relativeTime": "16h ago",
    "action": "ProductCreated",
    "rawAction": "catalog.product_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "PRODUCT Product created: \"Iphone 15\" (Status: DRAFT)",
    "operator": {
      "id": "e9e71bff-f90d-4ea5-a24b-d3240cfa8433",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "e9e71bff-f90d-4ea5-a24b-d3240cfa8433",
      "name": "Iphone 15",
      "status": "DRAFT",
      "version": 0,
      "currency": "VND",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "condition": "NEW",
      "createdAt": "2026-10-27T09:00:40.960519100Z",
      "createdBy": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "deletedAt": null,
      "updatedAt": "2026-10-27T09:00:40.960519100Z",
      "updatedBy": null,
      "categoryId": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349,
      "auctionEnabled": true
    }
  },
  {
    "id": "213d9757-0920-4402-9ad0-76a34cbde768",
    "eventId": "e953e285-caf9-4d29-bfd3-6ffbe206dfc9",
    "timestamp": "2026-10-27 08:35:25 UTC",
    "isoTime": "2026-10-27T08:35:25.438810+00:00",
    "relativeTime": "16h ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "df27aa4c-06ec-4563-96c0-a56ee167882b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "newStatus": "DRAFT",
      "oldStatus": "ACTIVE",
      "productId": "df27aa4c-06ec-4563-96c0-a56ee167882b"
    }
  },
  {
    "id": "213d9757-0920-4402-9ad0-76a34cbde768-cat",
    "eventId": "fda75773-034f-4e2c-ab2e-6114960dd32a",
    "timestamp": "2026-10-27 08:35:25 UTC",
    "isoTime": "2026-10-27T08:35:25.438810+00:00",
    "relativeTime": "16h ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5 Wireless Noise Cancelling Headphones\" (Status: DRAFT)",
    "operator": {
      "id": "df27aa4c-06ec-4563-96c0-a56ee167882b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "df27aa4c-06ec-4563-96c0-a56ee167882b",
      "name": "Sony WH-1000XM5 Wireless Noise Cancelling Headphones",
      "status": "DRAFT",
      "version": 1,
      "currency": "VND",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "condition": "NEW",
      "createdAt": "2026-10-27T08:34:05.138082Z",
      "createdBy": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "deletedAt": null,
      "updatedAt": "2026-10-27T08:34:05.955153Z",
      "updatedBy": null,
      "categoryId": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "864702e8-a98c-444e-b70d-081b6607dce9",
    "eventId": "4847bd64-d10a-4729-903e-930a10802b9c",
    "timestamp": "2026-10-27 08:34:35 UTC",
    "isoTime": "2026-10-27T08:34:35.268441+00:00",
    "relativeTime": "16h ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "8bb9b804-bb33-4b33-ada6-a1edd164bd42",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "newStatus": "ACTIVE",
      "oldStatus": "DRAFT",
      "productId": "8bb9b804-bb33-4b33-ada6-a1edd164bd42"
    }
  },
  {
    "id": "864702e8-a98c-444e-b70d-081b6607dce9-cat",
    "eventId": "56738833-28a3-4f3d-9966-4cc77333437f",
    "timestamp": "2026-10-27 08:34:35 UTC",
    "isoTime": "2026-10-27T08:34:35.268441+00:00",
    "relativeTime": "16h ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Test\" (Status: ACTIVE)",
    "operator": {
      "id": "8bb9b804-bb33-4b33-ada6-a1edd164bd42",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8bb9b804-bb33-4b33-ada6-a1edd164bd42",
      "name": "Test",
      "status": "ACTIVE",
      "version": 0,
      "currency": "VND",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "condition": "NEW",
      "createdAt": "2026-10-27T08:34:34.051282Z",
      "createdBy": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "deletedAt": null,
      "updatedAt": "2026-10-27T08:34:34.051282Z",
      "updatedBy": null,
      "categoryId": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "a1cf6ef8-c511-4d9c-80b2-b30aaaec0c00",
    "eventId": "beee7a57-8bab-4b47-84ef-e6ad2235fb24",
    "timestamp": "2026-10-27 08:34:34 UTC",
    "isoTime": "2026-10-27T08:34:34.681728+00:00",
    "relativeTime": "16h ago",
    "action": "ProductCreated",
    "rawAction": "catalog.product_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "PRODUCT Product created: \"Test\" (Status: DRAFT)",
    "operator": {
      "id": "8bb9b804-bb33-4b33-ada6-a1edd164bd42",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8bb9b804-bb33-4b33-ada6-a1edd164bd42",
      "name": "Test",
      "status": "DRAFT",
      "version": 0,
      "currency": "VND",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "condition": "NEW",
      "createdAt": "2026-10-27T08:34:34.051282300Z",
      "createdBy": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "deletedAt": null,
      "updatedAt": "2026-10-27T08:34:34.051282300Z",
      "updatedBy": null,
      "categoryId": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349,
      "auctionEnabled": true
    }
  },
  {
    "id": "146f16c0-6727-406e-a173-3ae141bf2b90",
    "eventId": "a62ec12d-589f-4c31-b7d2-04b982d6f0a4",
    "timestamp": "2026-10-27 08:34:06 UTC",
    "isoTime": "2026-10-27T08:34:06.502605+00:00",
    "relativeTime": "16h ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "df27aa4c-06ec-4563-96c0-a56ee167882b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "newStatus": "ACTIVE",
      "oldStatus": "DRAFT",
      "productId": "df27aa4c-06ec-4563-96c0-a56ee167882b"
    }
  },
  {
    "id": "146f16c0-6727-406e-a173-3ae141bf2b90-cat",
    "eventId": "3a4bcd28-b373-4454-81e5-b81e6378c61d",
    "timestamp": "2026-10-27 08:34:06 UTC",
    "isoTime": "2026-10-27T08:34:06.502605+00:00",
    "relativeTime": "16h ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5 Wireless Noise Cancelling Headphones\" (Status: ACTIVE)",
    "operator": {
      "id": "df27aa4c-06ec-4563-96c0-a56ee167882b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "df27aa4c-06ec-4563-96c0-a56ee167882b",
      "name": "Sony WH-1000XM5 Wireless Noise Cancelling Headphones",
      "status": "ACTIVE",
      "version": 0,
      "currency": "VND",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "condition": "NEW",
      "createdAt": "2026-10-27T08:34:05.138082Z",
      "createdBy": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "deletedAt": null,
      "updatedAt": "2026-10-27T08:34:05.138082Z",
      "updatedBy": null,
      "categoryId": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "1743f51c-b63e-4ca4-bb11-206a6635a66d",
    "eventId": "2db02156-b6ab-471f-b343-24bd5cd20529",
    "timestamp": "2026-10-27 08:34:05 UTC",
    "isoTime": "2026-10-27T08:34:05.750686+00:00",
    "relativeTime": "16h ago",
    "action": "ProductCreated",
    "rawAction": "catalog.product_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "PRODUCT Product created: \"Sony WH-1000XM5 Wireless Noise Cancelling Headphones\" (Status: DRAFT)",
    "operator": {
      "id": "df27aa4c-06ec-4563-96c0-a56ee167882b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "df27aa4c-06ec-4563-96c0-a56ee167882b",
      "name": "Sony WH-1000XM5 Wireless Noise Cancelling Headphones",
      "status": "DRAFT",
      "version": 0,
      "currency": "VND",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "condition": "NEW",
      "createdAt": "2026-10-27T08:34:05.138082100Z",
      "createdBy": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "deletedAt": null,
      "updatedAt": "2026-10-27T08:34:05.138082100Z",
      "updatedBy": null,
      "categoryId": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349,
      "auctionEnabled": true
    }
  },
  {
    "id": "1deb7bc1-301b-45e0-bfcb-9585961210fe",
    "eventId": "e745211a-dc82-45d0-9a06-1e62aaf2a889",
    "timestamp": "2026-10-27 08:32:22 UTC",
    "isoTime": "2026-10-27T08:32:22.808616+00:00",
    "relativeTime": "16h ago",
    "action": "CategoryMappingReviewed",
    "rawAction": "catalog.category_mapping_reviewed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "CATEGORY_MAPPING Category mapping reviewed (Status: APPROVED)",
    "operator": {
      "id": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "status": "APPROVED",
      "eventId": "c0c39417-ba75-4c60-a2ef-1e6258b46c8e",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "eventType": "catalog.category_mapping_reviewed.v1",
      "occurredAt": "2026-10-27T08:32:22.329605700Z",
      "reviewedAt": "2026-10-27T08:32:22.329605700Z",
      "reviewedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "reviewReason": "Fast-track approved by Administrator.",
      "storeCategoryId": "84b7509b-a78c-4c31-856f-492a7f28ba28",
      "globalCategoryId": "151dd1f5-ed4c-4043-9aac-95ca45084276",
      "mappingRequestId": "4e5abc4c-2a2c-447f-9d14-c0e3d56a342e"
    }
  },
  {
    "id": "4589b0e9-9efe-4a7d-923f-1a5623129583",
    "eventId": "75d7f56d-d810-428a-aa68-a8b57415399f",
    "timestamp": "2026-10-27 08:29:00 UTC",
    "isoTime": "2026-10-27T08:29:00.824200+00:00",
    "relativeTime": "16h ago",
    "action": "CategoryMappingReviewed",
    "rawAction": "catalog.category_mapping_reviewed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "CATEGORY_MAPPING Category mapping reviewed (Status: REJECTED)",
    "operator": {
      "id": "6946c6b7-fda5-4a33-a653-ea07665d07c6",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "status": "REJECTED",
      "eventId": "e7ab704f-831f-4aa6-85d6-42cc27407549",
      "sellerId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "eventType": "catalog.category_mapping_reviewed.v1",
      "occurredAt": "2026-10-27T08:29:00.378578100Z",
      "reviewedAt": "2026-10-27T08:29:00.378578100Z",
      "reviewedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "reviewReason": "Category does not meet platform catalog taxonomy guidelines.",
      "storeCategoryId": "6946c6b7-fda5-4a33-a653-ea07665d07c6",
      "globalCategoryId": "00000000-0000-0000-0000-000000000003",
      "mappingRequestId": "841ccca4-13d1-4cdd-8739-899b70d7f2fe"
    }
  },
  {
    "id": "f18a739e-b01e-43ba-bc82-4d0abb7236b7",
    "eventId": "af0b3600-a16e-409f-8083-369ca08a3eb5",
    "timestamp": "2026-10-27 08:28:23 UTC",
    "isoTime": "2026-10-27T08:28:23.006600+00:00",
    "relativeTime": "16h ago",
    "action": "CategoryUpdated",
    "rawAction": "catalog.category_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "CATEGORY Category updated: \"Electronic\"",
    "operator": {
      "id": "151dd1f5-ed4c-4043-9aac-95ca45084276",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Electronic",
      "scope": "GLOBAL",
      "isMoved": false,
      "newLevel": 1,
      "oldLevel": 1,
      "updatedAt": "2026-10-27T08:28:22.265873300Z",
      "updatedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "151dd1f5-ed4c-4043-9aac-95ca45084276",
      "newParentId": null,
      "oldParentId": null,
      "affectedSubtree": []
    }
  },
  {
    "id": "c0da90f5-9ca4-444d-9c81-929b18ae8242",
    "eventId": "2fcf5daf-35d4-4431-b553-8f216935f546",
    "timestamp": "2026-10-27 08:28:16 UTC",
    "isoTime": "2026-10-27T08:28:16.125751+00:00",
    "relativeTime": "16h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Electronic\" (Status: INACTIVE)",
    "operator": {
      "id": "9c5ad49a-bff5-4454-8c1a-f80b764e8209",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Electronic",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:28:16.032597800Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "9c5ad49a-bff5-4454-8c1a-f80b764e8209"
    }
  },
  {
    "id": "e07d4ebb-fee8-4da2-8162-b20f0bb544ac",
    "eventId": "c3c04fde-baf5-4c25-8b1a-a675ca7ca482",
    "timestamp": "2026-10-27 08:27:59 UTC",
    "isoTime": "2026-10-27T08:27:59.941404+00:00",
    "relativeTime": "16h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Phone\" (Status: INACTIVE)",
    "operator": {
      "id": "c840ea6b-8d27-4aea-a16c-3f4fe4dddb0c",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:27:59.840577800Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "c840ea6b-8d27-4aea-a16c-3f4fe4dddb0c"
    }
  },
  {
    "id": "e4210b5d-e5bd-467f-970b-e805a19f7945",
    "eventId": "891cee1a-a5a6-4e44-ab80-674f7afbeb48",
    "timestamp": "2026-10-27 08:27:56 UTC",
    "isoTime": "2026-10-27T08:27:56.572522+00:00",
    "relativeTime": "16h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Apple\" (Status: INACTIVE)",
    "operator": {
      "id": "6c08f542-bfa3-487f-ba08-606dc17eeb0a",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Apple",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:27:56.727205500Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "6c08f542-bfa3-487f-ba08-606dc17eeb0a"
    }
  },
  {
    "id": "7b1a308a-4670-48d1-9805-a03f119c3698",
    "eventId": "a47974d0-5aa7-41dc-9909-a9be6c9a9bcb",
    "timestamp": "2026-10-27 08:27:51 UTC",
    "isoTime": "2026-10-27T08:27:51.555709+00:00",
    "relativeTime": "16h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Android\" (Status: INACTIVE)",
    "operator": {
      "id": "861e7c30-b762-4eca-883f-cae2a76f3b80",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Android",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:27:51.670997700Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "861e7c30-b762-4eca-883f-cae2a76f3b80"
    }
  },
  {
    "id": "be1ef9ff-1c17-4f97-b165-3621fdc9a7e9",
    "eventId": "68faac74-d129-4347-9e85-6956ad4d1532",
    "timestamp": "2026-10-27 08:08:53 UTC",
    "isoTime": "2026-10-27T08:08:53.448563+00:00",
    "relativeTime": "17h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Phone\" (Status: INACTIVE)",
    "operator": {
      "id": "db7b5a15-afff-424b-b061-e229dd7aee87",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:08:54.890779200Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "db7b5a15-afff-424b-b061-e229dd7aee87"
    }
  },
  {
    "id": "181358f4-c4e2-4a6b-a9f1-feadfcb7c0b8",
    "eventId": "0a859c8c-5d57-495f-9859-67cf4535f934",
    "timestamp": "2026-10-27 08:08:52 UTC",
    "isoTime": "2026-10-27T08:08:52.008292+00:00",
    "relativeTime": "17h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Apple\" (Status: INACTIVE)",
    "operator": {
      "id": "b4ab4f30-4089-413d-ba99-0a2aee4ec89f",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Apple",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:08:53.356616Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "b4ab4f30-4089-413d-ba99-0a2aee4ec89f"
    }
  },
  {
    "id": "96fbf346-40cb-4f5c-b410-90dbe68d4524",
    "eventId": "d87b5783-6d9a-49fc-af1e-8fda9ed7295c",
    "timestamp": "2026-10-27 08:08:50 UTC",
    "isoTime": "2026-10-27T08:08:50.486061+00:00",
    "relativeTime": "17h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Android\" (Status: INACTIVE)",
    "operator": {
      "id": "64c4b674-55d4-42cb-b1b5-6c723207f6ed",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Android",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:08:51.918931900Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "64c4b674-55d4-42cb-b1b5-6c723207f6ed"
    }
  },
  {
    "id": "d4dc64a9-eee6-404e-bec7-97f3c832043e",
    "eventId": "26e3144a-bd5c-4e0d-aa20-1960c9c10c51",
    "timestamp": "2026-10-27 08:08:37 UTC",
    "isoTime": "2026-10-27T08:08:37.237932+00:00",
    "relativeTime": "17h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Phone\" (Status: INACTIVE)",
    "operator": {
      "id": "08efaac5-64cd-4f7b-901f-8a6d316e9b9b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:08:38.699924900Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "08efaac5-64cd-4f7b-901f-8a6d316e9b9b"
    }
  },
  {
    "id": "0eae6048-f222-460e-a4d6-4cb0ad7929ad",
    "eventId": "f8606533-185b-4e33-bd64-1fad21c3df92",
    "timestamp": "2026-10-27 08:08:35 UTC",
    "isoTime": "2026-10-27T08:08:35.838352+00:00",
    "relativeTime": "17h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Samsung\" (Status: INACTIVE)",
    "operator": {
      "id": "5e7709d8-2624-4fcc-9fe9-88b29fa510d1",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Samsung",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:08:37.251386700Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "5e7709d8-2624-4fcc-9fe9-88b29fa510d1"
    }
  },
  {
    "id": "ad83da78-1a05-4a0f-b095-1bd829b08f50",
    "eventId": "b88ab421-0af4-4fd6-bd96-cc35c51b450b",
    "timestamp": "2026-10-27 08:08:12 UTC",
    "isoTime": "2026-10-27T08:08:12.124904+00:00",
    "relativeTime": "17h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Phone\" (Status: INACTIVE)",
    "operator": {
      "id": "249a0166-494a-4ac2-be1b-8b24b72ded54",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:08:14.307410700Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "249a0166-494a-4ac2-be1b-8b24b72ded54"
    }
  },
  {
    "id": "af43d2d6-ae9a-4460-bf3f-9947ab74b685",
    "eventId": "94ab5445-8a33-4510-a19f-c1e175682d14",
    "timestamp": "2026-10-27 08:08:10 UTC",
    "isoTime": "2026-10-27T08:08:10.725696+00:00",
    "relativeTime": "17h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Android\" (Status: INACTIVE)",
    "operator": {
      "id": "5f82b5cc-6d78-49a3-91ab-16bd63f85e0a",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Android",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:08:12.146831200Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "5f82b5cc-6d78-49a3-91ab-16bd63f85e0a"
    }
  },
  {
    "id": "c4b662ec-e956-4574-885b-614720ed1e24",
    "eventId": "ea7cb2bc-befa-4da7-8837-51335bbb0d49",
    "timestamp": "2026-10-27 08:07:56 UTC",
    "isoTime": "2026-10-27T08:07:56.845289+00:00",
    "relativeTime": "17h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Apple\" (Status: INACTIVE)",
    "operator": {
      "id": "98a1d7f3-61bc-4cae-bf5f-038bdaeec50b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Apple",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T08:07:58.488925900Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "98a1d7f3-61bc-4cae-bf5f-038bdaeec50b"
    }
  },
  {
    "id": "84d7959b-f884-47e9-b650-b1e6f36fc425",
    "eventId": "5efb1bcf-6a7a-42d0-8cf7-e94cf338efc9",
    "timestamp": "2026-10-27 07:07:39 UTC",
    "isoTime": "2026-10-27T07:07:39.580101+00:00",
    "relativeTime": "18h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Industrial Artifacts & EDC\" (Status: INACTIVE)",
    "operator": {
      "id": "00000000-0000-0000-0000-000000000005",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Industrial Artifacts & EDC",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T07:07:39.413807900Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "00000000-0000-0000-0000-000000000005"
    }
  },
  {
    "id": "fd55258f-9ccf-47dd-aeac-ab79f645d37f",
    "eventId": "12120a1a-a8a3-4757-9c45-0b554c7e4d66",
    "timestamp": "2026-10-27 07:07:06 UTC",
    "isoTime": "2026-10-27T07:07:06.498479+00:00",
    "relativeTime": "18h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Visual Engineering & Optics\" (Status: INACTIVE)",
    "operator": {
      "id": "00000000-0000-0000-0000-000000000004",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Visual Engineering & Optics",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T07:07:06.395867800Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "00000000-0000-0000-0000-000000000004"
    }
  },
  {
    "id": "ec862baa-c0a9-4163-a3cc-01685dcd2486",
    "eventId": "84c11812-f3bc-4d55-b6fe-152ca2c03073",
    "timestamp": "2026-10-27 06:52:58 UTC",
    "isoTime": "2026-10-27T06:52:58.892670+00:00",
    "relativeTime": "18h ago",
    "action": "CategoryDeleted",
    "rawAction": "catalog.category_deleted.v1",
    "service": "catalog-service",
    "severity": "WARN",
    "message": "CATEGORY Category deleted: \"Temp Delete Test Category\" (Status: INACTIVE)",
    "operator": {
      "id": "55376b81-28df-41fd-a5d8-d42a29346c6d",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Temp Delete Test Category",
      "scope": "GLOBAL",
      "status": "INACTIVE",
      "deletedAt": "2026-10-27T06:52:59.090493400Z",
      "deletedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "55376b81-28df-41fd-a5d8-d42a29346c6d"
    }
  },
  {
    "id": "0e31f26d-2e33-45ba-acf6-02dcec46ccc5",
    "eventId": "d8b58d11-86a8-4f9f-bf09-50da36d7ec43",
    "timestamp": "2026-10-27 06:52:58 UTC",
    "isoTime": "2026-10-27T06:52:58.334859+00:00",
    "relativeTime": "18h ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Temp Delete Test Category\" (Status: ACTIVE)",
    "operator": {
      "id": "55376b81-28df-41fd-a5d8-d42a29346c6d",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Temp Delete Test Category",
      "level": 1,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": null,
      "createdAt": "2026-10-27T06:52:57.544647200Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "55376b81-28df-41fd-a5d8-d42a29346c6d"
    }
  },
  {
    "id": "1b484f88-ec6e-443f-bec0-9170cde45fd9",
    "eventId": "32cc4e42-0cbb-44d4-abb0-6c71cc59b6b0",
    "timestamp": "2026-10-27 06:51:57 UTC",
    "isoTime": "2026-10-27T06:51:57.187952+00:00",
    "relativeTime": "18h ago",
    "action": "CategoryUpdated",
    "rawAction": "catalog.category_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "CATEGORY Category updated: \"Electronic Updated\"",
    "operator": {
      "id": "151dd1f5-ed4c-4043-9aac-95ca45084276",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Electronic Updated",
      "scope": "GLOBAL",
      "isMoved": false,
      "newLevel": 1,
      "oldLevel": 1,
      "updatedAt": "2026-10-27T06:51:56.398180500Z",
      "updatedBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "151dd1f5-ed4c-4043-9aac-95ca45084276",
      "newParentId": null,
      "oldParentId": null,
      "affectedSubtree": []
    }
  },
  {
    "id": "1bdcdf15-2d9b-4925-8d6e-8b2065bb25fe",
    "eventId": "f0407539-3f3c-4f81-b932-c41406262590",
    "timestamp": "2026-10-27 06:40:53 UTC",
    "isoTime": "2026-10-27T06:40:53.597543+00:00",
    "relativeTime": "18h ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for seller_20261027134047@nexus.com",
    "operator": {
      "id": "7a8de2ff-f282-41c0-8396-f44c70b8c68f",
      "name": "Seller Auto",
      "type": "SELLER"
    },
    "payload": {
      "role": "SELLER",
      "email": "seller_20261027134047@nexus.com",
      "userId": "7a8de2ff-f282-41c0-8396-f44c70b8c68f",
      "eventId": "b3532018-6288-4159-9b5d-cdb4cc9579d8",
      "traceId": "1bdcdf15-2d9b-4925-8d6e-8b2065bb25fe",
      "fullName": "Seller Auto",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-27T06:40:47.869690600Z"
    }
  },
  {
    "id": "ef940e90-14fb-40b0-9252-cb3653603b5b",
    "eventId": "aa630a7c-6405-47f4-8521-28a4129e2056",
    "timestamp": "2026-10-27 03:45:14 UTC",
    "isoTime": "2026-10-27T03:45:14.641379+00:00",
    "relativeTime": "21h ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for demoseeller@nexus.com",
    "operator": {
      "id": "314fb1c7-da9d-45fc-8472-a75772ab31bd",
      "name": "Demo Seller Official",
      "type": "SELLER"
    },
    "payload": {
      "role": "SELLER",
      "email": "demoseeller@nexus.com",
      "userId": "314fb1c7-da9d-45fc-8472-a75772ab31bd",
      "eventId": "16a5f3b2-12b6-4605-88b6-aa025a5baa23",
      "traceId": "ef940e90-14fb-40b0-9252-cb3653603b5b",
      "fullName": "Demo Seller Official",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-27T03:45:08.081703700Z"
    }
  },
  {
    "id": "44c4dace-4b8e-4fd6-a81c-49a06d0080e3",
    "eventId": "4ac80e68-8738-4e26-84ce-ba2d25e8689d",
    "timestamp": "2026-10-27 03:33:27 UTC",
    "isoTime": "2026-10-27T03:33:27.335483+00:00",
    "relativeTime": "21h ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Android\" (Status: ACTIVE)",
    "operator": {
      "id": "64c4b674-55d4-42cb-b1b5-6c723207f6ed",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Android",
      "level": 3,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "db7b5a15-afff-424b-b061-e229dd7aee87",
      "createdAt": "2026-10-27T03:33:27.242898900Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "64c4b674-55d4-42cb-b1b5-6c723207f6ed"
    }
  },
  {
    "id": "143a5be2-13b2-4fce-b3b7-45c9a62054c1",
    "eventId": "195d67eb-e7e5-4a03-aba3-ef9e8bfcd2a5",
    "timestamp": "2026-10-27 03:33:13 UTC",
    "isoTime": "2026-10-27T03:33:13.394900+00:00",
    "relativeTime": "21h ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Apple\" (Status: ACTIVE)",
    "operator": {
      "id": "b4ab4f30-4089-413d-ba99-0a2aee4ec89f",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Apple",
      "level": 3,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "db7b5a15-afff-424b-b061-e229dd7aee87",
      "createdAt": "2026-10-27T03:33:13.215961300Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "b4ab4f30-4089-413d-ba99-0a2aee4ec89f"
    }
  },
  {
    "id": "d698b658-6d2d-40e2-889d-3f82ad9c3071",
    "eventId": "1616e668-3d13-4347-a598-35be2e9938eb",
    "timestamp": "2026-10-27 03:32:45 UTC",
    "isoTime": "2026-10-27T03:32:45.599848+00:00",
    "relativeTime": "21h ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Phone\" (Status: ACTIVE)",
    "operator": {
      "id": "db7b5a15-afff-424b-b061-e229dd7aee87",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "level": 2,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "9c5ad49a-bff5-4454-8c1a-f80b764e8209",
      "createdAt": "2026-10-27T03:32:45.101925Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "db7b5a15-afff-424b-b061-e229dd7aee87"
    }
  },
  {
    "id": "00944714-6424-42fb-9133-80b980a2d9a3",
    "eventId": "3c36ca2e-f563-4513-ac95-dc7a06649c4d",
    "timestamp": "2026-10-26 09:30:16 UTC",
    "isoTime": "2026-10-26T09:30:16.636072+00:00",
    "relativeTime": "1d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM6 Wireless\" (Status: ACTIVE)",
    "operator": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Sony WH-1000XM6 Wireless",
      "status": "ACTIVE",
      "version": 2,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "USED",
      "createdAt": "2026-10-24T13:20:03.402664Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-26T08:39:31.634585Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1001",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 8490000,
      "auctionEnabled": false
    }
  },
  {
    "id": "19aa558c-9eb3-4f39-8987-0516ed410403",
    "eventId": "c884a9a5-d2dc-400f-ba0f-6227cd55be1d",
    "timestamp": "2026-10-26 08:39:31 UTC",
    "isoTime": "2026-10-26T08:39:31.410058+00:00",
    "relativeTime": "1d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5 Wireless\" (Status: ACTIVE)",
    "operator": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Sony WH-1000XM5 Wireless",
      "status": "ACTIVE",
      "version": 1,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T13:20:03.402664Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:20:04.234299Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 8490000,
      "auctionEnabled": false
    }
  },
  {
    "id": "0ebce4b9-6867-4093-b0d2-19e8acf799b0",
    "eventId": "cc4e3247-88dd-4e8b-98f4-d509d3586a6f",
    "timestamp": "2026-10-26 02:35:28 UTC",
    "isoTime": "2026-10-26T02:35:28.944924+00:00",
    "relativeTime": "1d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "6726e74a-c522-4830-8657-254f7eb3992f",
      "traceId": "0ebce4b9-6867-4093-b0d2-19e8acf799b0",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "015083",
      "occurredAt": "2026-10-26T02:35:21.995934100Z"
    }
  },
  {
    "id": "843391b0-f314-4048-88ba-efa3a3ed6c9d",
    "eventId": "cfaa954e-5c6a-42ea-8db6-eca66f95ba90",
    "timestamp": "2026-10-26 02:22:50 UTC",
    "isoTime": "2026-10-26T02:22:50.245232+00:00",
    "relativeTime": "1d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "145124df-e7fc-49da-8192-6b4d1f388d32",
      "traceId": "843391b0-f314-4048-88ba-efa3a3ed6c9d",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "112063",
      "occurredAt": "2026-10-26T02:22:45.964228300Z"
    }
  },
  {
    "id": "63e3b11a-983b-4632-b995-babe704b7dce",
    "eventId": "7c6434d1-176d-473d-a04c-97d2b4242fcc",
    "timestamp": "2026-10-26 02:14:11 UTC",
    "isoTime": "2026-10-26T02:14:11.905491+00:00",
    "relativeTime": "1d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "792747a0-6645-46bf-bc88-b262d14a57f3",
      "traceId": "63e3b11a-983b-4632-b995-babe704b7dce",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "954532",
      "occurredAt": "2026-10-26T02:14:06.204198500Z"
    }
  },
  {
    "id": "6665fcb9-7b81-4911-8a07-14f2ed1dbc94",
    "eventId": "e029f508-3329-4b95-98ed-7c17318f7720",
    "timestamp": "2026-10-26 02:10:49 UTC",
    "isoTime": "2026-10-26T02:10:49.584795+00:00",
    "relativeTime": "1d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "f30389d0-9609-417e-8dea-c0819c3bf4c0",
      "traceId": "6665fcb9-7b81-4911-8a07-14f2ed1dbc94",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "097228",
      "occurredAt": "2026-10-26T02:10:44.503734800Z"
    }
  },
  {
    "id": "f3c0bc5d-79c9-4144-83e0-a6b6bc929c66",
    "eventId": "f127e4f9-9120-4a36-b88a-20205c12c7a5",
    "timestamp": "2026-10-26 02:06:52 UTC",
    "isoTime": "2026-10-26T02:06:52.405642+00:00",
    "relativeTime": "1d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "c56fe5e1-6903-42d5-adcc-ae84317127b7",
      "traceId": "f3c0bc5d-79c9-4144-83e0-a6b6bc929c66",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "385352",
      "occurredAt": "2026-10-26T02:06:47.077983600Z"
    }
  },
  {
    "id": "55df1f6f-2fa4-498d-a8f7-851e246f6a0c",
    "eventId": "a4a7d893-070c-4514-b305-62946beac08f",
    "timestamp": "2026-10-24 13:22:03 UTC",
    "isoTime": "2026-10-24T13:22:03.771220+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: ACTIVE)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "ACTIVE",
      "version": 7,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:21:49.194090Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "a813f831-63e6-497a-8b3b-2c080edc4453",
    "eventId": "c993e7d9-75e8-463a-980d-8cf7e2b274b2",
    "timestamp": "2026-10-24 13:22:03 UTC",
    "isoTime": "2026-10-24T13:22:03.179184+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: ACTIVE)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "ACTIVE",
      "version": 6,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:21:47.221877Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "a813f831-63e6-497a-8b3b-2c080edc4453-cat",
    "eventId": "0c6986ed-1020-45a7-9286-85082ce46bea",
    "timestamp": "2026-10-24 13:22:03 UTC",
    "isoTime": "2026-10-24T13:22:03.179184+00:00",
    "relativeTime": "3d ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "newStatus": "ACTIVE",
      "oldStatus": "DRAFT",
      "productId": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf"
    }
  },
  {
    "id": "0dc161bc-9266-415c-bdee-691c9c72ec31",
    "eventId": "3bd6e9de-bb10-4b82-bf4f-d1a7246a46af",
    "timestamp": "2026-10-24 13:22:02 UTC",
    "isoTime": "2026-10-24T13:22:02.685643+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: DRAFT)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "DRAFT",
      "version": 6,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:21:47.221877Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "3827f726-51a4-40d6-8a5b-92347680fa26",
    "eventId": "8d612f48-785a-467f-b2ad-c1b77a8a27af",
    "timestamp": "2026-10-24 13:22:01 UTC",
    "isoTime": "2026-10-24T13:22:01.490768+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: ACTIVE)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "ACTIVE",
      "version": 5,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:21:46.213680Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "b55a6930-8096-4742-abe2-caf688a611d4",
    "eventId": "e9236b20-8c15-43f9-8426-41f09fa737eb",
    "timestamp": "2026-10-24 13:22:01 UTC",
    "isoTime": "2026-10-24T13:22:01.160558+00:00",
    "relativeTime": "3d ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "newStatus": "DRAFT",
      "oldStatus": "ACTIVE",
      "productId": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf"
    }
  },
  {
    "id": "b55a6930-8096-4742-abe2-caf688a611d4-cat",
    "eventId": "0c7e8bd7-4a7a-422a-be99-880459eac85a",
    "timestamp": "2026-10-24 13:22:01 UTC",
    "isoTime": "2026-10-24T13:22:01.160558+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: DRAFT)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "DRAFT",
      "version": 5,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:21:46.213680Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "e92140a0-2ae5-43c5-baa5-d0d0b9579605",
    "eventId": "3ae3a34e-6882-4c3f-b721-ec9a79538b27",
    "timestamp": "2026-10-24 13:22:00 UTC",
    "isoTime": "2026-10-24T13:22:00.878401+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: ACTIVE)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "ACTIVE",
      "version": 5,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:21:46.213680Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "7cd1e316-fa9f-4ec8-9db8-0d7fd6546f84",
    "eventId": "ff8b3b0b-4ae8-4772-abc6-b031d0bf3b73",
    "timestamp": "2026-10-24 13:22:00 UTC",
    "isoTime": "2026-10-24T13:22:00.503293+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: DRAFT)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "DRAFT",
      "version": 4,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:21:28.709983Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "e362d033-8f01-42df-b593-8c8a6f6e4dbf",
    "eventId": "7c38ea64-dd0d-426c-9602-fb87a70f4c1a",
    "timestamp": "2026-10-24 13:22:00 UTC",
    "isoTime": "2026-10-24T13:22:00.103698+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: ACTIVE)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "ACTIVE",
      "version": 4,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:21:28.709983Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "e362d033-8f01-42df-b593-8c8a6f6e4dbf-cat",
    "eventId": "ba7e8e7c-04bd-4f4b-ae8f-58d0d9c4d210",
    "timestamp": "2026-10-24 13:22:00 UTC",
    "isoTime": "2026-10-24T13:22:00.103698+00:00",
    "relativeTime": "3d ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "newStatus": "ACTIVE",
      "oldStatus": "DRAFT",
      "productId": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf"
    }
  },
  {
    "id": "862782ed-24a7-4358-b22d-b1d4ea293791",
    "eventId": "fcd2d486-4dd0-4dde-874b-2dd63e48e78f",
    "timestamp": "2026-10-24 13:21:42 UTC",
    "isoTime": "2026-10-24T13:21:42.676252+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: DRAFT)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "DRAFT",
      "version": 3,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T11:57:55.438060Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "862782ed-24a7-4358-b22d-b1d4ea293791-cat",
    "eventId": "5ecae4e0-4946-41e3-a1a5-98fa82ea71ee",
    "timestamp": "2026-10-24 13:21:42 UTC",
    "isoTime": "2026-10-24T13:21:42.676252+00:00",
    "relativeTime": "3d ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "newStatus": "DRAFT",
      "oldStatus": "ACTIVE",
      "productId": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf"
    }
  },
  {
    "id": "23fafb80-8a85-400a-8fcb-1c579ea11dfe",
    "eventId": "b14be69e-138b-4349-a2f5-278fb314782d",
    "timestamp": "2026-10-24 13:20:18 UTC",
    "isoTime": "2026-10-24T13:20:18.220191+00:00",
    "relativeTime": "3d ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "newStatus": "ACTIVE",
      "oldStatus": "DRAFT",
      "productId": "0a386974-960b-4c70-8756-a77248e0b34f"
    }
  },
  {
    "id": "23fafb80-8a85-400a-8fcb-1c579ea11dfe-cat",
    "eventId": "49f518ac-7b18-4496-900c-265980d152c9",
    "timestamp": "2026-10-24 13:20:18 UTC",
    "isoTime": "2026-10-24T13:20:18.220191+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5 Wireless\" (Status: ACTIVE)",
    "operator": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Sony WH-1000XM5 Wireless",
      "status": "ACTIVE",
      "version": 0,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T13:20:03.402664Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:20:03.402664Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "37359b2f-0e55-4eb6-b193-12034416c595",
    "eventId": "5f0490ab-21d5-4d7d-a5b8-553a75359d6d",
    "timestamp": "2026-10-24 13:20:17 UTC",
    "isoTime": "2026-10-24T13:20:17.412186+00:00",
    "relativeTime": "3d ago",
    "action": "ProductCreated",
    "rawAction": "catalog.product_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "PRODUCT Product created: \"Sony WH-1000XM5 Wireless\" (Status: DRAFT)",
    "operator": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "0a386974-960b-4c70-8756-a77248e0b34f",
      "name": "Sony WH-1000XM5 Wireless",
      "status": "DRAFT",
      "version": 0,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T13:20:03.402663900Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T13:20:03.402663900Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349,
      "auctionEnabled": true
    }
  },
  {
    "id": "80611893-f8fe-49ae-a653-8fea31517226",
    "eventId": "efa149ba-0180-41df-9020-05d4ac60f886",
    "timestamp": "2026-10-24 11:58:09 UTC",
    "isoTime": "2026-10-24T11:58:09.401292+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: ACTIVE)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "ACTIVE",
      "version": 2,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T11:57:51.363815Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "80611893-f8fe-49ae-a653-8fea31517226-cat",
    "eventId": "79affb1e-b32e-45be-9b8c-e89c1b71a185",
    "timestamp": "2026-10-24 11:58:09 UTC",
    "isoTime": "2026-10-24T11:58:09.401292+00:00",
    "relativeTime": "3d ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "newStatus": "ACTIVE",
      "oldStatus": "DRAFT",
      "productId": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf"
    }
  },
  {
    "id": "a714babb-cd82-4668-a710-ddde36464cda",
    "eventId": "34733658-6df7-4a34-aed1-bba2db3ac600",
    "timestamp": "2026-10-24 11:58:05 UTC",
    "isoTime": "2026-10-24T11:58:05.164020+00:00",
    "relativeTime": "3d ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "newStatus": "DRAFT",
      "oldStatus": "ACTIVE",
      "productId": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf"
    }
  },
  {
    "id": "a714babb-cd82-4668-a710-ddde36464cda-cat",
    "eventId": "025a8ad0-feab-4bad-a64f-a7707df33d07",
    "timestamp": "2026-10-24 11:58:05 UTC",
    "isoTime": "2026-10-24T11:58:05.164020+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: DRAFT)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "DRAFT",
      "version": 1,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T08:10:55.644132Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "6fe61fbe-683e-4695-ad38-82f3c287245b",
    "eventId": "c7f77d52-0342-436f-9439-1c1abe59bc80",
    "timestamp": "2026-10-24 08:46:39 UTC",
    "isoTime": "2026-10-24T08:46:39.734161+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: ACTIVE)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "ACTIVE",
      "version": 1,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T08:10:55.644132Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349,
      "auctionEnabled": true
    }
  },
  {
    "id": "e8800ddc-e121-4f2b-acc9-1575c4790ff1",
    "eventId": "2ed46bc9-453f-44d3-9313-fcd10913679d",
    "timestamp": "2026-10-24 08:11:09 UTC",
    "isoTime": "2026-10-24T08:11:09.797828+00:00",
    "relativeTime": "3d ago",
    "action": "ProductStatusChanged",
    "rawAction": "catalog.product_status_changed.v1",
    "service": "catalog-service",
    "severity": "AUDIT",
    "message": "PRODUCT Product status changed",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "newStatus": "ACTIVE",
      "oldStatus": "DRAFT",
      "productId": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf"
    }
  },
  {
    "id": "e8800ddc-e121-4f2b-acc9-1575c4790ff1-cat",
    "eventId": "f34ad6a3-8c1b-4b27-84ba-3000b561e68e",
    "timestamp": "2026-10-24 08:11:09 UTC",
    "isoTime": "2026-10-24T08:11:09.797828+00:00",
    "relativeTime": "3d ago",
    "action": "ProductUpdated",
    "rawAction": "catalog.product_updated.v1",
    "service": "catalog-service",
    "severity": "INFO",
    "message": "PRODUCT Product updated: \"Sony WH-1000XM5\" (Status: ACTIVE)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "ACTIVE",
      "version": 0,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T08:10:54.713166Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349.0,
      "auctionEnabled": true
    }
  },
  {
    "id": "ef5a37ee-c04d-4ed7-8163-9b043f4b39c2",
    "eventId": "75e32b8b-8a0c-48b2-8dcd-ba8c91359bbe",
    "timestamp": "2026-10-24 08:11:08 UTC",
    "isoTime": "2026-10-24T08:11:08.905864+00:00",
    "relativeTime": "3d ago",
    "action": "ProductCreated",
    "rawAction": "catalog.product_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "PRODUCT Product created: \"Sony WH-1000XM5\" (Status: DRAFT)",
    "operator": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "id": "8adeae1f-2a80-4ef4-9676-580f3e7bbbdf",
      "name": "Sony WH-1000XM5",
      "status": "DRAFT",
      "version": 0,
      "currency": "VND",
      "sellerId": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "condition": "NEW",
      "createdAt": "2026-10-24T08:10:54.713166400Z",
      "createdBy": "18f6fc85-5060-4e71-bfec-7754443e1922",
      "deletedAt": null,
      "updatedAt": "2026-10-24T08:10:54.713166400Z",
      "updatedBy": null,
      "categoryId": "38f6fc85-5060-4e71-bfec-7754443e1002",
      "description": "<h3>Redefining Audio Immersion</h3><p>Industry-leading noise cancellation with two processors and eight microphones.</p>",
      "displayPrice": 349,
      "auctionEnabled": true
    }
  },
  {
    "id": "7d573c1b-ae10-4fac-a909-fdb30397dca8",
    "eventId": "0f6a003c-c15d-4ddd-8b10-cdc5c71dc7f1",
    "timestamp": "2026-10-23 09:24:59 UTC",
    "isoTime": "2026-10-23T09:24:59.595112+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Samsung\" (Status: ACTIVE)",
    "operator": {
      "id": "5e7709d8-2624-4fcc-9fe9-88b29fa510d1",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Samsung",
      "level": 3,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "08efaac5-64cd-4f7b-901f-8a6d316e9b9b",
      "createdAt": "2026-10-23T09:24:58.784382700Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "5e7709d8-2624-4fcc-9fe9-88b29fa510d1"
    }
  },
  {
    "id": "6730293d-bb55-4973-b20e-9f795072f058",
    "eventId": "b8ed3277-553d-4ce8-9fad-ab6a7f44dcc7",
    "timestamp": "2026-10-23 09:24:25 UTC",
    "isoTime": "2026-10-23T09:24:25.119268+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Phone\" (Status: ACTIVE)",
    "operator": {
      "id": "08efaac5-64cd-4f7b-901f-8a6d316e9b9b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "level": 2,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "151dd1f5-ed4c-4043-9aac-95ca45084276",
      "createdAt": "2026-10-23T09:24:24.230642100Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "08efaac5-64cd-4f7b-901f-8a6d316e9b9b"
    }
  },
  {
    "id": "da694c71-51c2-49fb-8f50-32fc62eb43c8",
    "eventId": "9a12baae-6b2c-4562-bc7f-00b4c541f28d",
    "timestamp": "2026-10-23 09:24:13 UTC",
    "isoTime": "2026-10-23T09:24:13.875526+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Electronic\" (Status: ACTIVE)",
    "operator": {
      "id": "151dd1f5-ed4c-4043-9aac-95ca45084276",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Electronic",
      "level": 1,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": null,
      "createdAt": "2026-10-23T09:24:12.913233400Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "151dd1f5-ed4c-4043-9aac-95ca45084276"
    }
  },
  {
    "id": "85aeec8c-1854-4b80-a2b6-70773906a6c9",
    "eventId": "9ba67621-b901-4a46-99ea-165ca384b47d",
    "timestamp": "2026-10-23 09:17:11 UTC",
    "isoTime": "2026-10-23T09:17:11.678394+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for maivankhanh2005@gmail.com",
    "operator": {
      "id": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "name": "maivankhanh2005@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "maivankhanh2005@gmail.com",
      "userId": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "eventId": "0e4b397b-4496-44f2-924b-74c1c23b0ad1",
      "traceId": "85aeec8c-1854-4b80-a2b6-70773906a6c9",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "681191",
      "occurredAt": "2026-10-23T09:17:12.872100900Z"
    }
  },
  {
    "id": "310657ab-84da-4edc-861d-439a50eedba6",
    "eventId": "6adfdb06-0748-4904-9c12-2d63795f27a2",
    "timestamp": "2026-10-23 09:15:41 UTC",
    "isoTime": "2026-10-23T09:15:41.432946+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetCompleted",
    "rawAction": "user.password-reset.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.password-reset.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "ad8c3e45-f841-4959-9c51-ba279f9d6cf6",
      "traceId": "310657ab-84da-4edc-861d-439a50eedba6",
      "eventType": "user.password-reset.v1",
      "occurredAt": "2026-10-23T09:15:36.980468800Z"
    }
  },
  {
    "id": "4072d178-b555-4476-881c-70da486bc23b",
    "eventId": "27b0ba53-d655-4470-9d6c-1909747e4aea",
    "timestamp": "2026-10-23 09:12:27 UTC",
    "isoTime": "2026-10-23T09:12:27.342327+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "4a681177-50d3-40c0-820c-0820e6a56a21",
      "traceId": "4072d178-b555-4476-881c-70da486bc23b",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "143740",
      "occurredAt": "2026-10-23T09:12:20.410271200Z"
    }
  },
  {
    "id": "55bc3263-8fa0-4366-a842-824d1fbe6774",
    "eventId": "9abf3efd-11a4-4014-ba08-f42489324520",
    "timestamp": "2026-10-23 08:51:43 UTC",
    "isoTime": "2026-10-23T08:51:43.776083+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "256dd526-8d8b-443d-a0e2-a93de8f1db96",
      "traceId": "55bc3263-8fa0-4366-a842-824d1fbe6774",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "680135",
      "occurredAt": "2026-10-23T08:51:33.312202300Z"
    }
  },
  {
    "id": "a8f40073-a432-4b48-9484-9bdb847dc515",
    "eventId": "a8ccf7a9-b50d-4d26-b03b-16b0a9412fea",
    "timestamp": "2026-10-23 08:50:14 UTC",
    "isoTime": "2026-10-23T08:50:14.555563+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "b5ddead3-5994-4534-8d45-6d9ee656993b",
      "traceId": "a8f40073-a432-4b48-9484-9bdb847dc515",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "252470",
      "occurredAt": "2026-10-23T08:50:07.610365900Z"
    }
  },
  {
    "id": "bdae6a17-b449-401b-a803-ad389d687a8b",
    "eventId": "4014da19-0a0d-40fc-af1d-d5dc4a00e784",
    "timestamp": "2026-10-23 08:30:20 UTC",
    "isoTime": "2026-10-23T08:30:20.910121+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "1f54b646-9c34-4958-8deb-abfd7c177d79",
      "traceId": "bdae6a17-b449-401b-a803-ad389d687a8b",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "648786",
      "occurredAt": "2026-10-23T08:30:12.287209800Z"
    }
  },
  {
    "id": "b11271da-0f40-48f8-b834-54b54269522d",
    "eventId": "9714326c-c9e0-4672-8390-92709cfa64fc",
    "timestamp": "2026-10-23 08:30:05 UTC",
    "isoTime": "2026-10-23T08:30:05.355033+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetCompleted",
    "rawAction": "user.password-reset.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.password-reset.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "311048f3-9ccb-4a60-9a7c-71ad7d950b24",
      "name": "thaiphu222@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "thaiphu222@gmail.com",
      "userId": "311048f3-9ccb-4a60-9a7c-71ad7d950b24",
      "eventId": "2f1919f2-bf95-403c-89b9-ad9732200135",
      "traceId": "b11271da-0f40-48f8-b834-54b54269522d",
      "eventType": "user.password-reset.v1",
      "occurredAt": "2026-10-23T08:29:59.285268500Z"
    }
  },
  {
    "id": "03796f0f-e89d-4b2b-b55c-5ae3a27dec2d",
    "eventId": "282862cb-450c-4e06-aa91-00659bb06f28",
    "timestamp": "2026-10-23 08:29:27 UTC",
    "isoTime": "2026-10-23T08:29:27.211272+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "311048f3-9ccb-4a60-9a7c-71ad7d950b24",
      "name": "thaiphu222@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "thaiphu222@gmail.com",
      "userId": "311048f3-9ccb-4a60-9a7c-71ad7d950b24",
      "eventId": "944cb9f1-8459-4a4c-a32c-302c0afe0553",
      "traceId": "03796f0f-e89d-4b2b-b55c-5ae3a27dec2d",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "047222",
      "occurredAt": "2026-10-23T08:29:21.057551500Z"
    }
  },
  {
    "id": "a9254684-e407-4e27-925d-5fe6980d4fb1",
    "eventId": "1882f6f0-7d5b-4032-a9ef-e2a443824386",
    "timestamp": "2026-10-23 08:28:16 UTC",
    "isoTime": "2026-10-23T08:28:16.022207+00:00",
    "relativeTime": "4d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "311048f3-9ccb-4a60-9a7c-71ad7d950b24",
      "name": "thaiphu222@gmail.com",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "thaiphu222@gmail.com",
      "userId": "311048f3-9ccb-4a60-9a7c-71ad7d950b24",
      "eventId": "bfbdb2f9-f48c-444f-9a7f-b5a32f1f6d9b",
      "traceId": "a9254684-e407-4e27-925d-5fe6980d4fb1",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-23T08:28:08.593683200Z"
    }
  },
  {
    "id": "b3834732-cc23-4413-8802-cc1ad216c365",
    "eventId": "fb4a3d2f-c4c4-4522-8def-791001330c0e",
    "timestamp": "2026-10-23 08:23:34 UTC",
    "isoTime": "2026-10-23T08:23:34.399489+00:00",
    "relativeTime": "4d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for sealhackathoncompetitive@gmail.com",
    "operator": {
      "id": "ed2b58d7-92e2-42b0-ac48-e1b443c434bd",
      "name": "The Buyer 01",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "sealhackathoncompetitive@gmail.com",
      "userId": "ed2b58d7-92e2-42b0-ac48-e1b443c434bd",
      "eventId": "b1efe8c1-1979-4ffc-94ab-fc8bce81de07",
      "traceId": "b3834732-cc23-4413-8802-cc1ad216c365",
      "fullName": "The Buyer 01",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-23T08:23:28.462550Z"
    }
  },
  {
    "id": "d4d99204-bb5c-4ee8-bbda-ae26b613bad5",
    "eventId": "87c447b1-2df7-43f5-b398-166adff1e5ed",
    "timestamp": "2026-10-23 08:23:19 UTC",
    "isoTime": "2026-10-23T08:23:19.489360+00:00",
    "relativeTime": "4d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "06db7a81-7df4-43b5-85c0-58a57e336491",
      "name": "thaiphu222@gmail.com",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "thaiphu222@gmail.com",
      "userId": "06db7a81-7df4-43b5-85c0-58a57e336491",
      "eventId": "4bf44a5d-b25c-4fe0-94e1-b1628ae3850f",
      "traceId": "d4d99204-bb5c-4ee8-bbda-ae26b613bad5",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-23T08:23:11.762177200Z"
    }
  },
  {
    "id": "049a3539-77ef-4e0f-8d76-6f99e7965874",
    "eventId": "51f4f2d3-dbca-4e28-95f0-7df24ec92d71",
    "timestamp": "2026-10-23 07:55:27 UTC",
    "isoTime": "2026-10-23T07:55:27.366061+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Apple\" (Status: ACTIVE)",
    "operator": {
      "id": "6c08f542-bfa3-487f-ba08-606dc17eeb0a",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Apple",
      "level": 3,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "c840ea6b-8d27-4aea-a16c-3f4fe4dddb0c",
      "createdAt": "2026-10-23T07:55:26.630061900Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "6c08f542-bfa3-487f-ba08-606dc17eeb0a"
    }
  },
  {
    "id": "a5d7f5c9-ccb6-4154-ac28-fdc205dbe755",
    "eventId": "eea8e0a9-8e2e-486b-84cc-dad0cc3d4e3e",
    "timestamp": "2026-10-23 07:55:17 UTC",
    "isoTime": "2026-10-23T07:55:17.690405+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Android\" (Status: ACTIVE)",
    "operator": {
      "id": "861e7c30-b762-4eca-883f-cae2a76f3b80",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Android",
      "level": 3,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "c840ea6b-8d27-4aea-a16c-3f4fe4dddb0c",
      "createdAt": "2026-10-23T07:55:16.938049500Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "861e7c30-b762-4eca-883f-cae2a76f3b80"
    }
  },
  {
    "id": "1a4e4a00-98a2-4b35-b040-21711ad7a369",
    "eventId": "679d6fd0-c49c-4ebc-a996-f634e260b9fa",
    "timestamp": "2026-10-23 07:55:05 UTC",
    "isoTime": "2026-10-23T07:55:05.030825+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Phone\" (Status: ACTIVE)",
    "operator": {
      "id": "c840ea6b-8d27-4aea-a16c-3f4fe4dddb0c",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "level": 2,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "9c5ad49a-bff5-4454-8c1a-f80b764e8209",
      "createdAt": "2026-10-23T07:55:04.224722100Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "c840ea6b-8d27-4aea-a16c-3f4fe4dddb0c"
    }
  },
  {
    "id": "9802b970-8d73-47cd-bd1d-bd5c0dbc978a",
    "eventId": "5cfbddbb-32a4-40e5-973d-131e420a653a",
    "timestamp": "2026-10-23 07:48:35 UTC",
    "isoTime": "2026-10-23T07:48:35.104267+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Apple\" (Status: ACTIVE)",
    "operator": {
      "id": "98a1d7f3-61bc-4cae-bf5f-038bdaeec50b",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Apple",
      "level": 3,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "249a0166-494a-4ac2-be1b-8b24b72ded54",
      "createdAt": "2026-10-23T07:48:34.368899200Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "98a1d7f3-61bc-4cae-bf5f-038bdaeec50b"
    }
  },
  {
    "id": "ac1f71f2-9059-4c89-8766-3740f8c097ed",
    "eventId": "b9fc9cb6-fdde-434b-b546-c34a19f26538",
    "timestamp": "2026-10-23 07:48:24 UTC",
    "isoTime": "2026-10-23T07:48:24.537794+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Android\" (Status: ACTIVE)",
    "operator": {
      "id": "5f82b5cc-6d78-49a3-91ab-16bd63f85e0a",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Android",
      "level": 3,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "249a0166-494a-4ac2-be1b-8b24b72ded54",
      "createdAt": "2026-10-23T07:48:23.790210100Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "5f82b5cc-6d78-49a3-91ab-16bd63f85e0a"
    }
  },
  {
    "id": "502de594-6108-48b1-a875-5fc22df5528f",
    "eventId": "910be678-c06e-410e-992e-549255d25777",
    "timestamp": "2026-10-23 07:48:02 UTC",
    "isoTime": "2026-10-23T07:48:02.379721+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Phone\" (Status: ACTIVE)",
    "operator": {
      "id": "249a0166-494a-4ac2-be1b-8b24b72ded54",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Phone",
      "level": 2,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": "9c5ad49a-bff5-4454-8c1a-f80b764e8209",
      "createdAt": "2026-10-23T07:48:01.570059400Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "249a0166-494a-4ac2-be1b-8b24b72ded54"
    }
  },
  {
    "id": "342b53ec-998b-466c-a585-f25f018989d3",
    "eventId": "0e8791a4-3bf5-4dfa-8923-cf01827f7fc2",
    "timestamp": "2026-10-23 07:47:36 UTC",
    "isoTime": "2026-10-23T07:47:36.141967+00:00",
    "relativeTime": "4d ago",
    "action": "CategoryCreated",
    "rawAction": "catalog.category_created.v1",
    "service": "catalog-service",
    "severity": "SUCCESS",
    "message": "CATEGORY Category created: \"Electronic\" (Status: ACTIVE)",
    "operator": {
      "id": "9c5ad49a-bff5-4454-8c1a-f80b764e8209",
      "name": "Catalog Engine",
      "type": "Microservice"
    },
    "payload": {
      "name": "Electronic",
      "level": 1,
      "scope": "GLOBAL",
      "status": "ACTIVE",
      "parentId": null,
      "createdAt": "2026-10-23T07:47:35.309192600Z",
      "createdBy": "0c11b6db-53ea-4646-9034-5d327b77553c",
      "categoryId": "9c5ad49a-bff5-4454-8c1a-f80b764e8209"
    }
  },
  {
    "id": "091094d8-98b3-4bde-87f6-716cd66209ed",
    "eventId": "5af0fff1-e77b-4998-8514-6e9e90d2bbc6",
    "timestamp": "2026-10-23 07:46:27 UTC",
    "isoTime": "2026-10-23T07:46:27.936564+00:00",
    "relativeTime": "4d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for theseller01@gmail.com",
    "operator": {
      "id": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "name": "The Seller 1",
      "type": "SELLER"
    },
    "payload": {
      "role": "SELLER",
      "email": "theseller01@gmail.com",
      "userId": "fd3cf533-05f9-4938-ab20-a4ad830a608e",
      "eventId": "0ca33df9-67f9-44a9-ad32-6433a58edce1",
      "traceId": "091094d8-98b3-4bde-87f6-716cd66209ed",
      "fullName": "The Seller 1",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-23T07:46:21.010225700Z"
    }
  },
  {
    "id": "c8af7634-5e1b-4114-ba58-b327a25bd124",
    "eventId": "9fd9c5b3-9f84-4ec8-9762-cfc1917456cb",
    "timestamp": "2026-10-23 07:44:19 UTC",
    "isoTime": "2026-10-23T07:44:19.159267+00:00",
    "relativeTime": "4d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Vũ Văn Chiến",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "fullName": "Vũ Văn Chiến",
      "updatedAt": "2026-10-23T07:44:17.529336500Z"
    }
  },
  {
    "id": "ef20d8d4-4016-4de8-803c-38b6745a5a84",
    "eventId": "0858adbf-6cd0-426c-850e-52528bb0226d",
    "timestamp": "2026-10-23 07:40:57 UTC",
    "isoTime": "2026-10-23T07:40:57.596987+00:00",
    "relativeTime": "4d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Vũ Văn Chiến",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "fullName": "Vũ Văn Chiến",
      "updatedAt": "2026-10-23T07:40:56.356048700Z"
    }
  },
  {
    "id": "aabe3a27-b6d7-49c8-b561-58450e722da7",
    "eventId": "1e83d3a4-e001-4769-8b9f-526fb106d681",
    "timestamp": "2026-10-23 07:40:48 UTC",
    "isoTime": "2026-10-23T07:40:48.183327+00:00",
    "relativeTime": "4d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Vũ Văn Chiến",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "fullName": "Vũ Văn Chiến",
      "updatedAt": "2026-10-23T07:40:47.103413900Z"
    }
  },
  {
    "id": "e3e95449-faee-4188-b67f-9e012930c39b",
    "eventId": "563ca81a-5f17-46fb-a471-d471f3276695",
    "timestamp": "2026-10-23 07:40:45 UTC",
    "isoTime": "2026-10-23T07:40:45.243599+00:00",
    "relativeTime": "4d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Vũ Văn Chiến",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "fullName": "Vũ Văn Chiến",
      "updatedAt": "2026-10-23T07:40:42.953330600Z"
    }
  },
  {
    "id": "408582ed-028c-44f2-8354-493374b7c5bf",
    "eventId": "2a473ee8-d1bd-4843-9caa-686b2060d4b9",
    "timestamp": "2026-10-23 07:40:30 UTC",
    "isoTime": "2026-10-23T07:40:30.395669+00:00",
    "relativeTime": "4d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Vũ Văn Chiến",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "fullName": "Vũ Văn Chiến",
      "updatedAt": "2026-10-23T07:40:27.058348Z"
    }
  },
  {
    "id": "b2dc0b06-0aa8-454b-9b64-c30a24105f94",
    "eventId": "fe84cc42-e7e9-4a05-8ca6-116f50d6cc15",
    "timestamp": "2026-10-23 06:33:42 UTC",
    "isoTime": "2026-10-23T06:33:42.074727+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "name": "thaiphu222@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "thaiphu222@gmail.com",
      "userId": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "eventId": "e0d04589-f515-48d3-b506-c0ae9be9d774",
      "traceId": "b2dc0b06-0aa8-454b-9b64-c30a24105f94",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "737638",
      "occurredAt": "2026-10-23T06:33:33.946208700Z"
    }
  },
  {
    "id": "5cd6bf8f-02a2-4dbf-9b4f-5c375b49fde4",
    "eventId": "9e48dcdb-a43c-4e63-b8d8-60e30cf2c46c",
    "timestamp": "2026-10-23 06:28:39 UTC",
    "isoTime": "2026-10-23T06:28:39.027515+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "name": "thaiphu222@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "thaiphu222@gmail.com",
      "userId": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "eventId": "a87e33c2-d977-4f51-94ca-14e0c42f40f9",
      "traceId": "5cd6bf8f-02a2-4dbf-9b4f-5c375b49fde4",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "765656",
      "occurredAt": "2026-10-23T06:28:33.859281800Z"
    }
  },
  {
    "id": "e3a2f845-03cd-4b37-a83d-d3a8d95595cf",
    "eventId": "fcdf9ab3-23a0-4d3e-bcde-dbec411acb7f",
    "timestamp": "2026-10-23 06:25:38 UTC",
    "isoTime": "2026-10-23T06:25:38.250478+00:00",
    "relativeTime": "4d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "526a5fc8-6d60-40bb-96ba-eb20d25175ba",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "526a5fc8-6d60-40bb-96ba-eb20d25175ba",
      "updatedAt": "2026-10-23T06:25:35.597101Z"
    }
  },
  {
    "id": "aa4198be-8086-446b-8ecd-19bb9d86d431",
    "eventId": "50d4f4f9-dd97-4049-beb3-34db53b3f4e5",
    "timestamp": "2026-10-23 06:21:44 UTC",
    "isoTime": "2026-10-23T06:21:44.974003+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "name": "thaiphu222@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "thaiphu222@gmail.com",
      "userId": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "eventId": "720b42d3-5a3c-4041-ab77-e4b42ee42197",
      "traceId": "aa4198be-8086-446b-8ecd-19bb9d86d431",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "830769",
      "occurredAt": "2026-10-23T06:21:38.545039700Z"
    }
  },
  {
    "id": "e697cfac-e1da-4d78-901e-cdf15b944497",
    "eventId": "f2339c33-8a0a-49d1-b050-92755bc1a641",
    "timestamp": "2026-10-23 06:16:51 UTC",
    "isoTime": "2026-10-23T06:16:51.303067+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetCompleted",
    "rawAction": "user.password-reset.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.password-reset.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "name": "thaiphu222@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "thaiphu222@gmail.com",
      "userId": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "eventId": "4539eea0-dcf0-4ee1-979f-a80fd329e498",
      "traceId": "e697cfac-e1da-4d78-901e-cdf15b944497",
      "eventType": "user.password-reset.v1",
      "occurredAt": "2026-10-23T06:16:44.657260100Z"
    }
  },
  {
    "id": "7380b9f9-ddd6-4d24-a392-41155f200897",
    "eventId": "eba6dbb7-2abf-41f2-b566-a541a22f97ab",
    "timestamp": "2026-10-23 06:16:00 UTC",
    "isoTime": "2026-10-23T06:16:00.714708+00:00",
    "relativeTime": "4d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for thaiphu222@gmail.com",
    "operator": {
      "id": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "name": "thaiphu222@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "thaiphu222@gmail.com",
      "userId": "c10cdcaf-5222-4c4b-93d1-66f55ae74932",
      "eventId": "d1c4a903-ee26-4b5d-8f81-0670abf1b62a",
      "traceId": "7380b9f9-ddd6-4d24-a392-41155f200897",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "358943",
      "occurredAt": "2026-10-23T06:15:53.503461Z"
    }
  },
  {
    "id": "f3442b76-e7cb-4350-95e8-60c58181c6ba",
    "eventId": "867cf425-6709-4f93-aaa6-52bf891b6847",
    "timestamp": "2026-10-20 09:07:27 UTC",
    "isoTime": "2026-10-20T09:07:27.500110+00:00",
    "relativeTime": "7d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "80b7e238-1b13-4992-9521-fae73d0af7ba",
      "traceId": "f3442b76-e7cb-4350-95e8-60c58181c6ba",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "166190",
      "occurredAt": "2026-10-20T09:07:25.773587800Z"
    }
  },
  {
    "id": "d3d7a183-fc8e-4ce8-972a-1fb454249941",
    "eventId": "3b0c297c-4979-48bd-9d15-35c2a8678a06",
    "timestamp": "2026-10-20 08:59:29 UTC",
    "isoTime": "2026-10-20T08:59:29.423338+00:00",
    "relativeTime": "7d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for nexuscommerceauction@gmail.com",
    "operator": {
      "id": "a711001b-9549-431e-ba2e-4bb8000620c7",
      "name": "nexuscommerceauction@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "nexuscommerceauction@gmail.com",
      "userId": "a711001b-9549-431e-ba2e-4bb8000620c7",
      "eventId": "73731915-b66d-4e6c-a133-143f2487a969",
      "traceId": "d3d7a183-fc8e-4ce8-972a-1fb454249941",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "171474",
      "occurredAt": "2026-10-20T08:59:28.858733200Z"
    }
  },
  {
    "id": "1acee3c5-302a-4b85-a85e-63105c677e09",
    "eventId": "f4ee437d-4ca4-4a8e-a727-ead15335d075",
    "timestamp": "2026-10-20 08:58:28 UTC",
    "isoTime": "2026-10-20T08:58:28.977772+00:00",
    "relativeTime": "7d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for nexuscommerceauction@gmail.com",
    "operator": {
      "id": "a711001b-9549-431e-ba2e-4bb8000620c7",
      "name": "nexuscommerceauction@gmail.com",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "nexuscommerceauction@gmail.com",
      "userId": "a711001b-9549-431e-ba2e-4bb8000620c7",
      "eventId": "8ce9cd82-8756-400c-88f7-19e0df40d804",
      "traceId": "1acee3c5-302a-4b85-a85e-63105c677e09",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-20T08:58:27.835254700Z"
    }
  },
  {
    "id": "ab0e4930-adb2-445d-a900-a20b26f60e3b",
    "eventId": "59ce3057-a6be-41eb-8c42-6f669f2dfea4",
    "timestamp": "2026-10-20 08:57:04 UTC",
    "isoTime": "2026-10-20T08:57:04.574678+00:00",
    "relativeTime": "7d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for nexuscommerceauction@gmail.com",
    "operator": {
      "id": "25131508-4664-4445-8bfa-0aabddc6fe00",
      "name": "nexuscommerceauction@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "nexuscommerceauction@gmail.com",
      "userId": "25131508-4664-4445-8bfa-0aabddc6fe00",
      "resetCode": "123456"
    }
  },
  {
    "id": "ba895824-a1f4-4184-9d61-6de29b84958b",
    "eventId": "31073b47-3938-483e-980b-b4e1358e50d8",
    "timestamp": "2026-10-20 08:45:27 UTC",
    "isoTime": "2026-10-20T08:45:27.843799+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "updatedAt": "2026-10-20T07:28:54.062239300Z"
    }
  },
  {
    "id": "1d32c886-79ae-4da7-8d1e-e9bea20e05c5",
    "eventId": "732085ec-8d58-4780-b219-c203bd6de018",
    "timestamp": "2026-10-20 08:45:26 UTC",
    "isoTime": "2026-10-20T08:45:26.886111+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "updatedAt": "2026-10-20T07:28:51.944077800Z"
    }
  },
  {
    "id": "53c37f71-366f-45a2-b475-fd7fb5fbe5c5",
    "eventId": "c4d75965-bb18-480f-a420-4c46c80ce312",
    "timestamp": "2026-10-20 08:45:26 UTC",
    "isoTime": "2026-10-20T08:45:26.098311+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "updatedAt": "2026-10-20T07:28:44.465148500Z"
    }
  },
  {
    "id": "90ab0f1b-da63-432b-bf36-5ab95ee0239c",
    "eventId": "3ffe9fea-5090-4ccd-b464-eb929c7ff8da",
    "timestamp": "2026-10-20 08:45:25 UTC",
    "isoTime": "2026-10-20T08:45:25.328237+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "updatedAt": "2026-10-20T07:28:35.424311200Z"
    }
  },
  {
    "id": "252bed0f-88a8-4f6a-b018-4d481824b6bb",
    "eventId": "a712530d-a689-4917-a485-c3c07cc7c1ab",
    "timestamp": "2026-10-20 08:45:24 UTC",
    "isoTime": "2026-10-20T08:45:24.532586+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "updatedAt": "2026-10-20T07:28:30.243725600Z"
    }
  },
  {
    "id": "b1c8ece5-82ad-4ae7-b489-84dc7e46ada5",
    "eventId": "a43a6c9b-5934-4ef8-96ab-be4fae9c3e18",
    "timestamp": "2026-10-20 08:45:23 UTC",
    "isoTime": "2026-10-20T08:45:23.475244+00:00",
    "relativeTime": "7d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for 1660038452178129@facebook.placeholder",
    "operator": {
      "id": "baffb7a1-212a-460e-b84e-895e019418cf",
      "name": "1660038452178129@facebook.placeholder",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "1660038452178129@facebook.placeholder",
      "userId": "baffb7a1-212a-460e-b84e-895e019418cf",
      "eventId": "41171b87-fa80-417c-917f-df36535827c5",
      "traceId": "b1c8ece5-82ad-4ae7-b489-84dc7e46ada5",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-20T03:25:53.151670600Z"
    }
  },
  {
    "id": "a0b50da0-e20e-46c7-93fc-9722da84d052",
    "eventId": "6fe9fe96-108e-4fba-a14b-b57c6e2af8af",
    "timestamp": "2026-10-20 08:45:22 UTC",
    "isoTime": "2026-10-20T08:45:22.548302+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "526a5fc8-6d60-40bb-96ba-eb20d25175ba",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "526a5fc8-6d60-40bb-96ba-eb20d25175ba",
      "updatedAt": "2026-10-20T03:04:20.064048500Z"
    }
  },
  {
    "id": "4f0ff986-5cf8-4d47-9b41-bbd784cd0366",
    "eventId": "2cc7bf14-c1dc-4076-9a90-2911fff8775c",
    "timestamp": "2026-10-20 08:45:21 UTC",
    "isoTime": "2026-10-20T08:45:21.779428+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "updatedAt": "2026-10-20T02:11:29.830522200Z"
    }
  },
  {
    "id": "08fcf8fd-3ade-4448-8dca-e9e9a0c84f1e",
    "eventId": "80a434cc-29d1-436f-8817-479d93875c57",
    "timestamp": "2026-10-20 08:45:21 UTC",
    "isoTime": "2026-10-20T08:45:21.011039+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "updatedAt": "2026-10-20T02:11:26.530558300Z"
    }
  },
  {
    "id": "9d25442d-f5d7-4112-9ac9-c16a08c0b8b5",
    "eventId": "ffb4a6ec-f62e-4b5a-bbe1-b102db397ba6",
    "timestamp": "2026-10-20 08:45:20 UTC",
    "isoTime": "2026-10-20T08:45:20.227742+00:00",
    "relativeTime": "7d ago",
    "action": "UserUpdated",
    "rawAction": "user.updated.v1",
    "service": "user-service",
    "severity": "AUDIT",
    "message": "Handled successfully - user.updated.v1",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "Notification Worker",
      "type": "USER"
    },
    "payload": {
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "updatedAt": "2026-10-20T02:11:13.882686500Z"
    }
  },
  {
    "id": "19bb3b9d-459d-43af-8f4d-723ad4545367",
    "eventId": "47ba8586-c39c-45a5-a313-a0a0f5e4b3e3",
    "timestamp": "2026-10-20 08:45:18 UTC",
    "isoTime": "2026-10-20T08:45:18.691109+00:00",
    "relativeTime": "7d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for nguyenngoc2151@gmail.com",
    "operator": {
      "id": "526a5fc8-6d60-40bb-96ba-eb20d25175ba",
      "name": "nguyenngoc2151@gmail.com",
      "type": "SELLER"
    },
    "payload": {
      "role": "SELLER",
      "email": "nguyenngoc2151@gmail.com",
      "userId": "526a5fc8-6d60-40bb-96ba-eb20d25175ba",
      "eventId": "37ed6c1b-a94a-4759-bb8a-4df9f4d21608",
      "traceId": "19bb3b9d-459d-43af-8f4d-723ad4545367",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-19T09:00:07.790193700Z"
    }
  },
  {
    "id": "77810f38-de6f-4f27-ae12-c71170ef6d79",
    "eventId": "c77342cb-995f-49b7-ae1a-ced2ce39f67f",
    "timestamp": "2026-10-20 08:45:17 UTC",
    "isoTime": "2026-10-20T08:45:17.088863+00:00",
    "relativeTime": "7d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for vanchien030726@gmail",
    "operator": {
      "id": "616ebe6b-7e5f-4c97-8b55-d39089e438d0",
      "name": "vanchien030726@gmail",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "vanchien030726@gmail",
      "userId": "616ebe6b-7e5f-4c97-8b55-d39089e438d0",
      "eventId": "662097d7-d785-40ed-bf3b-90a13f71a93a",
      "traceId": "77810f38-de6f-4f27-ae12-c71170ef6d79",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-19T07:46:52.984207Z"
    }
  },
  {
    "id": "a2706b68-288d-47e4-a855-a52f45c40ad8",
    "eventId": "12e8aadb-827c-4865-9efc-ffd05316b1c7",
    "timestamp": "2026-10-20 08:45:15 UTC",
    "isoTime": "2026-10-20T08:45:15.863305+00:00",
    "relativeTime": "7d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for vanchien0307206@gmail.com",
    "operator": {
      "id": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "name": "vanchien0307206@gmail.com",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "vanchien0307206@gmail.com",
      "userId": "1d04a4bf-c9fd-414f-bb1a-0c90572e6a73",
      "eventId": "1a8cbf6e-8291-4dda-bf49-1011ffa3a57e",
      "traceId": "a2706b68-288d-47e4-a855-a52f45c40ad8",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-19T07:41:24.094325600Z"
    }
  },
  {
    "id": "4ca03bf2-8602-4c52-be0c-38c3a5fe5598",
    "eventId": "c6cef517-7434-47c3-bca2-cee17e79cf44",
    "timestamp": "2026-10-20 08:45:15 UTC",
    "isoTime": "2026-10-20T08:45:15.099107+00:00",
    "relativeTime": "7d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for maivankhanh2005@gmail.com",
    "operator": {
      "id": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "name": "maivankhanh2005@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "maivankhanh2005@gmail.com",
      "userId": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "eventId": "d5dc9de6-54cb-4195-ad63-bf10cd47abcb",
      "traceId": "4ca03bf2-8602-4c52-be0c-38c3a5fe5598",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "444581",
      "occurredAt": "2026-10-16T11:58:22.169303400Z"
    }
  },
  {
    "id": "c1480679-0e70-4d18-a7ac-4b4d8d4aa21a",
    "eventId": "095226e9-096a-4699-adfa-24251b569bd6",
    "timestamp": "2026-10-20 08:45:14 UTC",
    "isoTime": "2026-10-20T08:45:14.564261+00:00",
    "relativeTime": "7d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for maivankhanh2005@gmail.com",
    "operator": {
      "id": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "name": "maivankhanh2005@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "maivankhanh2005@gmail.com",
      "userId": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "eventId": "54e701c1-8b96-4b47-8335-098075460f9d",
      "traceId": "c1480679-0e70-4d18-a7ac-4b4d8d4aa21a",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "249520",
      "occurredAt": "2026-10-16T11:56:16.795112600Z"
    }
  },
  {
    "id": "2b651de2-e33c-425a-bd92-4b32cafb1947",
    "eventId": "9ba095ba-66dc-43e2-aaab-3b6dda855ad0",
    "timestamp": "2026-10-20 08:45:14 UTC",
    "isoTime": "2026-10-20T08:45:14.025819+00:00",
    "relativeTime": "7d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for maivankhanh2005@gmail.com",
    "operator": {
      "id": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "name": "maivankhanh2005@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "maivankhanh2005@gmail.com",
      "userId": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "eventId": "6e806fa9-cd4b-4c16-be04-abd10b38806f",
      "traceId": "2b651de2-e33c-425a-bd92-4b32cafb1947",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "735191",
      "occurredAt": "2026-10-16T11:39:08.670385100Z"
    }
  },
  {
    "id": "de0dd0c1-8a6d-4a4c-a943-ec3c5aab63b8",
    "eventId": "c6230de5-799c-465a-8575-c5b436e62ef1",
    "timestamp": "2026-10-20 08:45:13 UTC",
    "isoTime": "2026-10-20T08:45:13.480896+00:00",
    "relativeTime": "7d ago",
    "action": "PasswordResetRequested",
    "rawAction": "user.password-reset-requested.v1",
    "service": "user-service",
    "severity": "INFO",
    "message": "Handled successfully - user.password-reset-requested.v1 for maivankhanh2005@gmail.com",
    "operator": {
      "id": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "name": "maivankhanh2005@gmail.com",
      "type": "USER"
    },
    "payload": {
      "email": "maivankhanh2005@gmail.com",
      "userId": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "eventId": "6b116e99-ef7d-4b69-890a-ee469c272816",
      "traceId": "de0dd0c1-8a6d-4a4c-a943-ec3c5aab63b8",
      "eventType": "user.password-reset-requested.v1",
      "resetCode": "614253",
      "occurredAt": "2026-10-16T11:38:18.144805400Z"
    }
  },
  {
    "id": "8e5a7943-2e61-48aa-8051-9c52066b6ecb",
    "eventId": "b634a93f-99a7-4876-b5f3-6fa84e02fecd",
    "timestamp": "2026-10-20 08:45:12 UTC",
    "isoTime": "2026-10-20T08:45:12.478414+00:00",
    "relativeTime": "7d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for testuser1792150536854@nexus.com",
    "operator": {
      "id": "07099861-bafd-47af-bbed-ab0ee102f6e6",
      "name": "testuser1792150536854@nexus.com",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "testuser1792150536854@nexus.com",
      "userId": "07099861-bafd-47af-bbed-ab0ee102f6e6",
      "eventId": "b62f8aa8-6bec-4e00-8f90-31b868ffa448",
      "traceId": "8e5a7943-2e61-48aa-8051-9c52066b6ecb",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-16T11:35:37.278430900Z"
    }
  },
  {
    "id": "fee0ad1b-8004-4e03-8030-bfa8ecf0f1fc",
    "eventId": "2b6d7fc4-670f-4895-9d67-3abd793610e9",
    "timestamp": "2026-10-20 08:45:11 UTC",
    "isoTime": "2026-10-20T08:45:11.057054+00:00",
    "relativeTime": "7d ago",
    "action": "UserRegistered",
    "rawAction": "user.registered.v1",
    "service": "user-service",
    "severity": "SUCCESS",
    "message": "Handled successfully - user.registered.v1 for maivankhanh2005@gmail.com",
    "operator": {
      "id": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "name": "maivankhanh2005@gmail.com",
      "type": "BUYER"
    },
    "payload": {
      "role": "BUYER",
      "email": "maivankhanh2005@gmail.com",
      "userId": "6f5a7676-9a82-4ae3-abf7-11db7de87a08",
      "eventId": "1c760e67-5a54-417d-a7f5-38924973f428",
      "traceId": "fee0ad1b-8004-4e03-8030-bfa8ecf0f1fc",
      "eventType": "user.registered.v1",
      "occurredAt": "2026-10-16T11:15:09.418091Z"
    }
  }
]
