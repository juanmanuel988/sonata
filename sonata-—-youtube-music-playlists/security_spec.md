# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants

1. **Identity Isolation**: An authenticated user may only `get`, `create`, or `update` their own counter document at `/quota_daily/{dateKey}/users/{request.auth.uid}`.
2. **Creator-Only Global Aggregation**: Only the verified creator account (`becerrareyesjuanmanuel62@gmail.com` with `request.auth.token.email_verified == true`) may `list` `/quota_daily/{dateKey}/users` or read another user's daily counter.
3. **Immutable Ownership & Partition**: `userId` must always match the path `{userId}` and `request.auth.uid`; `pacificDate` must always match `{dateKey}` (`YYYY-MM-DD`). Neither field can change on `update`.
4. **Monotonic Non-Negative Counters**: `usedPoints` and `requestsCount` must be integers >= 0, bounded reasonably (`usedPoints <= 100000`, `requestsCount <= 20000`), and monotonically non-decreasing (`incoming.usedPoints >= existing.usedPoints`, `incoming.requestsCount >= existing.requestsCount`).
5. **Strict Key & Timestamp Enforcement**: Documents contain no extra/shadow keys (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update) and `updatedAt` must equal server `request.time`.
6. **Zero PII**: No emails, display names, or OAuth tokens are persisted in Firestore documents.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)

1. Unauthenticated read or write to `/quota_daily/2026-11-21/users/uid1`.
2. Non-creator user calling `list` on `/quota_daily/2026-11-21/users`.
3. Non-creator user calling `get` on `/quota_daily/2026-11-21/users/otherUid`.
4. Spoofed creator token (`email: 'becerrareyesjuanmanuel62@gmail.com'`, `email_verified: false`) attempting `list`.
5. Unverified user attempting `create` on their own `/quota_daily/2026-11-21/users/uid1`.
6. Create payload with mismatched `userId` (`userId: 'otherUid'` in path `users/uid1`).
7. Create payload with mismatched `pacificDate` (`pacificDate: '2026-01-01'` in path `quota_daily/2026-11-21`).
8. Shadow field injection (`{ ..., isAdmin: true }`) on `create` or `update`.
9. Client-forged timestamp (`updatedAt: new Date('2020-01-01')`) instead of `serverTimestamp()`.
10. Decrementing `usedPoints` (`usedPoints: 0` when existing is `500`) on `update`.
11. Poisoned `dateKey` path (`../admin` or 500-char string) or oversized `userId` (`> 128` chars).
12. Deleting a user's quota counter document (`allow delete: if false`).
13. Any user (even creator) reading, creating, updating, or deleting another user's `/users/{otherUid}/preferences/app` document.
14. Writing theme preferences to an arbitrary `prefId` other than `app` or injecting unvalidated hex/theme fields (`accentHex: "javascript:..."`, `pendingWidgets.size() > 10`).
15. Non-creator user calling `list` on `/user_directory`, calling `get` on `/user_directory/{otherUid}`, claiming `userNumber: 0`, forging a non-sequential `userNumber` without incrementing `/registry_meta/users`, or modifying `specialNote` on any document.
16. Any user (including creator) modifying immutable `userNumber`, `userId`, or `createdAt` fields or deleting a `/user_directory/{userId}` document.
17. Incrementing `/registry_meta/users` without atomically creating `/user_directory/{request.auth.uid}` in the same transaction (`existsAfter` / `getAfter` enforcement).

