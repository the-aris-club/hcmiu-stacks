/**
 * Public Learn REST API data shapes.
 *
 * Field names and structures follow a local Learn API swagger capture
 * (Learn APIs 3900.121.0) for the endpoints wrapped by this package.
 * All fields are optional unless the swagger model marks them as core response
 * properties; extra fields are preserved through index signatures so callers can
 * read properties added by newer Learn versions.
 */

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export type QueryValue = string | number | boolean | null | undefined;

export interface RestException {
  status?: number | string;
  code?: string;
  message: string;
  developerMessage?: string;
  extraInfo?: string;
  [key: string]: unknown;
}

export interface Paging {
  nextPage?: string;
  previousPage?: string;
  [key: string]: unknown;
}

export interface PagedResults<T> {
  results: T[];
  paging?: Paging;
  [key: string]: unknown;
}

export interface OAuth2AccessToken {
  access_token: string;
  token_type?: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  user_id?: string;
  [key: string]: unknown;
}

export interface PagingParams {
  offset?: number;
  limit?: number;
  fields?: string;
  includePermissions?: boolean;
  [key: string]: QueryValue;
}

export interface GetQuery {
  fields?: string;
  expand?: string;
  [key: string]: QueryValue;
}

export interface CourseAvailability {
  available?: 'Yes' | 'No' | 'Disabled' | 'Term' | (string & {});
  duration?: {
    type?: 'Continuous' | 'DateRange' | 'FixedNumDays' | 'UseTerm' | (string & {});
    start?: string;
    end?: string;
    daysOfUse?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface CourseEnrollment {
  type?: 'InstructorLed' | 'SelfEnrollment' | 'EmailEnrollment' | (string & {});
  start?: string;
  end?: string;
  accessCode?: string;
  [key: string]: unknown;
}

export interface CourseLocale {
  id?: string;
  force?: boolean;
  [key: string]: unknown;
}

export interface Course {
  id: string;
  uuid?: string;
  externalId?: string;
  dataSourceId?: string;
  courseId: string;
  name: string;
  description?: string;
  created?: string;
  organization?: boolean;
  ultraStatus?: 'Undecided' | 'Classic' | 'Ultra' | 'Ultrapreview' | (string & {});
  allowGuests?: boolean;
  readOnly?: boolean;
  termId?: string;
  availability?: CourseAvailability;
  enrollment?: CourseEnrollment;
  locale?: CourseLocale;
  hasChildren?: boolean;
  parentId?: string;
  externalAccessUrl?: string;
  guestAccessUrl?: string;
  [key: string]: unknown;
}

export interface CourseV3 extends Course {
  closedComplete?: boolean;
}

export interface UserName {
  given?: string;
  family?: string;
  middle?: string;
  preferred?: string;
  prefix?: string;
  suffix?: string;
  [key: string]: unknown;
}

export interface UserContact {
  email?: string;
  homePhone?: string;
  businessPhone?: string;
  mobilePhone?: string;
  [key: string]: unknown;
}

export interface UserAvailability {
  available?: 'Yes' | 'No' | 'Disabled' | (string & {});
  [key: string]: unknown;
}

export interface UserLocale {
  id?: string;
  [key: string]: unknown;
}

export interface User {
  id: string;
  uuid?: string;
  externalId?: string;
  dataSourceId?: string;
  userName: string;
  studentId?: string;
  educationLevel?: string;
  gender?: string;
  pronouns?: string;
  birthDate?: string;
  created?: string;
  modified?: string;
  lastLogin?: string;
  institutionRoleIds?: string[];
  systemRoleIds?: string[];
  availability?: UserAvailability;
  name?: UserName;
  contact?: UserContact;
  locale?: UserLocale;
  [key: string]: unknown;
}

export interface TermAvailability {
  available?: 'Yes' | 'No' | (string & {});
  duration?: {
    type?: 'Continuous' | 'DateRange' | 'FixedNumDays' | 'UseTerm' | (string & {});
    start?: string;
    end?: string;
    daysOfUse?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface Term {
  id: string;
  externalId?: string;
  dataSourceId?: string;
  name: string;
  description?: string;
  availability?: TermAvailability;
  [key: string]: unknown;
}

export interface MembershipAvailability {
  available?: 'Yes' | 'No' | 'Disabled' | (string & {});
  [key: string]: unknown;
}

export interface CourseMembership {
  id?: string;
  userId: string;
  user?: User;
  courseId: string;
  childCourseId?: string;
  dataSourceId?: string;
  created?: string;
  modified?: string;
  availability?: MembershipAvailability;
  courseRoleId?: string;
  bypassCourseAvailabilityUntil?: string;
  lastAccessed?: string;
  displayOrder?: number;
  [key: string]: unknown;
}

export interface GradeColumnScore {
  possible?: number;
  decimalPlaces?: number;
  [key: string]: unknown;
}

export interface GradeColumnAvailability {
  available?: 'Yes' | 'No' | (string & {});
  [key: string]: unknown;
}

export interface GradeColumnGrading {
  type?: 'Attempts' | 'Calculated' | 'Manual' | (string & {});
  due?: string;
  attemptsAllowed?: number;
  scoringModel?: 'Last' | 'Highest' | 'Lowest' | 'First' | 'Average' | (string & {});
  [key: string]: unknown;
}

export interface GradeColumn {
  id: string;
  externalId?: string;
  name: string;
  description?: string;
  externalGrade?: boolean;
  created?: string;
  contentId?: string;
  score?: GradeColumnScore;
  availability?: GradeColumnAvailability;
  grading?: GradeColumnGrading;
  [key: string]: unknown;
}

export interface Attempt {
  id: string;
  userId?: string;
  groupAttemptId?: string;
  groupOverride?: boolean;
  status?: string;
  text?: string;
  score?: number;
  notes?: string;
  feedback?: string;
  studentComments?: string;
  studentSubmission?: string;
  exempt?: boolean;
  created?: string;
  [key: string]: unknown;
}

/**
 * Gradebook column/user grade object.
 * Swagger: blackboard.webapps.gradebook.publicapi.v1.Grade
 */
export interface Grade {
  userId: string;
  columnId: string;
  status?: 'Graded' | 'NeedsGrading' | (string & {});
  text?: string;
  score?: number;
  overridden?: string;
  notes?: string;
  feedback?: string;
  exempt?: boolean;
  corrupt?: boolean;
  [key: string]: unknown;
}

export interface CourseListQuery extends PagingParams {
  courseId?: string;
  name?: string;
  description?: string;
  externalId?: string;
  created?: string;
  createdCompare?: string;
  allowGuests?: boolean;
  'availability.available'?: string;
  dataSourceId?: string;
  termId?: string;
  organization?: boolean;
  sort?: string;
}

export interface UserListQuery extends PagingParams {
  userName?: string;
  externalId?: string;
  studentId?: string;
  'contact.email'?: string;
  created?: string;
  modified?: string;
  lastLogin?: string;
  createdCompare?: string;
  modifiedCompare?: string;
  lastLoginCompare?: string;
  dataSourceId?: string;
  sort?: string;
}

export interface TermListQuery extends PagingParams {
  externalId?: string;
  dataSourceId?: string;
  'availability.available'?: string;
}

export interface CourseUserListQuery extends PagingParams {
  role?: string;
  created?: string;
  modified?: string;
  dataSourceId?: string;
  lastAccessed?: string;
  sort?: string;
  expand?: string;
}

export interface GradeColumnListQuery extends PagingParams {
  contentId?: string;
}

export interface AttemptListQuery extends PagingParams {
  userId?: string;
  attemptStatuses?: string;
  created?: string;
  modified?: string;
  attemptDate?: string;
  createdCompare?: string;
  modifiedCompare?: string;
  attemptDateCompare?: string;
}

export interface GradeListQuery extends PagingParams {
  userId?: string;
}
