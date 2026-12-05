export function buildOpenApiSpec(baseUrl = "http://localhost:3000") {
  return {
    openapi: "3.1.0",
    info: {
      title: "ZAMEENZONE API",
      version: "1.0.0",
      description:
        "Pakistan Real Estate Marketplace & Property Management Platform API (aligned with SRS Section 28).",
    },
    servers: [{ url: `${baseUrl}/api/v1` }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer" },
        cookieAuth: { type: "apiKey", in: "cookie", name: "zz_session" },
      },
      schemas: {
        ApiSuccess: {
          type: "object",
          properties: {
            success: { type: "boolean", const: true },
            data: {},
          },
          required: ["success", "data"],
        },
        ApiError: {
          type: "object",
          properties: {
            success: { type: "boolean", const: false },
            error: {
              type: "object",
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                details: {},
              },
              required: ["code", "message"],
            },
          },
          required: ["success", "error"],
        },
      },
    },
    paths: {
      "/health": { get: { tags: ["System"], summary: "System health and audit chain status", responses: { "200": { description: "Healthy" } } } },
      "/auth/register": { post: { tags: ["Auth"], summary: "Register email/mobile account (FR-AUTH-001)", responses: { "201": { description: "Account created" } } } },
      "/auth/login": { post: { tags: ["Auth"], summary: "Authenticate with password + optional TOTP MFA (FR-AUTH-004)", responses: { "200": { description: "Authenticated" } } } },
      "/auth/logout": { post: { tags: ["Auth"], summary: "Logout current session", responses: { "200": { description: "Logged out" } } } },
      "/auth/verify-otp": { post: { tags: ["Auth"], summary: "Verify email/phone OTP (FR-AUTH-002/003)", responses: { "200": { description: "Verified" } } } },
      "/auth/mfa": { post: { tags: ["Auth"], summary: "Setup or verify TOTP MFA (FR-AUTH-006/007)", responses: { "200": { description: "MFA configured" } } } },
      "/auth/sessions": {
        get: { tags: ["Auth"], summary: "List active sessions & login history", responses: { "200": { description: "Sessions list" } } },
        delete: { tags: ["Auth"], summary: "Terminate a session (FR-AUTH-010)", responses: { "200": { description: "Session revoked" } } },
      },
      "/users/me": {
        get: { tags: ["Users"], summary: "Current user profile & preferences", responses: { "200": { description: "Profile" } } },
        patch: { tags: ["Users"], summary: "Update profile, privacy & preferences", responses: { "200": { description: "Updated" } } },
      },
      "/users/me/export": { post: { tags: ["Privacy"], summary: "Export personal data (FR-USR-008)", responses: { "200": { description: "Export JSON" } } } },
      "/users/me/delete": { post: { tags: ["Privacy"], summary: "Request account deletion honoring legal holds (TC-020)", responses: { "200": { description: "Processed or blocked by legal hold" } } } },
      "/properties": {
        get: { tags: ["Properties"], summary: "List/search properties", responses: { "200": { description: "Properties list" } } },
        post: { tags: ["Properties"], summary: "Create property", responses: { "201": { description: "Created" } } },
      },
      "/properties/{id}": {
        get: { tags: ["Properties"], summary: "Get property by ID", responses: { "200": { description: "Property detail" } } },
      },
      "/listings": {
        get: { tags: ["Listings"], summary: "List authorized/public listings", responses: { "200": { description: "Listings" } } },
        post: { tags: ["Listings"], summary: "Create listing draft (FR-LST-001)", responses: { "201": { description: "Draft created" } } },
      },
      "/listings/{id}": {
        get: { tags: ["Listings"], summary: "Get listing detail", responses: { "200": { description: "Listing detail" } } },
        patch: { tags: ["Listings"], summary: "Update listing (material edits re-route to review)", responses: { "200": { description: "Updated" } } },
      },
      "/listings/{id}/submit": { post: { tags: ["Listings"], summary: "Submit draft for moderation", responses: { "200": { description: "Submitted" } } } },
      "/listings/{id}/moderate": { post: { tags: ["Listings"], summary: "Approve or reject listing (different reviewer required)", responses: { "200": { description: "Moderated" } } } },
      "/listings/{id}/archive": { post: { tags: ["Listings"], summary: "Archive listing", responses: { "200": { description: "Archived" } } } },
      "/listings/{id}/renew": { post: { tags: ["Listings"], summary: "Renew expired listing back through review", responses: { "200": { description: "Submitted for renewal review" } } } },
      "/search": { get: { tags: ["Search"], summary: "Advanced & natural-language property search", responses: { "200": { description: "Search results" } } } },
      "/maps/properties": { get: { tags: ["GIS"], summary: "Spatial search by polygon or radius", responses: { "200": { description: "Spatial matches" } } } },
      "/agents": { get: { tags: ["Agencies"], summary: "Public agent & agency directory", responses: { "200": { description: "Agents" } } } },
      "/projects": { get: { tags: ["Developers"], summary: "Developer projects & unit inventory", responses: { "200": { description: "Projects" } } } },
      "/projects/reservations": { post: { tags: ["Developers"], summary: "Atomic exclusive unit reservation (TC-011)", responses: { "201": { description: "Reserved" } } } },
      "/enquiries": { post: { tags: ["Engagement"], summary: "Submit property enquiry", responses: { "201": { description: "Enquiry created" } } } },
      "/offers": { post: { tags: ["Engagement"], summary: "Submit non-binding property offer", responses: { "201": { description: "Offer submitted" } } } },
      "/appointments": { post: { tags: ["Engagement"], summary: "Schedule property visit", responses: { "201": { description: "Visit requested" } } } },
      "/verification": {
        get: { tags: ["Verification"], summary: "List verification requests", responses: { "200": { description: "Cases" } } },
        post: { tags: ["Verification"], summary: "Submit verification request & evidence", responses: { "201": { description: "Submitted" } } },
      },
      "/payments": { post: { tags: ["Billing"], summary: "Initiate invoice payment", responses: { "201": { description: "Payment initiated" } } } },
      "/webhooks/payments": { post: { tags: ["Billing"], summary: "HMAC-signed idempotent payment callback (TC-009)", responses: { "200": { description: "Processed" } } } },
      "/subscriptions": { get: { tags: ["Billing"], summary: "List packages and subscriptions", responses: { "200": { description: "Subscriptions" } } } },
      "/valuations": { post: { tags: ["AI"], summary: "Request AI AVM valuation (TC-015)", responses: { "200": { description: "Valuation report" } } } },
      "/analytics/prices": { get: { tags: ["Analytics"], summary: "Market indices and city price analytics", responses: { "200": { description: "Analytics" } } } },
      "/support/tickets": {
        get: { tags: ["Support"], summary: "List support tickets", responses: { "200": { description: "Tickets" } } },
        post: { tags: ["Support"], summary: "Create support ticket", responses: { "201": { description: "Created" } } },
      },
      "/admin/jobs/tick": { post: { tags: ["Admin"], summary: "Trigger one background jobs tick", responses: { "200": { description: "Job report" } } } },
    },
  };
}
