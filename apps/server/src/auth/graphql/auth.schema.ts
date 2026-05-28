// Auth-specific GraphQL extensions. Merged with the shared client typedefs
// via makeExecutableSchema, so the SPA only ever sees a single schema.
//
// Directives are declared here AND consumed by the directive transformer
// in directives.ts. Keep the two in sync — adding a new directive means
// updating both files.

export const authTypeDefs = /* GraphQL */ `
  enum UserRole {
    USER
    ADMIN
    SUPPORT
    ANALYTICS
  }

  directive @requireAuth on FIELD_DEFINITION
  directive @requireRole(roles: [UserRole!]!) on FIELD_DEFINITION
  directive @requirePermission(action: String!) on FIELD_DEFINITION
  directive @requireEmailVerified on FIELD_DEFINITION

  extend type User {
    role: UserRole!
    emailVerified: Boolean!
    imageUrl: String
  }

  type Session {
    id: ID!
    deviceName: String
    ipAddress: String
    geoCity: String
    geoCountry: String
    current: Boolean!
    createdAt: DateTime!
    lastUsedAt: DateTime!
    expiresAt: DateTime!
    isOAuth: Boolean!
    oauthProvider: String
  }

  extend type Query {
    mySessions: [Session!]! @requireAuth
  }

  extend type Mutation {
    revokeSession(sessionId: ID!): Boolean! @requireAuth
    revokeAllOtherSessions: Int! @requireAuth
  }
`;
