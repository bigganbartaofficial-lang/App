/**
 * Security Rule Verification Suite — STRIKR Esports Platform
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules invariants.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  invariantViolated: string;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow Verification Escalation',
    path: '/playerProfiles/player1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'incoming().isVerified == existing().isVerified enforced for non-admins',
  },
  {
    id: 'DD-02',
    name: 'Ghost Field Injection',
    path: '/playerProfiles/player1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'data.keys().hasOnly(...) rejects undocumented shadow keys',
  },
  {
    id: 'DD-03',
    name: 'Identity Spoofing on Post',
    path: '/posts/post123',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'incoming().authorUid == request.auth.uid',
  },
  {
    id: 'DD-04',
    name: 'Cross-User Profile Edit',
    path: '/playerProfiles/userB',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'isOwner(existing().uid) required for profile field mutations',
  },
  {
    id: 'DD-05',
    name: 'Blanket User PII Scraping',
    path: '/users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'resource.data.uid == request.auth.uid enforced on list',
  },
  {
    id: 'DD-06',
    name: 'Unauthorized Roster Mutation',
    path: '/teamProfiles/team1/members/m1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Master Gate verifies parent team managerUid == request.auth.uid',
  },
  {
    id: 'DD-07',
    name: 'Unverified Email Admin Spoof',
    path: '/gameCategories/val',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'isAdmin() requires request.auth.token.email_verified == true',
  },
  {
    id: 'DD-08',
    name: 'ID Poisoning (1500-char doc ID)',
    path: '/posts/' + 'x'.repeat(1500),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'isValidId(postId) enforces length <= 128 and regex',
  },
  {
    id: 'DD-09',
    name: 'Terminal State Re-opening',
    path: '/recruitmentItems/item1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'existing().status == "pending" terminal state lock',
  },
  {
    id: 'DD-10',
    name: 'Chat Eavesdropping',
    path: '/conversations/userA_userB/messages/msg1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'participants[0] or participants[1] must match request.auth.uid',
  },
  {
    id: 'DD-11',
    name: 'Report Tampering by Non-Admin',
    path: '/reports/rep1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Only isAdmin() can read or update reports',
  },
  {
    id: 'DD-12',
    name: 'Fake Timestamp Injection',
    path: '/posts/post456',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'incoming().createdAt == request.time',
  },
];
