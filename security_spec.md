# Security Specification for Taka Tracker (Firebase Rules)

## 1. Data Invariants
- Each user can only access (read, create, update, delete) their own `User`, `Transaction`, `Budget`, and `SavingsGoal` documents.
- In `Transaction`, `type` must be `'income'` or `'expense'`, and fields like `amount` must be number.
- In `Budget`, `limit` must be a high-precision positive number.
- In `SavingsGoal`, `targetAmount` and `currentSaved` must be numeric.
- Authenticated write actions require the email to be verified (`request.auth.token.email_verified == true`).

## 2. The "Dirty Dozen" Payloads (Deny Cases)
1. Creating a user settings document with a different user's ID.
2. Modifying another user's `isDarkMode` setting.
3. Accessing / reading another user's transactions.
4. Setting a transaction's `userId` to a target impersonating user.
5. Setting negative transaction `amount` or invalid non-numeric types.
6. Updating a transaction's `userId` (making it immutable after creation).
7. Creating a transaction with an invalid `type` (e.g., `'gift'`).
8. Updating a budget for another user's account.
9. Injecting extra shadow fields into a savings goal to corrupt the schema.
10. Creating a savings goal with targetAmount as a non-number.
11. Reading PII details blanketed.
12. Attempting a request with an unverified email when email verification is required.

## 3. Test Cases Draft
All dirty payloads should evaluate to `PERMISSION_DENIED` in our compiled security policy.
