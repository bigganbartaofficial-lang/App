# Security Specification & Hardening Audit (STRIKR Esports Platform)

## 1. Data Invariants
1. **PII Isolation**: User email addresses and private preferences live strictly in `/users/{userId}` and are readable only by `isOwner(userId)` or `isAdmin()`. Public `/playerProfiles` and `/teamProfiles` never contain PII (`email`, `phone`, `address`).
2. **Role & Verification Integrity**: Users cannot self-assign `isVerified: true`, `isSuspended: true`, or write to `/admins/{id}`. Only `isAdmin()` can grant verified badges, suspend accounts, resolve reports, or manage `/gameCategories`.
3. **Authorship & Immutability**: `uid`, `authorUid`, `managerUid`, `senderUid`, `followerUid`, `reporterUid`, and `createdAt` are immutable once created and must match `request.auth.uid` on creation (unless `isAdmin()`).
4. **Master Gate Relational Sync**:
   - `/teamProfiles/{teamId}/members/{memberId}` mutations require the parent `/teamProfiles/{teamId}` to exist and have `managerUid == request.auth.uid` (or `isAdmin()`).
   - `/posts/{postId}/comments/{commentId}` mutations require the parent `/posts/{postId}` to exist.
   - `/conversations/{convId}/messages/{messageId}` access requires the user to be `participantA` or `participantB` on the parent `/conversations/{convId}` and not in `blockedBy`.
5. **Terminal State Locking**: `/recruitmentItems/{itemId}` and `/reports/{reportId}` lock once status reaches terminal states (`accepted`, `rejected`, `withdrawn` for recruitment; `resolved`, `dismissed` for reports), except for `isAdmin()`.
6. **Temporal Integrity**: All `createdAt` (on create) and `updatedAt` (on create/update) fields are strictly verified against `request.time`.
7. **Anti-Spam Hype Call Quota**: Creating `/hypeCalls/{callId}` checks that `senderUid == request.auth.uid` and enforces daily limit (`dailyHypeCallCount < 5` on `lastHypeCallDate == dayKey`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Verification Escalation**: Player updates `/playerProfiles/{uid}` with `{ isVerified: true }`.
2. **Ghost Field Injection**: User creates `/playerProfiles/{uid}` with extra undocumented field `{ adminBypass: true }`.
3. **Identity Spoofing on Post**: User A creates `/posts/{id}` with `authorUid: "userB"`.
4. **Cross-User Profile Edit**: User A updates `/playerProfiles/userB` bio or IGN.
5. **Blanket User Scraping**: Non-admin User A tries `list` on `/users`.
6. **Unauthorized Roster Mutation**: Non-manager User A adds a member to `/teamProfiles/{teamId}/members/{mId}`.
7. **Unverified Email Spoof**: User with `email: "bigganbarta.official@gmail.com"` and `email_verified: false` attempts admin write.
8. **ID Poisoning**: User creates `/posts/{1500_char_junk_id}` violating `isValidId()`.
9. **Terminal State Re-opening**: Player updates a `rejected` recruitment application back to `pending`.
10. **Chat Eavesdropping**: User C reads `/conversations/userA_userB/messages/{msgId}`.
11. **Report Tampering**: Regular user lists or resolves `/reports`.
12. **Fake Timestamp Injection**: User creates a post with `createdAt` set 10 years in the past instead of `request.time`.
