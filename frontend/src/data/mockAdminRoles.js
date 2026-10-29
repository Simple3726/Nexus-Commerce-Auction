/**
 * RBAC SYSTEM PERMISSION MODULES DEFINITION
 * Aligned with user-service domain models & database migrations (V3__user_profile_roles_and_reputation.sql)
 * Available Privileges:
 *  - USER.LIST, USER.VIEW, USER.UPDATE, USER.DELETE, USER.REPUTATION.ADJUST
 *  - ROLE.LIST, ROLE.CREATE, ROLE.MANAGE
 *  - PRODUCT.CREATE, PRODUCT.VIEW, PRODUCT.UPDATE, PRODUCT.DELETE
 *  - READ_ONLY
 */

export const SYSTEM_PERMISSION_MODULES = [
  {
    id: 'user_management',
    name: 'User Management',
    description: 'User directory search, profile viewing, account updating, and reputation governance',
    permissions: [
      {
        id: 'USER.LIST',
        code: 'USER.LIST',
        label: 'List & Search Users',
        description: 'Search, filter, and paginate all platform users across buyer, seller, and admin roles',
      },
      {
        id: 'USER.VIEW',
        code: 'USER.VIEW',
        label: 'View Detailed User Profile',
        description: 'Inspect complete profile details, KYC documents, phone numbers, and activity metrics',
      },
      {
        id: 'USER.UPDATE',
        code: 'USER.UPDATE',
        label: 'Update User Information',
        description: 'Modify user account status (ACTIVE, SUSPENDED), assigned roles, and profile information',
      },
      {
        id: 'USER.DELETE',
        code: 'USER.DELETE',
        label: 'Soft Delete User Accounts',
        description: 'Execute soft deletion on inactive or fraudulent user accounts per platform policy',
      },
      {
        id: 'USER.REPUTATION.ADJUST',
        code: 'USER.REPUTATION.ADJUST',
        label: 'Adjust User Reputation Score',
        description: 'Manually increment or decrement user trust score and platform reputation metrics',
      },
    ],
  },
  {
    id: 'role_governance',
    name: 'Role & Privilege Governance',
    description: 'System roles creation, permission matrices, and administrative access control',
    permissions: [
      {
        id: 'ROLE.LIST',
        code: 'ROLE.LIST',
        label: 'List System Roles',
        description: 'Query all registered system roles and inspect granted permission privilege sets',
      },
      {
        id: 'ROLE.CREATE',
        code: 'ROLE.CREATE',
        label: 'Create Custom Roles',
        description: 'Register and assign new functional roles with customized granular privileges',
      },
      {
        id: 'ROLE.MANAGE',
        code: 'ROLE.MANAGE',
        label: 'Manage Role Governance',
        description: 'Full supervisory authority to configure, audit, and reassign system role access controls',
      },
    ],
  },
  {
    id: 'product_catalog',
    name: 'Catalog & Product Operations',
    description: 'Product listing creation, inventory moderation, and catalog status management',
    permissions: [
      {
        id: 'PRODUCT.CREATE',
        code: 'PRODUCT.CREATE',
        label: 'Create Product Listings',
        description: 'Publish and draft items, auction lots, and marketplace inventory entries',
      },
      {
        id: 'PRODUCT.VIEW',
        code: 'PRODUCT.VIEW',
        label: 'View Catalog Items',
        description: 'Inspect detailed product specifications, category mapping, and pricing history',
      },
      {
        id: 'PRODUCT.UPDATE',
        code: 'PRODUCT.UPDATE',
        label: 'Update Product Information',
        description: 'Edit product details, modify inventory counts, and approve category mappings',
      },
      {
        id: 'PRODUCT.DELETE',
        code: 'PRODUCT.DELETE',
        label: 'Archive / Delete Listings',
        description: 'Archive expired or violating products from marketplace and search indexes',
      },
    ],
  },
  {
    id: 'baseline_access',
    name: 'Platform Baseline Privileges',
    description: 'Default baseline privileges for standard participants and read-only accounts',
    permissions: [
      {
        id: 'READ_ONLY',
        code: 'READ_ONLY',
        label: 'Default Read-Only Access',
        description: 'Standard baseline platform access granted by default to Buyer and Seller accounts',
      },
    ],
  },
]

export const MOCK_PERMISSION_MODULES = SYSTEM_PERMISSION_MODULES
