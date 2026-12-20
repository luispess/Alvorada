# Security Specification — Mundo Mágico

## 1. Data Invariants
1. A player profile at `/users/{userId}` can only be read, created, updated, or deleted by its verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. PII (`email`, `emailVerified`) is strictly isolated in `/users/{userId}/private/info` and is never stored on `/users/{userId}`.
3. `uid`, `authProvider`, and `createdAt` are immutable after document creation.
4. `createdAt` and `updatedAt` must always equal server `request.time`.
5. `displayName` must be between 2 and 32 characters; `archetype` must belong to `['guardiao', 'alquimista', 'bardo', 'aventureiro']`; `realmName` must be between 2 and 48 characters.
6. No client `list` queries are permitted on `/users` or `/users/{userId}/private` to prevent account enumeration.
7. Shadow fields (extra keys outside the blueprint schema) are rejected on both `create` and `update`.

## 2. Dirty Dozen Attack Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated read/write to `/users/abc`.
2. Unverified email user (`email_verified: false`) attempting `create` on `/users/abc`.
3. Identity spoofing: User A creating `/users/userB` with `uid: "userB"`.
4. Field spoofing: User A creating `/users/userA` with `uid: "userB"`.
5. Shadow field injection: Creating `/users/userA` with extra `isAdmin: true`.
6. Role escalation update: Updating `/users/userA` adding `role: "admin"`.
7. Client timestamp manipulation: Creating `/users/userA` with client date instead of `request.time`.
8. Immutable field tampering: Updating `createdAt` or `authProvider` on `/users/userA`.
9. Value poisoning: Setting `displayName` to a 500-character string or empty string.
10. Invalid enum injection: Setting `archetype: "deus_supremo"`.
11. PII leak attempt: User B reading `/users/userA/private/info`.
12. Path ID poisoning: Document ID containing invalid characters or length > 128 bytes.
