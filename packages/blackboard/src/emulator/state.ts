import type {
  Attempt,
  Course,
  CourseMembership,
  Grade,
  GradeColumn,
  OAuth2AccessToken,
  Term,
  User,
} from '../types';

/**
 * Synthetic state for the Blackboard emulator.
 *
 * Everything in this file is fake: user names, IDs, e-mail addresses
 * (*.example.invalid), course IDs and credentials are made up. The shapes follow
 * the local swagger capture and the observed public-page behavior.
 */

export const DEFAULT_EMULATOR_LOGIN_USERNAME = 'student.demo';
export const DEFAULT_EMULATOR_LOGIN_PASSWORD = 'demo-pass-1234';
export const DEFAULT_EMULATOR_API_KEY = 'demo-key';
export const DEFAULT_EMULATOR_API_SECRET = 'demo-secret';
export const DEFAULT_EMULATOR_MAINTENANCE_NOTICE =
  'System maintenance: The synthetic Blackboard demo system will be unavailable for scheduled maintenance.';

export interface SyntheticAccount {
  user: User;
  password: string;
}

export interface SyntheticSession {
  id: string;
  authenticated: boolean;
  userId: string | null;
  nonce: string | null;
  createdAt: number;
}

export interface SyntheticAccessToken {
  accessToken: string;
  expiresAt: number;
  subject: string;
}

export type SyntheticContentKind = 'folder' | 'assignment' | 'file' | 'link' | 'item';

export interface SyntheticContentItem {
  id: string;
  courseId: string;
  parentId: string | null;
  title: string;
  kind: SyntheticContentKind;
  description: string;
  iconAlt: string;
  href?: string;
  fileName?: string;
  /** Optional assignment content id for a file/link attachment. */
  attachmentOfContentId?: string;
}

export interface SyntheticAnnouncement {
  id: string;
  /** null means an institution-wide announcement. */
  courseId: string | null;
  title: string;
  body: string;
  metadata: string;
  attachments: Array<{ id: string; fileName: string }>;
}

export interface SyntheticStaffContact {
  id: string;
  courseId: string;
  name: string;
  role: string;
  email: string;
  officeLocation: string;
  officeHours: string;
  phone: string;
}

export interface SyntheticDiscussionForum {
  id: string;
  courseId: string;
  title: string;
  description: string;
}

export interface SyntheticAssignmentAttempt {
  attemptId: string;
  userId: string;
  submittedAt: string;
  status: string;
  grade: string | null;
  pointsPossible: string;
  text: string;
  fileName: string | null;
  fileId: string | null;
  feedback: string | null;
}

export interface SyntheticAssignment {
  /** Matches the content item id (also used as content_id in uploadAssignment links). */
  contentId: string;
  courseId: string;
  groupId: string | null;
  title: string;
  instructions: string;
  attemptsAllowed: number;
  dueDate: string | null;
  attempts: SyntheticAssignmentAttempt[];
}

export interface SyntheticGroup {
  id: string;
  courseId: string;
  name: string;
  description: string;
  members: string[];
}

export interface BlackboardEmulatorStoreOptions {
  apiKey?: string;
  apiSecret?: string;
  tokenTtlSeconds?: number;
  pageLimit?: number;
  maintenanceNotice?: string | null;
}

export function cloneData<T>(value: T): T {
  return structuredClone(value);
}

function matchesIdentifier(candidate: string | undefined, identifier: string, prefix: string): boolean {
  if (!candidate) return false;
  if (candidate === identifier) return true;
  if (identifier.startsWith(prefix) && candidate === identifier.slice(prefix.length)) return true;
  return false;
}

export class BlackboardEmulatorStore {
  readonly apiKey: string;
  readonly apiSecret: string;
  readonly tokenTtlSeconds: number;
  readonly pageLimit: number;
  readonly maintenanceNotice: string | null;

  readonly terms: Term[];
  readonly users: User[];
  readonly courses: Course[];
  readonly memberships: CourseMembership[];
  readonly columns: GradeColumn[];
  readonly attempts: Attempt[];
  readonly grades: Grade[];

  readonly studentContent: SyntheticContentItem[];
  readonly studentAnnouncements: SyntheticAnnouncement[];
  readonly studentContacts: SyntheticStaffContact[];
  readonly studentDiscussions: SyntheticDiscussionForum[];
  readonly studentAssignments: SyntheticAssignment[];
  readonly studentGroups: SyntheticGroup[];

