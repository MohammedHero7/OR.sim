# Security Specification for MedSick

## Data Invariants
1. A group cannot be accessed or modified by anyone except its members.
2. Only the owner of a group can delete the group or add/remove members (except for students joining via invite code).
3. Cases and members exist strictly within the context of a group.
4. Identifiers must be validated for format and size.
5. Critical fields like `ownerId` and `createdAt` are immutable after creation.

## The "Dirty Dozen" Payloads
1. **Identity Spoofing**: Attempting to create a group with an `ownerId` that doesn't match `request.auth.uid`.
2. **Unauthorized Access**: User A attempts to read User B's group without being a member.
3. **Privilege Escalation**: A student attempts to update their role to 'owner' in the `members` sub-collection.
4. **Member Hijacking**: User A attempts to update User B's membership details in a group they both belong to.
5. **Orphaned Writes**: Attempting to create a case in a group that doesn't exist.
6. **Shadow Fields**: Creating a group with extra "admin-only" fields not in the schema.
7. **Resource Poisoning**: Injecting a 2MB string into the group `name` field.
8. **State Shortcutting**: Updating `createdAt` timestamp to a past date.
9. **Invite Code Brute Force**: (Implicitly handled by rules, but we test for direct access via non-existent group IDs).
10. **PII Leak**: Accessing the `members` collection of a group you are not part of.
11. **Improper ID Injection**: Using a malformed UUID as a document ID.
12. **Denial of Wallet**: Large batch writes of garbage data to sub-collections.

## Test Runner (Draft)
A comprehensive `firestore.rules.test.ts` should be implemented to verify these constraints. (I will provide the rules first as requested).
