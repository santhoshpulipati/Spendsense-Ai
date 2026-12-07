# SpendSense AI Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Owner & PII Isolation**: `/users/{userId}` holds user PII (`email`, `displayName`). Only the authenticated user whose `request.auth.uid == userId` may read their profile, and only verified owners may write. Listing `/users` is strictly denied.
2. **Master Gate Relational Sync**: Every document in:
   - `/users/{userId}/transactions/{transactionId}`
   - `/users/{userId}/budgets/{budgetId}`
   - `/users/{userId}/savingsGoals/{goalId}`
   - `/users/{userId}/preferences/{preferenceId}`
   - `/users/{userId}/notifications/{notificationId}`
   - `/users/{userId}/emailLogs/{logId}`
   - `/users/{userId}/reportExports/{exportId}`
   requires an existing parent `/users/{userId}` document and `userId == request.auth.uid`.
3. **Immutable Ownership & Temporal Integrity**: `uid`, `userId`, and `createdAt` can never be mutated after creation. `createdAt == request.time` on create; `updatedAt == request.time` on update. `reportExports` history entries are strictly immutable after creation (`allow update: if false;`).
4. **Strict Schema & Bounds**: No extra ("shadow") fields are permitted. Every string enforces `.size()` bounds; dates match `^\d{4}-\d{2}-\d{2}$`; month keys match `^\d{4}-\d{2}$`; amounts are bounded finite numbers (`> 0` for transactions/limits/targets, `>= 0` for `currentAmount`, `50..100` for `budgetAlertThreshold`).
5. **Terminal State Locking**: Once a `SavingsGoal` reaches `status == 'completed'`, no further client updates are permitted.
6. **Non-Anonymous Authenticated Identity**: All writes require an authenticated Email/Password or Google account (`request.auth != null && request.auth.token.firebase.sign_in_provider != 'anonymous' && request.auth.uid == userId`).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-User PII Read**: User B attempts `get` on `/users/userA`.
2. **Blanket User List**: User A attempts `list` on `/users`.
3. **Anonymous / Unauthenticated Write**: Unauthenticated or anonymous actor attempts `create` on `/users/userA`.
4. **Identity Spoofing on Create**: User A attempts to create `/users/userA/transactions/tx1` with `userId: "userB"`.
5. **Orphaned Subcollection Write**: User A attempts to create `/users/userA/transactions/tx1` or `/users/userA/preferences/default` before `/users/userA` exists.
6. **Shadow Field Injection**: User A attempts to create a transaction, preference, or `reportExports` record containing `{ ..., isAdmin: true }`.
7. **Timestamp Forgery**: User A attempts to create a budget or `reportExports` record with a client-forged `createdAt` not equal to `request.time`.
8. **Immutable Field Mutation**: User A attempts to update `createdAt` or `userId` on an existing transaction or preference, or mutate an immutable `reportExports` history entry.
9. **ID Poisoning**: User A attempts to write to `/users/userA/transactions/bad$id!with*symbols` or a 200-char ID.
10. **Value Poisoning (Negative / Extreme Amount)**: User A attempts to update a budget `monthlyLimit` to `-500` or preference `budgetAlertThreshold` to `500`.
11. **Terminal Goal Re-Open**: User A attempts to update a `SavingsGoal` at `/users/userA/savingsGoals/goal_done` whose `existing().status == "completed"` back to `"active"`.
12. **Cross-User Query Scraping**: User B attempts `list` on `/users/userA/transactions`, `/users/userA/savingsGoals`, `/users/userA/preferences`, or `/users/userA/reportExports`.