  tokenIssuanceCount = 0;

  private readonly accounts: SyntheticAccount[];
  private readonly sessions = new Map<string, SyntheticSession>();
  private readonly accessTokens = new Map<string, SyntheticAccessToken>();
  private readonly columnCourseIds = new Map<string, string>();
  private readonly attemptScope = new Map<string, { courseId: string; columnId: string }>();

  constructor(options: BlackboardEmulatorStoreOptions = {}) {
    this.apiKey = options.apiKey ?? DEFAULT_EMULATOR_API_KEY;
    this.apiSecret = options.apiSecret ?? DEFAULT_EMULATOR_API_SECRET;
    this.tokenTtlSeconds = Math.max(0, Math.trunc(options.tokenTtlSeconds ?? 3600));
    this.pageLimit = Math.max(1, Math.trunc(options.pageLimit ?? 20));
    this.maintenanceNotice =
      options.maintenanceNotice === undefined ? DEFAULT_EMULATOR_MAINTENANCE_NOTICE : options.maintenanceNotice;

    this.terms = [
      {
        id: 'term-demo-2026-fall',
        externalId: 'demo-2026-fall',
        dataSourceId: 'demo-data-source',
        name: 'Demo Term Fall 2026 (Synthetic)',
        description: 'Synthetic term used by the Blackboard emulator.',
        availability: { available: 'Yes', duration: { type: 'Continuous' } },
      },
      {
        id: 'term-demo-2027-spring',
        externalId: 'demo-2027-spring',
        dataSourceId: 'demo-data-source',
        name: 'Demo Term Spring 2027 (Synthetic)',
        description: 'Second synthetic term used for paging tests.',
        availability: { available: 'Yes', duration: { type: 'Continuous' } },
      },
    ];

    this.users = [
      {
        id: 'user-1001',
        uuid: '00000000-0000-4000-8000-000000001001',
        externalId: 'student.demo',
        dataSourceId: 'demo-data-source',
        userName: 'student.demo',
        studentId: 'DEMO-0001',
        educationLevel: 'Unknown',
        created: '2026-01-05T08:00:00.000Z',
        modified: '2026-01-05T08:00:00.000Z',
        lastLogin: '2026-12-01T09:30:00.000Z',
        institutionRoleIds: ['Student'],
        systemRoleIds: [],
        availability: { available: 'Yes' },
        name: { given: 'Demo', family: 'Student' },
        contact: { email: 'student.demo@example.invalid' },
      },
      {
        id: 'user-1002',
        uuid: '00000000-0000-4000-8000-000000001002',
        externalId: 'instructor.demo',
        dataSourceId: 'demo-data-source',
        userName: 'instructor.demo',
        educationLevel: 'Unknown',
        created: '2026-01-05T08:00:00.000Z',
        modified: '2026-01-05T08:00:00.000Z',
        lastLogin: '2026-12-01T09:45:00.000Z',
        institutionRoleIds: ['Faculty'],
        systemRoleIds: [],
        availability: { available: 'Yes' },
        name: { given: 'Demo', family: 'Instructor' },
        contact: { email: 'instructor.demo@example.invalid' },
      },
      {
        id: 'user-1003',
        uuid: '00000000-0000-4000-8000-000000001003',
        externalId: 'alex.demo',
        dataSourceId: 'demo-data-source',
        userName: 'alex.demo',
        studentId: 'DEMO-0003',
        educationLevel: 'Unknown',
        created: '2026-01-06T08:00:00.000Z',
        modified: '2026-01-06T08:00:00.000Z',
        institutionRoleIds: ['Student'],
        systemRoleIds: [],
        availability: { available: 'Yes' },
        name: { given: 'Alex', family: 'Demo' },
        contact: { email: 'alex.demo@example.invalid' },
      },
      {
        id: 'user-1004',
        uuid: '00000000-0000-4000-8000-000000001004',
        externalId: 'bailey.demo',
        dataSourceId: 'demo-data-source',
        userName: 'bailey.demo',
        studentId: 'DEMO-0004',
        educationLevel: 'Unknown',
        created: '2026-01-07T08:00:00.000Z',
        modified: '2026-01-07T08:00:00.000Z',
        institutionRoleIds: ['Student'],
        systemRoleIds: [],
        availability: { available: 'Yes' },
        name: { given: 'Bailey', family: 'Demo' },
        contact: { email: 'bailey.demo@example.invalid' },
      },
      {
        id: 'user-1005',
        uuid: '00000000-0000-4000-8000-000000001005',
        externalId: 'casey.demo',
        dataSourceId: 'demo-data-source',
        userName: 'casey.demo',
        studentId: 'DEMO-0005',
        educationLevel: 'Unknown',
        created: '2026-01-08T08:00:00.000Z',
        modified: '2026-01-08T08:00:00.000Z',
        institutionRoleIds: ['Student'],
        systemRoleIds: [],
        availability: { available: 'Yes' },
        name: { given: 'Casey', family: 'Demo' },
        contact: { email: 'casey.demo@example.invalid' },
      },
    ];

    this.accounts = this.users.map((user) => ({
      user,
      password: DEFAULT_EMULATOR_LOGIN_PASSWORD,
    }));

    this.courses = [
      {
        id: 'course-demo-001',
        uuid: '00000000-0000-4000-8000-000000000101',
        externalId: 'DEMO101',
        dataSourceId: 'demo-data-source',
        courseId: 'DEMO101',
        name: 'DEMO101 Demo Course: Foundations of Testing',
        description: 'Synthetic course used by the Blackboard emulator.',
        created: '2026-01-10T08:00:00.000Z',
        organization: false,
        ultraStatus: 'Classic',
        allowGuests: true,
        readOnly: false,
        termId: 'term-demo-2026-fall',
        availability: { available: 'Yes', duration: { type: 'Continuous' } },
        enrollment: { type: 'InstructorLed' },
        locale: { id: 'en-US', force: false },
      },
      {
        id: 'course-demo-002',
        uuid: '00000000-0000-4000-8000-000000000102',
        externalId: 'DEMO102',
        dataSourceId: 'demo-data-source',
        courseId: 'DEMO102',
        name: 'DEMO102 Demo Course: Data Structures',
        description: 'Second synthetic course used by the Blackboard emulator.',
        created: '2026-01-11T08:00:00.000Z',
        organization: false,
        ultraStatus: 'Classic',
        allowGuests: false,
        readOnly: false,
        termId: 'term-demo-2026-fall',
        availability: { available: 'Yes', duration: { type: 'Continuous' } },
        enrollment: { type: 'InstructorLed' },
        locale: { id: 'en-US', force: false },
      },
      {
        id: 'course-demo-003',
        uuid: '00000000-0000-4000-8000-000000000103',
        externalId: 'DEMO201',
        dataSourceId: 'demo-data-source',
        courseId: 'DEMO201',
        name: 'DEMO201 Demo Course: Web Systems',
        description: 'Third synthetic course used by the Blackboard emulator.',
        created: '2026-01-12T08:00:00.000Z',
        organization: false,
        ultraStatus: 'Ultra',
        allowGuests: false,
        readOnly: false,
        termId: 'term-demo-2027-spring',
        availability: { available: 'Yes', duration: { type: 'Continuous' } },
        enrollment: { type: 'InstructorLed' },
        locale: { id: 'en-US', force: false },
      },
      {
        id: 'course-demo-004',
        uuid: '00000000-0000-4000-8000-000000000104',
        externalId: 'DEMO202',
        dataSourceId: 'demo-data-source',
        courseId: 'DEMO202',
        name: 'DEMO202 Demo Course: Databases',
        description: 'Fourth synthetic course used by the Blackboard emulator.',
        created: '2026-01-13T08:00:00.000Z',
        organization: false,
        ultraStatus: 'Classic',
        allowGuests: true,
        readOnly: false,
        termId: 'term-demo-2027-spring',
        availability: { available: 'Yes', duration: { type: 'Continuous' } },
        enrollment: { type: 'InstructorLed' },
        locale: { id: 'en-US', force: false },
      },
      {
        id: 'org-demo-001',
        uuid: '00000000-0000-4000-8000-000000000105',
        externalId: 'ORG-DEMO',
        dataSourceId: 'demo-data-source',
        courseId: 'ORG-DEMO',
        name: 'ORG-DEMO Synthetic Organization',
        description: 'Synthetic organization record (organization=true).',
        created: '2026-01-14T08:00:00.000Z',
        organization: true,
        ultraStatus: 'Classic',
        allowGuests: false,
        readOnly: false,
        termId: 'term-demo-2026-fall',
        availability: { available: 'Yes', duration: { type: 'Continuous' } },
        enrollment: { type: 'InstructorLed' },
        locale: { id: 'en-US', force: false },
      },
    ];

    const membership = (
      index: number,
      courseId: string,
      userId: string,
      courseRoleId: string,
    ): CourseMembership => ({
      id: 'membership-demo-' + String(index).padStart(4, '0'),
      userId,
      courseId,
      dataSourceId: 'demo-data-source',
      created: '2026-01-15T08:00:00.000Z',
      modified: '2026-01-15T08:00:00.000Z',
      availability: { available: 'Yes' },
      courseRoleId,
      lastAccessed: '2026-12-01T10:00:00.000Z',
      displayOrder: index,
    });

    this.memberships = [
      membership(1, 'course-demo-001', 'user-1001', 'Student'),
      membership(2, 'course-demo-001', 'user-1002', 'Instructor'),
      membership(3, 'course-demo-001', 'user-1003', 'Student'),
      membership(4, 'course-demo-001', 'user-1004', 'Student'),
      membership(5, 'course-demo-002', 'user-1001', 'Student'),
      membership(6, 'course-demo-002', 'user-1002', 'Instructor'),
      membership(7, 'course-demo-003', 'user-1005', 'Student'),
      membership(8, 'course-demo-003', 'user-1001', 'Student'),
    ];

    const column = (
      id: string,
      courseId: string,
      name: string,
      possible: number,
      grading: GradeColumn['grading'],
      available: 'Yes' | 'No' = 'Yes',
    ): GradeColumn => ({
      id,
      externalId: id.replace('column-demo-', 'DEMO-COL-'),
      name,
      description: 'Synthetic grade column for ' + courseId + '.',
      externalGrade: false,
      created: '2026-02-01T08:00:00.000Z',
      score: { possible, decimalPlaces: 2 },
      availability: { available },
      grading,
    });

    this.columns = [
      column('column-demo-001', 'course-demo-001', 'DEMO101 Demo Quiz 1', 10, {
        type: 'Attempts',
        due: '2026-10-01T23:59:00.000Z',
        attemptsAllowed: 3,
        scoringModel: 'Highest',
      }),
      column('column-demo-002', 'course-demo-001', 'DEMO101 Demo Assignment 1', 100, {
        type: 'Manual',
      }),
      column('column-demo-003', 'course-demo-001', 'DEMO101 Demo Midterm Exam', 50, {
        type: 'Attempts',
        due: '2026-11-01T23:59:00.000Z',
        attemptsAllowed: 1,
        scoringModel: 'Last',
      }),
      column('column-demo-004', 'course-demo-002', 'DEMO102 Demo Quiz 1', 10, {
        type: 'Attempts',
        attemptsAllowed: 2,
        scoringModel: 'Last',
      }),
      column('column-demo-005', 'course-demo-003', 'DEMO201 Demo Assignment 1', 100, {
        type: 'Manual',
      }),
    ];

    this.columnCourseIds.set('column-demo-001', 'course-demo-001');
    this.columnCourseIds.set('column-demo-002', 'course-demo-001');
    this.columnCourseIds.set('column-demo-003', 'course-demo-001');
    this.columnCourseIds.set('column-demo-004', 'course-demo-002');
    this.columnCourseIds.set('column-demo-005', 'course-demo-003');

    const attempt = (
      id: string,
      courseId: string,
      columnId: string,
      userId: string,
      fields: Partial<Attempt>,
    ): Attempt => {
      this.attemptScope.set(id, { courseId, columnId });
      return {
        id,
        userId,
        status: 'Completed',
        created: '2026-09-15T10:00:00.000Z',
        ...fields,
      };
    };

    this.attempts = [
      attempt('attempt-demo-001', 'course-demo-001', 'column-demo-001', 'user-1001', {
        status: 'Completed',
        text: '8.5',
        score: 8.5,
        feedback: 'Synthetic feedback for demo attempt 1.',
        exempt: false,
      }),
      attempt('attempt-demo-002', 'course-demo-001', 'column-demo-001', 'user-1003', {
        status: 'Completed',
        text: '7',
        score: 7,
        feedback: 'Synthetic feedback for demo attempt 2.',
        exempt: false,
      }),
      attempt('attempt-demo-003', 'course-demo-001', 'column-demo-001', 'user-1004', {
        status: 'NeedsGrading',
        text: 'Pending',
        studentSubmission: 'Synthetic student submission text.',
        exempt: false,
      }),
      attempt('attempt-demo-004', 'course-demo-001', 'column-demo-003', 'user-1001', {
        status: 'Completed',
        text: '42',
        score: 42,
        exempt: false,
      }),
      attempt('attempt-demo-005', 'course-demo-002', 'column-demo-004', 'user-1001', {
        status: 'Completed',
        text: '9',
        score: 9,
        exempt: false,
      }),
    ];

    this.grades = [
      { userId: 'user-1001', columnId: 'column-demo-001', status: 'Graded', text: '8.5', score: 8.5, exempt: false },
      { userId: 'user-1003', columnId: 'column-demo-001', status: 'Graded', text: '7', score: 7, exempt: false },
      { userId: 'user-1004', columnId: 'column-demo-001', status: 'NeedsGrading', text: 'Pending', exempt: false },
      {
        userId: 'user-1001',
        columnId: 'column-demo-002',
        status: 'Graded',
        text: '90',
        score: 90,
        feedback: 'Synthetic gradebook feedback.',
        exempt: false,
      },
      { userId: 'user-1003', columnId: 'column-demo-002', status: 'Graded', text: '82', score: 82, exempt: false },
      { userId: 'user-1001', columnId: 'column-demo-003', status: 'Graded', text: '42', score: 42, exempt: false },
      { userId: 'user-1001', columnId: 'column-demo-004', status: 'Graded', text: '9', score: 9, exempt: false },
      { userId: 'user-1005', columnId: 'column-demo-005', status: 'Graded', text: '75', score: 75, exempt: false },
    ];

    this.studentContent = [
      {
        id: '_101_1',
        courseId: 'course-demo-001',
        parentId: null,
        title: 'Week 1 Folder',
        kind: 'folder',
        description: 'Synthetic folder containing Week 1 materials.',
        iconAlt: 'Folder',
      },
      {
        id: '_102_1',
        courseId: 'course-demo-001',
        parentId: '_101_1',
        title: 'DEMO101 Demo Assignment 1',
        kind: 'assignment',
        description: 'Submit a short synthetic response to demonstrate the assignment flow.',
        iconAlt: 'Assignment',
      },
      {
        id: '_103_1',
        courseId: 'course-demo-001',
        parentId: null,
        title: 'Synthetic Syllabus Link',
        kind: 'link',
        description: 'Example external link used by the synthetic emulator.',
        iconAlt: 'Item',
        href: 'https://example.invalid/syllabus',
      },
      {
        id: '_104_1',
        courseId: 'course-demo-001',
        parentId: null,
        title: 'Synthetic Reading File',
        kind: 'file',
        description: 'Synthetic reading attachment.',
        iconAlt: 'File',
        fileName: 'synthetic-reading.txt',
      },
      {
        id: '_201_1',
        courseId: 'course-demo-002',
        parentId: null,
        title: 'DEMO102 Data Structures Assignment',
        kind: 'assignment',
        description: 'Synthetic assignment with no submitted attempt yet.',
        iconAlt: 'Assignment',
      },
      {
        id: '_301_1',
        courseId: 'course-demo-003',
        parentId: null,
        title: 'DEMO201 Web Systems Assignment',
        kind: 'assignment',
        description: 'Synthetic assignment for the group demo course.',
        iconAlt: 'Assignment',
      },
    ];

    this.studentAnnouncements = [
      {
        id: '_ann_1',
        courseId: 'course-demo-001',
        title: 'Synthetic Welcome Announcement',
        body: 'Welcome to the synthetic DEMO101 course.',
        metadata: 'Posted by Demo Instructor on 2026-09-01',
        attachments: [{ id: 'annfile-demo-1', fileName: 'welcome.txt' }],
      },
      {
        id: '_ann_2',
        courseId: 'course-demo-001',
        title: 'Synthetic Lab Reminder',
        body: 'Remember to review the synthetic lab notes before class.',
        metadata: 'Posted by Demo Instructor on 2026-09-08',
        attachments: [],
      },
      {
        id: '_ann_global_1',
        courseId: null,
        title: 'Synthetic Institution Notice',
        body: 'This is a synthetic institution-wide announcement.',
        metadata: 'Posted by Demo Administration on 2026-09-01',
        attachments: [],
      },
    ];

    this.studentContacts = [
      {
        id: '_contact_1',
        courseId: 'course-demo-001',
        name: 'Demo Instructor',
        role: 'Instructor',
        email: 'instructor.demo@example.invalid',
        officeLocation: 'Room DEMO-101',
        officeHours: 'Monday 10:00-12:00',
        phone: '+84 000 000 0000',
      },
    ];

    this.studentDiscussions = [
      {
        id: 'forum-demo-001',
        courseId: 'course-demo-002',
        title: 'Synthetic Q&A Forum',
        description: 'A synthetic discussion forum used to exercise the parser.',
      },
    ];

    this.studentAssignments = [
      {
        contentId: '_102_1',
        courseId: 'course-demo-001',
        groupId: null,
        title: 'DEMO101 Demo Assignment 1',
        instructions: 'Write a short synthetic essay about software testing.',
        attemptsAllowed: 3,
        dueDate: '2026-10-15T23:59:00.000Z',
        attempts: [
          {
            attemptId: 'attempt-demo-101',
            userId: 'user-1001',
            submittedAt: '2026-10-10T10:00:00.000Z',
            status: 'Graded',
            grade: '90',
            pointsPossible: '100',
            text: 'Synthetic submission text for Demo Assignment 1.',
            fileName: 'demo-submission.txt',
            fileId: 'file-demo-101',
            feedback: 'Synthetic inline feedback for Demo Assignment 1.',
          },
        ],
      },
      {
        contentId: '_201_1',
        courseId: 'course-demo-002',
        groupId: null,
        title: 'DEMO102 Data Structures Assignment',
        instructions: 'Submit a synthetic data-structure exercise.',
        attemptsAllowed: 1,
        dueDate: '2026-11-20T23:59:00.000Z',
        attempts: [],
      },
      {
        contentId: '_301_1',
        courseId: 'course-demo-003',
        groupId: 'group-demo-001',
        title: 'DEMO201 Web Systems Assignment',
        instructions: 'Submit the synthetic group assignment.',
        attemptsAllowed: 1,
        dueDate: '2026-12-01T23:59:00.000Z',
        attempts: [],
      },
    ];

    this.studentGroups = [
      {
        id: 'group-demo-001',
        courseId: 'course-demo-003',
        name: 'Synthetic Study Group',
        description: 'A synthetic student group for the Web Systems course.',
        members: ['Demo Student', 'Alex Demo'],
      },
    ];
  }

  // --- Helpers -----------------------------------------------------------

  private accountForUserName(userName: string): SyntheticAccount | undefined {
    const normalized = userName.toLowerCase();
    return this.accounts.find((account) => account.user.userName.toLowerCase() === normalized);
  }

  /** Validates synthetic credentials; returns a cloned user or null. */
  authenticate(userName: string, password: string): User | null {
    const account = this.accountForUserName(userName);
    if (!account || account.password !== password) return null;
    return cloneData(account.user);
  }

  // --- Sessions and nonces ----------------------------------------------

  createSession(): SyntheticSession {
    const session: SyntheticSession = {
      id: crypto.randomUUID().replace(/-/g, ''),
      authenticated: false,
      userId: null,
      nonce: null,
      createdAt: Date.now(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  getSession(id: string): SyntheticSession | undefined {
    return this.sessions.get(id);
  }

  deleteSession(id: string): void {
    this.sessions.delete(id);
  }

  sessionCount(): number {
    return this.sessions.size;
  }

  authenticatedSessionCount(): number {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (session.authenticated) count += 1;
    }
    return count;
  }

  /** Generates a fresh UUID-like nonce and stores it on the session. */
  issueNonce(session: SyntheticSession): string {
    const nonce = crypto.randomUUID();
    session.nonce = nonce;
    return nonce;
  }

  validateNonce(session: SyntheticSession, nonce: string | null | undefined): boolean {
    return typeof nonce === 'string' && typeof session.nonce === 'string' && session.nonce === nonce;
  }

  // --- OAuth tokens ------------------------------------------------------

  issueAccessToken(subject = 'client_credentials'): OAuth2AccessToken {
    const accessToken = 'bb-demo-' + crypto.randomUUID();
    this.accessTokens.set(accessToken, {
      accessToken,
      expiresAt: Date.now() + this.tokenTtlSeconds * 1000,
      subject,
    });
    this.tokenIssuanceCount += 1;
    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: this.tokenTtlSeconds,
    };
  }

  validateAccessToken(accessToken: string): boolean {
    const entry = this.accessTokens.get(accessToken);
    if (!entry) return false;
    if (entry.expiresAt <= Date.now()) {
      this.accessTokens.delete(accessToken);
      return false;
    }
    return true;
  }

  /** Simulates server-side token revocation, forcing clients to refresh. */
  revokeAllAccessTokens(): void {
    this.accessTokens.clear();
  }

  /** Marks every currently issued token as expired. */
  expireAllAccessTokens(): void {
    for (const token of this.accessTokens.values()) {
      token.expiresAt = 0;
    }
  }

  accessTokenCount(): number {
    return this.accessTokens.size;
  }

  // --- Lookups -----------------------------------------------------------

  columnsForCourse(courseId: string): GradeColumn[] {
    return this.columns
      .filter((column) => this.columnCourseIds.get(column.id) === courseId)
      .map((column) => cloneData(column));
  }

  attemptsForColumn(courseId: string, columnId: string): Attempt[] {
    return this.attempts
      .filter((attempt) => {
        const scope = this.attemptScope.get(attempt.id);
        return scope?.courseId === courseId && scope.columnId === columnId;
      })
      .map((attempt) => cloneData(attempt));
  }

  gradesForColumn(courseId: string, columnId: string): Grade[] {
    if (this.columnCourseIds.get(columnId) !== courseId) return [];
    return this.grades
      .filter((grade) => grade.columnId === columnId)
      .map((grade) => cloneData(grade));
  }

  gradesForUser(courseId: string, userId: string): Grade[] {
    const columnIds = new Set<string>();
    for (const [columnId, mappedCourseId] of this.columnCourseIds.entries()) {
      if (mappedCourseId === courseId) columnIds.add(columnId);
    }
    return this.grades
      .filter((grade) => grade.userId === userId && columnIds.has(grade.columnId))
      .map((grade) => cloneData(grade));
  }

  membershipsForCourse(courseId: string): CourseMembership[] {
    return this.memberships
      .filter((membership) => membership.courseId === courseId)
      .map((membership) => cloneData(membership));
  }

  findCourse(identifier: string): Course | undefined {
    const decoded = safeDecode(identifier);
    const course = this.courses.find(
      (candidate) =>
        matchesIdentifier(candidate.id, decoded, 'externalId:') ||
        matchesIdentifier(candidate.courseId, decoded, 'externalId:') ||
        matchesIdentifier(candidate.externalId, decoded, 'externalId:') ||
        matchesIdentifier(candidate.uuid, decoded, 'externalId:'),
    );
    return course ? cloneData(course) : undefined;
  }

  findUser(identifier: string): User | undefined {
    const decoded = safeDecode(identifier);
    const user = this.users.find(
      (candidate) =>
        matchesIdentifier(candidate.id, decoded, 'userName:') ||
        matchesIdentifier(candidate.userName, decoded, 'userName:') ||
        matchesIdentifier(candidate.externalId, decoded, 'externalId:'),
    );
    return user ? cloneData(user) : undefined;
  }

  findTerm(identifier: string): Term | undefined {
    const decoded = safeDecode(identifier);
    const term = this.terms.find(
      (candidate) =>
        matchesIdentifier(candidate.id, decoded, 'externalId:') ||
        matchesIdentifier(candidate.externalId, decoded, 'externalId:'),
    );
    return term ? cloneData(term) : undefined;
  }

  columnBelongsToCourse(columnId: string, courseId: string): boolean {
    return this.columnCourseIds.get(columnId) === courseId;
  }

  courseIdForColumn(columnId: string): string | undefined {
    return this.columnCourseIds.get(columnId);
  }

  findColumn(courseId: string, columnIdentifier: string): GradeColumn | undefined {
    const decoded = safeDecode(columnIdentifier);
    const column = this.columns.find(
      (candidate) =>
        this.columnCourseIds.get(candidate.id) === courseId &&
        (candidate.id === decoded || candidate.externalId === decoded),
    );
    return column ? cloneData(column) : undefined;
  }

  findAttempt(courseId: string, columnId: string, attemptIdentifier: string): Attempt | undefined {
    const decoded = safeDecode(attemptIdentifier);
    const attempt = this.attempts.find((candidate) => {
      if (candidate.id !== decoded) return false;
      const scope = this.attemptScope.get(candidate.id);
      return scope?.courseId === courseId && scope.columnId === columnId;
    });
    return attempt ? cloneData(attempt) : undefined;
  }

  findGrade(courseId: string, columnId: string, userIdIdentifier: string): Grade | undefined {
    const decoded = safeDecode(userIdIdentifier);
    const user = this.findUser(decoded);
    const resolvedUserId = user?.id ?? decoded;
    const grade = this.grades.find(
      (candidate) => candidate.columnId === columnId && candidate.userId === resolvedUserId,
    );
    if (!grade || this.columnCourseIds.get(columnId) !== courseId) return undefined;
    return cloneData(grade);
  }

  findMembership(courseId: string, userIdIdentifier: string): CourseMembership | undefined {
    const decoded = safeDecode(userIdIdentifier);
    const user = this.findUser(decoded);
    const resolvedUserId = user?.id ?? decoded;
    const membership = this.memberships.find(
      (candidate) => candidate.courseId === courseId && candidate.userId === resolvedUserId,
    );
    return membership ? cloneData(membership) : undefined;
  }

  /** Courses in which the user has a non-organization membership, in display order. */
  studentCoursesForUser(userId: string): Course[] {
    const ordered = this.memberships
      .filter((membership) => membership.userId === userId)
      .slice()
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
    const courses: Course[] = [];
    for (const membership of ordered) {
      const course = this.courses.find(
        (candidate) => candidate.id === membership.courseId && !candidate.organization,
      );
      if (course) courses.push(cloneData(course));
    }
    return courses;
  }

  studentContentForCourse(courseId: string, parentId: string | null = null): SyntheticContentItem[] {
    return this.studentContent
      .filter((item) => item.courseId === courseId && item.parentId === parentId)
      .map((item) => cloneData(item));
  }

  studentAnnouncementsForCourse(courseId: string | null): SyntheticAnnouncement[] {
    return this.studentAnnouncements
      .filter((announcement) => announcement.courseId === courseId)
      .map((announcement) => cloneData(announcement));
  }

  studentContactsForCourse(courseId: string): SyntheticStaffContact[] {
    return this.studentContacts
      .filter((contact) => contact.courseId === courseId)
      .map((contact) => cloneData(contact));
  }

  studentDiscussionsForCourse(courseId: string): SyntheticDiscussionForum[] {
    return this.studentDiscussions
      .filter((forum) => forum.courseId === courseId)
      .map((forum) => cloneData(forum));
  }

  findStudentAssignment(courseId: string, identifier: string): SyntheticAssignment | undefined {
    const decoded = safeDecode(identifier);
    const assignment = this.studentAssignments.find(
      (candidate) =>
        candidate.courseId === courseId &&
        (candidate.contentId === decoded ||
          candidate.attempts.some((attempt) => attempt.attemptId === decoded)),
    );
    return assignment ? cloneData(assignment) : undefined;
  }

  studentGroupsForCourse(courseId: string): SyntheticGroup[] {
    return this.studentGroups
      .filter((group) => group.courseId === courseId)
      .map((group) => cloneData(group));
  }

  findStudentGroup(courseId: string, groupId: string): SyntheticGroup | undefined {
    const decoded = safeDecode(groupId);
    const group = this.studentGroups.find(
      (candidate) => candidate.courseId === courseId && candidate.id === decoded,
    );
    return group ? cloneData(group) : undefined;
  }

  /** Returns the synthetic user for a membership (used for expand=user). */
  userForId(userId: string): User | undefined {
    const user = this.users.find((candidate) => candidate.id === userId);
    return user ? cloneData(user) : undefined;
  }
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
